import math
from pathlib import Path
from uuid import uuid4
from flask import Blueprint, current_app, g, jsonify, request, send_from_directory, session
from sqlalchemy.exc import IntegrityError
from werkzeug.utils import secure_filename
from models.entities import db, User, Patient, Doctor, WoundCase, WoundImage, PatientReview, Product, Notification

api = Blueprint("api", __name__, url_prefix="/api")
ALLOWED = {"png", "jpg", "jpeg", "webp"}
WOUND_IMAGE_SCREENING_READY = False
PATIENT_IMAGE_UPLOAD_MODE = "pending_review"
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

def wound_image_screening_unavailable():
    return jsonify({
        "error": "Photo uploads are paused until a validated local wound-image classifier is configured"
    }), 503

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
    patient_endpoints = {
        "api.get_patient_record",
        "api.create_patient_profile",
        "api.upload_patient_image",
        "api.get_patient_image",
        "api.delete_patient_image",
        "api.submit_patient_review",
    }
    if request.endpoint in public_endpoints:
        return None
    user_id = session.get("user_id")
    user = db.session.get(User, user_id) if user_id else None
    if not user:
        session.clear()
        return jsonify({"error": "Authentication required"}), 401
    g.current_user = user
    if request.endpoint in patient_endpoints:
        if user.role != "patient":
            return jsonify({"error": "Patient access required"}), 403
    elif user.role != "doctor":
        return jsonify({"error": "Doctor access required"}), 403
    return None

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
    if not patient:
        return jsonify({
            "patient": None,
            "reviews": [review.to_dict() for review in reviews],
            "photo_upload_enabled": True,
            "photo_upload_mode": PATIENT_IMAGE_UPLOAD_MODE,
        })

    cases = WoundCase.query.filter_by(patient_id=patient.id).order_by(
        WoundCase.created_at.desc()
    ).all()
    measurements = WoundImage.query.filter_by(patient_id=patient.id).order_by(
        WoundImage.created_at.asc()
    ).all()
    recorded_measurements = [
        {
            "id": image.id,
            "length_mm": image.length_mm,
            "width_mm": image.width_mm,
            "created_at": image.created_at.isoformat(),
        }
        for image in measurements
        if image.length_mm is not None
        and image.width_mm is not None
        and math.isfinite(image.length_mm)
        and math.isfinite(image.width_mm)
        and image.length_mm > 0
        and image.width_mm > 0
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
                }
                for image in measurements
            ],
        },
        "reviews": [review.to_dict() for review in reviews],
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
    upload_folder.mkdir(parents=True, exist_ok=True)
    image.save(upload_folder / filename)
    record = WoundImage(
        patient_id=patient.id,
        filename=filename,
        notes=request.form.get("notes", "").strip()[:500],
        symptoms=", ".join(dict.fromkeys(selected_symptoms))[:500] or None,
        pain_level=pain_level,
        review_status="Pending care-team review",
    )
    db.session.add(record)
    db.session.commit()
    return jsonify({
        "id": record.id,
        "created_at": record.created_at.isoformat(),
        "review_status": record.review_status,
        "pain_level": record.pain_level,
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

@api.delete("/patient/images/<int:image_id>")
def delete_patient_image(image_id):
    patient = Patient.query.filter_by(user_id=g.current_user.id).first()
    if not patient:
        return jsonify({"error": "Patient record not found"}), 404
    image = WoundImage.query.filter_by(id=image_id, patient_id=patient.id).first()
    if not image:
        return jsonify({"error": "Image not found"}), 404

    upload_folder = Path(current_app.config["UPLOAD_FOLDER"]).resolve()
    image_path = (upload_folder / image.filename).resolve()
    if image_path.parent != upload_folder:
        current_app.logger.error("Refusing to delete patient image outside the upload folder")
        return jsonify({"error": "The stored image path is invalid"}), 500

    db.session.delete(image)
    db.session.commit()
    try:
        image_path.unlink(missing_ok=True)
    except OSError:
        current_app.logger.exception("Patient image record deleted but file cleanup failed")
        return jsonify({"error": "Photo removed from your record, but its stored file could not be deleted"}), 500
    return jsonify({"deleted": True})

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

@api.post("/uploads")
def upload_image():
    if not WOUND_IMAGE_SCREENING_READY:
        return wound_image_screening_unavailable()

    file = request.files.get("image")
    patient_id = request.form.get("patient_id", type=int)
    if not file or not patient_id:
        return jsonify({"error": "Image and patient_id are required"}), 400
    length_value = request.form.get("length_mm")
    width_value = request.form.get("width_mm")
    try:
        length_mm = float(length_value) if length_value else None
        width_mm = float(width_value) if width_value else None
    except ValueError:
        return jsonify({"error": "Measurements must be valid numbers"}), 400
    if (length_mm is None) != (width_mm is None):
        return jsonify({"error": "Enter both length and width measurements"}), 400
    if length_mm is not None and (
        not math.isfinite(length_mm)
        or not math.isfinite(width_mm)
        or length_mm <= 0
        or width_mm <= 0
    ):
        return jsonify({"error": "Measurements must be finite values greater than zero"}), 400
    if not db.session.get(Patient, patient_id):
        return jsonify({"error": "Patient not found"}), 404
    ext = file.filename.rsplit(".", 1)[-1].lower() if "." in file.filename else ""
    if ext not in ALLOWED:
        return jsonify({"error": "Only PNG, JPG, JPEG and WEBP images are allowed"}), 400
    filename = f"{uuid4().hex}_{secure_filename(file.filename)}"
    Path(current_app.config["UPLOAD_FOLDER"]).mkdir(parents=True, exist_ok=True)
    file.save(Path(current_app.config["UPLOAD_FOLDER"]) / filename)
    record = WoundImage(patient_id=patient_id, filename=filename,
                        length_mm=length_mm,
                        width_mm=width_mm,
                        notes=request.form.get("notes"))
    db.session.add(record); db.session.commit()
    return jsonify(record.to_dict()), 201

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
