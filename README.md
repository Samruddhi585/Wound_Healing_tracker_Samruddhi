# SmartHeal — Clinical Wound Image Processing & Healing Analytics

SmartHeal is a full-stack Wound Image Processing (IP) and Healing Management web application built with **React + Vite + Recharts** on the frontend and **Flask + SQLAlchemy + OpenCV + NumPy + Pillow** on the backend.

## Key Features
- **Automated Wound-Only Image Screening (5-Gate Validation)**:
  - Evaluates **Image Quality**, **Clinical Scene Authenticity**, **Skin & Periwound Context**, **Wound Lesion Localization**, and **Biological Tissue Texture**.
  - **Accepts** genuine wound photographs (cuts, ulcers, burns, surgical incisions, abrasions) across diverse skin tones.
  - **Automatically rejects** non-wound images (landscapes, sky/foliage, documents, screenshots, solid colors, selfies without wounds, everyday objects) with a detailed 5-gate diagnostic breakdown.
- **4 Generated Diagnostic Output Images**:
  1. **Segmented Contour & Bounding Box Overlay** (`_overlay.png`)
  2. **Morphological Binary Wound Mask** (`_mask.png`)
  3. **Color-Coded Tissue Classification Map** (`_tissue.png`: Granulation, Slough, Necrotic/Eschar, Epithelial, Periwound Erythema)
  4. **Erythema / Vascularity Intensity Heatmap** (`_heatmap.png`)
- **Interactive Graphs & Complete Clinical IP Analysis**:
  - Tissue Composition Breakdown (Bar + Donut charts)
  - 32-Bin Wound ROI RGB Color Histogram
  - 5-Gate Validation Score Chart
  - Longitudinal Area (`mm²`), Healing Score (`0–100`), and Tissue Evolution graphs across scans
  - Morphometrics (Area `px²` & `mm²`, Perimeter, Circularity, Dimensions `L × W mm`), Redness Index, Contrast `ΔE`, and Texture Variance
- **Dual Portals**:
  - **Doctor Workspace**: Clinical command center, Patient & Case management, Wound IP Analyzer (patient upload + quick standalone screener), Healing Progress graphs, Medical Reports export, Notifications.
  - **Patient Portal**: Wound photo upload with automated screening, Wound IP Analysis viewer, Longitudinal Healing Process graphs, Symptoms & Pain tracker, Recovery Assistant, and Feedback.

## Requirements
- Windows 10/11
- Python 3.10+ (tested on Python 3.15)
- Node.js 18+

## How to Run on Windows

### 1. Backend (Flask + OpenCV IP Engine)
Open Command Prompt / PowerShell:
```powershell
cd backend
python -m venv .venv
.venv\Scripts\activate
python -m pip install -r requirements.txt
python app.py
```
Backend API: `http://127.0.0.1:5000`
Health check: `http://127.0.0.1:5000/api/health`

### 2. Frontend (React + Vite)
Open a second Command Prompt / PowerShell:
```powershell
cd frontend
npm install
npm run dev -- --port 5174
```
Frontend URL: `http://localhost:5174`

### 3. Run Automated IP & API Integration Tests
```powershell
backend\.venv\Scripts\python.exe -m unittest discover -s backend/tests -v
```

> **Clinical Note:** SmartHeal provides computer-vision-assisted wound documentation and tracking for academic/IP demonstration and clinical support. Final medical diagnosis and treatment decisions must be made by a qualified healthcare professional.
