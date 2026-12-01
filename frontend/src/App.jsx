import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity, Bell, CalendarDays, ChevronDown, ClipboardList, FileText, HeartPulse,
  LayoutDashboard, LogOut, Menu, Package, Search, Settings, ShieldCheck, Stethoscope,
  UserRound, Users, UploadCloud, X, Plus, ArrowUpRight, Clock3, CheckCircle2,
  AlertCircle, Download, Eye, ShoppingCart, Star, ImagePlus, Trash2
} from "lucide-react";
import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
  BarChart, Bar
} from "recharts";
import { api } from "./services/api";
import Auth from "./Auth";
import PatientPortal from "./PatientPortal";
import Welcome from "./Welcome";
import { LanguageSelector, getLocale, localizeRecordValue, t, useLanguage } from "./i18n";

const nav = [
  ["Dashboard", LayoutDashboard], ["Patients", Users], ["Doctors", Stethoscope],
  ["Wound Cases", ClipboardList], ["Image Upload", UploadCloud], ["Healing Progress", Activity],
  ["Product Store", Package], ["Reviews", Star], ["Notifications", Bell], ["Medical Reports", FileText]
];
const sampleTrend = [
  { week: "Week 1", progress: 22 }, { week: "Week 2", progress: 31 },
  { week: "Week 3", progress: 39 }, { week: "Week 4", progress: 52 },
  { week: "Week 5", progress: 64 }, { week: "Week 6", progress: 73 }
];
const samplePatients = [
  { id: 1, name: "Aarav Sharma", age: 58, condition: "Diabetic foot ulcer", status: "Monitoring", last: "Today" },
  { id: 2, name: "Meera Patil", age: 46, condition: "Surgical wound", status: "Improving", last: "Yesterday" },
  { id: 3, name: "Rohan Desai", age: 67, condition: "Pressure injury", status: "Review due", last: "2 days ago" },
  { id: 4, name: "Ananya Kulkarni", age: 39, condition: "Venous leg ulcer", status: "Improving", last: "3 days ago" }
];
const sampleDoctors = [
  { id: 1, name: "Dr. Neha Joshi", specialty: "Wound Care Specialist", patients: 24, rating: "4.9" },
  { id: 2, name: "Dr. Arjun Mehta", specialty: "General Surgeon", patients: 18, rating: "4.8" },
  { id: 3, name: "Dr. Sara Khan", specialty: "Dermatologist", patients: 15, rating: "4.7" }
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
  const [linking, setLinking] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [search, setSearch] = useState("");
  const [patients, setPatients] = useState(samplePatients);
  const [doctors] = useState(sampleDoctors);
  const [products] = useState(sampleProducts);
  const [notifications, setNotifications] = useState([
    { id: 1, title: "Follow-up reminder", body: "Aarav Sharma is due for a wound review.", time: "10 min ago", read: false },
    { id: 2, title: "New patient registered", body: "Meera Patil was added to patient records.", time: "1 hour ago", read: false },
    { id: 3, title: "Report ready", body: "Weekly healing summary is ready to view.", time: "Yesterday", read: true }
  ]);
  const [cart, setCart] = useState([]);
  const [toast, setToast] = useState("");
  const [uploads, setUploads] = useState([]);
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
      .then(r => { if (Array.isArray(r.data) && r.data.length) setPatients(r.data); })
      .catch(() => setApiStatus("Backend unavailable"));
    api.get("/uploads")
      .then(r => { if (Array.isArray(r.data)) setUploads(r.data); })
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
    setUploading(true);
    try {
      const response = await api.post("/uploads", data);
      const patient = patients.find(item => item.id === Number(data.get("patient_id")));
      setUploads(old => [{
        id: response.data.id,
        name: file.name,
        size: `${(file.size / 1024).toFixed(0)} KB`,
        date: new Date(response.data.created_at).toLocaleDateString(getLocale()),
        patient: patient?.name || t("Patient record"),
        dimensions: response.data.length_mm && response.data.width_mm
          ? `${response.data.length_mm} × ${response.data.width_mm} mm`
          : "No dimensions recorded"
      }, ...old]);
      form.reset();
      notify("Wound image and measurements saved to the patient record");
    } catch (error) {
      setUploadError(error.response?.data?.error || "Could not save this wound image. Please try again.");
    } finally {
      setUploading(false);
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
  function exportReport() {
    const content = `SMARTHEAL - WOUND HEALING PROGRESS REPORT\\nGenerated: ${new Date().toLocaleString(getLocale())}\\n\\nPatients: ${patients.length}\\nActive wound cases: ${patients.length}\\nProducts in catalogue: ${products.length}\\n\\nPatient summary\\n${patients.map(p => `${p.name} | Age ${p.age} | ${p.condition} | ${p.status}`).join("\\n")}\\n\\nNote: This report is for record-keeping only and is not a medical diagnosis.`;
    const blob = new Blob([content], { type: "text/plain" }); const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = "SmartHeal-Progress-Report.txt"; a.click(); URL.revokeObjectURL(url);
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
    return <PatientPortal user={user} onLogout={logout} products={products} />;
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
        {page === "Dashboard" && <Dashboard user={user} patients={patients} uploads={uploads} setPage={setPage}/>}
        {page === "Patients" && <Patients patients={filteredPatients} addPatient={addPatient} patientFormError={patientFormError} linkPatientAccount={linkPatientAccount} linkError={linkError} linking={linking}/>}
        {page === "Doctors" && <Doctors doctors={doctors}/>}
        {page === "Wound Cases" && <Cases patients={patients}/>}
        {page === "Image Upload" && <Upload uploads={uploads} patients={patients} handleUpload={handleUpload} uploadError={uploadError} uploading={uploading} markUploadReviewed={markUploadReviewed}/>}
        {page === "Healing Progress" && <Progress patients={patients}/>}
        {page === "Product Store" && <Store products={products} cart={cart} addToCart={addToCart}/>}
        {page === "Reviews" && <Reviews/>}
        {page === "Notifications" && <Notifications items={notifications} setItems={setNotifications}/>}
        {page === "Medical Reports" && <Reports patients={patients} exportReport={exportReport}/>}
        <footer><span>© 2026 SmartHeal · {t("Professional Wound Healing Management")}</span><span className="api-status"><i className={apiStatus.startsWith("Backend") ? "online" : ""}></i>{t(apiStatus)}</span></footer>
      </div>
    </main>
    {toast && <div className="toast"><CheckCircle2 size={17}/>{t(toast)}</div>}
  </div>;
}

function PageHeading({eyebrow, title, subtitle, action}) { return <div className="page-heading"><div><div className="eyebrow">{t(eyebrow)}</div><h1>{t(title)}</h1><p>{t(subtitle)}</p></div>{action}</div>; }
function Stat({label,value,change,icon:Icon,tone="blue"}) { return <div className="stat-card"><div className={`stat-icon ${tone}`}><Icon size={20}/></div><div className="stat-copy"><span>{t(label)}</span><strong>{value}</strong><small>{t(change)}</small></div><ArrowUpRight className="stat-arrow" size={17}/></div>; }
function Dashboard({user,patients,uploads,setPage}) {
  const firstName = user.name.trim().split(/\s+/)[0];
  return <><PageHeading eyebrow="OVERVIEW" title={`${t("Good morning")}, ${firstName}`} subtitle="Here’s what’s happening across your wound care workspace today." action={<button className="primary-btn" onClick={()=>setPage("Patients")}><Plus size={17}/> {t("Add patient")}</button>}/>
    <div className="stats-grid"><Stat label="Total patients" value={patients.length+124} change="+8.2% this month" icon={Users}/><Stat label="Active wound cases" value="86" change="+4.6% this month" icon={ClipboardList} tone="purple"/><Stat label="Healing well" value="72%" change="+6.4% this month" icon={Activity} tone="green"/><Stat label="Reviews due" value="12" change="Needs attention" icon={CalendarDays} tone="orange"/></div>
    <div className="dashboard-grid"><section className="panel chart-panel"><div className="panel-head"><div><h3>{t("Healing progress overview")}</h3><p>{t("Average recorded progress over the last 6 weeks")}</p></div><span className="select-pill">{t("Last 6 weeks")} <ChevronDown size={14}/></span></div><div className="chart-legend"><i></i> {t("Average progress")}</div><div className="chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={sampleTrend} margin={{top:12,right:12,left:-20,bottom:0}}><defs><linearGradient id="progressFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#3979e8" stopOpacity={.22}/><stop offset="95%" stopColor="#3979e8" stopOpacity={0}/></linearGradient></defs><CartesianGrid strokeDasharray="3 5" vertical={false} stroke="#edf1f6"/><XAxis dataKey="week" tickFormatter={value => t(value)} axisLine={false} tickLine={false} tick={{fill:"#8995a7",fontSize:11}}/><YAxis axisLine={false} tickLine={false} tick={{fill:"#8995a7",fontSize:11}} tickFormatter={v=>`${v}%`}/><Tooltip formatter={v=>[`${v}%`,t("Progress")]}/><Area type="monotone" dataKey="progress" stroke="#3979e8" strokeWidth={3} fill="url(#progressFill)" activeDot={{r:5}}/></AreaChart></ResponsiveContainer></div></section>
    <section className="panel activity-panel"><div className="panel-head"><div><h3>{t("Recent activity")}</h3><p>{t("Latest updates from your workspace")}</p></div><button className="text-btn">{t("View all")}</button></div><ActivityItem color="blue" icon={UserRound} title="New patient registered" detail="Meera Patil was added to records" time="10:42 AM"/><ActivityItem color="green" icon={CheckCircle2} title="Wound review completed" detail="Aarav Sharma · Case #WH-1042" time="09:30 AM"/><ActivityItem color="purple" icon={ImagePlus} title="New wound images uploaded" detail="2 images added to Case #WH-1038" time="Yesterday"/><ActivityItem color="orange" icon={FileText} title="Progress report generated" detail="Weekly report · 12 patients" time="Yesterday"/></section></div>
    <div className="bottom-grid"><section className="panel"><div className="panel-head"><div><h3>{t("Recent patients")}</h3><p>{t("Patients recently updated in the system")}</p></div><button className="text-btn" onClick={()=>setPage("Patients")}>{t("View patients")} <ArrowUpRight size={14}/></button></div><PatientTable patients={patients.slice(0,4)}/></section><section className="panel quick-panel"><div className="panel-head"><div><h3>{t("Quick actions")}</h3><p>{t("Common workspace tasks")}</p></div></div><div className="quick-actions"><button onClick={()=>setPage("Patients")}><span className="quick-icon blue"><UserRound/></span><span><b>{t("Register patient")}</b><small>{t("Create a patient profile")}</small></span><ArrowUpRight size={16}/></button><button onClick={()=>setPage("Image Upload")}><span className="quick-icon purple"><UploadCloud/></span><span><b>{t("Upload wound image")}</b><small>{t("Add a progress photo")}</small></span><ArrowUpRight size={16}/></button><button onClick={()=>setPage("Medical Reports")}><span className="quick-icon green"><FileText/></span><span><b>{t("Generate report")}</b><small>{t("Export patient progress")}</small></span><ArrowUpRight size={16}/></button></div></section></div>
  </>;
}
function ActivityItem({color,icon:Icon,title,detail,time}) { return <div className="activity-item"><div className={`activity-icon ${color}`}><Icon size={16}/></div><div className="activity-text"><b>{t(title)}</b><span>{t(detail)}</span></div><time>{t(time)}</time></div>; }
function PatientTable({patients,showPortal=false}) { return <div className="table-wrap"><table><thead><tr><th>{t("Patient")}</th><th>{t("Wound type")}</th><th>{t("Status")}</th><th>{t("Last update")}</th>{showPortal&&<th>{t("Patient portal")}</th>}</tr></thead><tbody>{patients.map(p=><tr key={p.id}><td><div className="person-cell"><div className="person-avatar">{p.name.split(" ").map(x=>x[0]).slice(0,2).join("")}</div><div><b>{p.name}</b><small>{t("Patient")} #{String(p.id).slice(-4)}</small></div></div></td><td>{t(p.condition)}</td><td><Status value={p.status}/></td><td>{localizeRecordValue(p.last)}</td>{showPortal&&<td><span className={`status ${p.portal_linked?"good":""}`}><i></i>{t(p.portal_linked?"Linked":"Not linked")}</span></td>}</tr>)}</tbody></table></div>; }
function Status({value}) { const cls=value==="Improving"?"good":value==="Review due"?"warn":"neutral"; return <span className={`status ${cls}`}><i></i>{t(value)}</span>; }
function Patients({patients,addPatient,patientFormError,linkPatientAccount,linkError,linking}) {
  const unlinkedPatients = patients.filter(patient => !patient.portal_linked);
  return <>
    <PageHeading eyebrow="CARE MANAGEMENT" title="Patients" subtitle="Manage patient profiles, medical details and wound care records." action={<button className="primary-btn" onClick={()=>document.getElementById("patient-form").scrollIntoView({behavior:"smooth"})}><Plus size={17}/> {t("Register patient")}</button>}/>
    <section className="panel">
      <div className="panel-head"><div><h3>{t("Patient directory")}</h3><p>{patients.length} {t("patient records shown")}</p></div><span className="select-pill"><Users size={14}/> {t("All patients")}</span></div>
      <PatientTable patients={patients} showPortal/>
    </section>
    <section className="panel form-panel">
      <div className="panel-head"><div><h3>{t("Link a patient portal account")}</h3><p>{t("Only link an account after confirming the patient’s identity.")}</p></div></div>
      {linkError && <div className="auth-error form-error" role="alert">{t(linkError)}</div>}
      {unlinkedPatients.length ? <form className="form-grid" onSubmit={linkPatientAccount}>
        <label>{t("Patient record")}<select name="patient_id" required defaultValue=""><option value="" disabled>{t("Select a patient")}</option>{unlinkedPatients.map(patient=><option value={patient.id} key={patient.id}>{patient.name} · #{patient.id}</option>)}</select></label>
        <label>{t("Patient account email")}<input name="email" type="email" autoComplete="email" required placeholder={t("Use the email from their Patient account")}/></label>
        <div className="span-2 form-actions"><button className="primary-btn" disabled={linking}><UserRound size={16}/>{linking?t("Linking..."):t("Link patient account")}</button></div>
      </form> : <div className="empty-state"><ShieldCheck size={24}/><b>{t("No unlinked patient records")}</b><span>{t("All visible patient records are linked to portal accounts.")}</span></div>}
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
function Doctors({doctors}) { return <><PageHeading eyebrow="CARE TEAM" title="Doctor portal" subtitle="View your care team, specialties and patient assignments."/><div className="doctor-grid">{doctors.map(d=><div className="panel doctor-card" key={d.id}><div className="doctor-top"><div className="doctor-avatar">{d.name.split(" ").slice(1).map(x=>x[0]).join("")}</div><span className="verified"><ShieldCheck size={14}/> {t("Verified")}</span></div><h3>{d.name}</h3><p>{t(d.specialty)}</p><div className="doctor-metrics"><div><b>{d.patients}</b><small>{t("Patients")}</small></div><div><b><Star size={14} fill="#f6b94a" stroke="#f6b94a"/> {d.rating}</b><small>{t("Rating")}</small></div></div><button className="secondary-btn" onClick={()=>alert(t("Doctor profile view is a demo screen in this starter project."))}>{t("View profile")}</button></div>)}</div></>; }
function Cases({patients}) { return <><PageHeading eyebrow="CLINICAL WORKSPACE" title="Wound cases" subtitle="Track wound case status and keep clinical follow-ups organised."/><div className="stats-grid compact"><Stat label="Open cases" value={patients.length+82} change="Across all patients" icon={ClipboardList}/><Stat label="Under monitoring" value="54" change="Active care plans" icon={Activity} tone="purple"/><Stat label="Review required" value="12" change="Upcoming follow-ups" icon={AlertCircle} tone="orange"/></div><section className="panel"><div className="panel-head"><div><h3>{t("Case register")}</h3><p>{t("Current patient wound case overview")}</p></div></div><PatientTable patients={patients}/></section></>; }
function Upload({uploads,patients,handleUpload,uploadError,uploading,markUploadReviewed}) {
  return <>
    <PageHeading eyebrow="IMAGE DOCUMENTATION" title="Wound image & measurement" subtitle="Review patient-submitted photos and care-team-entered measurements."/>
    <section className="panel upload-panel">
      <div className="notice"><ShieldCheck size={18}/><span><b>{t("Patient photo review")}</b> {t("Patient uploads are not automatically screened. Review the image before marking it reviewed; this is not an AI diagnosis.")}</span></div>
      <div className="upload-list">
        {uploads.length ? uploads.map(image => {
          const patient = patients.find(item => item.id === image.patient_id);
          return <div className="upload-row" key={image.id}>
            <div className="file-icon"><ImagePlus/></div>
            <div className="upload-review-details">
              <b>{patient?.name || `${t("Patient")} #${image.patient_id}`} · {t(image.review_status)}</b>
              <small>{new Date(image.created_at).toLocaleString(getLocale())}{image.length_mm && image.width_mm ? ` · ${image.length_mm} × ${image.width_mm} mm` : ""}</small>
              {image.symptoms && <small>{t("Symptoms reported:")} {image.symptoms.split(",").map(value => t(value.trim())).join(", ")}</small>}
              {image.pain_level !== null && image.pain_level !== undefined && <small>{t("Pain level reported:")} {image.pain_level}/5</small>}
              {image.notes && <small>{image.notes}</small>}
            </div>
            <a className="secondary-btn" href={`/api/uploads/${encodeURIComponent(image.filename)}`} target="_blank" rel="noreferrer"><Eye size={14}/> {t("View photo")}</a>
            {image.review_status === "Pending care-team review" && <button className="secondary-btn" type="button" onClick={() => markUploadReviewed(image.id)}>{t("Mark reviewed")}</button>}
          </div>;
        }) : <div className="empty-state"><ImagePlus size={26}/><b>{t("No photos to review")}</b><span>{t("Patient photo submissions will appear here.")}</span></div>}
      </div>
    </section>
    <section className="panel upload-panel">
      <h3>{t("Care-team image upload")}</h3>
      <p>{t("Clinician uploads are paused until wound-image screening is configured. Use patient-submitted photos above for review.")}</p>
      {uploadError && <div className="auth-error" role="alert">{t(uploadError)}</div>}
      {uploading && <span>{t("Saving image...")}</span>}
    </section>
  </>;
}
function Progress({patients}) { return <><PageHeading eyebrow="OUTCOME TRACKING" title="Healing progress" subtitle="Review recorded healing trends and patient progress over time."/><div className="stats-grid"><Stat label="Average progress" value="73%" change="+8% vs. previous period" icon={Activity} tone="green"/><Stat label="Improving cases" value="62" change="Recorded as improving" icon={CheckCircle2}/><Stat label="Timeline entries" value="248" change="Across active cases" icon={Clock3} tone="purple"/><Stat label="Follow-ups due" value="12" change="Review schedule" icon={CalendarDays} tone="orange"/></div><section className="panel chart-panel"><div className="panel-head"><div><h3>{t("Recorded healing trend")}</h3><p>{t("Illustrative aggregate progress data · replace with clinician-entered measurements")}</p></div></div><div className="chart tall"><ResponsiveContainer width="100%" height="100%"><AreaChart data={sampleTrend}><defs><linearGradient id="progressFill2" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#2fae87" stopOpacity={.22}/><stop offset="100%" stopColor="#2fae87" stopOpacity={0}/></linearGradient></defs><CartesianGrid strokeDasharray="3 5" vertical={false} stroke="#edf1f6"/><XAxis dataKey="week" tickFormatter={value => t(value)} axisLine={false} tickLine={false}/><YAxis axisLine={false} tickLine={false} tickFormatter={v=>`${v}%`}/><Tooltip formatter={v=>`${v}%`}/><Area type="monotone" dataKey="progress" stroke="#2fae87" strokeWidth={3} fill="url(#progressFill2)"/></AreaChart></ResponsiveContainer></div></section><section className="panel"><div className="panel-head"><div><h3>{t("Patient healing timeline")}</h3><p>{t("Latest recorded status by patient")}</p></div></div><PatientTable patients={patients}/></section></>; }
function Store({products,cart,addToCart}) { return <><PageHeading eyebrow="SUPPLY MANAGEMENT" title="Wound-care product store" subtitle="Browse common wound-care supplies and manage a simple cart." action={<div className="cart-pill"><ShoppingCart size={17}/> {cart.length} {t("items")}</div>}/><div className="product-grid">{products.map(p=><div className="panel product-card" key={p.id}><div className="product-art"><Package size={34}/><span>{t(p.category)}</span></div><div className="product-info"><small>{t(p.category)}</small><h3>{t(p.name)}</h3><div className="product-bottom"><b>₹{p.price.toLocaleString(getLocale())}</b><span>{p.stock} {t("in stock")}</span></div><button className="primary-btn full" onClick={()=>addToCart(p)}><Plus size={16}/> {t("Add to cart")}</button></div></div>)}</div>{cart.length>0&&<section className="panel cart-panel"><div className="panel-head"><div><h3>{t("Your cart")}</h3><p>{cart.length} {t("items selected")}</p></div><b>{t("Subtotal")}: ₹{cart.reduce((s,p)=>s+p.price,0).toLocaleString(getLocale())}</b></div>{cart.map((p,i)=><div className="cart-row" key={`${p.id}-${i}`}><span>{t(p.name)}</span><b>₹{p.price.toLocaleString(getLocale())}</b></div>)}<button className="primary-btn" onClick={()=>alert(t("Demo checkout only. Connect an approved payment and order workflow before real purchases."))}>{t("Continue to checkout")}</button></section>}</>; }
function Reviews() { return <><PageHeading eyebrow="FEEDBACK" title="Reviews & feedback" subtitle="Review patient experience feedback and care-team ratings."/><div className="review-summary panel"><div><strong>4.8</strong><div className="stars">★★★★★</div><span>{t("Average care experience rating")}</span></div><div className="rating-bars">{[["5 stars",82],["4 stars",14],["3 stars",3],["2 stars",1]].map(([l,v])=><div className="rating-line" key={l}><span>{t(l)}</span><div><i style={{width:`${v}%`}}/></div><b>{v}%</b></div>)}</div></div><div className="review-grid">{[["Patient family","The follow-up reminders helped us stay organised.","5.0","2 days ago"],["Patient","The care team explained each step clearly.","4.8","4 days ago"],["Patient family","The progress records were easy to understand.","4.7","1 week ago"]].map((r,i)=><div className="panel review-card" key={i}><div className="review-top"><div className="person-avatar">{t(r[0])[0]}</div><span className="stars">★★★★★</span></div><b>{t(r[0])}</b><p>“{t(r[1])}”</p><small>{t(r[3])} · {t("Rating")} {r[2]}</small></div>)}</div></>; }
function Notifications({items,setItems}) { return <><PageHeading eyebrow="UPDATES" title="Notifications" subtitle="Stay up to date with patient activity, reminders and reports." action={<button className="secondary-btn" onClick={()=>setItems(old=>old.map(n=>({...n,read:true})))}>{t("Mark all as read")}</button>}/><section className="panel notification-list">{items.map(n=><div className={`notification-row ${n.read?"read":""}`} key={n.id}><div className="notification-icon"><Bell size={18}/></div><div><b>{t(n.title)}</b><p>{t(n.body)}</p><small>{t(n.time)}</small></div>{!n.read&&<button className="text-btn" onClick={()=>setItems(old=>old.map(x=>x.id===n.id?{...x,read:true}:x))}>{t("Mark read")}</button>}</div>)}</section></>; }
function Reports({patients,exportReport}) { return <><PageHeading eyebrow="DOCUMENT CENTRE" title="Medical reports" subtitle="Prepare and export patient summaries and wound progress records." action={<button className="primary-btn" onClick={exportReport}><Download size={17}/> {t("Download report")}</button>}/><div className="report-grid"><div className="panel report-card"><div className="report-icon blue"><FileText/></div><h3>{t("Patient summary report")}</h3><p>{t("Basic patient directory with wound categories and current statuses.")}</p><button className="secondary-btn" onClick={exportReport}><Download size={15}/> {t("Export TXT")}</button></div><div className="panel report-card"><div className="report-icon green"><Activity/></div><h3>{t("Healing progress report")}</h3><p>{t("Workspace-level progress overview and recorded activity.")}</p><button className="secondary-btn" onClick={exportReport}><Download size={15}/> {t("Export TXT")}</button></div><div className="panel report-card"><div className="report-icon purple"><ClipboardList/></div><h3>{t("Wound case register")}</h3><p>{t("Current case list for administrative review and record keeping.")}</p><button className="secondary-btn" onClick={exportReport}><Download size={15}/> {t("Export TXT")}</button></div></div><section className="panel"><div className="panel-head"><div><h3>{t("Report preview")}</h3><p>{t("Current patient records included in the export")}</p></div><span className="select-pill">{patients.length} {t("records")}</span></div><PatientTable patients={patients}/></section><div className="notice"><AlertCircle size={18}/><span>{t("Reports are administrative summaries. Clinical interpretation, diagnosis and treatment decisions must be made by a qualified healthcare professional.")}</span></div></>; }

export default App;
