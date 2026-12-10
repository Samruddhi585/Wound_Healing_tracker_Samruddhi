import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity, Bell, CalendarDays, ChevronDown, ClipboardList, FileText, HeartPulse,
  LayoutDashboard, LogOut, Menu, Microscope, Package, RefreshCw, Search, Settings, ShieldCheck, Stethoscope,
  UserRound, Users, UploadCloud, X, Plus, ArrowUpRight, CheckCircle2,
  AlertCircle, Download, Eye, ShoppingCart, Star, ImagePlus, Trash2
} from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "./services/api";
import Auth from "./Auth";
import PatientPortal from "./PatientPortal";
import Welcome from "./Welcome";
import { WoundAnalysisStudio, WoundRejectionCard } from "./components/WoundAnalysisStudio";
import { LongitudinalWoundGraphs } from "./components/LongitudinalWoundGraphs";
import { LanguageSelector, getLocale, localizeRecordValue, t, useLanguage } from "./i18n";

const nav = [
  ["Dashboard", LayoutDashboard], ["Patients", Users], ["Doctors", Stethoscope],
  ["Wound Cases", ClipboardList], ["Image Upload", UploadCloud], ["Healing Progress", Activity],
  ["Product Store", Package], ["Reviews", Star], ["Notifications", Bell], ["Medical Reports", FileText]
];
const sampleProducts = [
  { id: 1, name: "Sterile Gauze Dressing", category: "Dressings", price: 180, stock: 42 },
  { id: 2, name: "Silicone Foam Dressing", category: "Dressings", price: 320, stock: 18 },
  { id: 3, name: "Saline Wound Wash", category: "Cleansing", price: 145, stock: 31 },
  { id: 4, name: "Medical Fixation Tape", category: "Essentials", price: 95, stock: 55 },
  { id: 5, name: "Non-woven Sterile Swabs", category: "Dressings", price: 110, stock: 36 },
  { id: 6, name: "Conforming Retention Bandage", category: "Bandages", price: 125, stock: 28 },
  { id: 7, name: "Adhesive Island Dressing", category: "Dressings", price: 210, stock: 24 },
  { id: 8, name: "Transparent Film Dressing", category: "Dressings", price: 175, stock: 20 },
  { id: 9, name: "Sterile Saline Pods", category: "Cleansing", price: 90, stock: 48 },
  { id: 10, name: "Absorbent Dressing Pad", category: "Dressings", price: 155, stock: 32 },
  { id: 11, name: "Cohesive Support Bandage", category: "Bandages", price: 135, stock: 22 },
  { id: 12, name: "Disposable Examination Gloves", category: "Essentials", price: 160, stock: 60 },
  { id: 13, name: "Wound Measurement Ruler", category: "Essentials", price: 75, stock: 19 },
  { id: 14, name: "Sterile Cotton-tipped Applicators", category: "Essentials", price: 85, stock: 40 },
  { id: 15, name: "Skin Barrier Film Wipes", category: "Skin protection", price: 240, stock: 16 },
  { id: 16, name: "Medical Dressing Scissors", category: "Essentials", price: 290, stock: 12 }
];

function App() {
  const { language } = useLanguage();
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState("");
  const [selectedPortal, setSelectedPortal] = useState(null);
  const [page, setPage] = useState("Dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef(null);
  const [patientFormError, setPatientFormError] = useState("");
  const [linkError, setLinkError] = useState("");
  const [caseError, setCaseError] = useState("");
  const [measurementError, setMeasurementError] = useState("");
  const [linking, setLinking] = useState(false);
  const [savingCase, setSavingCase] = useState(false);
  const [savingMeasurement, setSavingMeasurement] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [uploadRejection, setUploadRejection] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [selectedUploadId, setSelectedUploadId] = useState(null);
  const [standaloneAnalysis, setStandaloneAnalysis] = useState(null);
  const [standalonePreviewUrl, setStandalonePreviewUrl] = useState("");
  const [reanalyzingId, setReanalyzingId] = useState(null);
  const [search, setSearch] = useState("");
  const [patients, setPatients] = useState([]);
  const [cases, setCases] = useState([]);
  const [measurements, setMeasurements] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [products, setProducts] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [cart, setCart] = useState([]);
  const [toast, setToast] = useState("");
  const [uploads, setUploads] = useState([]);
  const [deletingUploadId, setDeletingUploadId] = useState(null);
  const [apiStatus, setApiStatus] = useState("Checking backend…");

  useEffect(() => {
    let active = true;
    api.get("/auth/session")
      .then(response => { if (active) setUser(response.data.user); })
      .catch(error => {
        if (active && error.response?.status !== 401) {
          setAuthError("Cannot connect to the backend. Start the Flask server, then sign in.");
        }
      })
      .finally(() => { if (active) setAuthReady(true); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!user || user.role !== "doctor") return;
    api.get("/health").then(() => setApiStatus("Backend connected")).catch(() => setApiStatus("Backend unavailable"));
    api.get("/patients")
      .then(r => { if (Array.isArray(r.data)) setPatients(r.data); })
      .catch(() => setApiStatus("Backend unavailable"));
    api.get("/cases")
      .then(r => { if (Array.isArray(r.data)) setCases(r.data); })
      .catch(() => setApiStatus("Backend unavailable"));
    api.get("/measurements")
      .then(r => { if (Array.isArray(r.data)) setMeasurements(r.data); })
      .catch(() => setApiStatus("Backend unavailable"));
    api.get("/doctors")
      .then(r => { if (Array.isArray(r.data)) setDoctors(r.data); })
      .catch(() => setApiStatus("Backend unavailable"));
    api.get("/products")
      .then(r => { if (Array.isArray(r.data)) setProducts(r.data); })
      .catch(() => setApiStatus("Backend unavailable"));
    api.get("/uploads")
      .then(r => { if (Array.isArray(r.data)) setUploads(r.data); })
      .catch(() => setApiStatus("Backend unavailable"));
    api.get("/notifications")
      .then(r => { if (Array.isArray(r.data)) setNotifications(r.data); })
      .catch(() => setApiStatus("Backend unavailable"));
  }, [user]);
  useEffect(() => {
    if (!profileMenuOpen) return;
    function closeOnOutsideClick(event) {
      if (!profileMenuRef.current?.contains(event.target)) setProfileMenuOpen(false);
    }
    function closeOnEscape(event) {
      if (event.key === "Escape") setProfileMenuOpen(false);
    }
    document.addEventListener("mousedown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [profileMenuOpen]);
  const notify = (msg) => { setToast(msg); window.setTimeout(() => setToast(""), 2600); };
  async function logout() {
    try {
      await api.post("/auth/logout");
      setUser(null);
      setPage("Dashboard");
      return true;
    } catch {
      notify("Could not sign out. Please try again.");
      return false;
    }
  }
  const filteredPatients = useMemo(() => patients.filter(p => `${p.name} ${p.condition} ${p.status}`.toLowerCase().includes(search.toLowerCase())), [patients, search]);

  async function addPatient(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const patient = { id: Date.now(), name: f.get("name"), age: Number(f.get("age")), condition: f.get("condition"), status: "Monitoring", last: "Just added" };
    try {
      const response = await api.post("/patients", patient);
      setPatients(old => [response.data, ...old]);
      form.reset();
      setPatientFormError("");
      notify("Patient added successfully");
    } catch (error) {
      setPatientFormError(error.response?.data?.error || "Could not save this patient. Please try again.");
    }
  }
  async function addCase(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    setSavingCase(true);
    setCaseError("");
    try {
      const response = await api.post("/cases", {
        patient_id: Number(data.get("patient_id")),
        wound_type: data.get("wound_type"),
        notes: data.get("notes")
      });
      setCases(old => [response.data, ...old]);
      form.reset();
      notify("Wound case saved");
    } catch (error) {
      setCaseError(error.response?.data?.error || "Could not save this wound case. Please try again.");
    } finally {
      setSavingCase(false);
    }
  }
  async function addMeasurement(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    setSavingMeasurement(true);
    setMeasurementError("");
    try {
      const response = await api.post("/measurements", {
        wound_case_id: Number(data.get("wound_case_id")),
        length_mm: Number(data.get("length_mm")),
        width_mm: Number(data.get("width_mm")),
        notes: data.get("notes")
      });
      setMeasurements(old => [response.data, ...old]);
      form.reset();
      notify("Wound measurement saved");
    } catch (error) {
      setMeasurementError(error.response?.data?.error || "Could not save this wound measurement. Please try again.");
    } finally {
      setSavingMeasurement(false);
    }
  }
  async function linkPatientAccount(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const patientId = Number(data.get("patient_id"));
    setLinking(true);
    setLinkError("");
    try {
      const response = await api.post(`/patients/${patientId}/link`, { email: data.get("email") });
      setPatients(old => old.map(patient => patient.id === response.data.id ? response.data : patient));
      form.reset();
      notify("Patient account linked successfully");
    } catch (error) {
      setLinkError(error.response?.data?.error || "Could not link this account. Please try again.");
    } finally {
      setLinking(false);
    }
  }
  function addToCart(product) { setCart(old => [...old, product]); notify(`${product.name} added to cart`); }
  async function handleUpload(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const file = data.get("image");
    setUploadError("");
    setUploadRejection(null);
    setUploading(true);
    try {
      const response = await api.post("/uploads", data);
      const patient = patients.find(item => item.id === Number(data.get("patient_id")));
      const created = {
        ...response.data,
        id: response.data.id,
        name: file?.name || "wound.png",
        size: file ? `${(file.size / 1024).toFixed(0)} KB` : "",
        date: new Date(response.data.created_at).toLocaleDateString(getLocale()),
        patient: patient?.name || t("Patient record"),
        dimensions: response.data.length_mm && response.data.width_mm
          ? `${response.data.length_mm} × ${response.data.width_mm} mm`
          : "IP scale estimate"
      };
      setUploads(old => [created, ...old]);
      setSelectedUploadId(created.id);
      setStandaloneAnalysis(null);
      form.reset();
      notify("Wound image validated, processed, and saved");
      api.get("/notifications").then(r => { if (Array.isArray(r.data)) setNotifications(r.data); }).catch(() => {});
    } catch (error) {
      const payload = error.response?.data;
      if (payload?.rejected && payload?.validation) {
        setUploadRejection(payload);
        setUploadError("");
      } else {
        setUploadError(payload?.error || "Could not process this wound image. Please try again.");
      }
    } finally {
      setUploading(false);
    }
  }
  async function handleStandaloneAnalyze(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const file = data.get("image");
    setUploadError("");
    setUploadRejection(null);
    setUploading(true);
    if (standalonePreviewUrl) {
      URL.revokeObjectURL(standalonePreviewUrl);
      setStandalonePreviewUrl("");
    }
    try {
      const response = await api.post("/analyze-wound", data);
      if (file instanceof File) {
        setStandalonePreviewUrl(URL.createObjectURL(file));
      }
      setStandaloneAnalysis(response.data);
      setSelectedUploadId(null);
      notify("Wound image validated & IP analysis generated");
    } catch (error) {
      const payload = error.response?.data;
      if (payload?.rejected && payload?.validation) {
        setUploadRejection(payload);
        setStandaloneAnalysis(null);
        setUploadError("");
      } else {
        setUploadError(payload?.error || "Could not analyze this image. Please try again.");
      }
    } finally {
      setUploading(false);
    }
  }
  async function reanalyzeUpload(imageId) {
    setReanalyzingId(imageId);
    setUploadError("");
    setUploadRejection(null);
    try {
      const response = await api.post(`/uploads/${imageId}/reanalyze`);
      setUploads(old => old.map(item => item.id === imageId ? response.data : item));
      setSelectedUploadId(imageId);
      setStandaloneAnalysis(null);
      notify("Wound IP analysis completed");
    } catch (error) {
      const payload = error.response?.data;
      if (payload?.rejected && payload?.validation) {
        setUploadRejection(payload);
      } else {
        notify(payload?.error || "Could not analyze this photo.");
      }
    } finally {
      setReanalyzingId(null);
    }
  }
  async function markUploadReviewed(imageId) {
    try {
      const response = await api.post(`/uploads/${imageId}/review`);
      setUploads(old => old.map(image => image.id === imageId ? response.data : image));
      notify("Photo marked reviewed");
    } catch (error) {
      notify(error.response?.data?.error || "Could not update the photo review status.");
    }
  }
  async function deleteUpload(image) {
    const date = new Date(image.created_at).toLocaleDateString(getLocale());
    if (!window.confirm(t("Permanently delete this photo from {date}?", { date }))) return;
    setDeletingUploadId(image.id);
    try {
      await api.delete(`/uploads/${image.id}`);
      setUploads(old => old.filter(current => current.id !== image.id));
      if (selectedUploadId === image.id) setSelectedUploadId(null);
      notify("Photo deleted.");
    } catch (error) {
      notify(error.response?.data?.error || "Could not delete this photo. Please try again.");
    } finally {
      setDeletingUploadId(null);
    }
  }
  function exportReport(patientId) {
    const patient = patients.find(item => item.id === Number(patientId));
    if (!patient) {
      notify("Select a patient before downloading the report");
      return;
    }
    const patientCases = cases.filter(woundCase => woundCase.patient_id === patient.id);
    const patientCaseIds = new Set(patientCases.map(woundCase => woundCase.id));
    const patientMeasurements = measurements.filter(measurement => patientCaseIds.has(measurement.wound_case_id));
    const patientUploads = uploads.filter(image => image.patient_id === patient.id);
    const caseSections = patientCases.length
      ? patientCases.map(woundCase => {
        const caseMeasurements = patientMeasurements
          .filter(measurement => measurement.wound_case_id === woundCase.id)
          .sort((a,b) => new Date(a.created_at) - new Date(b.created_at));
        const measurementLines = caseMeasurements.length
          ? caseMeasurements.map(measurement => {
            const area = measurement.length_mm * measurement.width_mm;
            return `${new Date(measurement.created_at).toLocaleString(getLocale())} | ${measurement.length_mm} x ${measurement.width_mm} mm | estimated area ${area.toLocaleString(getLocale())} mm2${measurement.notes ? ` | Notes: ${measurement.notes}` : ""}`;
          }).join("\n")
          : "No clinician-entered measurements are recorded for this wound case. Healing trend not assessed.";
        return `Case #${woundCase.id}: ${woundCase.wound_type}\nStatus: ${woundCase.status}\nOpened: ${new Date(woundCase.created_at).toLocaleDateString(getLocale())}\nNotes: ${woundCase.notes || "Not recorded"}\nMeasurements (oldest first):\n${measurementLines}`;
      }).join("\n\n")
      : "No wound cases are recorded for this patient. Healing trend not assessed.";
    const photoLines = patientUploads.length
      ? patientUploads.map(image => {
        const a = image.analysis;
        const ipSummary = a
          ? ` | IP Confidence: ${a.confidence}% | Stage: ${a.clinical?.wound_stage} | Healing Score: ${a.clinical?.healing_score}/100 | Est. Size: ${a.morphometrics?.estimated_length_mm}x${a.morphometrics?.estimated_width_mm} mm (${a.morphometrics?.estimated_area_mm2} mm2) | Tissue: Gran ${a.tissue?.granulation_pct}%, Slough ${a.tissue?.slough_pct}%, Necrotic ${a.tissue?.necrotic_pct}%, Epithelial ${a.tissue?.epithelial_pct}% | Redness Index: ${a.colorimetry?.redness_index}/100`
          : "";
        return `${new Date(image.created_at).toLocaleString(getLocale())} | ${image.review_status}${ipSummary}${image.notes ? ` | Notes: ${image.notes}` : ""}`;
      }).join("\n")
      : "No wound photos are recorded for this patient.";
    const content = `SMARTHEAL - PATIENT PROGRESS & WOUND IP REPORT\nGenerated: ${new Date().toLocaleString(getLocale())}\n\nPatient: ${patient.name} (#${patient.id})\nAge: ${patient.age ?? "Not recorded"}\nCondition: ${patient.condition || "Not specified"}\nStatus: ${patient.status || "Not recorded"}\n\nWound cases and measurement history\n${caseSections}\n\nWound photos & IP analysis\n${photoLines}\n\nNotes: IP-derived morphometric and tissue metrics assist clinical tracking and documentation. Final clinical interpretation and treatment decisions must be made by a qualified healthcare professional.`;
    const blob = new Blob([content], { type: "text/plain" }); const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = `SmartHeal-Patient-${patient.id}-Progress-Report.txt`; a.click(); URL.revokeObjectURL(url);
    notify("Report downloaded");
  }

  if (!authReady) {
    return <main className="auth-loading" lang={language}><HeartPulse size={28} /><span>{t("Loading your workspace...")}</span><LanguageSelector /></main>;
  }
  if (!user) {
    if (!selectedPortal) {
      return <Welcome onSelectPortal={setSelectedPortal} initialError={authError} />;
    }
    return <Auth initialRole={selectedPortal} onBack={() => setSelectedPortal(null)} onAuthenticated={authenticatedUser => { setUser(authenticatedUser); setAuthError(""); }} initialError={authError} />;
  }
  if (user.role === "patient") {
    return <PatientPortal user={user} onLogout={logout} products={sampleProducts} />;
  }

  return <div className="app-shell" lang={language}>
    <aside className={`sidebar ${sidebarOpen ? "open" : ""}`}>
      <div className="brand"><div className="brand-icon"><HeartPulse size={23}/></div><div><b>SmartHeal</b><span>{t("Wound care workspace")}</span></div><button className="mobile-close" onClick={() => setSidebarOpen(false)}><X size={18}/></button></div>
      <div className="workspace-label">{t("WORKSPACE")}</div>
      <nav>{nav.map(([label, Icon]) => <button key={label} className={`nav-item ${page === label ? "active" : ""}`} onClick={() => {setPage(label);setSidebarOpen(false);}}><Icon size={18}/><span>{t(label)}</span>{label === "Notifications" && <i>{notifications.filter(n => !n.read).length}</i>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="help-card"><div className="help-icon"><ShieldCheck size={18}/></div><b>{t("Care with confidence")}</b><p>{t("Keep wound records organised and follow-ups on track.")}</p></div><button className="nav-item"><Settings size={18}/>{t("Settings")}</button><button className="nav-item" onClick={logout}><LogOut size={18}/>{t("Sign out")}</button><div className="profile-mini"><div className="avatar">{user.name.split(" ").map(part => part[0]).slice(0, 2).join("").toUpperCase()}</div><div><b>{user.name}</b><span>{user.email}</span></div><ChevronDown size={16}/></div></div>
    </aside>
    {sidebarOpen && <div className="scrim" onClick={() => setSidebarOpen(false)} />}
    <main className="main">
      <header className="topbar"><div className="top-left"><button className="menu-btn" onClick={() => setSidebarOpen(true)} aria-label={t("Open navigation")}><Menu/></button><div className="breadcrumb">{t("Workspace")} <span>/</span> <b>{t(page)}</b></div></div><div className="top-actions"><LanguageSelector/><div className="search-box"><Search size={16}/><input placeholder={t("Search patients, cases...")} value={search} onChange={e => setSearch(e.target.value)}/><kbd>⌘ K</kbd></div><button className="icon-btn notification-btn" aria-label={t("Notifications")} onClick={() => setPage("Notifications")}><Bell size={19}/><em>{notifications.filter(n=>!n.read).length}</em></button><div className="profile-menu-wrap" ref={profileMenuRef}><button className="top-avatar profile-trigger" type="button" aria-label={t("Open account menu") + ` for ${user.name}`} aria-haspopup="menu" aria-expanded={profileMenuOpen} onClick={() => setProfileMenuOpen(open => !open)}>{user.name.split(" ").map(part => part[0]).slice(0, 2).join("").toUpperCase()}</button>{profileMenuOpen && <div className="profile-dropdown" role="menu"><div className="profile-dropdown-user"><b>{user.name}</b><span>{user.email}</span></div><button type="button" role="menuitem" onClick={logout}><LogOut size={16}/>{t("Sign out")}</button></div>}</div></div></header>
      <div className="page-wrap">
        {page === "Dashboard" && <Dashboard user={user} patients={patients} cases={cases} measurements={measurements} uploads={uploads} deleteUpload={deleteUpload} deletingUploadId={deletingUploadId} setPage={setPage} addMeasurement={addMeasurement} measurementError={measurementError} savingMeasurement={savingMeasurement} onInspectUpload={(id) => { setSelectedUploadId(id); setStandaloneAnalysis(null); setPage("Image Upload"); }}/>}
        {page === "Patients" && <Patients patients={filteredPatients} addPatient={addPatient} patientFormError={patientFormError} linkPatientAccount={linkPatientAccount} linkError={linkError} linking={linking}/>}
        {page === "Doctors" && <Doctors doctors={doctors}/>}
        {page === "Wound Cases" && <Cases patients={patients} cases={cases} addCase={addCase} caseError={caseError} savingCase={savingCase}/>}
        {page === "Image Upload" && <Upload uploads={uploads} patients={patients} handleUpload={handleUpload} handleStandaloneAnalyze={handleStandaloneAnalyze} uploadError={uploadError} uploadRejection={uploadRejection} clearRejection={() => setUploadRejection(null)} uploading={uploading} selectedUploadId={selectedUploadId} setSelectedUploadId={setSelectedUploadId} standaloneAnalysis={standaloneAnalysis} standalonePreviewUrl={standalonePreviewUrl} reanalyzeUpload={reanalyzeUpload} reanalyzingId={reanalyzingId} markUploadReviewed={markUploadReviewed} deleteUpload={deleteUpload} deletingUploadId={deletingUploadId}/>}
        {page === "Healing Progress" && <Progress patients={patients} cases={cases} measurements={measurements} uploads={uploads} deleteUpload={deleteUpload} deletingUploadId={deletingUploadId} addMeasurement={addMeasurement} measurementError={measurementError} savingMeasurement={savingMeasurement} setPage={setPage} exportReport={exportReport}/>}
        {page === "Product Store" && <Store products={products} cart={cart} setCart={setCart} addToCart={addToCart} notify={notify}/>}
        {page === "Reviews" && <Reviews/>}
        {page === "Notifications" && <Notifications items={notifications} setItems={setNotifications}/>}
        {page === "Medical Reports" && <Reports patients={patients} cases={cases} measurements={measurements} uploads={uploads} exportReport={exportReport} setPage={setPage}/>}
        <footer><span>© 2026 SmartHeal · {t("Professional Wound Healing Management")}</span><span className="api-status"><i className={apiStatus.startsWith("Backend") ? "online" : ""}></i>{t(apiStatus)}</span></footer>
      </div>
    </main>
    {toast && <div className="toast"><CheckCircle2 size={17}/>{t(toast)}</div>}
  </div>;
}

function PageHeading({eyebrow, title, subtitle, action}) { return <div className="page-heading"><div><div className="eyebrow">{t(eyebrow)}</div><h1>{t(title)}</h1><p>{t(subtitle)}</p></div>{action}</div>; }
function Stat({label,value,change,icon:Icon,tone="blue"}) { return <div className="stat-card"><div className={`stat-icon ${tone}`}><Icon size={20}/></div><div className="stat-copy"><span>{t(label)}</span><strong>{value}</strong><small>{t(change)}</small></div></div>; }
function Dashboard({user,patients,cases,measurements,uploads,deleteUpload,deletingUploadId,setPage,addMeasurement,measurementError,savingMeasurement,onInspectUpload}) {
  const firstName = user.name.trim().split(/\s+/)[0];
  const pendingUploads = uploads.filter(image => image.review_status === "Pending care-team review");
  const analyzedUploads = uploads.filter(image => image.analysis);
  const avgScore = analyzedUploads.length
    ? (analyzedUploads.reduce((sum, img) => sum + Number(img.analysis?.clinical?.healing_score ?? 0), 0) / analyzedUploads.length).toFixed(1)
    : "—";
  return <><PageHeading eyebrow="CLINICAL COMMAND CENTER" title={`${t("Welcome Doctor")}, ${firstName}`} subtitle={t("Automated wound image screening, tissue segmentation, and healing analytics.")} action={<div className="head-action-group"><button className="secondary-btn" onClick={()=>setPage("Image Upload")}><Microscope size={16}/> {t("Wound IP Analyzer")}</button><button className="primary-btn" onClick={()=>setPage("Patients")}><Plus size={17}/> {t("Add patient")}</button></div>}/>
    <div className="stats-grid">
      <Stat label="Total patients" value={patients.length} change="Active clinical records" icon={Users}/>
      <Stat label="Analyzed wound scans" value={analyzedUploads.length} change={t("{count} pending review", { count: pendingUploads.length })} icon={Microscope} tone="purple"/>
      <Stat label="Avg. healing score" value={avgScore === "—" ? "—" : `${avgScore}/100`} change="IP tissue & edge composite" icon={Activity} tone="green"/>
      <Stat label="Measurements recorded" value={measurements.length} change="Clinician L × W entries" icon={ClipboardList} tone="orange"/>
    </div>
    <LongitudinalWoundGraphs photos={uploads} title="Workspace Wound Healing & Tissue Evolution"/>
    <div className="dashboard-grid">
      <section className="panel">
        <div className="panel-head"><div><h3>{t("Wound measurements")}</h3><p>{t("Log calibrated wound length and width for longitudinal tracking.")}</p></div></div>
        <MeasurementEntryForm cases={cases} patients={patients} onSubmit={addMeasurement} error={measurementError} saving={savingMeasurement} onOpenCases={()=>setPage("Wound Cases")}/>
        <WoundMeasurementList measurements={measurements} cases={cases} patients={patients}/>
      </section>
      <section className="panel">
        <div className="panel-head"><div><h3>{t("Recent wound photos")}</h3><p>{t("Validated wound scans with IP stage & score")}</p></div><button className="text-btn" onClick={()=>setPage("Image Upload")}>{t("View all")}</button></div>
        <RecentWoundPhotos uploads={uploads} patients={patients} deleteUpload={deleteUpload} deletingUploadId={deletingUploadId} onInspectUpload={onInspectUpload}/>
      </section>
    </div>
    <div className="bottom-grid"><section className="panel"><div className="panel-head"><div><h3>{t("Recent patients")}</h3><p>{t("Patients recently updated in the system")}</p></div><button className="text-btn" onClick={()=>setPage("Patients")}>{t("View patients")} <ArrowUpRight size={14}/></button></div><PatientTable patients={patients.slice(0,4)}/></section><section className="panel quick-panel"><div className="panel-head"><div><h3>{t("Quick actions")}</h3><p>{t("Common workspace tasks")}</p></div></div><div className="quick-actions"><button onClick={()=>setPage("Image Upload")}><span className="quick-icon purple"><Microscope/></span><span><b>{t("Launch Wound IP Analyzer")}</b><small>{t("Screen, segment & analyze wound photos")}</small></span><ArrowUpRight size={16}/></button><button onClick={()=>setPage("Patients")}><span className="quick-icon blue"><UserRound/></span><span><b>{t("Register patient")}</b><small>{t("Create a patient profile")}</small></span><ArrowUpRight size={16}/></button><button onClick={()=>setPage("Medical Reports")}><span className="quick-icon green"><FileText/></span><span><b>{t("Generate report")}</b><small>{t("Export patient progress")}</small></span><ArrowUpRight size={16}/></button></div></section></div>
  </>;
}
function MeasurementEntryForm({cases,patients,onSubmit,error,saving,onOpenCases}) {
  const [selectedCaseId,setSelectedCaseId] = useState("");
  useEffect(() => {
    if (selectedCaseId && cases.some(woundCase => String(woundCase.id) === selectedCaseId)) return;
    setSelectedCaseId(cases.length === 1 ? String(cases[0].id) : "");
  }, [cases,selectedCaseId]);
  if (!cases.length) {
    return <div className="empty-state"><Activity size={24}/><b>{t("Create a wound case first")}</b><span>{patients.length ? t("Measurements must be linked to a patient's wound case.") : t("Add a patient and create a wound case before recording measurements.")}</span><button type="button" className="secondary-btn" onClick={onOpenCases}>{t("Go to wound cases")}</button></div>;
  }
  return <form className="measurement-entry-form" onSubmit={onSubmit}>
    {error && <div className="auth-error form-error" role="alert">{t(error)}</div>}
    <label>{t("Wound case")}<select name="wound_case_id" required value={selectedCaseId} onChange={event => setSelectedCaseId(event.target.value)}><option value="" disabled>{t("Select a wound case")}</option>{cases.map(woundCase => {
      const patient = patients.find(item => item.id === woundCase.patient_id);
      return <option value={woundCase.id} key={woundCase.id}>{patient?.name || `${t("Patient")} #${woundCase.patient_id}`} · {t(woundCase.wound_type)} · #{woundCase.id}</option>;
    })}</select></label>
    <div className="measurement-dimensions">
      <label>{t("Length (mm)")}<input name="length_mm" type="number" min="0.1" step="0.1" required placeholder="e.g. 24.5"/></label>
      <label>{t("Width (mm)")}<input name="width_mm" type="number" min="0.1" step="0.1" required placeholder="e.g. 12"/></label>
    </div>
    <label>{t("Measurement notes")}<input name="notes" maxLength="500" placeholder={t("Optional notes")}/></label>
    <div className="form-actions"><button className="primary-btn" disabled={saving}><Activity size={16}/>{saving ? t("Saving measurement...") : t("Save measurement")}</button></div>
  </form>;
}
function WoundMeasurementList({measurements,cases,patients}) {
  if (!measurements.length) {
    return <div className="empty-state"><Activity size={24}/><b>{t("No measurements recorded yet")}</b><span>{t("No clinician-entered measurements are saved for these wound cases yet.")}</span></div>;
  }
  const grouped = new Map();
  [...measurements].sort((a,b) => new Date(b.created_at) - new Date(a.created_at)).forEach(measurement => {
    const existing = grouped.get(measurement.wound_case_id);
    if (existing) {
      if (!existing.previous) existing.previous = measurement;
    } else {
      grouped.set(measurement.wound_case_id, {latest: measurement, previous: null});
    }
  });
  return <div className="dashboard-measurement-list">{[...grouped.entries()].slice(0,5).map(([caseId,history]) => {
    const woundCase = cases.find(item => item.id === caseId);
    const patient = patients.find(item => item.id === (woundCase?.patient_id ?? history.latest.patient_id));
    return <div className="dashboard-measurement-row" key={caseId}>
      <div><b>{patient?.name || `${t("Patient")} #${history.latest.patient_id}`}</b><small>{woundCase ? t(woundCase.wound_type) : `${t("Wound case")} #${caseId}`}</small><small>{t("Latest")}: {new Date(history.latest.created_at).toLocaleDateString(getLocale())}</small>{history.previous && <small>{t("Previous measurement")}: {history.previous.length_mm} × {history.previous.width_mm} mm · {new Date(history.previous.created_at).toLocaleDateString(getLocale())}</small>}</div>
      <strong>{history.latest.length_mm} × {history.latest.width_mm} mm</strong>
    </div>;
  })}</div>;
}
function RecentWoundPhotos({uploads,patients,deleteUpload,deletingUploadId,onInspectUpload}) {
  const recentUploads = [...uploads].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0,4);
  if (!recentUploads.length) {
    return <div className="empty-state"><ImagePlus size={24}/><b>{t("No wound photos yet")}</b><span>{t("Patient-submitted wound photos will appear here.")}</span></div>;
  }
  return <div className="dashboard-photo-list">{recentUploads.map(image => {
    const patient = patients.find(item => item.id === image.patient_id);
    const patientName = patient?.name || `${t("Patient")} #${image.patient_id}`;
    const imageUrl = `/api/uploads/${encodeURIComponent(image.filename)}`;
    const score = image.analysis?.clinical?.healing_score;
    return <div className="dashboard-photo-entry" key={image.id}>
      <button type="button" className="dashboard-photo-row dashboard-photo-btn" onClick={() => onInspectUpload ? onInspectUpload(image.id) : window.open(imageUrl, "_blank")}>
        <img src={image.analysis?.generated_images?.overlay_url || imageUrl} alt={`${t("Wound photo for")} ${patientName}`}/>
        <span>
          <b>{patientName}{score !== undefined ? ` · ${t("Score")} ${score}/100` : ""}</b>
          <small>{new Date(image.created_at).toLocaleString(getLocale())}</small>
          <small>{image.analysis?.clinical?.wound_stage ? t(image.analysis.clinical.wound_stage) : t(image.review_status)}</small>
        </span>
        <Eye size={16}/>
      </button>
      <button className="icon-btn photo-delete-btn" type="button" aria-label={t("Permanently delete this photo")} title={t("Permanently delete this photo")} disabled={deletingUploadId === image.id} onClick={() => deleteUpload(image)}><Trash2 size={15}/></button>
    </div>;
  })}</div>;
}
function PatientTable({patients,showPortal=false}) { return <div className="table-wrap"><table><thead><tr><th>{t("Patient")}</th><th>{t("Wound type")}</th><th>{t("Status")}</th><th>{t("Last update")}</th>{showPortal&&<th>{t("Patient portal")}</th>}</tr></thead><tbody>{patients.length ? patients.map(p=><tr key={p.id}><td><div className="person-cell"><div className="person-avatar">{p.name.split(" ").map(x=>x[0]).slice(0,2).join("")}</div><div><b>{p.name}</b><small>{t("Patient")} #{String(p.id).slice(-4)}</small></div></div></td><td>{t(p.condition)}</td><td><Status value={p.status}/></td><td>{localizeRecordValue(p.last)}</td>{showPortal&&<td><span className={`status ${p.portal_linked?"good":""}`}><i></i>{t(p.portal_linked?"Linked":"Not linked")}</span></td>}</tr>) : <tr><td colSpan={showPortal ? 5 : 4}>{t("No patient records yet")}</td></tr>}</tbody></table></div>; }
function Status({value}) { const cls=value==="Improving"?"good":value==="Review due"?"warn":"neutral"; return <span className={`status ${cls}`}><i></i>{t(value)}</span>; }
function Patients({patients,addPatient,patientFormError}) {
  return <>
    <PageHeading eyebrow="CARE MANAGEMENT" title="Patients" subtitle="Manage patient profiles, medical details and wound care records." action={<button className="primary-btn" onClick={()=>document.getElementById("patient-form").scrollIntoView({behavior:"smooth"})}><Plus size={17}/> {t("Register patient")}</button>}/>
    <section className="panel">
      <div className="panel-head"><div><h3>{t("Patient directory")}</h3><p>{patients.length} {t("patient records shown")}</p></div><span className="select-pill"><Users size={14}/> {t("All patients")}</span></div>
      <PatientTable patients={patients} showPortal/>
    </section>
    <section className="panel form-panel" id="patient-form">
      <div className="panel-head"><div><h3>{t("Register a new patient")}</h3><p>{t("Enter basic details to create a patient record.")}</p></div></div>
      {patientFormError && <div className="auth-error form-error" role="alert">{t(patientFormError)}</div>}
      <form className="form-grid" onSubmit={addPatient}>
        <label>{t("Full name")}<input name="name" required placeholder={t("Enter patient name")}/></label>
        <label>{t("Age")}<input name="age" type="number" min="1" max="120" required placeholder={t("Age")}/></label>
        <label className="span-2">{t("Wound / condition")}<select name="condition" required><option value="">{t("Select condition")}</option><option value="Diabetic foot ulcer">{t("Diabetic foot ulcer")}</option><option value="Surgical wound">{t("Surgical wound")}</option><option value="Pressure injury">{t("Pressure injury")}</option><option value="Venous leg ulcer">{t("Venous leg ulcer")}</option><option value="Other wound">{t("Other wound")}</option></select></label>
        <div className="span-2 form-actions"><button className="primary-btn"><Plus size={16}/> {t("Save patient")}</button></div>
      </form>
    </section>
  </>;
}
function Doctors({doctors}) {
  return <>
    <PageHeading eyebrow="CARE TEAM" title="Doctor portal" subtitle="View doctor records saved in the workspace."/>
    {doctors.length ? <div className="doctor-grid">{doctors.map(doctor => <div className="panel doctor-card" key={doctor.id}>
      <div className="doctor-top"><div className="doctor-avatar">{doctor.name.split(/\s+/).slice(-1)[0].slice(0,2).toUpperCase()}</div><Stethoscope size={18} color="#3979e8"/></div>
      <h3>{doctor.name}</h3>
      <p>{t(doctor.specialty || "Not recorded")}</p>
      {doctor.email && <p>{doctor.email}</p>}
    </div>)}</div> : <section className="panel"><div className="empty-state"><Stethoscope size={24}/><b>{t("No doctor records yet")}</b><span>{t("Doctor records saved in the workspace will appear here.")}</span></div></section>}
  </>;
}
function Cases({cases,patients,addCase,caseError,savingCase}) {
  return <>
    <PageHeading eyebrow="CLINICAL WORKSPACE" title="Wound cases" subtitle="Track wound case status and keep clinical follow-ups organised."/>
    <section className="panel">
      <div className="panel-head"><div><h3>{t("Case register")}</h3><p>{t("Current patient wound case overview")}</p></div><span className="select-pill">{cases.length} {t("records")}</span></div>
      {cases.length ? <div className="table-wrap"><table><thead><tr><th>{t("Patient")}</th><th>{t("Wound type")}</th><th>{t("Status")}</th><th>{t("Record date")}</th><th>{t("Case notes")}</th></tr></thead><tbody>{cases.map(woundCase => {
        const patient = patients.find(item => item.id === woundCase.patient_id);
        return <tr key={woundCase.id}><td>{patient?.name || `${t("Patient")} #${woundCase.patient_id}`}</td><td>{t(woundCase.wound_type)}</td><td><Status value={woundCase.status}/></td><td>{new Date(woundCase.created_at).toLocaleDateString(getLocale())}</td><td>{woundCase.notes || t("Not recorded")}</td></tr>;
      })}</tbody></table></div> : <div className="empty-state"><ClipboardList size={24}/><b>{t("No wound cases have been recorded yet.")}</b><span>{t("Create a wound case for a patient to track its status here.")}</span></div>}
    </section>
    <section className="panel form-panel">
      <div className="panel-head"><div><h3>{t("Create a wound case")}</h3><p>{t("Link a wound to a patient before entering its measurements.")}</p></div></div>
      {caseError && <div className="auth-error form-error" role="alert">{t(caseError)}</div>}
      {patients.length ? <form className="form-grid" onSubmit={addCase}>
        <label>{t("Patient")}<select name="patient_id" required defaultValue=""><option value="" disabled>{t("Select a patient")}</option>{patients.map(patient=><option value={patient.id} key={patient.id}>{patient.name} · #{patient.id}</option>)}</select></label>
        <label>{t("Wound type")}<select name="wound_type" required defaultValue=""><option value="" disabled>{t("Select wound type")}</option><option value="Diabetic foot ulcer">{t("Diabetic foot ulcer")}</option><option value="Surgical wound">{t("Surgical wound")}</option><option value="Pressure injury">{t("Pressure injury")}</option><option value="Venous leg ulcer">{t("Venous leg ulcer")}</option><option value="Other wound">{t("Other wound")}</option></select></label>
        <label className="span-2">{t("Case notes")}<input name="notes" maxLength="500" placeholder={t("Optional notes")}/></label>
        <div className="span-2 form-actions"><button className="primary-btn" disabled={savingCase}><Plus size={16}/>{savingCase ? t("Saving case...") : t("Save wound case")}</button></div>
      </form> : <div className="empty-state"><Users size={24}/><b>{t("No patient records yet")}</b><span>{t("Add a patient before creating a wound case.")}</span></div>}
    </section>
  </>;
}
function Upload({
  uploads,patients,handleUpload,handleStandaloneAnalyze,uploadError,uploadRejection,clearRejection,
  uploading,selectedUploadId,setSelectedUploadId,standaloneAnalysis,standalonePreviewUrl,
  reanalyzeUpload,reanalyzingId,markUploadReviewed,deleteUpload,deletingUploadId
}) {
  const [mode, setMode] = useState("patient"); // 'patient' | 'screener'
  const [localPreview, setLocalPreview] = useState("");
  const activeUpload = uploads.find(item => item.id === selectedUploadId) || uploads.find(item => item.analysis);

  function onFilePicked(e) {
    const file = e.target.files?.[0];
    if (localPreview) URL.revokeObjectURL(localPreview);
    setLocalPreview(file ? URL.createObjectURL(file) : "");
    clearRejection();
  }

  return <>
    <PageHeading
      eyebrow="CLINICAL IMAGE PROCESSING"
      title="Wound IP Analyzer & Upload"
      subtitle="Strict wound-only validation rejects non-wound images and generates segmentation, tissue maps, heatmaps & clinical graphs."
    />

    <section className="panel upload-panel">
      <div className="ip-mode-tabs">
        <button type="button" className={mode === "patient" ? "active" : ""} onClick={() => { setMode("patient"); clearRejection(); }}>
          <UploadCloud size={15} /> {t("Upload & Save to Patient Record")}
        </button>
        <button type="button" className={mode === "screener" ? "active" : ""} onClick={() => { setMode("screener"); clearRejection(); }}>
          <Microscope size={15} /> {t("Quick Wound IP Screener (Preview Only)")}
        </button>
      </div>

      <div className="notice ip-info-banner">
        <ShieldCheck size={18}/>
        <span>
          <b>{t("Automated Wound-Only Gate Active:")}</b> {t("Every uploaded image is screened across 5 computer-vision checks (quality, clinical scene authenticity, dermal context, lesion localization, and tissue texture). Non-wound images (landscapes, documents, objects, healthy skin) are automatically rejected.")}
        </span>
      </div>

      {uploadError && <div className="auth-error form-error" role="alert">{t(uploadError)}</div>}
      <WoundRejectionCard rejection={uploadRejection} onDismiss={clearRejection} />

      {mode === "patient" ? (
        patients.length ? (
          <form className={`ip-upload-grid ${localPreview ? "" : "single"}`} onSubmit={handleUpload}>
            <div className="ip-upload-fields">
              <label>{t("Patient")}
                <select name="patient_id" required defaultValue="">
                  <option value="" disabled>{t("Select a patient")}</option>
                  {patients.map(patient=><option value={patient.id} key={patient.id}>{patient.name} · #{patient.id}</option>)}
                </select>
              </label>
              <label>{t("Wound image")} (PNG, JPG, WEBP)
                <input name="image" type="file" accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp" required onChange={onFilePicked}/>
              </label>
              <div className="measurement-dimensions">
                <label>{t("Calibration Length (mm)")} <small>{t("Optional")}</small>
                  <input name="length_mm" type="number" min="0.1" step="0.1" placeholder="e.g. 28.5"/>
                </label>
                <label>{t("Calibration Width (mm)")} <small>{t("Optional")}</small>
                  <input name="width_mm" type="number" min="0.1" step="0.1" placeholder="e.g. 19.0"/>
                </label>
              </div>
              <label>{t("Measurement notes")}
                <input name="notes" maxLength="500" placeholder={t("Optional notes")}/>
              </label>
              <div className="form-actions">
                <button className="primary-btn" disabled={uploading}>
                  <Microscope size={16}/>{uploading ? t("Screening & Processing...") : t("Screen, Analyze & Save Wound Image")}
                </button>
              </div>
            </div>
            {localPreview && (
              <div className="ip-upload-preview-box">
                <img src={localPreview} alt={t("Selected upload preview")} />
              </div>
            )}
          </form>
        ) : <div className="empty-state"><Users size={24}/><b>{t("No patient records yet")}</b><span>{t("Add a patient before uploading a wound image.")}</span></div>
      ) : (
        <form className={`ip-upload-grid ${localPreview ? "" : "single"}`} onSubmit={handleStandaloneAnalyze}>
          <div className="ip-upload-fields">
            <label>{t("Image to Screen & Analyze")} (PNG, JPG, WEBP)
              <input name="image" type="file" accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp" required onChange={onFilePicked}/>
            </label>
            <div className="measurement-dimensions">
              <label>{t("Calibration Length (mm)")} <small>{t("Optional")}</small>
                <input name="length_mm" type="number" min="0.1" step="0.1" placeholder="e.g. 28.5"/>
              </label>
              <label>{t("Calibration Width (mm)")} <small>{t("Optional")}</small>
                <input name="width_mm" type="number" min="0.1" step="0.1" placeholder="e.g. 19.0"/>
              </label>
            </div>
            <div className="form-actions">
              <button className="primary-btn" disabled={uploading}>
                <Microscope size={16}/>{uploading ? t("Running IP Pipeline...") : t("Run Wound Validation & IP Analysis")}
              </button>
            </div>
          </div>
          {localPreview && (
            <div className="ip-upload-preview-box">
              <img src={localPreview} alt={t("Selected screener preview")} />
            </div>
          )}
        </form>
      )}
    </section>

    {standaloneAnalysis && (
      <WoundAnalysisStudio
        analysis={standaloneAnalysis}
        originalImageUrl={standalonePreviewUrl}
        title="Quick Screener · Wound IP Analysis"
        subtitle={t("Real-time validation, 4 generated diagnostic outputs, and quantitative graphs")}
      />
    )}

    {!standaloneAnalysis && activeUpload?.analysis && (
      <WoundAnalysisStudio
        analysis={activeUpload.analysis}
        originalImageUrl={`/api/uploads/${encodeURIComponent(activeUpload.filename)}`}
        title={t("Wound IP Analysis · {name}", { name: patients.find(p => p.id === activeUpload.patient_id)?.name || `${t("Patient")} #${activeUpload.patient_id}` })}
        meta={{
          patientName: patients.find(p => p.id === activeUpload.patient_id)?.name,
          createdAt: activeUpload.created_at,
          symptoms: activeUpload.symptoms,
          painLevel: activeUpload.pain_level,
          notes: activeUpload.notes,
        }}
      />
    )}

    <section className="panel upload-panel">
      <div className="panel-head">
        <div>
          <h3>{t("Saved Wound Photo Submissions")}</h3>
          <p>{t("Click \"Inspect IP\" on any record to view its 4 generated diagnostic images, RGB histogram & tissue breakdown.")}</p>
        </div>
        <span className="select-pill">{uploads.length} {t("records")}</span>
      </div>
      <div className="upload-list">
        {uploads.length ? uploads.map(image => {
          const patient = patients.find(item => item.id === image.patient_id);
          const a = image.analysis;
          const isSelected = activeUpload?.id === image.id && !standaloneAnalysis;
          return <div className={`upload-row ${isSelected ? "is-selected" : ""}`} key={image.id}>
            <img className="upload-thumb" src={a?.generated_images?.overlay_url || `/api/uploads/${encodeURIComponent(image.filename)}`} alt={t("Wound thumbnail")} />
            <div className="upload-review-details">
              <b>
                {patient?.name || `${t("Patient")} #${image.patient_id}`} · {t(image.review_status)}
                {a && <span className="ip-inline-badge">{t(a.clinical?.wound_stage)} · {a.clinical?.healing_score}/100</span>}
              </b>
              <small>
                {new Date(image.created_at).toLocaleString(getLocale())}
                {a ? ` · ${t("Est.")} ${a.morphometrics?.estimated_length_mm} × ${a.morphometrics?.estimated_width_mm} ${t("mm")} (${a.morphometrics?.estimated_area_mm2} ${t("mm²")}) · ${t("Conf")} ${a.confidence}%` : ""}
              </small>
              {image.symptoms && <small>{t("Symptoms reported:")} {image.symptoms.split(",").map(value => t(value.trim())).join(", ")}</small>}
              {image.pain_level !== null && image.pain_level !== undefined && <small>{t("Pain level reported:")} {image.pain_level}/5</small>}
              {image.notes && <small>{image.notes}</small>}
            </div>
            <div className="upload-row-actions">
              {a ? (
                <button className="primary-btn" type="button" onClick={() => { setSelectedUploadId(image.id); }}>
                  <Microscope size={14}/> {t("Inspect IP")}
                </button>
              ) : (
                <button className="secondary-btn" type="button" disabled={reanalyzingId === image.id} onClick={() => reanalyzeUpload(image.id)}>
                  <RefreshCw size={14}/> {reanalyzingId === image.id ? t("Analyzing...") : t("Run IP Analysis")}
                </button>
              )}
              <a className="secondary-btn" href={`/api/uploads/${encodeURIComponent(image.filename)}`} target="_blank" rel="noreferrer"><Eye size={14}/> {t("View photo")}</a>
              {image.review_status === "Pending care-team review" && <button className="secondary-btn" type="button" onClick={() => markUploadReviewed(image.id)}>{t("Mark reviewed")}</button>}
              <button className="secondary-btn photo-delete-btn" type="button" disabled={deletingUploadId === image.id} onClick={() => deleteUpload(image)}><Trash2 size={14}/>{deletingUploadId === image.id ? t("Deleting...") : t("Delete")}</button>
            </div>
          </div>;
        }) : <div className="empty-state"><ImagePlus size={26}/><b>{t("No photos to review")}</b><span>{t("Patient photo submissions will appear here.")}</span></div>}
      </div>
    </section>
  </>;
}
function Progress({patients,cases,measurements,uploads,deleteUpload,deletingUploadId,addMeasurement,measurementError,savingMeasurement,setPage,exportReport}) {
  const pendingUploads = uploads.filter(image => image.review_status === "Pending care-team review");
  return <>
    <PageHeading eyebrow="OUTCOME TRACKING" title="Healing progress" subtitle="Quantitative wound IP area & tissue trends alongside clinician measurements."/>
    <div className="stats-grid">
      <Stat label="Total patients" value={patients.length} change="Patient records" icon={Users}/>
      <Stat label="Wound photos" value={uploads.length} change="Validated wound scans" icon={ImagePlus} tone="purple"/>
      <Stat label="Measurements recorded" value={measurements.length} change="Length and width entered" icon={Activity} tone="green"/>
      <Stat label="Photos awaiting review" value={pendingUploads.length} change="Pending care-team review" icon={CalendarDays} tone="orange"/>
    </div>
    <LongitudinalWoundGraphs photos={uploads} title="Automated IP Healing & Tissue Composition Graphs"/>
    <MeasurementTrendChart cases={cases} patients={patients} measurements={measurements} setPage={setPage}/>
    <section className="panel">
      <div className="panel-head"><div><h3>{t("Wound measurements")}</h3><p>{t("Recorded wound length and width; no healing percentage is estimated.")}</p></div></div>
      <MeasurementEntryForm cases={cases} patients={patients} onSubmit={addMeasurement} error={measurementError} saving={savingMeasurement} onOpenCases={()=>setPage("Wound Cases")}/>
      <WoundMeasurementList measurements={measurements} cases={cases} patients={patients}/>
    </section>
    <PatientReportPreview patients={patients} cases={cases} measurements={measurements} uploads={uploads} exportReport={exportReport} setPage={setPage} title="Patient healing progress report"/>
    <section className="panel">
      <div className="panel-head"><div><h3>{t("Recent wound photos")}</h3><p>{t("Actual photos submitted to patient records")}</p></div></div>
      <RecentWoundPhotos uploads={uploads} patients={patients} deleteUpload={deleteUpload} deletingUploadId={deletingUploadId}/>
    </section>
    <section className="panel">
      <div className="panel-head"><div><h3>{t("Patient healing timeline")}</h3><p>{t("Latest recorded status by patient")}</p></div></div>
      <PatientTable patients={patients}/>
    </section>
  </>;
}
function MeasurementTrendChart({cases,patients,measurements,setPage}) {
  if (!patients.length) {
    return <section className="panel"><div className="empty-state"><Users size={24}/><b>{t("No patient records yet")}</b><span>{t("Patient-specific healing progress will appear here after patient records are added.")}</span></div></section>;
  }
  return <div className="patient-progress-list">
    {patients.map(patient => {
      const patientCases = cases.filter(woundCase => woundCase.patient_id === patient.id);
      return <section className="panel healing-progress-panel patient-progress-card" key={patient.id}>
        <div className="panel-head"><div><h3>{patient.name} · {t("Patient")} #{patient.id}</h3><p>{t(patient.condition || "Not specified")} · {t(patient.status)}</p></div></div>
        {patientCases.length ? patientCases.map(woundCase => <WoundCaseProgressChart
          key={woundCase.id}
          woundCase={woundCase}
          patient={patient}
          measurements={measurements.filter(measurement => measurement.wound_case_id === woundCase.id)}
        />) : <div className="empty-state"><Activity size={24}/><b>{t("No wound cases are recorded for this patient. Healing trend not assessed.")}</b><button type="button" className="secondary-btn" onClick={() => setPage("Wound Cases")}>{t("Go to wound cases")}</button></div>}
      </section>;
    })}
  </div>;
}
function WoundCaseProgressChart({woundCase,patient,measurements}) {
  const chartData = [...measurements]
    .sort((a,b) => new Date(a.created_at) - new Date(b.created_at))
    .map((measurement,index) => ({
      ...measurement,
      label: t("Visit {number}", { number: index + 1 }),
      area: measurement.length_mm * measurement.width_mm,
    }));
  const latestMeasurement = chartData[chartData.length - 1];
  const isDemo = patient.name?.startsWith("DEMO PATIENT") || woundCase.notes?.startsWith("DEMO DATA ONLY:");
  const fillId = `healingProgressAreaFill-${woundCase.id}`;
  return <div className="patient-progress-case">
    <div className="patient-progress-case-heading">
      <h4>{t(chartData.length === 1 ? "Baseline wound measurement" : "Wound measurement trend")} · {t(woundCase.wound_type)} · #{woundCase.id}</h4>
      {isDemo && <span className="healing-progress-demo-badge">{t("DEMO")} · {t("Sample values · not patient data")}</span>}
    </div>
    {chartData.length ? <>
      <div className="healing-progress-chart-summary">
        <div><span>{t("Latest recorded area")}</span><b>{latestMeasurement.area.toLocaleString(getLocale())} <small>mm²</small></b></div>
        <span>{t("Last recorded {date}", { date: new Date(latestMeasurement.created_at).toLocaleString(getLocale()) })}</span>
      </div>
      <div className="healing-progress-chart">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
            <defs><linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={isDemo ? "#d39a43" : "#4a8de8"} stopOpacity={0.22}/><stop offset="95%" stopColor={isDemo ? "#d39a43" : "#4a8de8"} stopOpacity={0.01}/></linearGradient></defs>
            <CartesianGrid strokeDasharray="3 5" vertical={false} stroke="#edf1f6"/>
            <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "#8995a7", fontSize: 10 }}/>
            <YAxis unit=" mm²" axisLine={false} tickLine={false} width={66} tick={{ fill: "#8995a7", fontSize: 10 }}/>
            <Tooltip
              labelFormatter={(_,payload) => payload?.[0]?.payload?.created_at ? new Date(payload[0].payload.created_at).toLocaleString(getLocale()) : ""}
              formatter={(value,item,payload) => [`${Number(value).toLocaleString(getLocale())} mm² · ${payload.payload.length_mm} × ${payload.payload.width_mm} mm`, t("Approx. area")]}
            />
            <Area type="monotone" dataKey="area" stroke={isDemo ? "#b77b21" : "#3979e8"} strokeWidth={2.5} fill={`url(#${fillId})`} dot={{ r: 3, fill: isDemo ? "#b77b21" : "#3979e8", strokeWidth: 0 }} activeDot={{ r: 5 }}/>
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <p className="healing-progress-disclaimer">{t(isDemo ? "Illustrative sample values only. They are not patient measurements, a healing prediction, or medical advice." : chartData.length === 1 ? "Only one visit is recorded. Add a later clinician-measured length and width to assess change; healing progress is not established by one reading." : "Area is a simple estimate from dimensions entered by your care team. It is not an automated wound diagnosis.")}</p>
    </> : <div className="empty-state"><Activity size={24}/><b>{t("No measurements recorded yet")}</b><span>{t("No clinician-entered measurements are recorded for this wound case. Healing trend not assessed.")}</span></div>}
  </div>;
}
function Store({products,cart,setCart,addToCart,notify}) {
  const [recipient, setRecipient] = useState("");
  const [address, setAddress] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("UPI / QR");
  const [lastOrder, setLastOrder] = useState(null);

  const groupedCart = useMemo(() => {
    const map = new Map();
    cart.forEach(item => {
      const existing = map.get(item.id);
      if (existing) existing.quantity += 1;
      else map.set(item.id, { ...item, quantity: 1 });
    });
    return [...map.values()];
  }, [cart]);

  const subtotal = groupedCart.reduce((sum, item) => sum + item.price * item.quantity, 0);

  function updateQty(product, delta) {
    if (delta < 0) {
      const idx = cart.findIndex(item => item.id === product.id);
      if (idx !== -1) {
        const next = [...cart];
        next.splice(idx, 1);
        setCart(next);
      }
    } else if (product.quantity < product.stock) {
      setCart(old => [...old, product]);
    }
  }

  function removeItem(productId) {
    setCart(old => old.filter(item => item.id !== productId));
  }

  function buyNow(product) {
    addToCart(product);
    setLastOrder(null);
    window.setTimeout(() => {
      document.getElementById("store-checkout-panel")?.scrollIntoView({ behavior: "smooth" });
    }, 60);
  }

  function placeOrder(e) {
    e.preventDefault();
    if (!groupedCart.length) return;
    const order = {
      id: `SH-${Math.floor(100000 + Math.random() * 900000)}`,
      recipient: recipient.trim() || "Clinic Order",
      address: address.trim(),
      paymentMethod,
      items: groupedCart,
      total: subtotal,
      placedAt: new Date().toLocaleString(getLocale()),
    };
    setLastOrder(order);
    setCart([]);
    setRecipient("");
    setAddress("");
    if (notify) notify(t("Order placed successfully"));
  }

  return <>
    <PageHeading eyebrow="SUPPLY MANAGEMENT" title="Wound-care product store" subtitle="Browse wound-care supplies, add to cart, and place quick clinic or patient orders." action={<div className="cart-pill"><ShoppingCart size={17}/> {cart.length} {t("items")} · ₹{subtotal.toLocaleString(getLocale())}</div>}/>

    {lastOrder && (
      <section className="panel order-receipt-card" role="status">
        <div className="order-receipt-head">
          <CheckCircle2 size={22} />
          <div>
            <b>{t("Order Confirmed")} · #{lastOrder.id}</b>
            <small>{lastOrder.placedAt} · {lastOrder.recipient} · {lastOrder.paymentMethod}</small>
          </div>
          <strong>₹{lastOrder.total.toLocaleString(getLocale())}</strong>
        </div>
        <div className="order-receipt-items">
          {lastOrder.items.map(item => (
            <span key={item.id}>{t(item.name)} × {item.quantity} (₹{(item.price * item.quantity).toLocaleString(getLocale())})</span>
          ))}
        </div>
      </section>
    )}

    {products.length ? <div className="product-grid">{products.map(product => <div className="panel product-card" key={product.id}>
      <div className="product-art"><Package size={34}/><span>{t(product.category)}</span></div>
      <div className="product-info">
        <small>{t(product.category)}</small>
        <h3>{t(product.name)}</h3>
        <div className="product-bottom"><b>₹{product.price.toLocaleString(getLocale())}</b><span>{product.stock} {t("in stock")}</span></div>
        <div className="product-actions-row">
          <button type="button" className="secondary-btn" onClick={()=>addToCart(product)}><Plus size={15}/> {t("Add to cart")}</button>
          <button type="button" className="primary-btn" onClick={()=>buyNow(product)}><ShoppingCart size={15}/> {t("Buy Now")}</button>
        </div>
      </div>
    </div>)}</div> : <section className="panel"><div className="empty-state"><Package size={24}/><b>{t("No products have been added to the catalogue.")}</b><span>{t("Saved product records will appear here.")}</span></div></section>}

    {groupedCart.length > 0 && (
      <section className="panel cart-panel" id="store-checkout-panel">
        <div className="panel-head">
          <div><h3>{t("Your cart")}</h3><p>{cart.length} {t("items selected")}</p></div>
          <b>{t("Subtotal")}: ₹{subtotal.toLocaleString(getLocale())}</b>
        </div>
        {groupedCart.map(product => (
          <div className="cart-row" key={product.id}>
            <div>
              <b>{t(product.name)}</b>
              <small> ₹{product.price.toLocaleString(getLocale())} {t("each")}</small>
            </div>
            <div className="patient-cart-controls">
              <button type="button" onClick={() => updateQty(product, -1)}>−</button>
              <span>{product.quantity}</span>
              <button type="button" onClick={() => updateQty(product, 1)} disabled={product.quantity >= product.stock}>+</button>
              <b style={{ minWidth: 64, textAlign: "right" }}>₹{(product.price * product.quantity).toLocaleString(getLocale())}</b>
              <button type="button" className="patient-cart-remove" onClick={() => removeItem(product.id)}>{t("Remove")}</button>
            </div>
          </div>
        ))}
        <form className="checkout-form-box form-grid" onSubmit={placeOrder}>
          <label>{t("Recipient Name")}<input required value={recipient} onChange={e => setRecipient(e.target.value)} placeholder={t("Enter name or clinic ward")} /></label>
          <label>{t("Payment Method")}
            <select value={paymentMethod} onChange={e => setPaymentMethod(e.target.value)}>
              <option value="UPI / QR">UPI / QR</option>
              <option value="Cash on Delivery">{t("Cash on Delivery")}</option>
              <option value="Clinic Billing">{t("Clinic Billing")}</option>
            </select>
          </label>
          <label className="span-2">{t("Delivery Address")}<input required value={address} onChange={e => setAddress(e.target.value)} placeholder={t("Enter clinic or patient delivery address")} /></label>
          <div className="span-2 form-actions">
            <button type="submit" className="primary-btn"><CheckCircle2 size={16}/> {t("Place Order")} · ₹{subtotal.toLocaleString(getLocale())}</button>
          </div>
        </form>
      </section>
    )}
  </>;
}
function Reviews() { return <>
  <PageHeading eyebrow="FEEDBACK" title="Reviews & feedback" subtitle="Review patient experience feedback and care-team ratings."/>
  <div className="notice"><AlertCircle size={18}/><span>{t("The ratings and comments below are example content, not real patient feedback.")}</span></div>
  <div className="review-summary panel"><div><strong>4.8</strong><div className="stars">★★★★★</div><span>{t("Average care experience rating")}</span></div><div className="rating-bars">{[["5 stars",82],["4 stars",14],["3 stars",3],["2 stars",1]].map(([label,value])=><div className="rating-line" key={label}><span>{t(label)}</span><div><i style={{width:`${value}%`}}/></div><b>{value}%</b></div>)}</div></div>
  <div className="review-grid">{[["Patient family","The follow-up reminders helped us stay organised.","5.0","2 days ago"],["Patient","The care team explained each step clearly.","4.8","4 days ago"],["Patient family","The progress records were easy to understand.","4.7","1 week ago"]].map((review,index)=><div className="panel review-card" key={index}><div className="review-top"><div className="person-avatar">{t(review[0])[0]}</div><span className="stars">★★★★★</span></div><b>{t(review[0])}</b><p>“{t(review[1])}”</p><small>{t(review[3])} · {t("Rating")} {review[2]}</small></div>)}</div>
</>; }
function Notifications({items,setItems}) {
  const hasUnread = items.some(item => !item.read);
  return <>
    <PageHeading eyebrow="UPDATES" title="Notifications" subtitle="Stay up to date with patient activity, reminders and reports." action={hasUnread && <button className="secondary-btn" onClick={()=>setItems(old=>old.map(item=>({...item,read:true})))}>{t("Mark all as read")}</button>}/>
    <section className="panel notification-list">
      {items.length ? items.map(item=><div className={`notification-row ${item.read?"read":""}`} key={item.id}><div className="notification-icon"><Bell size={18}/></div><div><b>{t(item.title)}</b><p>{t(item.body)}</p><small>{t(item.time)}</small></div>{!item.read&&<button className="text-btn" onClick={()=>setItems(old=>old.map(current=>current.id===item.id?{...current,read:true}:current))}>{t("Mark read")}</button>}</div>) : <div className="empty-state"><Bell size={24}/><b>{t("No notifications yet")}</b><span>{t("Notifications from saved workspace records will appear here.")}</span></div>}
    </section>
  </>;
}
function Reports({patients,cases,measurements,uploads,exportReport,setPage}) {
  return <>
    <PageHeading eyebrow="DOCUMENT CENTRE" title="Medical reports" subtitle="Prepare and export patient summaries and wound progress records."/>
    <PatientReportPreview patients={patients} cases={cases} measurements={measurements} uploads={uploads} exportReport={exportReport} setPage={setPage} title="Report preview"/>
    <div className="notice"><AlertCircle size={18}/><span>{t("Reports are administrative summaries. Clinical interpretation, diagnosis and treatment decisions must be made by a qualified healthcare professional.")}</span></div>
  </>;
}
function PatientReportPreview({patients,cases,measurements,uploads,exportReport,setPage,title}) {
  const [selectedPatientId, setSelectedPatientId] = useState("");
  useEffect(() => {
    if (patients.length && !patients.some(item => String(item.id) === selectedPatientId)) {
      setSelectedPatientId(String(patients[0].id));
    }
  }, [patients,selectedPatientId]);
  const patient = patients.find(item => String(item.id) === selectedPatientId);
  const patientCases = cases.filter(woundCase => woundCase.patient_id === patient?.id);
  const patientCaseIds = new Set(patientCases.map(woundCase => woundCase.id));
  const patientMeasurements = measurements.filter(measurement => patientCaseIds.has(measurement.wound_case_id));
  const patientUploads = uploads.filter(image => image.patient_id === patient?.id);
  return <>
    <section className="panel">
      <div className="panel-head"><div><h3>{t(title)}</h3><p>{t("Choose one patient to preview their saved wound case, measurements, and photo records.")}</p></div><div className="report-preview-actions"><span className="select-pill">{patient ? `1 ${t("record")}` : `0 ${t("records")}`}</span><button className="secondary-btn" disabled={!patient} onClick={() => exportReport(patient.id)}><Download size={15}/> {t("Download report")}</button></div></div>
      <label className="report-patient-select">{t("Patient")}<select aria-label={t("Patient")} value={selectedPatientId} onChange={event => setSelectedPatientId(event.target.value)}><option value="">{t("Select a patient")}</option>{patients.map(item => <option value={item.id} key={item.id}>{item.name} · #{item.id}</option>)}</select></label>
      {patient ? <>
        <PatientTable patients={[patient]}/>
        <div className="report-preview-details">
          <section>
            <h4>{t("Wound cases and measurement history")}</h4>
            {patientCases.length ? patientCases.map(woundCase => {
              const caseMeasurements = patientMeasurements
                .filter(measurement => measurement.wound_case_id === woundCase.id)
                .sort((a,b) => new Date(a.created_at) - new Date(b.created_at));
              return <article className="report-preview-record" key={woundCase.id}>
                <b>{t(woundCase.wound_type)} · #{woundCase.id}</b>
                <small>{t("Status")}: {t(woundCase.status)} · {new Date(woundCase.created_at).toLocaleDateString(getLocale())}</small>
                {woundCase.notes && <small>{woundCase.notes}</small>}
                {caseMeasurements.length ? caseMeasurements.map((measurement,index) => <div className="report-preview-measurement" key={measurement.id}>
                  <span>{t("Visit {number}", { number: index + 1 })} · {new Date(measurement.created_at).toLocaleDateString(getLocale())} · {measurement.length_mm} × {measurement.width_mm} mm</span>
                  <strong>{(measurement.length_mm * measurement.width_mm).toLocaleString(getLocale())} mm²</strong>
                </div>) : <p>{t("No clinician-entered measurements are recorded for this wound case. Healing trend not assessed.")}</p>}
              </article>;
            }) : <div className="empty-state"><Activity size={24}/><b>{t("No wound cases are recorded for this patient. Healing trend not assessed.")}</b><button type="button" className="secondary-btn" onClick={() => setPage("Wound Cases")}>{t("Go to wound cases")}</button></div>}
          </section>
          <section>
            <h4>{t("Wound photos")} &amp; {t("IP Analysis")}</h4>
            {patientUploads.length ? patientUploads.map(image => <article className="report-preview-record" key={image.id}>
              <b>{new Date(image.created_at).toLocaleString(getLocale())}</b>
              <small>{t(image.review_status)}</small>
              {image.analysis && (
                <small>
                  {t("Stage")}: {t(image.analysis.clinical?.wound_stage)} · {t("Healing Score")}: {image.analysis.clinical?.healing_score}/100 · {t("Confidence")}: {image.analysis.confidence}% · {t("Est. Area")}: {image.analysis.morphometrics?.estimated_area_mm2} {t("mm²")} · {t("Granulation")} {image.analysis.tissue?.granulation_pct}% / {t("Slough")} {image.analysis.tissue?.slough_pct}% / {t("Necrotic")} {image.analysis.tissue?.necrotic_pct}%
                </small>
              )}
              {image.notes && <small>{image.notes}</small>}
            </article>) : <p>{t("No wound photos are recorded for this patient.")}</p>}
          </section>
        </div>
      </> : <div className="empty-state"><FileText size={24}/><b>{t("Select a patient to preview a single-patient report.")}</b><span>{t("The report includes only saved records and will not estimate missing wound progress.")}</span></div>}
    </section>
  </>;
}

export default App;
