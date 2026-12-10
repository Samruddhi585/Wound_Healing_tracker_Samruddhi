"""
SmartHeal Image Processing (IP) Engine
--------------------------------------
Provides:
1. Multi-stage wound vs. non-wound validation & rejection diagnostics.
2. Wound region segmentation (multi-colorspace LAB/HSV/YCrCb + morphological refinement).
3. Pixel-wise clinical tissue classification (Granulation, Slough, Necrotic/Eschar, Epithelial, Periwound Erythema).
4. Morphometric & colorimetric feature extraction + 32-bin RGB histogram.
5. Generation of 4 annotated diagnostic visualization images:
   - Segmented Contour & Bounding Box Overlay
   - Binary Morphological Wound Mask
   - Color-Coded Tissue Classification Map (with legend)
   - Erythema / Vascularity Intensity Heatmap (with colorbar)
"""

from __future__ import annotations

import math
from pathlib import Path
from typing import Any

import cv2
import numpy as np
from PIL import Image, ImageOps


WORKING_MAX_DIM = 640
DEFAULT_PX_PER_MM = 11.5  # Macro clinical camera baseline at 640px working width


def _load_rgb_image(image_path: str | Path) -> np.ndarray:
    """Load an image from disk, apply EXIF orientation, and normalize to uint8 RGB."""
    with Image.open(image_path) as pil_img:
        pil_img = ImageOps.exif_transpose(pil_img)
        if pil_img.mode in ("RGBA", "LA", "P"):
            rgba = pil_img.convert("RGBA")
            bg = Image.new("RGBA", rgba.size, (245, 247, 250, 255))
            composited = Image.alpha_composite(bg, rgba)
            rgb = composited.convert("RGB")
        else:
            rgb = pil_img.convert("RGB")
        return np.array(rgb, dtype=np.uint8)


def _resize_working(rgb: np.ndarray, max_dim: int = WORKING_MAX_DIM) -> tuple[np.ndarray, float]:
    """Resize image preserving aspect ratio so the longest side <= max_dim."""
    h, w = rgb.shape[:2]
    longest = max(h, w)
    if longest <= max_dim:
        return rgb.copy(), 1.0
    scale = max_dim / float(longest)
    new_w = max(1, int(round(w * scale)))
    new_h = max(1, int(round(h * scale)))
    resized = cv2.resize(rgb, (new_w, new_h), interpolation=cv2.INTER_AREA)
    return resized, scale


def _compute_skin_mask(rgb: np.ndarray, hsv: np.ndarray, ycrcb: np.ndarray, lab: np.ndarray) -> np.ndarray:
    """
    Detect diverse human skin tones across YCrCb, HSV, and CIE LAB color spaces.
    Handles light, medium, olive, and dark skin tones while excluding green/blue/grey backgrounds.
    """
    r = rgb[:, :, 0].astype(np.int16)
    g = rgb[:, :, 1].astype(np.int16)
    b = rgb[:, :, 2].astype(np.int16)

    cr = ycrcb[:, :, 1]
    cb = ycrcb[:, :, 2]

    h_ch = hsv[:, :, 0]
    s_ch = hsv[:, :, 1]
    v_ch = hsv[:, :, 2]

    l_ch = lab[:, :, 0]
    a_ch = lab[:, :, 1]
    b_lab = lab[:, :, 2]

    ycrcb_skin = (cr >= 131) & (cr <= 178) & (cb >= 76) & (cb <= 134)
    hsv_skin = (((h_ch <= 26) | (h_ch >= 165)) & (s_ch >= 18) & (s_ch <= 195) & (v_ch >= 38))
    rgb_rule = (r > g) & (r >= b) & ((r - np.minimum(g, b)) >= 8)
    lab_warm = (a_ch >= 125) & (a_ch <= 165) & (b_lab >= 124) & (b_lab <= 170) & (l_ch >= 35) & (l_ch <= 242)

    skin = (ycrcb_skin & (hsv_skin | rgb_rule)) | (lab_warm & hsv_skin & rgb_rule)
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    skin_u8 = cv2.morphologyEx(skin.astype(np.uint8) * 255, cv2.MORPH_OPEN, kernel)
    skin_u8 = cv2.morphologyEx(skin_u8, cv2.MORPH_CLOSE, kernel)
    return skin_u8 > 0


def _segment_wound_candidates(
    rgb: np.ndarray,
    hsv: np.ndarray,
    lab: np.ndarray,
    skin_mask: np.ndarray,
) -> tuple[np.ndarray, np.ndarray, dict[str, float]]:
    """
    Extract candidate wound lesion mask and continuous wound saliency/erythema map.
    Combines CIE a* redness elevation, redness excess, necrotic darkness, and fibrin/slough cues.
    """
    h_img, w_img = rgb.shape[:2]
    r = rgb[:, :, 0].astype(np.float32)
    g = rgb[:, :, 1].astype(np.float32)
    b = rgb[:, :, 2].astype(np.float32)

    l_ch = lab[:, :, 0].astype(np.float32)
    a_ch = lab[:, :, 1].astype(np.float32)
    b_lab = lab[:, :, 2].astype(np.float32)

    h_ch = hsv[:, :, 0]
    s_ch = hsv[:, :, 1].astype(np.float32)
    v_ch = hsv[:, :, 2].astype(np.float32)

    # Estimate healthy skin baseline from skin pixels (fallback to image median)
    if np.count_nonzero(skin_mask) >= 40:
        # Exclude the reddest 30% of skin pixels so baseline reflects healthy periwound skin
        skin_a = a_ch[skin_mask]
        skin_l = l_ch[skin_mask]
        a_cut = np.percentile(skin_a, 60)
        healthy_subset = skin_a <= a_cut
        base_a = float(np.median(skin_a[healthy_subset])) if np.any(healthy_subset) else float(np.median(skin_a))
        base_l = float(np.median(skin_l[healthy_subset])) if np.any(healthy_subset) else float(np.median(skin_l))
    else:
        base_a = float(np.percentile(a_ch, 40))
        base_l = float(np.percentile(l_ch, 55))

    redness_excess = np.clip(r - 0.5 * (g + b), 0.0, 255.0)
    rg_ratio = r / np.maximum(g, 1.0)
    rb_ratio = r / np.maximum(b, 1.0)
    delta_a = np.clip(a_ch - max(base_a, 128.0), 0.0, 120.0)
    delta_l_dark = np.clip(base_l - l_ch, 0.0, 160.0)

    # Biological hue gate: red, pink, maroon, amber-yellow-brown (excludes pure green/blue)
    red_hue = (h_ch <= 20) | (h_ch >= 158)
    warm_hue = (h_ch <= 34) | (h_ch >= 155)
    not_neon = s_ch <= 238

    # Relative & chromatic cues that separate wound bed from healthy surrounding skin
    granulation_cue = (
        ((delta_a >= 10.0) | (a_ch >= 155.0))
        & (rg_ratio >= 1.32)
        & (rb_ratio >= 1.32)
        & (redness_excess >= 20.0)
        & red_hue
        & (v_ch >= 26)
        & not_neon
    )
    deep_erythema_cue = (
        (delta_a >= 7.5)
        & (rg_ratio >= 1.22)
        & (redness_excess >= 16.0)
        & (a_ch >= 142.0)
        & red_hue
        & (v_ch >= 35)
    )
    necrotic_cue = (
        (l_ch <= 86.0)
        & (delta_l_dark >= 24.0)
        & (r >= b + 5.0)
        & (r >= g + 2.0)
        & (a_ch >= 130.0)
        & (v_ch >= 10.0)
    )
    slough_cue = (
        (b_lab >= 144.0)
        & ((b_lab - a_ch) >= 12.0)
        & (a_ch >= 118.0)
        & (a_ch <= 144.0)
        & (l_ch >= 110.0)
        & (l_ch <= 242.0)
        & warm_hue
        & (s_ch >= 38.0)
        & (s_ch <= 200.0)
    )

    # Raw wound mask anchored on granulation/erythema; necrotic & slough kept only when near active erythema/granulation
    red_core = granulation_cue | deep_erythema_cue
    if np.count_nonzero(red_core) > 0:
        dil_k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (29, 29))
        core_proximity = cv2.dilate(red_core.astype(np.uint8) * 255, dil_k) > 0
        raw_mask = red_core | ((slough_cue | necrotic_cue) & core_proximity)
    else:
        raw_mask = np.zeros((h_img, w_img), dtype=bool)

    # Build continuous erythema/wound saliency map for heatmap & scoring
    saliency = (
        delta_a * 2.1
        + redness_excess * 0.9
        + np.where(necrotic_cue, delta_l_dark * 0.9, 0.0)
        + np.where(slough_cue & red_core, 20.0, 0.0)
    )
    saliency = np.clip(saliency, 0.0, 255.0).astype(np.uint8)

    # Morphological cleanup
    k_small = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    k_med = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))
    mask_u8 = raw_mask.astype(np.uint8) * 255
    mask_u8 = cv2.morphologyEx(mask_u8, cv2.MORPH_OPEN, k_small)
    mask_u8 = cv2.morphologyEx(mask_u8, cv2.MORPH_CLOSE, k_med)

    # Keep significant connected components (>= 0.4% of frame and >= 25% of largest component)
    num_labels, labels, stats, _ = cv2.connectedComponentsWithStats(mask_u8, connectivity=8)
    total_px = float(h_img * w_img)
    min_comp_area = max(40.0, total_px * 0.0035)
    refined = np.zeros_like(mask_u8)

    comp_areas = []
    for idx in range(1, num_labels):
        area = float(stats[idx, cv2.CC_STAT_AREA])
        if area >= min_comp_area:
            comp_areas.append((idx, area))

    if comp_areas:
        comp_areas.sort(key=lambda item: item[1], reverse=True)
        largest_area = comp_areas[0][1]
        for idx, area in comp_areas[:4]:
            if area >= largest_area * 0.18:
                refined[labels == idx] = 255

    # Fill internal holes inside wound contours
    contours, _ = cv2.findContours(refined, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    filled = np.zeros_like(refined)
    if contours:
        cv2.drawContours(filled, contours, -1, 255, thickness=cv2.FILLED)

    stats_meta = {
        "base_a": base_a,
        "base_l": base_l,
        "component_count": float(len(comp_areas)),
    }
    return filled > 0, saliency, stats_meta


def validate_wound_image(rgb_work: np.ndarray) -> dict[str, Any]:
    """
    Validate whether the uploaded image is a legitimate clinical wound photograph.
    Returns structured validation checks, confidence (0-100), and detailed rejection reasons.
    """
    h, w = rgb_work.shape[:2]
    total_px = float(h * w)
    rejection_reasons: list[str] = []

    if h < 64 or w < 64:
        return {
            "is_wound": False,
            "confidence": 0.0,
            "rejection_reason": "Image resolution is too small (minimum 64x64 pixels required).",
            "rejection_reasons": ["Image resolution is too small (minimum 64x64 pixels required)."],
            "checks": {
                "image_quality": {"passed": False, "score": 0, "detail": f"Resolution {w}x{h} is below 64x64 minimum."},
                "scene_authenticity": {"passed": False, "score": 0, "detail": "Not evaluated."},
                "dermal_context": {"passed": False, "score": 0, "detail": "Not evaluated."},
                "lesion_localization": {"passed": False, "score": 0, "detail": "Not evaluated."},
                "tissue_texture": {"passed": False, "score": 0, "detail": "Not evaluated."},
            },
            "_intermediates": {},
        }

    blurred = cv2.GaussianBlur(rgb_work, (3, 3), 0)
    bgr_work = cv2.cvtColor(blurred, cv2.COLOR_RGB2BGR)
    hsv = cv2.cvtColor(blurred, cv2.COLOR_RGB2HSV)
    ycrcb = cv2.cvtColor(blurred, cv2.COLOR_RGB2YCrCb)
    lab = cv2.cvtColor(blurred, cv2.COLOR_RGB2LAB)
    gray = cv2.cvtColor(blurred, cv2.COLOR_RGB2GRAY)

    r = blurred[:, :, 0].astype(np.int16)
    g = blurred[:, :, 1].astype(np.int16)
    b = blurred[:, :, 2].astype(np.int16)

    l_ch = lab[:, :, 0].astype(np.float32)
    a_ch = lab[:, :, 1].astype(np.float32)
    b_lab = lab[:, :, 2].astype(np.float32)
    s_ch = hsv[:, :, 1].astype(np.float32)

    # 1. Image Quality Check
    rgb_std = float(np.mean(np.std(blurred.astype(np.float32), axis=(0, 1))))
    mean_l = float(np.mean(l_ch))
    quality_passed = (rgb_std >= 12.0) and (16.0 <= mean_l <= 245.0)
    quality_score = min(100.0, max(0.0, (rgb_std / 42.0) * 70.0 + (30.0 if 25.0 <= mean_l <= 235.0 else 10.0)))
    if not quality_passed:
        if rgb_std < 12.0:
            rejection_reasons.append("Image appears blank, flat, or uniform with insufficient visual detail.")
        else:
            rejection_reasons.append("Image exposure is extreme (too dark or completely washed out).")

    # 2. Scene Authenticity Check (Reject screenshots, documents, landscapes, blue/green scenes, grayscale)
    extreme_bw_frac = float(np.mean((l_ch > 238.0) | (l_ch < 22.0)))
    mean_sat = float(np.mean(s_ch))
    gray_frac = float(np.mean(s_ch < 22.0))
    blue_frac = float(np.mean((b > r + 18) & (b > g + 8)))
    green_frac = float(np.mean((g > r + 14) & (g > b + 10)))
    neon_frac = float(np.mean((s_ch > 235.0) & ~((hsv[:, :, 0] <= 18) | (hsv[:, :, 0] >= 162))))

    # Axis-aligned edge ratio (documents, charts, UI screenshots have sharp horizontal/vertical lines)
    gx = np.abs(cv2.Sobel(gray, cv2.CV_32F, 1, 0, ksize=3))
    gy = np.abs(cv2.Sobel(gray, cv2.CV_32F, 0, 1, ksize=3))
    strong_edges = (gx + gy) > 65.0
    if np.count_nonzero(strong_edges) > 40:
        axis_aligned = (gx[strong_edges] < 8.0) | (gy[strong_edges] < 8.0)
        axis_ratio = float(np.mean(axis_aligned))
    else:
        axis_ratio = 0.0

    is_document_like = (extreme_bw_frac > 0.56 and mean_sat < 35.0) or (extreme_bw_frac > 0.48 and axis_ratio > 0.68)
    is_grayscale_like = gray_frac > 0.84 or mean_sat < 12.5
    is_nature_or_sky = (blue_frac + green_frac) > 0.30 or blue_frac > 0.22 or green_frac > 0.22
    is_synthetic_neon = neon_frac > 0.14

    scene_passed = not (is_document_like or is_grayscale_like or is_nature_or_sky or is_synthetic_neon)
    scene_penalty = (
        (blue_frac + green_frac) * 140.0
        + (45.0 if is_document_like else 0.0)
        + (45.0 if is_grayscale_like else 0.0)
        + (35.0 if is_synthetic_neon else 0.0)
    )
    scene_score = max(0.0, min(100.0, 100.0 - scene_penalty))

    if is_document_like:
        rejection_reasons.append("Image resembles a document, screenshot, or text graphic rather than a wound photograph.")
    elif is_grayscale_like:
        rejection_reasons.append("Image lacks natural color information required for clinical wound tissue screening.")
    elif is_nature_or_sky:
        rejection_reasons.append("Image contains dominant non-clinical background colors (sky, foliage, or blue/green scene).")
    elif is_synthetic_neon:
        rejection_reasons.append("Image contains artificial or synthetic color saturation inconsistent with biological tissue.")

    # 3. Skin & Dermal Context Check
    skin_mask = _compute_skin_mask(blurred, hsv, ycrcb, lab)
    wound_mask, saliency, seg_meta = _segment_wound_candidates(blurred, hsv, lab, skin_mask)

    skin_frac = float(np.mean(skin_mask))
    wound_frac = float(np.mean(wound_mask))
    bio_union_frac = float(np.mean(skin_mask | wound_mask))

    # Periwound ring around candidate wound
    periwound_skin_ratio = 0.0
    if np.count_nonzero(wound_mask) > 0:
        ring_k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (33, 33))
        dilated = cv2.dilate(wound_mask.astype(np.uint8) * 255, ring_k) > 0
        periwound_ring = dilated & (~wound_mask)
        if np.count_nonzero(periwound_ring) > 20:
            # Skin or erythematous border in the periwound ring
            periwound_erythema = (a_ch >= 133.0) & (r > b + 6) & (l_ch >= 35.0)
            periwound_skin_ratio = float(np.mean(skin_mask[periwound_ring] | periwound_erythema[periwound_ring]))

    dermal_passed = (bio_union_frac >= 0.28) and (
        (skin_frac >= 0.12 and periwound_skin_ratio >= 0.30)
        or (wound_frac >= 0.22 and bio_union_frac >= 0.45 and periwound_skin_ratio >= 0.22)
    )
    dermal_score = min(100.0, (bio_union_frac * 65.0) + (periwound_skin_ratio * 55.0))

    if not dermal_passed and not is_document_like and not is_nature_or_sky:
        if bio_union_frac < 0.28 or skin_frac < 0.10:
            rejection_reasons.append("Insufficient human skin or periwound dermal tissue detected in the image.")
        elif periwound_skin_ratio < 0.30:
            rejection_reasons.append("Detected region is not surrounded by human skin/periwound tissue.")

    # 4. Lesion Localization & Pathological Contrast Check (Separates wounds from healthy skin / selfies)
    delta_e = 0.0
    delta_a_diff = 0.0
    wound_mean_a = 128.0
    wound_lap_std = 0.0
    wound_a_std = 0.0
    wound_circularity = 0.0
    lesion_passed = False
    texture_passed = False

    if np.count_nonzero(wound_mask) >= max(45, int(total_px * 0.004)) and wound_frac <= 0.84:
        # Compare wound ROI to periwound / skin baseline
        ring_k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (39, 39))
        dilated = cv2.dilate(wound_mask.astype(np.uint8) * 255, ring_k) > 0
        periwound_ring = dilated & (~wound_mask)
        ref_mask = periwound_ring & skin_mask
        if np.count_nonzero(ref_mask) < 30:
            ref_mask = skin_mask & (~wound_mask)
        if np.count_nonzero(ref_mask) < 30:
            ref_mask = periwound_ring if np.count_nonzero(periwound_ring) >= 30 else (~wound_mask)

        w_l = float(np.mean(l_ch[wound_mask]))
        w_a = float(np.mean(a_ch[wound_mask]))
        w_b = float(np.mean(b_lab[wound_mask]))
        wound_mean_a = w_a

        ref_l = float(np.median(l_ch[ref_mask]))
        ref_a = float(np.median(a_ch[ref_mask]))
        ref_b = float(np.median(b_lab[ref_mask]))

        delta_a_diff = w_a - ref_a
        delta_e = math.sqrt((w_l - ref_l) ** 2 + (w_a - ref_a) ** 2 + (w_b - ref_b) ** 2)

        # Ensure lesion is distinct from healthy skin (not just normal face/palm)
        lesion_passed = (
            (delta_e >= 13.5 and (delta_a_diff >= 6.5 or (ref_l - w_l) >= 20.0))
            or (w_a >= 146.0 and delta_e >= 10.5)
        )

        # 5. Biological Texture & Organic Contour Check (evaluate interior core to ignore sharp artificial edges)
        lap = cv2.Laplacian(gray, cv2.CV_32F, ksize=3)
        mask_u8 = wound_mask.astype(np.uint8) * 255
        core_5 = cv2.erode(mask_u8, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))) > 0
        core_3 = cv2.erode(mask_u8, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))) > 0
        tex_mask = core_5 if np.count_nonzero(core_5) >= 35 else (core_3 if np.count_nonzero(core_3) >= 25 else wound_mask)

        wound_lap_std = float(np.std(lap[tex_mask]))
        wound_a_std = float(np.std(a_ch[tex_mask]))

        contours, _ = cv2.findContours(mask_u8, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        if contours:
            largest_c = max(contours, key=cv2.contourArea)
            c_area = float(cv2.contourArea(largest_c))
            c_perim = float(cv2.arcLength(largest_c, True))
            wound_circularity = (4.0 * math.pi * c_area / (c_perim ** 2)) if c_perim > 0 else 0.0

        # Smooth painted objects / lips / synthetic shapes have low interior texture or chromatic variance
        texture_passed = (wound_lap_std >= 7.2) and (wound_a_std >= 3.5)
    else:
        if wound_frac > 0.84:
            rejection_reasons.append("Color covers almost the entire frame without a localized wound boundary.")
        elif not rejection_reasons:
            rejection_reasons.append("No distinct wound, ulcer, laceration, or lesion region could be localized.")

    if np.count_nonzero(wound_mask) > 0 and not lesion_passed:
        rejection_reasons.append(
            "No pathological wound contrast detected against surrounding skin (image may show healthy skin or non-wound surface)."
        )
    if np.count_nonzero(wound_mask) > 0 and not texture_passed:
        rejection_reasons.append(
            "Candidate region lacks biological wound tissue texture (appears artificially smooth or flat)."
        )

    lesion_score = min(100.0, max(0.0, (delta_e / 32.0) * 55.0 + (max(delta_a_diff, 0.0) / 18.0) * 45.0))
    texture_score = min(100.0, max(0.0, (wound_lap_std / 24.0) * 55.0 + (wound_a_std / 12.0) * 45.0))

    overall_confidence = (
        quality_score * 0.15
        + scene_score * 0.22
        + dermal_score * 0.25
        + lesion_score * 0.23
        + texture_score * 0.15
    )

    is_wound = (
        quality_passed
        and scene_passed
        and dermal_passed
        and lesion_passed
        and texture_passed
        and overall_confidence >= 56.0
    )

    # Deduplicate reasons while preserving order
    unique_reasons = list(dict.fromkeys(rejection_reasons))
    primary_reason = (
        unique_reasons[0]
        if unique_reasons
        else (
            "Image did not meet clinical wound validation confidence threshold."
            if not is_wound
            else None
        )
    )

    checks = {
        "image_quality": {
            "passed": bool(quality_passed),
            "score": round(quality_score, 1),
            "detail": f"Resolution {w}x{h}, tonal variance {rgb_std:.1f}, mean luminance {mean_l:.1f}",
        },
        "scene_authenticity": {
            "passed": bool(scene_passed),
            "score": round(scene_score, 1),
            "detail": f"Non-clinical color ratio {(blue_frac + green_frac) * 100:.1f}%, mean saturation {mean_sat:.1f}",
        },
        "dermal_context": {
            "passed": bool(dermal_passed),
            "score": round(dermal_score, 1),
            "detail": f"Biological coverage {bio_union_frac * 100:.1f}%, periwound skin {periwound_skin_ratio * 100:.1f}%",
        },
        "lesion_localization": {
            "passed": bool(lesion_passed),
            "score": round(lesion_score, 1),
            "detail": f"Wound area {wound_frac * 100:.1f}%, contrast ΔE {delta_e:.1f}, Δa* {delta_a_diff:+.1f}",
        },
        "tissue_texture": {
            "passed": bool(texture_passed),
            "score": round(texture_score, 1),
            "detail": f"Texture variance {wound_lap_std:.1f}, chromatic variance {wound_a_std:.1f}",
        },
    }

    return {
        "is_wound": bool(is_wound),
        "confidence": round(overall_confidence, 1),
        "rejection_reason": primary_reason,
        "rejection_reasons": unique_reasons if not is_wound else [],
        "checks": checks,
        "_intermediates": {
            "rgb": blurred,
            "bgr": bgr_work,
            "hsv": hsv,
            "lab": lab,
            "gray": gray,
            "skin_mask": skin_mask,
            "wound_mask": wound_mask,
            "saliency": saliency,
            "delta_e": delta_e,
            "delta_a": delta_a_diff,
            "wound_lap_std": wound_lap_std,
            "wound_circularity": wound_circularity,
            "base_a": seg_meta["base_a"],
        },
    }


def _classify_tissues(
    lab: np.ndarray,
    wound_mask: np.ndarray,
) -> tuple[dict[str, np.ndarray], dict[str, float]]:
    """
    Segment wound bed into clinical tissue zones:
    - Granulation (red/pink healthy vascular tissue)
    - Slough (yellow/cream fibrinous exudate)
    - Necrotic / Eschar (dark brown/black devitalized tissue)
    - Epithelializing edge (bright pink/pale regenerating edge)
    - Periwound Erythema (surrounding inflamed skin ring)
    """
    l_ch = lab[:, :, 0].astype(np.float32)
    a_ch = lab[:, :, 1].astype(np.float32)
    b_lab = lab[:, :, 2].astype(np.float32)

    necrotic = wound_mask & (l_ch < 76.0)
    slough = wound_mask & (~necrotic) & (b_lab >= 143.0) & ((b_lab - a_ch) >= 10.0) & (l_ch >= 105.0)
    granulation = wound_mask & (~necrotic) & (~slough) & (a_ch >= 140.0)
    epithelial = wound_mask & (~necrotic) & (~slough) & (~granulation)

    # Periwound erythema in a 22px band outside wound_mask
    ring_k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (25, 25))
    dilated = cv2.dilate(wound_mask.astype(np.uint8) * 255, ring_k) > 0
    periwound_band = dilated & (~wound_mask)
    erythema_zone = periwound_band & (a_ch >= 138.0)

    wound_px = max(1, int(np.count_nonzero(wound_mask)))
    band_px = max(1, int(np.count_nonzero(periwound_band)))

    gran_pct = round(float(np.count_nonzero(granulation)) * 100.0 / wound_px, 1)
    slough_pct = round(float(np.count_nonzero(slough)) * 100.0 / wound_px, 1)
    necro_pct = round(float(np.count_nonzero(necrotic)) * 100.0 / wound_px, 1)
    epi_pct = round(max(0.0, 100.0 - gran_pct - slough_pct - necro_pct), 1)
    erythema_pct = round(float(np.count_nonzero(erythema_zone)) * 100.0 / band_px, 1)

    masks = {
        "granulation": granulation,
        "slough": slough,
        "necrotic": necrotic,
        "epithelial": epithelial,
        "erythema": erythema_zone,
    }
    pcts = {
        "granulation_pct": gran_pct,
        "slough_pct": slough_pct,
        "necrotic_pct": necro_pct,
        "epithelial_pct": epi_pct,
        "erythema_pct": erythema_pct,
    }
    return masks, pcts


def _draw_footer_bar(img_bgr: np.ndarray, title: str, legend_items: list[tuple[str, tuple[int, int, int]]]) -> np.ndarray:
    """Append a crisp dark clinical legend bar beneath an image."""
    h, w = img_bgr.shape[:2]
    bar_h = 46
    canvas = np.zeros((h + bar_h, w, 3), dtype=np.uint8)
    canvas[:h] = img_bgr
    canvas[h:] = (24, 34, 48)  # Dark slate BGR

    cv2.putText(canvas, title, (12, h + 19), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (235, 242, 250), 1, cv2.LINE_AA)
    x_cursor = 12
    for label, bgr_color in legend_items:
        cv2.rectangle(canvas, (x_cursor, h + 27), (x_cursor + 11, h + 38), bgr_color, -1)
        cv2.rectangle(canvas, (x_cursor, h + 27), (x_cursor + 11, h + 38), (180, 195, 210), 1)
        cv2.putText(canvas, label, (x_cursor + 16, h + 37), cv2.FONT_HERSHEY_SIMPLEX, 0.36, (200, 214, 230), 1, cv2.LINE_AA)
        x_cursor += 16 + len(label) * 7 + 16
        if x_cursor > w - 70:
            break
    return canvas


def _generate_visualizations(
    inter: dict[str, Any],
    tissue_masks: dict[str, np.ndarray],
    morph: dict[str, Any],
    output_dir: Path,
    stem: str,
) -> dict[str, str]:
    """Generate and save 4 diagnostic IP PNG images into output_dir."""
    output_dir.mkdir(parents=True, exist_ok=True)
    bgr = inter["bgr"].copy()
    wound_mask = inter["wound_mask"]
    saliency = inter["saliency"]
    h, w = bgr.shape[:2]

    contours, _ = cv2.findContours(wound_mask.astype(np.uint8) * 255, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

    # 1. Segmented Contour & Bounding Box Overlay
    overlay_img = bgr.copy()
    tint = overlay_img.copy()
    tint[wound_mask] = (220, 165, 35)  # Subtle cyan/blue tint BGR
    overlay_img = cv2.addWeighted(tint, 0.22, overlay_img, 0.78, 0)
    if contours:
        cv2.drawContours(overlay_img, contours, -1, (235, 215, 30), 2, cv2.LINE_AA)
        x, y, bw, bh = cv2.boundingRect(np.vstack(contours))
        cv2.rectangle(overlay_img, (x, y), (x + bw, y + bh), (95, 220, 120), 2)
        cx, cy = x + bw // 2, y + bh // 2
        cv2.drawMarker(overlay_img, (cx, cy), (95, 220, 120), cv2.MARKER_CROSS, 14, 2)
        dim_text = f"{morph['estimated_length_mm']} x {morph['estimated_width_mm']} mm ({morph['estimated_area_mm2']} mm2)"
        ty = max(22, y - 8)
        (tw, th), _ = cv2.getTextSize(dim_text, cv2.FONT_HERSHEY_SIMPLEX, 0.45, 1)
        cv2.rectangle(overlay_img, (x, ty - th - 6), (x + tw + 10, ty + 4), (20, 30, 44), -1)
        cv2.putText(overlay_img, dim_text, (x + 5, ty - 1), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (140, 245, 175), 1, cv2.LINE_AA)

    overlay_out = _draw_footer_bar(
        overlay_img,
        f"WOUND BOUNDARY & MORPHOMETRY | Area: {morph['area_px']} px2 | Circularity: {morph['circularity']}",
        [("Contour", (235, 215, 30)), ("Bounding Box", (95, 220, 120))],
    )
    overlay_name = f"{stem}_overlay.png"
    cv2.imwrite(str(output_dir / overlay_name), overlay_out)

    # 2. Binary & Morphological Wound Mask
    mask_canvas = np.full((h, w, 3), (18, 25, 36), dtype=np.uint8)
    mask_canvas[wound_mask] = (242, 247, 255)
    if contours:
        cv2.drawContours(mask_canvas, contours, -1, (230, 185, 50), 2, cv2.LINE_AA)
    mask_out = _draw_footer_bar(
        mask_canvas,
        f"SEGMENTATION MASK | Coverage: {morph['coverage_pct']}% | Perimeter: {morph['perimeter_px']} px",
        [("Wound ROI", (242, 247, 255)), ("Periwound/BG", (18, 25, 36))],
    )
    mask_name = f"{stem}_mask.png"
    cv2.imwrite(str(output_dir / mask_name), mask_out)

    # 3. Color-Coded Tissue Classification Map
    tissue_canvas = cv2.cvtColor(cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY), cv2.COLOR_GRAY2BGR)
    tissue_canvas = (tissue_canvas * 0.55).astype(np.uint8)
    tissue_overlay = tissue_canvas.copy()
    tissue_overlay[tissue_masks["erythema"]] = (120, 110, 235)     # Soft coral-red BGR
    tissue_overlay[tissue_masks["granulation"]] = (65, 65, 235)    # Crimson red BGR
    tissue_overlay[tissue_masks["slough"]] = (45, 205, 245)        # Amber yellow BGR
    tissue_overlay[tissue_masks["necrotic"]] = (90, 45, 110)       # Dark purple-charcoal BGR
    tissue_overlay[tissue_masks["epithelial"]] = (195, 150, 245)   # Pinkish-rose BGR
    tissue_blended = cv2.addWeighted(tissue_overlay, 0.72, tissue_canvas, 0.28, 0)
    if contours:
        cv2.drawContours(tissue_blended, contours, -1, (255, 255, 255), 1, cv2.LINE_AA)
    tissue_out = _draw_footer_bar(
        tissue_blended,
        "CLINICAL TISSUE CLASSIFICATION MAP",
        [
            ("Granulation", (65, 65, 235)),
            ("Slough", (45, 205, 245)),
            ("Necrotic", (90, 45, 110)),
            ("Epithelial", (195, 150, 245)),
            ("Erythema", (120, 110, 235)),
        ],
    )
    tissue_name = f"{stem}_tissue.png"
    cv2.imwrite(str(output_dir / tissue_name), tissue_out)

    # 4. Erythema / Vascularity Heatmap
    sal_smooth = cv2.GaussianBlur(saliency, (11, 11), 0)
    sal_norm = cv2.normalize(sal_smooth, None, 0, 255, cv2.NORM_MINMAX)
    heatmap_color = cv2.applyColorMap(sal_norm, cv2.COLORMAP_TURBO if hasattr(cv2, "COLORMAP_TURBO") else cv2.COLORMAP_JET)
    gray_bg = cv2.cvtColor(cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY), cv2.COLOR_GRAY2BGR)
    heatmap_blended = cv2.addWeighted(heatmap_color, 0.58, gray_bg, 0.42, 0)
    if contours:
        cv2.drawContours(heatmap_blended, contours, -1, (255, 255, 255), 1, cv2.LINE_AA)
    heatmap_out = _draw_footer_bar(
        heatmap_blended,
        "INFLAMMATION & ERYTHEMA INTENSITY HEATMAP",
        [("Low", (190, 80, 40)), ("Moderate", (60, 210, 140)), ("High Vascularity", (40, 65, 240))],
    )
    heatmap_name = f"{stem}_heatmap.png"
    cv2.imwrite(str(output_dir / heatmap_name), heatmap_out)

    return {
        "overlay_filename": overlay_name,
        "mask_filename": mask_name,
        "tissue_filename": tissue_name,
        "heatmap_filename": heatmap_name,
    }


def _compute_rgb_histogram(rgb: np.ndarray, wound_mask: np.ndarray, bins: int = 32) -> list[dict[str, Any]]:
    """Compute normalized 32-bin R, G, B intensity distributions within the wound region."""
    pixels = rgb[wound_mask] if np.count_nonzero(wound_mask) >= 20 else rgb.reshape(-1, 3)
    bin_edges = np.linspace(0, 256, bins + 1)
    r_hist, _ = np.histogram(pixels[:, 0], bins=bin_edges)
    g_hist, _ = np.histogram(pixels[:, 1], bins=bin_edges)
    b_hist, _ = np.histogram(pixels[:, 2], bins=bin_edges)

    total = float(max(1, len(pixels)))
    series = []
    for i in range(bins):
        series.append({
            "bin": int(bin_edges[i]),
            "range": f"{int(bin_edges[i])}-{int(bin_edges[i + 1] - 1)}",
            "red": round(r_hist[i] * 100.0 / total, 2),
            "green": round(g_hist[i] * 100.0 / total, 2),
            "blue": round(b_hist[i] * 100.0 / total, 2),
        })
    return series


def analyze_wound_image(
    image_path: str | Path,
    processed_dir: str | Path,
    stem: str,
    length_mm: float | None = None,
    width_mm: float | None = None,
) -> dict[str, Any]:
    """
    Run full SmartHeal IP pipeline on an image file:
    - Validates wound vs non-wound
    - If rejected, returns validation breakdown without generating artifacts
    - If accepted, computes morphometrics, tissue composition, colorimetric stats,
      healing score, RGB histogram, and generates 4 annotated PNG visualizations.
    """
    rgb_orig = _load_rgb_image(image_path)
    rgb_work, scale = _resize_working(rgb_orig, WORKING_MAX_DIM)

    validation = validate_wound_image(rgb_work)
    if not validation["is_wound"]:
        return {
            "accepted": False,
            "validation": {
                "is_wound": False,
                "confidence": validation["confidence"],
                "rejection_reason": validation["rejection_reason"],
                "rejection_reasons": validation["rejection_reasons"],
                "checks": validation["checks"],
            },
        }

    inter = validation["_intermediates"]
    wound_mask = inter["wound_mask"]
    rgb_blur = inter["rgb"]
    lab = inter["lab"]
    gray = inter["gray"]

    # Morphometrics
    contours, _ = cv2.findContours(wound_mask.astype(np.uint8) * 255, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    area_px = int(np.count_nonzero(wound_mask))
    total_px = float(wound_mask.shape[0] * wound_mask.shape[1])
    coverage_pct = round(area_px * 100.0 / total_px, 2)
    perimeter_px = round(float(sum(cv2.arcLength(c, True) for c in contours)), 1)

    if contours:
        x, y, bw, bh = cv2.boundingRect(np.vstack(contours))
    else:
        bw, bh = 0, 0

    longest_px = max(bw, bh)
    shortest_px = min(bw, bh)
    circularity = round(
        min(1.0, (4.0 * math.pi * area_px / (perimeter_px ** 2))) if perimeter_px > 0 else 0.0,
        3,
    )

    calibrated = bool(length_mm and width_mm and length_mm > 0 and width_mm > 0)
    if calibrated:
        est_length_mm = round(float(length_mm), 1)
        est_width_mm = round(float(width_mm), 1)
        bbox_px = max(1, bw * bh)
        fill_ratio = min(1.0, area_px / float(bbox_px))
        est_area_mm2 = round(est_length_mm * est_width_mm * fill_ratio, 1)
    else:
        est_length_mm = round(longest_px / DEFAULT_PX_PER_MM, 1)
        est_width_mm = round(shortest_px / DEFAULT_PX_PER_MM, 1)
        est_area_mm2 = round(area_px / (DEFAULT_PX_PER_MM ** 2), 1)

    # Tissue breakdown
    tissue_masks, tissue_pcts = _classify_tissues(lab, wound_mask)

    # Colorimetric & texture metrics
    wound_rgb = rgb_blur[wound_mask].astype(np.float32)
    wound_lab = lab[wound_mask].astype(np.float32)
    mean_r, mean_g, mean_b = [round(float(v), 1) for v in np.mean(wound_rgb, axis=0)]
    mean_l, mean_a, mean_b_lab = [round(float(v), 1) for v in np.mean(wound_lab, axis=0)]

    redness_excess = max(0.0, mean_r - 0.5 * (mean_g + mean_b))
    redness_index = round(min(100.0, (redness_excess / 95.0) * 60.0 + max(0.0, mean_a - 128.0) * 0.9), 1)

    edges = cv2.Canny(gray, 55, 140)
    edge_density_pct = round(float(np.mean(edges[wound_mask] > 0) * 100.0), 1)

    # Composite Healing Score (0..100) & Clinical Stage
    gran = tissue_pcts["granulation_pct"]
    epi = tissue_pcts["epithelial_pct"]
    slough = tissue_pcts["slough_pct"]
    necro = tissue_pcts["necrotic_pct"]
    erythema = tissue_pcts["erythema_pct"]

    raw_score = (
        52.0
        + gran * 0.34
        + epi * 0.42
        - slough * 0.32
        - necro * 0.62
        - max(0.0, erythema - 35.0) * 0.22
    )
    healing_score = round(min(96.0, max(12.0, raw_score)), 1)

    if necro >= 20.0:
        wound_stage = "Necrotic / Eschar Present"
        risk_level = "Elevated"
    elif slough >= 30.0:
        wound_stage = "Exudative / Slough Dominant"
        risk_level = "Elevated" if erythema >= 45.0 else "Moderate"
    elif epi >= 38.0 and gran >= 25.0:
        wound_stage = "Epithelializing / Maturing"
        risk_level = "Low"
    elif gran >= 42.0:
        wound_stage = "Proliferative / Granulating"
        risk_level = "Moderate" if erythema >= 50.0 else "Low"
    else:
        wound_stage = "Active Inflammatory / Mixed Bed"
        risk_level = "Moderate"

    observations = [
        f"Segmented wound area covers {coverage_pct}% of frame ({area_px} px²; est. {est_length_mm} × {est_width_mm} mm).",
        f"Tissue composition: {gran}% granulation, {slough}% slough/fibrin, {necro}% necrotic/eschar, {epi}% epithelial edge.",
        f"Periwound erythema occupies {erythema}% of the surrounding border (Redness Index: {redness_index}/100, ΔE: {round(inter['delta_e'], 1)}).",
    ]
    if necro >= 15.0:
        observations.append("Elevated dark/necrotic tissue fraction detected; clinical debridement assessment is advised.")
    elif slough >= 25.0:
        observations.append("Notable fibrinous slough detected; monitor exudate management and dressing selection.")
    elif gran >= 45.0:
        observations.append("Healthy vascular granulation dominance indicates active tissue proliferation.")

    morph = {
        "area_px": area_px,
        "perimeter_px": perimeter_px,
        "width_px": bw,
        "height_px": bh,
        "coverage_pct": coverage_pct,
        "circularity": circularity,
        "estimated_length_mm": est_length_mm,
        "estimated_width_mm": est_width_mm,
        "estimated_area_mm2": est_area_mm2,
        "calibrated": calibrated,
    }

    generated_files = _generate_visualizations(
        inter=inter,
        tissue_masks=tissue_masks,
        morph=morph,
        output_dir=Path(processed_dir),
        stem=stem,
    )

    histogram = _compute_rgb_histogram(rgb_blur, wound_mask, bins=32)

    return {
        "accepted": True,
        "validation": {
            "is_wound": True,
            "confidence": validation["confidence"],
            "rejection_reason": None,
            "rejection_reasons": [],
            "checks": validation["checks"],
        },
        "morphometrics": morph,
        "tissue": tissue_pcts,
        "colorimetry": {
            "mean_r": mean_r,
            "mean_g": mean_g,
            "mean_b": mean_b,
            "mean_l": mean_l,
            "mean_a": mean_a,
            "mean_b_lab": mean_b_lab,
            "redness_index": redness_index,
            "contrast_delta_e": round(inter["delta_e"], 1),
            "texture_variance": round(inter["wound_lap_std"], 1),
            "edge_density_pct": edge_density_pct,
        },
        "clinical": {
            "healing_score": healing_score,
            "wound_stage": wound_stage,
            "risk_level": risk_level,
            "observations": observations,
        },
        "histogram": histogram,
        "generated_images": generated_files,
        "image_dimensions": {
            "original_width": int(rgb_orig.shape[1]),
            "original_height": int(rgb_orig.shape[0]),
            "working_width": int(rgb_work.shape[1]),
            "working_height": int(rgb_work.shape[0]),
            "scale": round(scale, 4),
        },
    }
