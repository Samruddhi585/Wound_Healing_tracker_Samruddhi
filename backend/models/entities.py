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
    def to_dict(self):
        return {"id": self.id, "patient_id": self.patient_id, "filename": self.filename,
                "length_mm": self.length_mm, "width_mm": self.width_mm, "notes": self.notes,
                "symptoms": self.symptoms, "pain_level": self.pain_level, "review_status": self.review_status,
                "created_at": self.created_at.isoformat()}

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
