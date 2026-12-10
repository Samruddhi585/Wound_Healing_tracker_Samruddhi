from pathlib import Path
from flask import Flask, jsonify
from flask_cors import CORS
from config import Config
from models.entities import db, Patient, Doctor, Product, Notification
from routes.api import api

def create_app():
    app = Flask(__name__)
    app.config.from_object(Config)
    CORS(app, supports_credentials=True,
         resources={r"/api/*": {"origins": [
             "http://localhost:5174",
             "http://127.0.0.1:5174",
             "http://localhost:5173",
             "http://127.0.0.1:5173",
         ]}})
    Path(app.config["UPLOAD_FOLDER"]).mkdir(parents=True, exist_ok=True)
    Path(app.config["PROCESSED_FOLDER"]).mkdir(parents=True, exist_ok=True)
    db.init_app(app)
    app.register_blueprint(api)
    @app.get("/")
    def index():
        return jsonify({"message": "SmartHeal API is running", "health": "/api/health"})
    with app.app_context():
        db.create_all()
        upgrade_schema()
        seed_data()
    return app

def upgrade_schema():
    inspector = db.inspect(db.engine)
    user_columns = {column["name"] for column in inspector.get_columns("user")}
    patient_columns = {column["name"] for column in inspector.get_columns("patient")}
    table_names = set(inspector.get_table_names())
    review_columns = (
        {column["name"] for column in inspector.get_columns("patient_review")}
        if "patient_review" in table_names else set()
    )
    image_columns = (
        {column["name"] for column in inspector.get_columns("wound_image")}
        if "wound_image" in table_names else set()
    )
    quote = db.engine.dialect.identifier_preparer.quote

    with db.engine.begin() as connection:
        if "role" not in user_columns:
            connection.exec_driver_sql(
                f"ALTER TABLE {quote('user')} ADD COLUMN {quote('role')} VARCHAR(20) NOT NULL DEFAULT 'doctor'"
            )
        if "user_id" not in patient_columns:
            connection.exec_driver_sql(
                f"ALTER TABLE {quote('patient')} ADD COLUMN {quote('user_id')} "
                f"INTEGER REFERENCES {quote('user')} ({quote('id')})"
            )
            connection.exec_driver_sql(
                f"CREATE UNIQUE INDEX {quote('uq_patient_user_id')} "
                f"ON {quote('patient')} ({quote('user_id')})"
            )
        if "patient_review" in table_names and "user_id" not in review_columns:
            if "patient_id" not in review_columns:
                raise RuntimeError("Cannot migrate patient reviews: missing patient_id column")
            connection.exec_driver_sql(
                f"ALTER TABLE {quote('patient_review')} ADD COLUMN {quote('user_id')} "
                f"INTEGER REFERENCES {quote('user')} ({quote('id')})"
            )
            connection.exec_driver_sql(
                f"UPDATE {quote('patient_review')} "
                f"SET {quote('user_id')} = ("
                f"SELECT {quote('user_id')} FROM {quote('patient')} "
                f"WHERE {quote('patient')}.{quote('id')} = {quote('patient_review')}.{quote('patient_id')}"
                f") WHERE {quote('user_id')} IS NULL"
            )
        if "patient_review" in table_names and "patient_id" in review_columns:
            if db.engine.dialect.name == "sqlite":
                # SQLite cannot relax the legacy NOT NULL patient_id column in place.
                connection.exec_driver_sql(
                    f"CREATE TABLE {quote('patient_review_rebuild')} ("
                    f"{quote('id')} INTEGER NOT NULL PRIMARY KEY, "
                    f"{quote('user_id')} INTEGER REFERENCES {quote('user')} ({quote('id')}), "
                    f"{quote('rating')} INTEGER NOT NULL, "
                    f"{quote('message')} VARCHAR(1000) NOT NULL, "
                    f"{quote('created_at')} DATETIME NOT NULL)"
                )
                connection.exec_driver_sql(
                    f"INSERT INTO {quote('patient_review_rebuild')} "
                    f"({quote('id')}, {quote('user_id')}, {quote('rating')}, "
                    f"{quote('message')}, {quote('created_at')}) "
                    f"SELECT {quote('id')}, {quote('user_id')}, {quote('rating')}, "
                    f"{quote('message')}, {quote('created_at')} "
                    f"FROM {quote('patient_review')}"
                )
                connection.exec_driver_sql(f"DROP TABLE {quote('patient_review')}")
                connection.exec_driver_sql(
                    f"ALTER TABLE {quote('patient_review_rebuild')} "
                    f"RENAME TO {quote('patient_review')}"
                )
            else:
                connection.exec_driver_sql(
                    f"ALTER TABLE {quote('patient_review')} DROP COLUMN {quote('patient_id')}"
                )
        if "wound_image" in table_names and "review_status" not in image_columns:
            connection.exec_driver_sql(
                f"ALTER TABLE {quote('wound_image')} ADD COLUMN {quote('review_status')} "
                "VARCHAR(40) NOT NULL DEFAULT 'Previously saved'"
            )
        if "wound_image" in table_names and "symptoms" not in image_columns:
            connection.exec_driver_sql(
                f"ALTER TABLE {quote('wound_image')} ADD COLUMN {quote('symptoms')} VARCHAR(500)"
            )
        if "wound_image" in table_names and "pain_level" not in image_columns:
            connection.exec_driver_sql(
                f"ALTER TABLE {quote('wound_image')} ADD COLUMN {quote('pain_level')} INTEGER"
            )

def seed_data():
    if Patient.query.count() == 0:
        db.session.add_all([
            Patient(name="Aarav Sharma", age=58, condition="Diabetic foot ulcer", status="Monitoring"),
            Patient(name="Meera Patil", age=46, condition="Surgical wound", status="Improving"),
            Patient(name="Rohan Desai", age=67, condition="Pressure injury", status="Review due"),
            Patient(name="Ananya Kulkarni", age=39, condition="Venous leg ulcer", status="Improving")
        ])
    if Doctor.query.count() == 0:
        db.session.add_all([
            Doctor(name="Dr. Neha Joshi", specialty="Wound Care Specialist"),
            Doctor(name="Dr. Arjun Mehta", specialty="General Surgeon"),
            Doctor(name="Dr. Sara Khan", specialty="Dermatologist")
        ])
    if Product.query.count() == 0:
        db.session.add_all([
            Product(name="Sterile Gauze Dressing", category="Dressings", price=180, stock=42),
            Product(name="Silicone Foam Dressing", category="Advanced care", price=320, stock=18),
            Product(name="Saline Wound Wash", category="Cleansing", price=145, stock=31),
            Product(name="Medical Fixation Tape", category="Essentials", price=95, stock=55)
        ])
    if Notification.query.count() == 0:
        db.session.add(Notification(title="Welcome to SmartHeal", body="Your wound care workspace is ready to configure."))
    db.session.commit()

app = create_app()
if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)
