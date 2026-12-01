<<<<<<< HEAD
# SmartHeal — Professional Wound Healing Management

SmartHeal is a starter full-stack wound-care administration project built with React + Vite, Flask and SQLite.

## Included modules
- Dashboard with summary cards, recent activity and healing trend visualisation
- Patient directory and patient registration
- Doctor directory / portal overview
- Wound case register API
- Wound image upload API with patient association and measurement fields
- Healing progress overview chart
- Product catalogue and demo cart
- Reviews and feedback overview
- Notifications list and read status API
- Downloadable patient summary report

## Requirements
- Windows 10/11
- Python 3.10+
- Node.js 18+

## Run on Windows

### 1. Backend
Open Command Prompt:

```cmd
cd /d "PATH_TO_SMARTHEAL\backend"
python -m venv .venv
.venv\Scripts\activate
python -m pip install -r requirements.txt
python app.py
```

Backend: http://127.0.0.1:5000  
Health check: http://127.0.0.1:5000/api/health

### 2. Frontend
Open a second Command Prompt:

```cmd
cd /d "PATH_TO_SMARTHEAL\frontend"
npm install
npm run dev -- --port 5174
```

Frontend: http://localhost:5174

Keep both terminals open while using the application.
The public welcome page offers separate Doctor and Patient entry points. Choose a portal to sign in or create an account with your name, email and a password of at least 8 characters. Doctors open the clinical workspace; patients see only a record explicitly linked to their account by a doctor. Existing accounts created before roles were added are upgraded as Doctor accounts.

## Database
SQLite database is created automatically at `backend/smartheal.db` when the backend first starts. The API seeds example patients, doctors, products and one notification on first run. Account passwords are stored as one-way hashes. Doctors can link an existing patient account to a patient record from the Patients page after confirming the patient's identity.

## Important notes
- This is a development starter, not a certified clinical system.
- Set a unique, long `SECRET_KEY` environment variable before deployment and enable `SESSION_COOKIE_SECURE=true` when serving over HTTPS; the built-in secret fallback is for local development only. Open account registration is for local setup and must be restricted before public deployment.
- Demo dashboard progress values and review content are illustrative. Replace them with validated, clinician-entered data.
- Image uploads are stored locally in `backend/uploads/`. Configure secure storage, access control, backups and retention policies before handling real patient information.
- No automated diagnosis or treatment recommendation is provided. Wound assessment and care decisions must be made by qualified healthcare professionals.
- The product cart is a demo only; no real checkout or payment processing is connected.
- Before deployment, verify clinicians before granting Doctor access; add audit logs, CSRF protections, HTTPS and applicable privacy / healthcare compliance controls.
=======
# Wound_Healing_tracker_Samruddhi
Wound Healing Tracker – A project to track and monitor wound healing progress.
>>>>>>> 5ba6e9793e3df86242e19110063e359b7e77fad6
