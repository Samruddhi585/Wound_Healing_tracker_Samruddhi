import tempfile
from pathlib import Path
import sys
import unittest

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from services.wound_ip import analyze_wound_image


def _add_noise(img: np.ndarray, sigma: float = 6.0, seed: int = 42) -> np.ndarray:
    rng = np.random.default_rng(seed)
    noise = rng.normal(0, sigma, img.shape)
    return np.clip(img.astype(np.float32) + noise, 0, 255).astype(np.uint8)


def _make_synthetic_wound(skin_bgr=(165, 190, 228), seed=1, include_slough=True, include_eschar=False) -> np.ndarray:
    h, w = 420, 520
    rng = np.random.default_rng(seed)
    img = np.full((h, w, 3), skin_bgr, dtype=np.uint8)
    # Natural lighting gradient across skin
    yy, xx = np.mgrid[0:h, 0:w]
    grad = ((xx - w / 2) * 0.04 + (yy - h / 2) * 0.03)[..., None]
    img = np.clip(img.astype(np.float32) - grad, 0, 255).astype(np.uint8)

    # Organic wound mask
    cx, cy = w // 2, h // 2
    angles = np.arctan2(yy - cy, xx - cx)
    dist = np.sqrt(((xx - cx) / 105.0) ** 2 + ((yy - cy) / 78.0) ** 2)
    wobble = 0.14 * np.sin(3 * angles + seed) + 0.09 * np.cos(5 * angles - seed)
    wound = dist < (1.0 + wobble)
    erythema = (dist >= (1.0 + wobble)) & (dist < (1.28 + wobble))

    # Periwound erythema
    img[erythema] = np.clip(img[erythema].astype(np.int16) + np.array([-20, -25, 22]), 0, 255).astype(np.uint8)

    # Granulation bed (rich biological crimson/pink with mottled texture)
    tex = rng.normal(0, 14, (h, w))
    img[wound, 2] = np.clip(178 + tex[wound], 110, 240).astype(np.uint8)  # R
    img[wound, 1] = np.clip(58 + tex[wound] * 0.7, 20, 115).astype(np.uint8)  # G
    img[wound, 0] = np.clip(62 + tex[wound] * 0.6, 20, 115).astype(np.uint8)  # B

    if include_slough:
        slough = dist < (0.45 + 0.08 * np.sin(4 * angles))
        img[slough, 2] = np.clip(218 + tex[slough] * 0.5, 165, 245).astype(np.uint8)
        img[slough, 1] = np.clip(192 + tex[slough] * 0.5, 145, 230).astype(np.uint8)
        img[slough, 0] = np.clip(108 + tex[slough] * 0.4, 70, 150).astype(np.uint8)

    if include_eschar:
        eschar = (dist < 0.45) & (xx > cx - 20)
        img[eschar, 2] = np.clip(55 + tex[eschar] * 0.4, 20, 88).astype(np.uint8)
        img[eschar, 1] = np.clip(32 + tex[eschar] * 0.3, 12, 55).astype(np.uint8)
        img[eschar, 0] = np.clip(30 + tex[eschar] * 0.3, 12, 52).astype(np.uint8)

    return _add_noise(img, sigma=7.5, seed=seed)


class WoundIPPipelineTests(unittest.TestCase):
    def setUp(self):
        self.tmpdir = tempfile.TemporaryDirectory()
        self.tmp = Path(self.tmpdir.name)

    def tearDown(self):
        self.tmpdir.cleanup()

    def _run(self, bgr_img: np.ndarray, name: str):
        p = self.tmp / f"{name}.png"
        cv2.imwrite(str(p), bgr_img)
        return analyze_wound_image(p, self.tmp / "out", stem=name)

    def test_accepts_light_skin_wound(self):
        res = self._run(_make_synthetic_wound(skin_bgr=(168, 192, 232), seed=1), "light_wound")
        self.assertTrue(res["accepted"], f"Expected wound accepted, got: {res['validation']}")
        self.assertGreaterEqual(res["validation"]["confidence"], 60.0)
        for key in ("overlay_filename", "mask_filename", "tissue_filename", "heatmap_filename"):
            self.assertTrue((self.tmp / "out" / res["generated_images"][key]).exists())
        self.assertEqual(len(res["histogram"]), 32)
        total_pct = (
            res["tissue"]["granulation_pct"]
            + res["tissue"]["slough_pct"]
            + res["tissue"]["necrotic_pct"]
            + res["tissue"]["epithelial_pct"]
        )
        self.assertAlmostEqual(total_pct, 100.0, delta=0.6)

    def test_accepts_darker_skin_necrotic_wound(self):
        res = self._run(_make_synthetic_wound(skin_bgr=(72, 92, 134), seed=7, include_slough=False, include_eschar=True), "dark_wound")
        self.assertTrue(res["accepted"], f"Expected dark-skin wound accepted, got: {res['validation']}")
        self.assertGreater(res["tissue"]["necrotic_pct"], 5.0)

    def test_rejects_landscape_sky_grass(self):
        img = np.zeros((400, 500, 3), dtype=np.uint8)
        img[:220, :] = (225, 160, 85)   # Blue sky BGR
        img[220:, :] = (55, 155, 60)    # Green grass BGR
        cv2.circle(img, (400, 70), 35, (90, 235, 250), -1)  # Sun
        img = _add_noise(img, sigma=6.0, seed=3)
        res = self._run(img, "landscape")
        self.assertFalse(res["accepted"])

    def test_rejects_document_screenshot(self):
        img = np.full((500, 420, 3), (250, 250, 250), dtype=np.uint8)
        for y in range(40, 440, 28):
            cv2.line(img, (35, y), (370, y), (30, 30, 30), 2)
        cv2.rectangle(img, (30, 20), (385, 465), (90, 95, 105), 2)
        res = self._run(img, "document")
        self.assertFalse(res["accepted"])

    def test_rejects_healthy_uniform_skin(self):
        img = np.full((400, 480, 3), (166, 192, 230), dtype=np.uint8)
        img = _add_noise(img, sigma=4.5, seed=9)
        res = self._run(img, "healthy_skin")
        self.assertFalse(res["accepted"])

    def test_rejects_solid_red_wall(self):
        img = np.full((400, 400, 3), (40, 40, 210), dtype=np.uint8)
        res = self._run(img, "solid_red")
        self.assertFalse(res["accepted"])

    def test_rejects_red_object_on_table(self):
        img = np.full((420, 480, 3), (225, 228, 232), dtype=np.uint8)  # White/grey table
        cv2.circle(img, (240, 210), 75, (42, 42, 205), -1)  # Red ball
        img = _add_noise(img, sigma=4.0, seed=11)
        res = self._run(img, "red_ball_on_table")
        self.assertFalse(res["accepted"])

    def test_accepts_surgical_linear_wound(self):
        img = np.full((400, 500, 3), (170, 194, 228), dtype=np.uint8)
        rng = np.random.default_rng(21)
        yy, xx = np.mgrid[0:400, 0:500]
        cut = (np.abs(yy - 200) < 16 + 4 * np.sin(xx * 0.08)) & (xx > 110) & (xx < 390)
        ery = (np.abs(yy - 200) < 34) & (xx > 95) & (xx < 405) & (~cut)
        img[ery] = np.clip(img[ery].astype(np.int16) + np.array([-18, -22, 24]), 0, 255).astype(np.uint8)
        tex = rng.normal(0, 12, (400, 500))
        img[cut, 2] = np.clip(175 + tex[cut], 110, 235).astype(np.uint8)
        img[cut, 1] = np.clip(55 + tex[cut] * 0.6, 20, 100).astype(np.uint8)
        img[cut, 0] = np.clip(58 + tex[cut] * 0.6, 20, 105).astype(np.uint8)
        img = _add_noise(img, sigma=6.5, seed=21)
        res = self._run(img, "surgical_cut")
        self.assertTrue(res["accepted"], f"Expected surgical wound accepted, got: {res['validation']}")

    def test_rejects_sunset_or_car_scene(self):
        img = np.zeros((400, 500, 3), dtype=np.uint8)
        img[:200, :] = (210, 130, 50)   # Blue sky
        img[200:, :] = (90, 95, 100)    # Asphalt road
        cv2.rectangle(img, (150, 180), (350, 270), (30, 30, 210), -1)  # Red car body
        img = _add_noise(img, sigma=5.0, seed=31)
        res = self._run(img, "red_car")
        self.assertFalse(res["accepted"])

    def test_rejects_face_selfie_with_lips(self):
        img = np.full((460, 420, 3), (210, 218, 226), dtype=np.uint8)  # Indoor wall background
        cv2.ellipse(img, (210, 220), (115, 145), 0, 0, 360, (165, 190, 225), -1)  # Face skin
        cv2.ellipse(img, (210, 85), (115, 55), 0, 180, 360, (35, 35, 42), -1)     # Hair
        cv2.circle(img, (165, 195), 14, (45, 42, 42), -1)                         # Left eye
        cv2.circle(img, (255, 195), 14, (45, 42, 42), -1)                         # Right eye
        cv2.ellipse(img, (210, 290), (36, 12), 0, 0, 360, (92, 95, 188), -1)      # Smooth lips
        img = _add_noise(img, sigma=4.0, seed=51)
        res = self._run(img, "face_selfie")
        self.assertFalse(res["accepted"], f"Expected portrait/selfie rejected, got: {res['validation']}")

    def test_rejects_healthy_arm_with_shadow(self):
        img = np.full((400, 480, 3), (170, 194, 232), dtype=np.uint8)
        yy, xx = np.mgrid[0:400, 0:480]
        # Soft shadow along arm edge
        shadow = (yy > 260)
        img[shadow] = np.clip(img[shadow].astype(np.int16) - 32, 0, 255).astype(np.uint8)
        img = _add_noise(img, sigma=5.0, seed=52)
        res = self._run(img, "healthy_arm_shadow")
        self.assertFalse(res["accepted"])

    def test_rejects_grayscale_photo(self):
        rng = np.random.default_rng(15)
        g = rng.integers(40, 210, (360, 420), dtype=np.uint8)
        img = cv2.merge([g, g, g])
        res = self._run(img, "grayscale")
        self.assertFalse(res["accepted"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
