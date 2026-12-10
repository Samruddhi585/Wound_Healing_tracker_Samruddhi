import io
import sys
import tempfile
import unittest
from pathlib import Path

import cv2

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app import create_app
from models.entities import db
from tests.test_wound_ip import _add_noise, _make_synthetic_wound
import numpy as np


def _encode_png(bgr_img: np.ndarray) -> io.BytesIO:
    ok, buf = cv2.imencode(".png", bgr_img)
    assert ok
    return io.BytesIO(buf.tobytes())


class SmartHealAPIIntegrationTests(unittest.TestCase):
    def setUp(self):
        self.tmpdir = tempfile.TemporaryDirectory()
        self.tmp = Path(self.tmpdir.name)
        import config
        config.Config.SQLALCHEMY_DATABASE_URI = f"sqlite:///{self.tmp / 'test.db'}"
        config.Config.UPLOAD_FOLDER = str(self.tmp / "uploads")
        config.Config.PROCESSED_FOLDER = str(self.tmp / "uploads" / "processed")
        self.app = create_app()
        self.app.config["TESTING"] = True
        self.client = self.app.test_client()

    def tearDown(self):
        with self.app.app_context():
            db.session.remove()
            db.engine.dispose()
        self.tmpdir.cleanup()

    def test_doctor_and_patient_wound_screening_and_ip_generation(self):
        # 1. Register doctor
        r = self.client.post("/api/auth/register", json={
            "name": "Dr. Test",
            "email": "drtest@example.com",
            "password": "Password123!",
            "role": "doctor",
        })
        self.assertEqual(r.status_code, 201)

        # 2. Reject non-wound landscape on /api/analyze-wound
        landscape = np.zeros((320, 400, 3), dtype=np.uint8)
        landscape[:160, :] = (225, 160, 85)
        landscape[160:, :] = (55, 155, 60)
        landscape = _add_noise(landscape, 5.0, 3)

        r = self.client.post(
            "/api/analyze-wound",
            data={"image": (_encode_png(landscape), "park.png")},
            content_type="multipart/form-data",
        )
        self.assertEqual(r.status_code, 422)
        body = r.get_json()
        self.assertTrue(body["rejected"])
        self.assertFalse(body["validation"]["is_wound"])

        # 3. Reject non-wound on /api/uploads and confirm DB + disk stay clean
        patients = self.client.get("/api/patients").get_json()
        pid = patients[0]["id"]
        r = self.client.post(
            "/api/uploads",
            data={"patient_id": str(pid), "image": (_encode_png(landscape), "park.png")},
            content_type="multipart/form-data",
        )
        self.assertEqual(r.status_code, 422)
        self.assertEqual(len(self.client.get("/api/uploads").get_json()), 0)

        # 4. Accept valid wound image on /api/uploads and verify 4 processed PNGs
        wound_img = _make_synthetic_wound(skin_bgr=(168, 192, 232), seed=1)
        r = self.client.post(
            "/api/uploads",
            data={
                "patient_id": str(pid),
                "length_mm": "28.5",
                "width_mm": "19.0",
                "notes": "Baseline ulcer scan",
                "image": (_encode_png(wound_img), "ulcer.png"),
            },
            content_type="multipart/form-data",
        )
        self.assertEqual(r.status_code, 201, r.get_json())
        upload_data = r.get_json()
        analysis = upload_data["analysis"]
        self.assertIsNotNone(analysis)
        self.assertTrue(analysis["is_wound"])
        self.assertGreaterEqual(analysis["confidence"], 60.0)
        self.assertTrue(analysis["morphometrics"]["calibrated"])
        self.assertEqual(len(analysis["histogram"]), 32)

        for key in ("overlay_url", "mask_url", "tissue_url", "heatmap_url"):
            img_resp = self.client.get(analysis["generated_images"][key])
            self.assertEqual(img_resp.status_code, 200)
            self.assertTrue(img_resp.data.startswith(b"\x89PNG"))
            img_resp.close()

        # 5. Delete cleans up original and processed images
        r = self.client.delete(f"/api/uploads/{upload_data['id']}")
        self.assertEqual(r.status_code, 200)
        processed_files = list((self.tmp / "uploads" / "processed").glob("*.png"))
        self.assertEqual(len(processed_files), 0)

        # 6. Register patient, create profile, verify strict screening on /api/patient/images
        self.client.post("/api/auth/logout")
        r = self.client.post("/api/auth/register", json={
            "name": "Patient One",
            "email": "p1@example.com",
            "password": "Password123!",
            "role": "patient",
        })
        self.assertEqual(r.status_code, 201)
        r = self.client.post("/api/patient/profile", json={"confirm_no_existing_record": True})
        self.assertEqual(r.status_code, 201)

        # Reject non-wound
        r = self.client.post(
            "/api/patient/images",
            data={"confirm_wound_photo": "true", "image": (_encode_png(landscape), "park.png")},
            content_type="multipart/form-data",
        )
        self.assertEqual(r.status_code, 422)

        # Accept real wound
        r = self.client.post(
            "/api/patient/images",
            data={
                "confirm_wound_photo": "true",
                "pain_level": "2",
                "symptoms": "Redness, Pain or tenderness",
                "image": (_encode_png(wound_img), "my_wound.png"),
            },
            content_type="multipart/form-data",
        )
        self.assertEqual(r.status_code, 201, r.get_json())
        p_photo = r.get_json()
        self.assertIsNotNone(p_photo["analysis"])
        img_resp = self.client.get(p_photo["analysis"]["generated_images"]["tissue_url"])
        self.assertEqual(img_resp.status_code, 200)
        img_resp.close()


if __name__ == "__main__":
    unittest.main(verbosity=2)
