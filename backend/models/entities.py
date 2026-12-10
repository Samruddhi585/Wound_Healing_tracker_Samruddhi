import json
from datetime import datetime
from flask_sqlalchemy import SQLAlchemy
from werkzeug.security import check_password_hash, generate_password_hash

db = SQLAlchemy()

class User(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(254), nullable=False, unique=True, index=True)
    password_hash = db.Column(db.String(256), nullable=False)
    role = db.Column(db.String(20), nullable=False, default="doctor")
    created_at = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)

    def set_password(self, password):
        self.password_hash = generate_password_hash(password)

    def check_password(self, password):
        return check_password_hash(self.password_hash, password)

    def to_dict(self):
        return {"id": self.id, "name": self.name, "email": self.email, "role": self.role}

class Patient(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user.id"), unique=True)
    name = db.Column(db.String(120), nullable=False)
    age = db.Column(db.Integer)
    condition = db.Column(db.String(160))
    status = db.Column(db.String(40), default="Monitoring")
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    def to_dict(self):
        return {"id": self.id, "name": self.name, "age": self.age, "condition": self.condition or "Not specified",
                "status": self.status, "last": self.created_at.strftime("%d %b %Y"),
                "portal_linked": self.user_id is not None}

class Doctor(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), nullable=False)
    specialty = db.Column(db.String(120))
    email = db.Column(db.String(160))
    def to_dict(self):
        return {"id": self.id, "name": self.name, "specialty": self.specialty, "email": self.email}

class WoundCase(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    patient_id = db.Column(db.Integer, db.ForeignKey("patient.id"), nullable=False)
    wound_type = db.Column(db.String(160), nullable=False)
    notes = db.Column(db.Text)
    status = db.Column(db.String(40), default="Monitoring")
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    def to_dict(self):
        return {"id": self.id, "patient_id": self.patient_id, "wound_type": self.wound_type,
                "notes": self.notes, "status": self.status, "created_at": self.created_at.isoformat()}

class WoundMeasurement(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    wound_case_id = db.Column(db.Integer, db.ForeignKey("wound_case.id"), nullable=False, index=True)
    length_mm = db.Column(db.Float, nullable=False)
    width_mm = db.Column(db.Float, nullable=False)
    notes = db.Column(db.String(500))
    created_at = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)

    def to_dict(self):
        return {
            "id": self.id,
            "wound_case_id": self.wound_case_id,
            "length_mm": self.length_mm,
            "width_mm": self.width_mm,
            "notes": self.notes,
            "created_at": self.created_at.isoformat(),
        }

class WoundImage(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    patient_id = db.Column(db.Integer, db.ForeignKey("patient.id"), nullable=False)
    filename = db.Column(db.String(255), nullable=False)
    length_mm = db.Column(db.Float)
    width_mm = db.Column(db.Float)
    notes = db.Column(db.Text)
    symptoms = db.Column(db.String(500))
    pain_level = db.Column(db.Integer)
    review_status = db.Column(db.String(40), nullable=False, default="Previously saved")
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    analysis = db.relationship("WoundAnalysis", uselist=False, backref="wound_image", cascade="all, delete-orphan")
    def to_dict(self):
        return {"id": self.id, "patient_id": self.patient_id, "filename": self.filename,
                "length_mm": self.length_mm, "width_mm": self.width_mm, "notes": self.notes,
                "symptoms": self.symptoms, "pain_level": self.pain_level, "review_status": self.review_status,
                "created_at": self.created_at.isoformat(),
                "analysis": self.analysis.to_dict() if self.analysis else None}


class WoundAnalysis(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    wound_image_id = db.Column(db.Integer, db.ForeignKey("wound_image.id", ondelete="CASCADE"), nullable=False, unique=True, index=True)
    is_wound = db.Column(db.Boolean, nullable=False, default=True)
    confidence = db.Column(db.Float, nullable=False, default=0.0)
    area_px = db.Column(db.Integer, nullable=False, default=0)
    perimeter_px = db.Column(db.Float, nullable=False, default=0.0)
    coverage_pct = db.Column(db.Float, nullable=False, default=0.0)
    circularity = db.Column(db.Float, nullable=False, default=0.0)
    estimated_length_mm = db.Column(db.Float, nullable=False, default=0.0)
    estimated_width_mm = db.Column(db.Float, nullable=False, default=0.0)
    estimated_area_mm2 = db.Column(db.Float, nullable=False, default=0.0)
    calibrated = db.Column(db.Boolean, nullable=False, default=False)
    granulation_pct = db.Column(db.Float, nullable=False, default=0.0)
    slough_pct = db.Column(db.Float, nullable=False, default=0.0)
    necrotic_pct = db.Column(db.Float, nullable=False, default=0.0)
    epithelial_pct = db.Column(db.Float, nullable=False, default=0.0)
    erythema_pct = db.Column(db.Float, nullable=False, default=0.0)
    redness_index = db.Column(db.Float, nullable=False, default=0.0)
    contrast_delta_e = db.Column(db.Float, nullable=False, default=0.0)
    texture_variance = db.Column(db.Float, nullable=False, default=0.0)
    healing_score = db.Column(db.Float, nullable=False, default=0.0)
    wound_stage = db.Column(db.String(120), nullable=False, default="Analyzed")
    risk_level = db.Column(db.String(40), nullable=False, default="Moderate")
    overlay_filename = db.Column(db.String(255), nullable=False)
    mask_filename = db.Column(db.String(255), nullable=False)
    tissue_filename = db.Column(db.String(255), nullable=False)
    heatmap_filename = db.Column(db.String(255), nullable=False)
    metrics_json = db.Column(db.Text, nullable=False, default="{}")
    created_at = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)

    def to_dict(self):
        try:
            extra = json.loads(self.metrics_json or "{}")
        except (ValueError, TypeError):
            extra = {}
        return {
            "id": self.id,
            "wound_image_id": self.wound_image_id,
            "is_wound": self.is_wound,
            "confidence": self.confidence,
            "validation": extra.get("validation", {"is_wound": self.is_wound, "confidence": self.confidence, "checks": {}}),
            "morphometrics": {
                "area_px": self.area_px,
                "perimeter_px": self.perimeter_px,
                "coverage_pct": self.coverage_pct,
                "circularity": self.circularity,
                "estimated_length_mm": self.estimated_length_mm,
                "estimated_width_mm": self.estimated_width_mm,
                "estimated_area_mm2": self.estimated_area_mm2,
                "calibrated": self.calibrated,
            },
            "tissue": {
                "granulation_pct": self.granulation_pct,
                "slough_pct": self.slough_pct,
                "necrotic_pct": self.necrotic_pct,
                "epithelial_pct": self.epithelial_pct,
                "erythema_pct": self.erythema_pct,
            },
            "colorimetry": {
                **extra.get("colorimetry", {}),
                "redness_index": self.redness_index,
                "contrast_delta_e": self.contrast_delta_e,
                "texture_variance": self.texture_variance,
            },
            "clinical": {
                "healing_score": self.healing_score,
                "wound_stage": self.wound_stage,
                "risk_level": self.risk_level,
                "observations": extra.get("observations", []),
            },
            "histogram": extra.get("histogram", []),
            "image_dimensions": extra.get("image_dimensions", {}),
            "generated_images": {
                "overlay_url": f"/api/processed/{self.overlay_filename}",
                "mask_url": f"/api/processed/{self.mask_filename}",
                "tissue_url": f"/api/processed/{self.tissue_filename}",
                "heatmap_url": f"/api/processed/{self.heatmap_filename}",
            },
            "created_at": self.created_at.isoformat(),
        }

class PatientReview(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=False)
    rating = db.Column(db.Integer, nullable=False)
    message = db.Column(db.String(1000), nullable=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)

    def to_dict(self):
        return {
            "id": self.id,
            "rating": self.rating,
            "message": self.message,
            "created_at": self.created_at.isoformat(),
        }

class Product(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(160), nullable=False)
    category = db.Column(db.String(100))
    price = db.Column(db.Float, nullable=False, default=0)
    stock = db.Column(db.Integer, default=0)
    def to_dict(self):
        return {"id": self.id, "name": self.name, "category": self.category, "price": self.price, "stock": self.stock}

class Notification(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    title = db.Column(db.String(160), nullable=False)
    body = db.Column(db.Text)
    is_read = db.Column(db.Boolean, default=False)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    def to_dict(self):
        return {"id": self.id, "title": self.title, "body": self.body, "read": self.is_read,
                "time": self.created_at.strftime("%d %b %Y %H:%M")}


class Appointment(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    patient_user_id = db.Column(db.Integer, db.ForeignKey("user.id"), nullable=False, index=True)
    patient_id = db.Column(db.Integer, db.ForeignKey("patient.id"))
    patient_name = db.Column(db.String(120), nullable=False)
    patient_email = db.Column(db.String(254), nullable=False)
    doctor_id = db.Column(db.Integer, db.ForeignKey("doctor.id"), nullable=False)
    doctor_name = db.Column(db.String(120), nullable=False)
    specialty = db.Column(db.String(120))
    appointment_date = db.Column(db.String(20), nullable=False)
    appointment_time = db.Column(db.String(20), nullable=False)
    reason = db.Column(db.String(300))
    status = db.Column(db.String(40), nullable=False, default="Pending")
    created_at = db.Column(db.DateTime, default=datetime.utcnow, nullable=False)

    def to_dict(self):
        return {
            "id": self.id,
            "patient_user_id": self.patient_user_id,
            "patient_id": self.patient_id,
            "patient_name": self.patient_name,
            "patient_email": self.patient_email,
            "doctor_id": self.doctor_id,
            "doctor_name": self.doctor_name,
            "specialty": self.specialty or "Wound Care Specialist",
            "date": self.appointment_date,
            "time": self.appointment_time,
            "reason": self.reason or "Wound follow-up",
            "status": self.status,
            "created_at": self.created_at.isoformat(),
        }
