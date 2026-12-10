import json
import math
from pathlib import Path
from uuid import uuid4
from flask import Blueprint, current_app, g, jsonify, request, send_from_directory, session
from sqlalchemy.exc import IntegrityError
from werkzeug.utils import secure_filename
from models.entities import db, User, Patient, Doctor, WoundCase, WoundMeasurement, WoundImage, WoundAnalysis, PatientReview, Product, Notification, Appointment
from services.wound_ip import analyze_wound_image

api = Blueprint("api", __name__, url_prefix="/api")
ALLOWED = {"png", "jpg", "jpeg", "webp"}
PATIENT_IMAGE_UPLOAD_MODE = "automated_ip_screening"
ALLOWED_REPORTED_SYMPTOMS = {
    "Itching",
    "Pain or tenderness",
    "Redness",
    "Swelling",
    "Blisters or bumps",
    "Dryness or scaling",
    "Discharge or oozing",
    "Fever",
}

def image_content_matches_extension(image, extension):
    header = image.stream.read(12)
    image.stream.seek(0)
    signatures = {
        "png": header.startswith(b"\x89PNG\r\n\x1a\n"),
        "jpg": header.startswith(b"\xff\xd8\xff"),
        "jpeg": header.startswith(b"\xff\xd8\xff"),
        "webp": header[:4] == b"RIFF" and header[8:12] == b"WEBP",
    }
    return signatures.get(extension, False)

@api.before_request
def require_authentication():
    public_endpoints = {"api.health", "api.register", "api.login", "api.get_session", "api.logout"}
    shared_authenticated_endpoints = {"api.analyze_wound", "api.get_processed_image", "api.get_doctors"}
    patient_endpoints = {
        "api.get_patient_record",
        "api.create_patient_profile",
        "api.upload_patient_image",
        "api.get_patient_image",
        "api.delete_patient_image",
        "api.submit_patient_review",
        "api.book_patient_appointment",
    }
    if request.endpoint in public_endpoints:
        return None
    user_id = session.get("user_id")
    user = db.session.get(User, user_id) if user_id else None
    if not user:
        session.clear()
        return jsonify({"error": "Authentication required"}), 401
    g.current_user = user
    if request.endpoint in shared_authenticated_endpoints:
        return None
    if request.endpoint in patient_endpoints:
        if user.role != "patient":
            return jsonify({"error": "Patient access required"}), 403
    elif user.role != "doctor":
        return jsonify({"error": "Doctor access required"}), 403
    return None


def _build_analysis_record(wound_image_id: int, analysis_res: dict) -> WoundAnalysis:
    morph = analysis_res["morphometrics"]
    tissue = analysis_res["tissue"]
    color = analysis_res["colorimetry"]
    clinical = analysis_res["clinical"]
    files = analysis_res["generated_images"]
    extra_payload = {
        "validation": analysis_res["validation"],
        "colorimetry": color,
        "observations": clinical["observations"],
        "histogram": analysis_res["histogram"],
        "image_dimensions": analysis_res["image_dimensions"],
    }
    return WoundAnalysis(
        wound_image_id=wound_image_id,
        is_wound=True,
        confidence=analysis_res["validation"]["confidence"],
        area_px=morph["area_px"],
        perimeter_px=morph["perimeter_px"],
        coverage_pct=morph["coverage_pct"],
        circularity=morph["circularity"],
        estimated_length_mm=morph["estimated_length_mm"],
        estimated_width_mm=morph["estimated_width_mm"],
        estimated_area_mm2=morph["estimated_area_mm2"],
        calibrated=morph["calibrated"],
        granulation_pct=tissue["granulation_pct"],
        slough_pct=tissue["slough_pct"],
        necrotic_pct=tissue["necrotic_pct"],
        epithelial_pct=tissue["epithelial_pct"],
        erythema_pct=tissue["erythema_pct"],
        redness_index=color["redness_index"],
        contrast_delta_e=color["contrast_delta_e"],
        texture_variance=color["texture_variance"],
        healing_score=clinical["healing_score"],
        wound_stage=clinical["wound_stage"],
        risk_level=clinical["risk_level"],
        overlay_filename=files["overlay_filename"],
        mask_filename=files["mask_filename"],
        tissue_filename=files["tissue_filename"],
        heatmap_filename=files["heatmap_filename"],
        metrics_json=json.dumps(extra_payload),
    )


def _format_standalone_analysis(analysis_res: dict) -> dict:
    files = analysis_res["generated_images"]
    return {
        "is_wound": True,
        "confidence": analysis_res["validation"]["confidence"],
        "validation": analysis_res["validation"],
        "morphometrics": analysis_res["morphometrics"],
        "tissue": analysis_res["tissue"],
        "colorimetry": analysis_res["colorimetry"],
        "clinical": analysis_res["clinical"],
        "histogram": analysis_res["histogram"],
        "image_dimensions": analysis_res["image_dimensions"],
        "generated_images": {
            "overlay_url": f"/api/processed/{files['overlay_filename']}",
            "mask_url": f"/api/processed/{files['mask_filename']}",
            "tissue_url": f"/api/processed/{files['tissue_filename']}",
            "heatmap_url": f"/api/processed/{files['heatmap_filename']}",
        },
    }

@api.get("/health")
def health():
    return jsonify({"status": "ok", "service": "SmartHeal API"})

@api.post("/auth/register")
def register():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "A JSON object is required"}), 400
    name = data.get("name", "")
    email = data.get("email", "")
    name = name.strip() if isinstance(name, str) else ""
    email = email.strip().lower() if isinstance(email, str) else ""
    password = data.get("password", "")
    role = data.get("role")
    email_parts = email.rsplit("@", 1)
    if not name or len(name) > 120:
        return jsonify({"error": "Enter a name between 1 and 120 characters"}), 400
    if (len(email_parts) != 2 or email.count("@") != 1 or not email_parts[0]
            or "." not in email_parts[1] or any(char.isspace() for char in email) or len(email) > 254):
        return jsonify({"error": "Enter a valid email address"}), 400
    if not isinstance(password, str) or len(password) < 8:
        return jsonify({"error": "Password must be at least 8 characters"}), 400
    if not isinstance(role, str) or role not in {"doctor", "patient"}:
        return jsonify({"error": "Choose a doctor or patient account"}), 400
    if User.query.filter_by(email=email).first():
        return jsonify({"error": "An account with this email already exists"}), 409

    user = User(name=name, email=email, role=role)
    user.set_password(password)
    db.session.add(user)
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return jsonify({"error": "An account with this email already exists"}), 409
    session.clear()
    session["user_id"] = user.id
    return jsonify({"user": user.to_dict()}), 201

@api.post("/auth/login")
def login():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "A JSON object is required"}), 400
    email = data.get("email", "")
    email = email.strip().lower() if isinstance(email, str) else ""
    password = data.get("password", "")
    role = data.get("role")
    if not isinstance(role, str) or role not in {"doctor", "patient"}:
        return jsonify({"error": "Choose a doctor or patient account"}), 400
    user = User.query.filter_by(email=email, role=role).first() if email else None
    if not user or not isinstance(password, str) or not user.check_password(password):
        return jsonify({"error": "Email or password is incorrect"}), 401
    session.clear()
    session["user_id"] = user.id
    return jsonify({"user": user.to_dict()})

@api.get("/auth/session")
def get_session():
    user_id = session.get("user_id")
    user = db.session.get(User, user_id) if user_id else None
    if not user:
        session.clear()
        return jsonify({"error": "Authentication required"}), 401
    return jsonify({"user": user.to_dict()})

@api.post("/auth/logout")
def logout():
    session.clear()
    return jsonify({"message": "Signed out"})

@api.get("/patients")
def get_patients():
    return jsonify([p.to_dict() for p in Patient.query.order_by(Patient.created_at.desc()).all()])

@api.get("/patient/record")
def get_patient_record():
    reviews = PatientReview.query.filter_by(user_id=g.current_user.id).order_by(
        PatientReview.created_at.desc()
    ).all()
    patient = Patient.query.filter_by(user_id=g.current_user.id).first()
    doctors = [doctor.to_dict() for doctor in Doctor.query.all()]
    if not patient:
        return jsonify({
            "patient": None,
            "reviews": [review.to_dict() for review in reviews],
            "doctors": doctors,
            "photo_upload_enabled": True,
            "photo_upload_mode": PATIENT_IMAGE_UPLOAD_MODE,
        })

    cases = WoundCase.query.filter_by(patient_id=patient.id).order_by(
        WoundCase.created_at.desc()
    ).all()
    photos = WoundImage.query.filter_by(patient_id=patient.id).order_by(
        WoundImage.created_at.asc()
    ).all()
    measurement_rows = db.session.query(
        WoundMeasurement, WoundCase.wound_type
    ).join(
        WoundCase, WoundMeasurement.wound_case_id == WoundCase.id
    ).filter(
        WoundCase.patient_id == patient.id
    ).order_by(
        WoundMeasurement.created_at.asc()
    ).all()
    recorded_measurements = [
        {
            "id": measurement.id,
            "wound_case_id": measurement.wound_case_id,
            "wound_type": wound_type,
            "length_mm": measurement.length_mm,
            "width_mm": measurement.width_mm,
            "created_at": measurement.created_at.isoformat(),
        }
        for measurement, wound_type in measurement_rows
        if math.isfinite(measurement.length_mm)
        and math.isfinite(measurement.width_mm)
        and measurement.length_mm > 0
        and measurement.width_mm > 0
    ]
    return jsonify({
        "patient": {
            **patient.to_dict(),
            "cases": [
                {
                    "id": case.id,
                    "wound_type": case.wound_type,
                    "status": case.status,
                    "created_at": case.created_at.isoformat(),
                }
                for case in cases
            ],
            "measurements": recorded_measurements,
            "photos": [
                {
                    "id": image.id,
                    "created_at": image.created_at.isoformat(),
                    "review_status": image.review_status,
                    "symptoms": image.symptoms,
                    "pain_level": image.pain_level,
                    "notes": image.notes,
                    "analysis": image.analysis.to_dict() if image.analysis else None,
                }
                for image in photos
            ],
        },
        "reviews": [review.to_dict() for review in reviews],
        "doctors": doctors,
        "photo_upload_enabled": True,
        "photo_upload_mode": PATIENT_IMAGE_UPLOAD_MODE,
    })

@api.post("/patient/profile")
def create_patient_profile():
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or data.get("confirm_no_existing_record") is not True:
        return jsonify({"error": "Confirm that your care team has not already created a patient record"}), 400
    if Patient.query.filter_by(user_id=g.current_user.id).first():
        return jsonify({"error": "A patient record is already linked to this account"}), 409

    patient = Patient(
        user_id=g.current_user.id,
        name=g.current_user.name,
        condition=None,
        status="Not reviewed",
    )
    db.session.add(patient)
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return jsonify({"error": "A patient record is already linked to this account"}), 409
    return jsonify(patient.to_dict()), 201

@api.post("/patient/reviews")
def submit_patient_review():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "A JSON object is required"}), 400
    rating = data.get("rating")
    message = data.get("message", "")
    message = message.strip() if isinstance(message, str) else ""
    if type(rating) is not int or rating < 1 or rating > 5:
        return jsonify({"error": "Choose a rating from 1 to 5 stars"}), 400
    if not message or len(message) > 1000:
        return jsonify({"error": "Enter a review between 1 and 1000 characters"}), 400

    review = PatientReview(user_id=g.current_user.id, rating=rating, message=message)
    db.session.add(review)
    db.session.commit()
    return jsonify(review.to_dict()), 201

@api.post("/patient/images")
def upload_patient_image():
    patient = Patient.query.filter_by(user_id=g.current_user.id).first()
    if not patient:
        return jsonify({"error": "Ask your care team to link your patient record before uploading photos"}), 409

    image = request.files.get("image")
    if not image or not image.filename:
        return jsonify({"error": "Choose a wound photo to upload"}), 400
    if request.form.get("confirm_wound_photo") != "true":
        return jsonify({"error": "Confirm that the selected photo shows a wound"}), 400
    extension = image.filename.rsplit(".", 1)[-1].lower() if "." in image.filename else ""
    if extension not in ALLOWED:
        return jsonify({"error": "Only PNG, JPG, JPEG and WEBP images are allowed"}), 400
    if not image_content_matches_extension(image, extension):
        return jsonify({"error": "The selected file is not a valid image matching its file type"}), 400

    safe_filename = secure_filename(image.filename)
    if not safe_filename:
        return jsonify({"error": "Choose a file with a valid name"}), 400
    selected_symptoms = [
        symptom.strip()
        for symptom in request.form.get("symptoms", "").split(",")
        if symptom.strip()
    ]
    if any(symptom not in ALLOWED_REPORTED_SYMPTOMS for symptom in selected_symptoms):
        return jsonify({"error": "One or more selected symptoms are invalid"}), 400
    pain_level_value = request.form.get("pain_level", "").strip()
    if pain_level_value and pain_level_value not in {"0", "1", "2", "3", "4", "5"}:
        return jsonify({"error": "Pain rating must be a whole number from 0 to 5"}), 400
    pain_level = int(pain_level_value) if pain_level_value else None
    filename = f"{uuid4().hex}_{safe_filename}"
    upload_folder = Path(current_app.config["UPLOAD_FOLDER"])
    processed_folder = Path(current_app.config["PROCESSED_FOLDER"])
    upload_folder.mkdir(parents=True, exist_ok=True)
    processed_folder.mkdir(parents=True, exist_ok=True)
    saved_path = upload_folder / filename
    image.save(saved_path)

    stem = Path(filename).stem
    try:
        analysis_res = analyze_wound_image(saved_path, processed_folder, stem=stem)
    except Exception:
        saved_path.unlink(missing_ok=True)
        current_app.logger.exception("Wound IP analysis failed during patient upload")
        return jsonify({"error": "Could not process this image file. Please upload a valid wound photo."}), 400

    if not analysis_res["accepted"]:
        saved_path.unlink(missing_ok=True)
        return jsonify({
            "error": analysis_res["validation"]["rejection_reason"] or "Uploaded image was rejected because it does not appear to show a wound.",
            "rejected": True,
            "validation": analysis_res["validation"],
        }), 422

    record = WoundImage(
        patient_id=patient.id,
        filename=filename,
        notes=request.form.get("notes", "").strip()[:500],
        symptoms=", ".join(dict.fromkeys(selected_symptoms))[:500] or None,
        pain_level=pain_level,
        review_status="Pending care-team review",
    )
    db.session.add(record)
    db.session.flush()
    analysis_record = _build_analysis_record(record.id, analysis_res)
    db.session.add(analysis_record)
    db.session.add(Notification(
        title=f"Patient Wound Photo Analyzed ({patient.name})",
        body=f"Stage: {analysis_record.wound_stage} · Healing Score: {analysis_record.healing_score}/100 · Confidence: {analysis_record.confidence}%",
    ))
    db.session.commit()
    return jsonify({
        "id": record.id,
        "created_at": record.created_at.isoformat(),
        "review_status": record.review_status,
        "pain_level": record.pain_level,
        "symptoms": record.symptoms,
        "notes": record.notes,
        "analysis": analysis_record.to_dict(),
    }), 201

@api.get("/patient/images/<int:image_id>")
def get_patient_image(image_id):
    patient = Patient.query.filter_by(user_id=g.current_user.id).first()
    if not patient:
        return jsonify({"error": "Patient record not found"}), 404
    image = WoundImage.query.filter_by(id=image_id, patient_id=patient.id).first()
    if not image:
        return jsonify({"error": "Image not found"}), 404
    return send_from_directory(current_app.config["UPLOAD_FOLDER"], image.filename)

def remove_wound_image(image, file_cleanup_error):
    upload_folder = Path(current_app.config["UPLOAD_FOLDER"]).resolve()
    processed_folder = Path(current_app.config["PROCESSED_FOLDER"]).resolve()
    image_path = (upload_folder / image.filename).resolve()
    if image_path.parent != upload_folder:
        current_app.logger.error("Refusing to delete image outside the upload folder")
        return jsonify({"error": "The stored image path is invalid"}), 500

    processed_paths = []
    if image.analysis:
        for fname in (
            image.analysis.overlay_filename,
            image.analysis.mask_filename,
            image.analysis.tissue_filename,
            image.analysis.heatmap_filename,
        ):
            if fname:
                p = (processed_folder / fname).resolve()
                if p.parent == processed_folder:
                    processed_paths.append(p)

    db.session.delete(image)
    db.session.commit()
    try:
        image_path.unlink(missing_ok=True)
        for p in processed_paths:
            p.unlink(missing_ok=True)
    except OSError:
        current_app.logger.exception("Image record deleted but file cleanup failed")
        return jsonify({"error": file_cleanup_error}), 500
    return jsonify({"deleted": True})

@api.delete("/patient/images/<int:image_id>")
def delete_patient_image(image_id):
    patient = Patient.query.filter_by(user_id=g.current_user.id).first()
    if not patient:
        return jsonify({"error": "Patient record not found"}), 404
    image = WoundImage.query.filter_by(id=image_id, patient_id=patient.id).first()
    if not image:
        return jsonify({"error": "Image not found"}), 404
    return remove_wound_image(
        image,
        "Photo removed from your record, but its stored file could not be deleted",
    )

@api.post("/patients/<int:patient_id>/link")
def link_patient_account(patient_id):
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "A JSON object is required"}), 400
    email = data.get("email", "")
    email = email.strip().lower() if isinstance(email, str) else ""
    email_parts = email.rsplit("@", 1)
    if (len(email_parts) != 2 or email.count("@") != 1 or not email_parts[0]
            or "." not in email_parts[1] or any(char.isspace() for char in email) or len(email) > 254):
        return jsonify({"error": "Enter a valid patient account email"}), 400
    patient = db.session.get(Patient, patient_id)
    if not patient:
        return jsonify({"error": "Patient record not found"}), 404
    if patient.user_id is not None:
        return jsonify({"error": "This patient record is already linked to an account"}), 409
    user = User.query.filter_by(email=email, role="patient").first()
    if not user:
        return jsonify({"error": "No patient account was found for this email"}), 404
    if Patient.query.filter_by(user_id=user.id).first():
        return jsonify({"error": "This patient account is already linked to another record"}), 409

    patient.user_id = user.id
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return jsonify({"error": "This patient account is already linked to a record"}), 409
    return jsonify(patient.to_dict())

@api.post("/patients")
def create_patient():
    data = request.get_json(silent=True) or {}
    if not data.get("name"):
        return jsonify({"error": "Patient name is required"}), 400
    patient = Patient(name=data["name"].strip(), age=data.get("age"), condition=data.get("condition"),
                      status=data.get("status", "Monitoring"))
    db.session.add(patient); db.session.commit()
    return jsonify(patient.to_dict()), 201

@api.get("/doctors")
def get_doctors():
    return jsonify([d.to_dict() for d in Doctor.query.all()])

@api.post("/doctors")
def create_doctor():
    data = request.get_json(silent=True) or {}
    if not data.get("name"):
        return jsonify({"error": "Doctor name is required"}), 400
    doctor = Doctor(name=data["name"], specialty=data.get("specialty"), email=data.get("email"))
    db.session.add(doctor); db.session.commit()
    return jsonify(doctor.to_dict()), 201

@api.get("/cases")
def get_cases():
    return jsonify([c.to_dict() for c in WoundCase.query.order_by(WoundCase.created_at.desc()).all()])

@api.post("/cases")
def create_case():
    data = request.get_json(silent=True) or {}
    if not data.get("patient_id") or not data.get("wound_type"):
        return jsonify({"error": "patient_id and wound_type are required"}), 400
    if not db.session.get(Patient, data["patient_id"]):
        return jsonify({"error": "Patient not found"}), 404
    case = WoundCase(patient_id=data["patient_id"], wound_type=data["wound_type"], notes=data.get("notes"))
    db.session.add(case); db.session.commit()
    return jsonify(case.to_dict()), 201

@api.get("/measurements")
def get_measurements():
    records = db.session.query(
        WoundMeasurement, WoundCase.patient_id, WoundCase.wound_type
    ).join(WoundCase, WoundMeasurement.wound_case_id == WoundCase.id).order_by(
        WoundMeasurement.created_at.desc()
    ).all()
    return jsonify([
        {
            **measurement.to_dict(),
            "patient_id": patient_id,
            "wound_type": wound_type,
        }
        for measurement, patient_id, wound_type in records
    ])

@api.post("/measurements")
def create_measurement():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "A JSON object is required"}), 400

    case_id = data.get("wound_case_id")
    if type(case_id) is not int or case_id < 1:
        return jsonify({"error": "Choose a valid wound case"}), 400
    wound_case = db.session.get(WoundCase, case_id)
    if not wound_case:
        return jsonify({"error": "Wound case not found"}), 404

    length_mm = data.get("length_mm")
    width_mm = data.get("width_mm")
    def valid_dimension(value):
        return (
            not isinstance(value, bool)
            and isinstance(value, (int, float))
            and math.isfinite(value)
            and value > 0
        )

    if not valid_dimension(length_mm) or not valid_dimension(width_mm):
        return jsonify({"error": "Length and width must be finite values greater than zero"}), 400

    notes = data.get("notes", "")
    if not isinstance(notes, str) or len(notes.strip()) > 500:
        return jsonify({"error": "Measurement notes must be 500 characters or fewer"}), 400

    measurement = WoundMeasurement(
        wound_case_id=wound_case.id,
        length_mm=length_mm,
        width_mm=width_mm,
        notes=notes.strip() or None,
    )
    db.session.add(measurement)
    db.session.commit()
    return jsonify({
        **measurement.to_dict(),
        "patient_id": wound_case.patient_id,
        "wound_type": wound_case.wound_type,
    }), 201

@api.get("/products")
def get_products():
    return jsonify([p.to_dict() for p in Product.query.order_by(Product.name).all()])

@api.post("/products")
def create_product():
    data = request.get_json(silent=True) or {}
    if not data.get("name"):
        return jsonify({"error": "Product name is required"}), 400
    product = Product(name=data["name"], category=data.get("category"), price=float(data.get("price", 0)), stock=int(data.get("stock", 0)))
    db.session.add(product); db.session.commit()
    return jsonify(product.to_dict()), 201

def _parse_optional_dimensions():
    length_value = request.form.get("length_mm")
    width_value = request.form.get("width_mm")
    try:
        length_mm = float(length_value) if length_value else None
        width_mm = float(width_value) if width_value else None
    except ValueError:
        return None, None, "Measurements must be valid numbers"
    if (length_mm is None) != (width_mm is None):
        return None, None, "Enter both length and width measurements"
    if length_mm is not None and (
        not math.isfinite(length_mm)
        or not math.isfinite(width_mm)
        or length_mm <= 0
        or width_mm <= 0
    ):
        return None, None, "Measurements must be finite values greater than zero"
    return length_mm, width_mm, None


@api.post("/analyze-wound")
def analyze_wound():
    """Standalone wound screening & IP analysis preview (doctor or patient)."""
    file = request.files.get("image")
    if not file or not file.filename:
        return jsonify({"error": "Choose an image to analyze"}), 400
    length_mm, width_mm, dim_error = _parse_optional_dimensions()
    if dim_error:
        return jsonify({"error": dim_error}), 400
    ext = file.filename.rsplit(".", 1)[-1].lower() if "." in file.filename else ""
    if ext not in ALLOWED:
        return jsonify({"error": "Only PNG, JPG, JPEG and WEBP images are allowed"}), 400
    if not image_content_matches_extension(file, ext):
        return jsonify({"error": "The image content does not match its file extension"}), 400
    safe_filename = secure_filename(file.filename)
    if not safe_filename:
        return jsonify({"error": "Choose a valid image filename"}), 400

    upload_folder = Path(current_app.config["UPLOAD_FOLDER"])
    processed_folder = Path(current_app.config["PROCESSED_FOLDER"])
    upload_folder.mkdir(parents=True, exist_ok=True)
    processed_folder.mkdir(parents=True, exist_ok=True)
    tmp_path = upload_folder / f"tmp_{uuid4().hex}_{safe_filename}"
    file.save(tmp_path)
    try:
        analysis_res = analyze_wound_image(
            tmp_path,
            processed_folder,
            stem=f"preview_{uuid4().hex}",
            length_mm=length_mm,
            width_mm=width_mm,
        )
    except Exception:
        current_app.logger.exception("Standalone wound IP analysis failed")
        return jsonify({"error": "Could not process this image file."}), 400
    finally:
        tmp_path.unlink(missing_ok=True)

    if not analysis_res["accepted"]:
        return jsonify({
            "error": analysis_res["validation"]["rejection_reason"] or "Uploaded image was rejected because it does not appear to show a wound.",
            "rejected": True,
            "validation": analysis_res["validation"],
        }), 422

    return jsonify(_format_standalone_analysis(analysis_res))


@api.post("/uploads")
def upload_image():
    file = request.files.get("image")
    patient_id = request.form.get("patient_id", type=int)
    if not file or not file.filename or not patient_id:
        return jsonify({"error": "Image and patient_id are required"}), 400
    length_mm, width_mm, dim_error = _parse_optional_dimensions()
    if dim_error:
        return jsonify({"error": dim_error}), 400
    notes = request.form.get("notes", "").strip()
    if len(notes) > 500:
        return jsonify({"error": "Image notes must be 500 characters or fewer"}), 400
    patient = db.session.get(Patient, patient_id)
    if not patient:
        return jsonify({"error": "Patient not found"}), 404
    ext = file.filename.rsplit(".", 1)[-1].lower() if "." in file.filename else ""
    if ext not in ALLOWED:
        return jsonify({"error": "Only PNG, JPG, JPEG and WEBP images are allowed"}), 400
    if not image_content_matches_extension(file, ext):
        return jsonify({"error": "The image content does not match its file extension"}), 400
    safe_filename = secure_filename(file.filename)
    if not safe_filename:
        return jsonify({"error": "Choose a valid image filename"}), 400
    filename = f"{uuid4().hex}_{safe_filename}"
    upload_folder = Path(current_app.config["UPLOAD_FOLDER"])
    processed_folder = Path(current_app.config["PROCESSED_FOLDER"])
    upload_folder.mkdir(parents=True, exist_ok=True)
    processed_folder.mkdir(parents=True, exist_ok=True)
    saved_path = upload_folder / filename
    file.save(saved_path)

    stem = Path(filename).stem
    try:
        analysis_res = analyze_wound_image(
            saved_path,
            processed_folder,
            stem=stem,
            length_mm=length_mm,
            width_mm=width_mm,
        )
    except Exception:
        saved_path.unlink(missing_ok=True)
        current_app.logger.exception("Wound IP analysis failed during upload")
        return jsonify({"error": "Could not process this image file. Please upload a valid wound photo."}), 400

    if not analysis_res["accepted"]:
        saved_path.unlink(missing_ok=True)
        return jsonify({
            "error": analysis_res["validation"]["rejection_reason"] or "Uploaded image was rejected because it does not appear to show a wound.",
            "rejected": True,
            "validation": analysis_res["validation"],
        }), 422

    record = WoundImage(
        patient_id=patient_id,
        filename=filename,
        length_mm=length_mm,
        width_mm=width_mm,
        notes=notes or None,
        review_status="Pending care-team review",
    )
    db.session.add(record)
    db.session.flush()
    analysis_record = _build_analysis_record(record.id, analysis_res)
    db.session.add(analysis_record)
    db.session.add(Notification(
        title=f"Wound IP Analysis Completed ({patient.name})",
        body=f"Stage: {analysis_record.wound_stage} · Healing Score: {analysis_record.healing_score}/100 · Confidence: {analysis_record.confidence}%",
    ))
    db.session.commit()
    return jsonify(record.to_dict()), 201


@api.post("/uploads/<int:image_id>/reanalyze")
def reanalyze_upload(image_id):
    image = db.session.get(WoundImage, image_id)
    if not image:
        return jsonify({"error": "Image not found"}), 404
    upload_folder = Path(current_app.config["UPLOAD_FOLDER"])
    processed_folder = Path(current_app.config["PROCESSED_FOLDER"])
    saved_path = upload_folder / image.filename
    if not saved_path.exists():
        return jsonify({"error": "Original image file not found on disk"}), 404

    stem = Path(image.filename).stem
    analysis_res = analyze_wound_image(
        saved_path,
        processed_folder,
        stem=stem,
        length_mm=image.length_mm,
        width_mm=image.width_mm,
    )
    if not analysis_res["accepted"]:
        return jsonify({
            "error": analysis_res["validation"]["rejection_reason"] or "Image rejected by wound IP classifier.",
            "rejected": True,
            "validation": analysis_res["validation"],
        }), 422

    if image.analysis:
        db.session.delete(image.analysis)
        db.session.flush()
    db.session.add(_build_analysis_record(image.id, analysis_res))
    db.session.commit()
    return jsonify(image.to_dict())


@api.get("/processed/<path:filename>")
def get_processed_image(filename):
    safe_name = Path(filename).name
    if safe_name != filename:
        return jsonify({"error": "Invalid filename"}), 400
    if g.current_user.role == "patient" and not safe_name.startswith("preview_"):
        patient = Patient.query.filter_by(user_id=g.current_user.id).first()
        if not patient:
            return jsonify({"error": "Patient record not found"}), 404
        analysis = WoundAnalysis.query.join(WoundImage).filter(
            WoundImage.patient_id == patient.id,
            db.or_(
                WoundAnalysis.overlay_filename == safe_name,
                WoundAnalysis.mask_filename == safe_name,
                WoundAnalysis.tissue_filename == safe_name,
                WoundAnalysis.heatmap_filename == safe_name,
            ),
        ).first()
        if not analysis:
            return jsonify({"error": "Processed image not found"}), 404
    return send_from_directory(current_app.config["PROCESSED_FOLDER"], safe_name)

@api.get("/uploads")
def list_uploads():
    return jsonify([u.to_dict() for u in WoundImage.query.order_by(WoundImage.created_at.desc()).all()])

@api.post("/uploads/<int:image_id>/review")
def review_upload(image_id):
    image = db.session.get(WoundImage, image_id)
    if not image:
        return jsonify({"error": "Image not found"}), 404
    image.review_status = "Reviewed by care team"
    db.session.commit()
    return jsonify(image.to_dict())

@api.delete("/uploads/<int:image_id>")
def delete_upload(image_id):
    image = db.session.get(WoundImage, image_id)
    if not image:
        return jsonify({"error": "Image not found"}), 404
    return remove_wound_image(
        image,
        "Photo record deleted but its stored file could not be deleted",
    )

@api.get("/uploads/<path:filename>")
def uploaded_file(filename):
    return send_from_directory(current_app.config["UPLOAD_FOLDER"], filename)

@api.get("/notifications")
def get_notifications():
    return jsonify([n.to_dict() for n in Notification.query.order_by(Notification.created_at.desc()).all()])

@api.post("/notifications")
def create_notification():
    data = request.get_json(silent=True) or {}
    if not data.get("title"):
        return jsonify({"error": "Title is required"}), 400
    item = Notification(title=data["title"], body=data.get("body", ""))
    db.session.add(item); db.session.commit()
    return jsonify(item.to_dict()), 201

@api.patch("/notifications/<int:item_id>/read")
def mark_notification_read(item_id):
    item = db.session.get(Notification, item_id)
    if not item: return jsonify({"error": "Notification not found"}), 404
    item.is_read = True; db.session.commit()
    return jsonify(item.to_dict())
