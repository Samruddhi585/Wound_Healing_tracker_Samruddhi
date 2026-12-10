import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity, ArrowRight, BadgeCheck, Camera, CalendarDays, CheckCircle2, Clock3,
  ClipboardList, HeartPulse, ImagePlus, LayoutDashboard, LogOut, Menu, Microscope,
  Package, RefreshCw, Search, ShieldCheck, ShoppingCart, Star, Stethoscope, Trash2,
  UserRound, UploadCloud, X
} from "lucide-react";
import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis
} from "recharts";
import { api } from "./services/api";
import { WoundAnalysisStudio, WoundRejectionCard } from "./components/WoundAnalysisStudio";
import { LongitudinalWoundGraphs } from "./components/LongitudinalWoundGraphs";
import { getLocale, LanguageSelector, localizeRecordValue, t, useLanguage } from "./i18n";

const sections = ["Overview", "Wound Analysis", "Upload Photo", "Healing Process", "All Records", "Doctors", "Products", "Reviews"];
const skinSymptoms = [
  "Itching", "Pain or tenderness", "Redness", "Swelling",
  "Blisters or bumps", "Dryness or scaling", "Discharge or oozing", "Fever"
];
const painLevels = [
  { value: 0, face: "😊", label: "No pain" },
  { value: 1, face: "🙂", label: "Mild" },
  { value: 2, face: "😐", label: "Moderate" },
  { value: 3, face: "😕", label: "Uncomfortable" },
  { value: 4, face: "😣", label: "Severe" },
  { value: 5, face: "😫", label: "Extreme" },
];
const commonSkinConditions = [
  ["Eczema", "A chronic condition that can cause itchy, inflamed skin."],
  ["Acne", "Clogged hair follicles can cause pimples and blemishes."],
  ["Psoriasis", "An immune-mediated condition that can cause thickened, scaly skin."],
  ["Sun damage", "Skin changes can follow exposure to ultraviolet (UV) radiation."],
  ["Ringworm", "A contagious fungal skin infection that can cause a ring-shaped rash."],
  ["Rosacea", "A chronic condition that can cause facial redness and visible blood vessels."]
];
const demoCaseUpdates = [
  { id: "demo-review", title: "Example case update", detail: "Demo entry · not part of your care record" },
  { id: "demo-follow-up", title: "Example follow-up note", detail: "Sample only · not a real appointment" },
];
const formatDate = value => value ? new Date(value).toLocaleDateString(getLocale(), {
  day: "numeric", month: "short", year: "numeric"
}) : t("Not recorded");
function PatientPortal({ user, onLogout, products }) {
  const { language } = useLanguage();
  const [patient, setPatient] = useState(null);
  const [doctors, setDoctors] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [bookingDoctor, setBookingDoctor] = useState(null);
  const [apptDate, setApptDate] = useState("");
  const [apptTime, setApptTime] = useState("10:30 AM");
  const [apptReason, setApptReason] = useState("");
  const [apptMessage, setApptMessage] = useState("");
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [section, setSection] = useState("Overview");
  const [navOpen, setNavOpen] = useState(false);
  const [category, setCategory] = useState("All");
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [cartMessage, setCartMessage] = useState("");
  const [orderRecipient, setOrderRecipient] = useState("");
  const [orderAddress, setOrderAddress] = useState("");
  const [orderPayment, setOrderPayment] = useState("UPI / QR");
  const [lastOrder, setLastOrder] = useState(null);
  const [photo, setPhoto] = useState(null);
  const [photoError, setPhotoError] = useState("");
  const [photoRejection, setPhotoRejection] = useState(null);
  const [photoMessage, setPhotoMessage] = useState("");
  const [selectedAnalysisPhotoId, setSelectedAnalysisPhotoId] = useState(null);
  const [photoUploadEnabled, setPhotoUploadEnabled] = useState(false);
  const [photoUploadMode, setPhotoUploadMode] = useState("");
  const [photoConfirmed, setPhotoConfirmed] = useState(false);
  const [selectedSymptoms, setSelectedSymptoms] = useState([]);
  const [painLevel, setPainLevel] = useState(null);
  const [photoDragging, setPhotoDragging] = useState(false);
  const [previewUrl, setPreviewUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const [deletingPhotoId, setDeletingPhotoId] = useState(null);
  const [profileConfirmed, setProfileConfirmed] = useState(false);
  const [profileCreating, setProfileCreating] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewMessage, setReviewMessage] = useState("");
  const [reviewError, setReviewError] = useState("");
  const [reviewSuccess, setReviewSuccess] = useState("");
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const photoForm = useRef(null);
  const photoInput = useRef(null);
  const cameraInput = useRef(null);

  async function loadRecord({ background = false } = {}) {
    if (!background) {
      setLoading(true);
      setError("");
      setPhotoUploadEnabled(false);
    }
    try {
      const response = await api.get("/patient/record");
      setPatient(response.data.patient);
      setReviews(response.data.reviews || []);
      setDoctors(response.data.doctors || []);
      setPhotoUploadEnabled(response.data.photo_upload_enabled === true);
      setPhotoUploadMode(response.data.photo_upload_mode || "");
    } catch (requestError) {
      setError(requestError.response?.data?.error || "Unable to load your patient record. Please try again.");
    } finally {
      if (!background) setLoading(false);
    }
  }

  useEffect(() => {
    setCart([]);
    setCartOpen(false);
    setCartMessage("");
    loadRecord();
    const refreshRecord = () => {
      if (document.visibilityState === "visible") loadRecord({ background: true });
    };
    const refreshInterval = window.setInterval(refreshRecord, 30000);
    document.addEventListener("visibilitychange", refreshRecord);
    window.addEventListener("focus", refreshRecord);
    return () => {
      window.clearInterval(refreshInterval);
      document.removeEventListener("visibilitychange", refreshRecord);
      window.removeEventListener("focus", refreshRecord);
    };
  }, [user.id]);

  useEffect(() => {
    if (!photo) {
      setPreviewUrl("");
      return;
    }
    const url = URL.createObjectURL(photo);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  async function signOut() {
    const signedOut = await onLogout();
    if (!signedOut) setError("Could not sign out. Please try again.");
  }

  function selectPhoto(file) {
    if (!file) return;
    const extensionIsAllowed = /\.(png|jpe?g|webp)$/i.test(file.name);
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) && !extensionIsAllowed) {
      setPhoto(null);
      setPhotoError("Choose a PNG, JPG or WEBP wound photo.");
      if (photoInput.current) photoInput.current.value = "";
      if (cameraInput.current) cameraInput.current.value = "";
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setPhoto(null);
      setPhotoError("Choose a photo smaller than 12 MB.");
      if (photoInput.current) photoInput.current.value = "";
      if (cameraInput.current) cameraInput.current.value = "";
      return;
    }
    setPhoto(file);
    setPhotoError("");
    setPhotoRejection(null);
    setPhotoMessage("");
  }

  function toggleSymptom(symptom) {
    setSelectedSymptoms(current => current.includes(symptom)
      ? current.filter(item => item !== symptom)
      : [...current, symptom]);
  }

  async function submitPhoto(event) {
    event.preventDefault();
    if (!patient) return;
    if (!photoUploadEnabled) {
      setPhotoError("Photo uploads are paused until wound-image screening is configured.");
      return;
    }
    if (!photo) {
      setPhotoError("Choose a wound photo before uploading.");
      return;
    }
    if (!photoConfirmed) {
      setPhotoError("Confirm that the selected photo shows your wound before uploading.");
      return;
    }
    if (photo.size > 12 * 1024 * 1024) {
      setPhotoError("Choose a photo smaller than 12 MB.");
      return;
    }
    const formData = new FormData();
    formData.append("image", photo);
    formData.append("confirm_wound_photo", "true");
    formData.append("symptoms", selectedSymptoms.join(", "));
    if (painLevel !== null) formData.append("pain_level", String(painLevel));
    setUploading(true);
    setPhotoError("");
    setPhotoRejection(null);
    setPhotoMessage("");
    try {
      const response = await api.post("/patient/images", formData);
      setPhoto(null);
      setPhotoConfirmed(false);
      setSelectedSymptoms([]);
      setPainLevel(null);
      photoForm.current?.reset();
      setSelectedAnalysisPhotoId(response.data?.id || null);
      setPhotoMessage("Wound photo verified, analyzed, and submitted for care-team review.");
      await loadRecord();
    } catch (requestError) {
      const payload = requestError.response?.data;
      if (payload?.rejected && payload?.validation) {
        setPhotoRejection(payload);
        setPhotoError("");
      } else {
        setPhotoError(payload?.error || "Could not upload this photo. Please try again.");
      }
    } finally {
      setUploading(false);
    }
  }

  async function deletePhoto(photo) {
    if (!window.confirm(t("Permanently delete this photo from {date}?", { date: formatDate(photo.created_at) }))) return;
    setDeletingPhotoId(photo.id);
    setPhotoError("");
    setPhotoMessage("");
    try {
      await api.delete(`/patient/images/${photo.id}`);
      setPhotoMessage("Photo deleted from your care-team record.");
      await loadRecord();
    } catch (requestError) {
      setPhotoError(requestError.response?.data?.error || "Could not delete this photo. Please try again.");
    } finally {
      setDeletingPhotoId(null);
    }
  }

  async function createPatientProfile(event) {
    event.preventDefault();
    setProfileCreating(true);
    setProfileError("");
    setPhotoMessage("");
    try {
      await api.post("/patient/profile", { confirm_no_existing_record: true });
      setProfileConfirmed(false);
      setPhotoMessage("Your patient profile is ready. You can now upload a wound photo.");
      await loadRecord();
    } catch (requestError) {
      setProfileError(requestError.response?.data?.error || "Could not create your patient profile. Please try again.");
    } finally {
      setProfileCreating(false);
    }
  }

  async function submitReview(event) {
    event.preventDefault();
    setReviewSubmitting(true);
    setReviewError("");
    setReviewSuccess("");
    try {
      await api.post("/patient/reviews", { rating: reviewRating, message: reviewMessage });
      setReviewMessage("");
      setReviewSuccess("Thank you. Your feedback has been saved.");
      await loadRecord();
    } catch (requestError) {
      setReviewError(requestError.response?.data?.error || "Could not save your review. Please try again.");
    } finally {
      setReviewSubmitting(false);
    }
  }

  const measurements = useMemo(() => (patient?.measurements || [])
    .filter(item => Number.isFinite(item.length_mm) && Number.isFinite(item.width_mm)
      && item.length_mm > 0 && item.width_mm > 0)
    .map(item => ({
      ...item,
      area: item.length_mm * item.width_mm,
      date: formatDate(item.created_at)
    }))
    .filter(item => Number.isFinite(item.area)), [patient]);
  const categories = useMemo(() => ["All", ...new Set(products.map(product => product.category))], [products]);
  const visibleProducts = useMemo(() => products.filter(product =>
    (category === "All" || product.category === category)
    && `${product.name} ${product.category}`.toLowerCase().includes(search.toLowerCase())
  ), [products, category, search]);
  const cartItems = useMemo(() => cart.map(item => {
    const product = products.find(candidate => candidate.id === item.productId);
    return product ? { ...product, quantity: item.quantity } : null;
  }).filter(Boolean), [cart, products]);
  const cartCount = cartItems.reduce((total, item) => total + item.quantity, 0);
  const cartSubtotal = cartItems.reduce((total, item) => total + item.price * item.quantity, 0);
  const patientName = patient?.name || user.name;
  const patientCases = patient?.cases || [];
  const photos = patient?.photos || [];
  const latestPhoto = photos[photos.length - 1];
  const pendingPhotoCount = photos.filter(photo => String(photo.review_status || "").toLowerCase().includes("pending")).length;
  const recentActivity = useMemo(() => [
    ...measurements.map(measurement => ({
      id: `measurement-${measurement.id}`,
      title: "Wound measurement recorded",
      detail: `${t(measurement.wound_type || "Wound measurement")} · ${measurement.length_mm} × ${measurement.width_mm} mm · ${measurement.area.toLocaleString(getLocale())} mm²`,
      createdAt: measurement.created_at,
      icon: Activity,
    })),
    ...photos.map(photo => ({
      id: `photo-${photo.id}`,
      title: "Wound photo added",
      detail: photo.review_status || "Available in your record",
      createdAt: photo.created_at,
      icon: Camera,
    })),
    ...patientCases.map(woundCase => ({
      id: `case-${woundCase.id}`,
      title: "Wound case added",
      detail: `${t(woundCase.wound_type)} · ${t(woundCase.status)}`,
      createdAt: woundCase.created_at,
      icon: ClipboardList,
    })),
  ].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, 6), [measurements, photos, patientCases]);

  function addToCart(product) {
    const quantity = cart.find(item => item.productId === product.id)?.quantity || 0;
    if (quantity >= product.stock) {
      setCartMessage(t("No more {name} is available in stock.", { name: t(product.name) }));
      setCartOpen(true);
      return;
    }
    setCart(current => {
      const existing = current.find(item => item.productId === product.id);
      return existing
        ? current.map(item => item.productId === product.id ? { ...item, quantity: item.quantity + 1 } : item)
        : [...current, { productId: product.id, quantity: 1 }];
    });
    setCartMessage(t("Added {name} to your cart.", { name: t(product.name) }));
    setCartOpen(true);
  }

  function updateCartQuantity(product, quantity) {
    if (quantity < 1) {
      setCart(current => current.filter(item => item.productId !== product.id));
      return;
    }
    if (quantity > product.stock) {
      setCartMessage(t("Only {count} of {name} are in stock.", { count: product.stock, name: t(product.name) }));
      return;
    }
    setCart(current => current.map(item =>
      item.productId === product.id ? { ...item, quantity } : item
    ));
  }

  function removeFromCart(productId) {
    setCart(current => current.filter(item => item.productId !== productId));
    setCartMessage(t("Item removed from your cart."));
  }

  function buyNowProduct(product) {
    addToCart(product);
    setLastOrder(null);
    setCartOpen(true);
  }

  function placePatientOrder(event) {
    event.preventDefault();
    if (!cartItems.length) return;
    const order = {
      id: `SH-${Math.floor(100000 + Math.random() * 900000)}`,
      recipient: orderRecipient.trim() || user.name,
      address: orderAddress.trim(),
      paymentMethod: orderPayment,
      items: cartItems,
      total: cartSubtotal,
      placedAt: new Date().toLocaleString(getLocale()),
    };
    setLastOrder(order);
    setCart([]);
    setCartOpen(false);
    setOrderRecipient("");
    setOrderAddress("");
    setCartMessage(t("Order placed successfully"));
  }

  const initials = (user?.name || "P").trim().split(/\s+/).map(part => part[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div className="app-shell patient-shell" lang={language}>
      <aside id="patient-nav" className={`sidebar ${navOpen ? "open" : ""}`} aria-label={t("Patient portal")}>
        <div className="brand">
          <div className="brand-icon"><HeartPulse size={23} /></div>
          <div><b>SmartHeal</b><span>{t("Patient portal")}</span></div>
          <button type="button" className="mobile-close" aria-label={t("Close patient navigation")} onClick={() => setNavOpen(false)}><X size={18} /></button>
        </div>
        <div className="workspace-label">{t("MY CARE")}</div>
        <nav>
          {sections.map(item => (
            <button key={item} type="button" className={`nav-item ${section === item ? "active" : ""}`} onClick={() => { setSection(item); setNavOpen(false); }}>
              {item === "Overview" && <LayoutDashboard size={18} />}
              {item === "Wound Analysis" && <Microscope size={18} />}
              {item === "Upload Photo" && <UploadCloud size={18} />}
              {item === "Healing Process" && <Activity size={18} />}
              {item === "All Records" && <ClipboardList size={18} />}
              {item === "Doctors" && <Stethoscope size={18} />}
              {item === "Products" && <Package size={18} />}
              {item === "Reviews" && <Star size={18} />}
              <span>{t(item)}</span>
              {item === "Wound Analysis" && photos.some(p => p.analysis) && <i>{photos.filter(p => p.analysis).length}</i>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card">
            <div className="help-icon"><ShieldCheck size={18} /></div>
            <b>{t("Care with confidence")}</b>
            <p>{t("Upload wound photos for instant IP screening and care-team follow-up.")}</p>
          </div>
          <button type="button" className="nav-item" onClick={signOut}><LogOut size={18} /><span>{t("Sign out")}</span></button>
          <div className="profile-mini">
            <div className="avatar">{initials}</div>
            <div><b>{user.name}</b><span>{user.email}</span></div>
          </div>
        </div>
      </aside>
      {navOpen && <div className="scrim" onClick={() => setNavOpen(false)} />}

      <main className="main">
        <header className="topbar">
          <div className="top-left">
            <button type="button" className="menu-btn" aria-label={t("Toggle patient navigation")} aria-expanded={navOpen} aria-controls="patient-nav" onClick={() => setNavOpen(open => !open)}>
              <Menu size={20} />
            </button>
            <div className="breadcrumb">{t("Patient portal")} <span>/</span> <b>{t(section)}</b></div>
          </div>
          <div className="top-actions">
            <LanguageSelector />
            <button type="button" className="secondary-btn" onClick={loadRecord} disabled={loading}>
              <RefreshCw size={14} /> {t("Refresh")}
            </button>
            <div className="top-avatar" title={user.name}>{initials}</div>
          </div>
        </header>

        <div className="page-wrap">
          <div className="page-heading">
            <div>
              <div className="eyebrow">{section === "Overview" ? t("OVERVIEW") : t("YOUR CARE SPACE")}</div>
              <h1>{section === "Overview" ? `${t("Welcome Patient")}, ${patientName.trim().split(/\s+/)[0]}` : t(section)}</h1>
              <p>{section === "Overview"
                ? t("Share wound updates with your care team and follow the measurements they record.")
                : section === "Products"
                  ? t("Browse an example catalogue of wound-care supplies.")
                  : t("Your care-team updates, wound photos and recorded measurements in one place.")}</p>
            </div>
            <div className="patient-head-actions">
              {patient && <span className="patient-secure-label"><ShieldCheck size={15} /> {t("Private patient record")}</span>}
              <button type="button" className="primary-btn" onClick={() => setSection("Upload Photo")}>
                <Camera size={16} /> {t("Upload Photo")}
              </button>
            </div>
          </div>

          {error && <div className="auth-error patient-error" role="alert">{t(error)}<button type="button" onClick={loadRecord}>{t("Try again")}</button></div>}

          {loading ? (
            <section className="patient-state-card"><div className="patient-loading-mark"><HeartPulse size={22} /></div><b>{t("Loading your care space...")}</b></section>
          ) : (
            <>
            {section !== "Products" && patient === null && (
              <section className="patient-unlinked-banner">
                <div className="patient-unlinked-icon"><UserRound size={20} /></div>
                <div><b>{t("Your patient record is not linked yet")}</b><p>{t("Your care team can securely connect your record using")} <strong>{user.email}</strong>. {t("Once linked, your record, photos and measurements will appear here.")}</p></div>
                <span>{t("Action needed")}</span>
              </section>
            )}

            {section === "Overview" && (
              <div className="patient-dashboard-stack">
                <div className="patient-stats-grid patient-overview-stats">
                  <PatientStat icon={ClipboardList} label="Wound cases" value={patient ? patientCases.length : "—"} detail={patient ? "Patient records" : "Action needed"} />
                  <PatientStat icon={Activity} label="Measurements recorded" value={patient ? measurements.length : "—"} detail={patient ? "Length and width entered" : "Action needed"} />
                  <PatientStat icon={Camera} label="Wound photos" value={patient ? photos.length : "—"} detail={patient ? "Saved patient uploads" : "Action needed"} />
                  <PatientStat icon={Clock3} label="Photos awaiting review" value={patient ? pendingPhotoCount : "—"} detail={patient ? "Pending care-team review" : "Action needed"} />
                </div>
                <div className="patient-dashboard-grid patient-overview-grid">
                  <ProgressPanel cases={patientCases} measurements={measurements} linked={Boolean(patient)} />
                  <section className="patient-panel">
                    <PanelHeading icon={Clock3} title="Recent activity" subtitle="Latest entries in your patient record" />
                    {recentActivity.length ? <div className="patient-activity-list">{recentActivity.map(item => {
                      const Icon = item.icon;
                      return <article className="patient-activity-item" key={item.id}>
                        <span><Icon size={16} /></span>
                        <div><b>{t(item.title)}</b><small>{t(item.detail)}</small></div>
                        <time>{formatDate(item.createdAt)}</time>
                      </article>;
                    })}</div> : <EmptyState title={patient ? "No recent activity" : "Your patient record is not linked yet"} text={patient ? "Photos and case updates from your care team will appear here." : "Your record and wound updates will show here after your account is linked."} />}
                  </section>
                </div>
                <div className="patient-dashboard-grid patient-overview-grid">
                  <section className="patient-panel patient-main-record">
                    <PanelHeading icon={ClipboardList} title="My wound record" subtitle="Information shared by your care team" />
                    {patient ? (
                      <>
                        <div className="patient-record-summary">
                          <div><span>{t("Wound / condition")}</span><b>{t(patient.condition)}</b></div>
                          <div><span>{t("Care status")}</span><b className="patient-record-status">{t(patient.status)}</b></div>
                          <div><span>{t("Record date")}</span><b>{localizeRecordValue(patient.last)}</b></div>
                          <div><span>{t("Age")}</span><b>{patient.age || t("Not recorded")}</b></div>
                        </div>
                        <button className="patient-text-link" type="button" onClick={() => setSection("All Records")}>{t("View full record")} <ArrowRight size={15} /></button>
                      </>
                    ) : <EmptyState title="Waiting for your care team" text="Your record and wound updates will show here after your account is linked." />}
                  </section>
                  <section className="patient-panel">
                    <PanelHeading icon={Camera} title="Wound photo timeline" subtitle="Photos attached to your linked patient record" action={<button className="patient-text-link" type="button" onClick={() => setSection("Upload Photo")}>{t("Upload photo")} <ArrowRight size={15} /></button>} />
                    <PhotoGallery photos={photos.slice(-3).reverse()} emptyText={patient ? t("Your photo history will appear here after photos are uploaded.") : t("Link your record to view and upload wound photos.")} />
                  </section>
                </div>
                <RecoveryAssistant onNavigate={setSection} />
              </div>
            )}

            {section === "Wound Analysis" && (
              patient ? (
                <>
                  <div className="patient-stats-grid">
                    <PatientStat icon={BadgeCheck} label="Care status" value={t(patient.status)} detail={t("Record dated {date}", { date: localizeRecordValue(patient.last) })} />
                    <PatientStat icon={ClipboardList} label="Case updates" value={patientCases.length} detail="Shared by your care team" />
                    <PatientStat icon={ImagePlus} label="Wound photos" value={photos.length} detail="Validated wound scans" />
                  </div>
                  {(() => {
                    const analyzedPhotos = [...photos].filter(p => p.analysis).reverse();
                    const selectedPhoto = analyzedPhotos.find(p => p.id === selectedAnalysisPhotoId) || analyzedPhotos[0];
                    return selectedPhoto?.analysis ? (
                      <>
                        {analyzedPhotos.length > 1 && (
                          <section className="patient-panel">
                            <div className="ip-scan-selector">
                              <label>{t("Select Analyzed Wound Scan")}:
                                <select
                                  value={selectedPhoto.id}
                                  onChange={e => setSelectedAnalysisPhotoId(Number(e.target.value))}
                                >
                                  {analyzedPhotos.map((item, idx) => (
                                    <option key={item.id} value={item.id}>
                                      {t("Scan #{number}", { number: analyzedPhotos.length - idx })} · {formatDate(item.created_at)} · {t(item.analysis.clinical?.wound_stage)} ({item.analysis.clinical?.healing_score}/100)
                                    </option>
                                  ))}
                                </select>
                              </label>
                            </div>
                          </section>
                        )}
                        <WoundAnalysisStudio
                          analysis={selectedPhoto.analysis}
                          originalImageUrl={`/api/patient/images/${selectedPhoto.id}`}
                          title="Your Wound IP Analysis & Generated Diagnostic Maps"
                          meta={{
                            createdAt: selectedPhoto.created_at,
                            symptoms: selectedPhoto.symptoms,
                            painLevel: selectedPhoto.pain_level,
                            notes: selectedPhoto.notes,
                          }}
                        />
                      </>
                    ) : (
                      <section className="patient-panel">
                        <PanelHeading icon={ShieldCheck} title="Photo review results" subtitle="Latest photo submission and automated IP screening" />
                        {latestPhoto ? (
                          <>
                            <div className="patient-review-result-row">
                              <span><Clock3 size={17} /></span>
                              <div><b>{t(latestPhoto.review_status)}</b><small>{t("Submitted")} {formatDate(latestPhoto.created_at)}</small></div>
                            </div>
                            <p className="patient-review-result-symptoms"><b>{t("Reported symptoms:")}</b> {latestPhoto.symptoms ? latestPhoto.symptoms.split(",").map(value => t(value.trim())).join(", ") : t("None selected")}</p>
                            {latestPhoto.pain_level !== null && latestPhoto.pain_level !== undefined && <p className="patient-review-result-symptoms"><b>{t("Reported pain level:")}</b> {latestPhoto.pain_level}/5</p>}
                          </>
                        ) : <EmptyState title="No wound analysis available yet" text="Upload a wound photo in Upload Photo to generate segmentation maps, tissue breakdown, and graphs." />}
                      </section>
                    );
                  })()}
                  <section className="patient-panel">
                    <PanelHeading icon={Camera} title="Recent wound photos" subtitle="Photos linked to your patient record" action={<button className="patient-text-link" type="button" onClick={() => setSection("Upload Photo")}>{t("Upload photo")} <ArrowRight size={15} /></button>} />
                    <PhotoGallery photos={[...photos].reverse().slice(0, 4)} emptyText="No photos have been added to your linked record yet." />
                  </section>
                </>
              ) : <section className="patient-panel"><EmptyState title="Link your record to view wound details" text={`Ask your care team to link your patient record to ${user.email}.`} /></section>
            )}

            {section === "All Records" && (
              <section className="patient-panel">
                <PanelHeading icon={ClipboardList} title="Wound record" subtitle="Details linked to your patient account by your care team" />
                {patient ? (
                  <>
                    <div className="patient-record-summary patient-record-summary-wide">
                      <div><span>{t("Patient")}</span><b>{patient.name}</b></div>
                      <div><span>{t("Wound / condition")}</span><b>{t(patient.condition)}</b></div>
                      <div><span>{t("Care status")}</span><b className="patient-record-status">{t(patient.status)}</b></div>
                      <div><span>{t("Record date")}</span><b>{localizeRecordValue(patient.last)}</b></div>
                      <div><span>{t("Age")}</span><b>{patient.age || t("Not recorded")}</b></div>
                    </div>
                    <div className="patient-timeline-heading"><h2>{t("Wound cases and measurement history")}</h2><span>{measurements.length} {t("Measurements recorded")}</span></div>
                    {patientCases.length ? (
                      <div className="patient-progress-list">
                        {patientCases.map(woundCase => {
                          const caseMeasurements = measurements.filter(item => item.wound_case_id === woundCase.id);
                          return <div className="patient-progress-case" key={woundCase.id}>
                            <div className="patient-case-row">
                              <span className="patient-case-marker"><ClipboardList size={15} /></span>
                              <div><b>{t(woundCase.wound_type)}</b><span>{t("Status")}: {t(woundCase.status)} · {t("Opened")} {formatDate(woundCase.created_at)}</span></div>
                            </div>
                            {caseMeasurements.length ? caseMeasurements.map(measurement => (
                              <div className="patient-measurement-row" key={measurement.id}>
                                <span className="patient-measurement-icon"><Activity size={15} /></span>
                                <div><b>{measurement.date}</b><span>{measurement.length_mm} × {measurement.width_mm} mm · {t("Approx. area")} {measurement.area.toLocaleString(getLocale())} mm²</span></div>
                              </div>
                            )) : <EmptyState title="No measurements recorded yet" text="Your care team has not entered dimensions for this wound case yet." />}
                          </div>;
                        })}
                      </div>
                    ) : <EmptyState title="No wound case recorded yet" text="Your care team needs to link a wound case before its measurements can appear here." />}
                    <div className="patient-timeline-heading"><h2>{t("Wound photos")}</h2><button className="patient-text-link" type="button" onClick={() => setSection("Upload Photo")}>{t("Add photo")} <ArrowRight size={14} /></button></div>
                    <PhotoGallery photos={[...photos].reverse()} emptyText="No photos are attached to this record yet." />
                    <div className="patient-care-note"><ShieldCheck size={18} /><p>{t("These details are shared with you by your care team. Contact them if information looks incorrect or you have questions about your care.")}</p></div>
                  </>
                ) : <EmptyState title="Your record will appear here" text={`Ask your care team to link your patient record to ${user.email}. Only your linked record can be shown here.`} />}
              </section>
            )}

            {section === "Healing Process" && (
              <div className="patient-progress-layout">
                <LongitudinalWoundGraphs photos={photos} title="Your Wound Healing & Tissue Composition Trends" />
                <ProgressPanel cases={patientCases} measurements={measurements} large linked={Boolean(patient)} />
              </div>
            )}

            {section === "Upload Photo" && (
              patient ? (
                <section className="patient-panel patient-upload-panel">
                  <PanelHeading icon={Camera} title="Upload a wound photo" subtitle="Submit a dated wound image and your reported symptoms for care-team review" />
                  <form ref={photoForm} onSubmit={submitPhoto} className="patient-photo-form">
                    <div
                      className={`patient-photo-picker${photoUploadEnabled ? "" : " is-disabled"}${photoDragging ? " is-dragging" : ""}`}
                      role="group"
                      aria-label={t("Choose a wound photo")}
                      onDragOver={event => { event.preventDefault(); setPhotoDragging(true); }}
                      onDragLeave={() => setPhotoDragging(false)}
                      onDrop={event => { event.preventDefault(); setPhotoDragging(false); selectPhoto(event.dataTransfer.files?.[0]); }}
                    >
                      <input ref={photoInput} className="patient-photo-input" type="file" accept="image/png,image/jpeg,image/webp" disabled={!photoUploadEnabled} onChange={event => selectPhoto(event.target.files?.[0])} />
                      <input ref={cameraInput} className="patient-photo-input" type="file" accept="image/png,image/jpeg,image/webp" capture="environment" disabled={!photoUploadEnabled} onChange={event => selectPhoto(event.target.files?.[0])} />
                      {previewUrl ? <img src={previewUrl} alt={t("Selected wound photo preview")} /> : photoUploadEnabled ? <><span><UploadCloud size={24} /></span><b>{t("Drag & drop your wound photo here")}</b><small>{t("PNG, JPG or WEBP · Max 12 MB")}</small></> : <><span><UploadCloud size={24} /></span><b>{t("Photo uploads are paused")}</b><small>{t("Wound-image screening is not configured.")}</small></>}
                      {photoUploadEnabled && <div className="patient-photo-picker-actions"><button type="button" onClick={() => photoInput.current?.click()}>{t("Click to select a file")}</button><button type="button" onClick={() => cameraInput.current?.click()}>{t("Take a photo now")}</button></div>}
                    </div>
                    <fieldset className="patient-pain-picker">
                      <legend>{t("How would you rate your pain level?")} <span>{t("Optional")}</span></legend>
                      <div>{painLevels.map(level => (
                        <button
                          key={level.value}
                          type="button"
                          className={painLevel === level.value ? "selected" : ""}
                          aria-pressed={painLevel === level.value}
                          onClick={() => setPainLevel(painLevel === level.value ? null : level.value)}
                        >
                          <span>{level.face}</span><b>{level.value}</b><small>{t(level.label)}</small>
                        </button>
                      ))}</div>
                    </fieldset>
                    <fieldset className="patient-symptom-picker">
                      <legend>{t("Select any symptoms you're experiencing")}</legend>
                      <div>{skinSymptoms.map(symptom => (
                        <label key={symptom}><input type="checkbox" checked={selectedSymptoms.includes(symptom)} onChange={() => toggleSymptom(symptom)} /><span>{t(symptom)}</span></label>
                      ))}</div>
                      {selectedSymptoms.includes("Fever") && <p>{t("Fever with a wound concern may need prompt professional assessment. Contact your care team promptly.")}</p>}
                    </fieldset>
                    <label className="patient-photo-attestation"><input type="checkbox" checked={photoConfirmed} onChange={event => setPhotoConfirmed(event.target.checked)} /><span>{t("I confirm this photo shows a wound. SmartHeal will automatically screen, reject non-wound images, and generate wound segmentation & tissue analysis for my care team.")}</span></label>
                    {photoRejection && <div className="span-full"><WoundRejectionCard rejection={photoRejection} onDismiss={() => setPhotoRejection(null)} /></div>}
                    {photoError && <p className="patient-upload-error" role="alert">{t(photoError)}</p>}
                    {photoMessage && (
                      <div className="patient-upload-success" role="status">
                        <CheckCircle2 size={16} />
                        <span>{t(photoMessage)}</span>
                        <button type="button" className="patient-text-link" onClick={() => setSection("Wound Analysis")}>
                          {t("View IP Analysis & Graphs")} <ArrowRight size={14} />
                        </button>
                      </div>
                    )}
                    <div className="patient-photo-actions"><button className="patient-submit" type="submit" disabled={uploading || !photo || !photoConfirmed || !photoUploadEnabled}><UploadCloud size={16} />{uploading ? t("Screening & Analyzing...") : t("Screen & Submit Wound Photo")}</button><span>{!photo ? t("Choose a photo to continue.") : !photoConfirmed ? t("Confirm the photo is ready for care-team review to enable submission.") : t("Only wound photographs are accepted; non-wound images will be automatically rejected.")}</span></div>
                  </form>
                  <div className="patient-analysis-note"><ShieldCheck size={17} /><p>{t("Automated Wound IP Screening Active: Non-wound photos (objects, landscapes, documents, or healthy skin) are rejected automatically. Accepted wound photos generate segmentation masks, tissue maps, heatmaps, and healing graphs.")}</p></div>
                  <section className="patient-condition-guide">
                    <PanelHeading icon={ShieldCheck} title="Common skin conditions" subtitle="General information only; this list cannot identify or diagnose your condition" />
                    <div className="patient-condition-grid">{commonSkinConditions.map(([name, description]) => (
                      <article key={name}><h3>{t(name)}</h3><p>{t(description)}</p></article>
                    ))}</div>
                    <p className="patient-condition-disclaimer">{t("Only a qualified health professional can assess your symptoms and determine a diagnosis.")}</p>
                  </section>
                  <div className="patient-timeline-heading"><h2>{t("Previous photos")}</h2><span>{photos.length} {t("saved")}</span></div>
                  <PhotoGallery photos={[...photos].reverse()} emptyText="Your uploaded photos will appear here." onDelete={deletePhoto} deletingPhotoId={deletingPhotoId} />
                </section>
              ) : (
                <section className="patient-panel patient-upload-panel">
                  <PanelHeading icon={UserRound} title="Create your patient profile" subtitle="Only continue if your care team has not already created a record for you" />
                  <div className="patient-analysis-note"><ShieldCheck size={17} /><p>{t("This creates a new, empty profile for {name}; it will not include existing clinic history. If your care team already has a record for you, ask them to link it instead to avoid duplicate records.", { name: user.name })}</p></div>
                  <form className="patient-profile-form" onSubmit={createPatientProfile}>
                    <label className="patient-profile-confirm">
                      <input type="checkbox" checked={profileConfirmed} onChange={event => setProfileConfirmed(event.target.checked)} />
                      {t("I confirm that no patient record for me already exists in SmartHeal.")}
                    </label>
                    {profileError && <p className="patient-upload-error" role="alert">{profileError}</p>}
                    <div className="patient-photo-actions">
                      <button className="patient-submit" type="submit" disabled={!profileConfirmed || profileCreating}>
                        <UserRound size={16} />{profileCreating ? t("Creating profile...") : t("Create my patient profile")}
                      </button>
                    </div>
                  </form>
                  <p className="patient-profile-note">{t("After creating your profile, you can upload a photo here. Only upload wound photos; this version does not automatically verify wound content.")}</p>
                </section>
              )
            )}

            {section === "Doctors" && (
              <>
                {apptMessage && (
                  <div className="patient-upload-success" style={{ marginBottom: 16 }} role="status">
                    <CheckCircle2 size={16} />
                    <span>{apptMessage}</span>
                  </div>
                )}

                {doctors.length ? (
                  <div className="doctor-grid">
                    {doctors.map(doctor => (
                      <div className="panel doctor-card" key={doctor.id}>
                        <div className="doctor-top">
                          <div className="doctor-avatar">
                            {doctor.name.split(/\s+/).slice(-1)[0].slice(0, 2).toUpperCase()}
                          </div>
                          <span className="status good"><i />{t("Available")}</span>
                        </div>
                        <h3>{doctor.name}</h3>
                        <p>{t(doctor.specialty || "Wound Care Specialist")}</p>
                        {doctor.email && <p>{doctor.email}</p>}
                        <button
                          type="button"
                          className="primary-btn full"
                          style={{ marginTop: 14 }}
                          onClick={() => {
                            setBookingDoctor(doctor);
                            setApptMessage("");
                          }}
                        >
                          <CalendarDays size={15} /> {t("Book Appointment")}
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <section className="panel">
                    <EmptyState title="No doctor records yet" text="Available doctors will appear here." />
                  </section>
                )}

                {bookingDoctor && (
                  <section className="panel form-panel" style={{ marginTop: 18 }}>
                    <div className="panel-head">
                      <div>
                        <h3>{t("Book Appointment")} · {bookingDoctor.name}</h3>
                        <p>{t(bookingDoctor.specialty || "Wound Care Specialist")}</p>
                      </div>
                      <button type="button" className="ip-icon-close" onClick={() => setBookingDoctor(null)} aria-label={t("Close")}>
                        <X size={16} />
                      </button>
                    </div>
                    <form
                      className="form-grid"
                      onSubmit={event => {
                        event.preventDefault();
                        const newAppt = {
                          id: `APT-${Math.floor(1000 + Math.random() * 9000)}`,
                          doctorName: bookingDoctor.name,
                          specialty: bookingDoctor.specialty || "Wound Care Specialist",
                          date: apptDate,
                          time: apptTime,
                          reason: apptReason.trim() || "Wound follow-up",
                        };
                        setAppointments(old => [newAppt, ...old]);
                        setApptMessage(t("Appointment confirmed with {doctor} on {date} at {time}.", {
                          doctor: bookingDoctor.name,
                          date: apptDate,
                          time: apptTime,
                        }));
                        setBookingDoctor(null);
                        setApptDate("");
                        setApptReason("");
                      }}
                    >
                      <label>{t("Preferred Date")}
                        <input type="date" required value={apptDate} onChange={e => setApptDate(e.target.value)} />
                      </label>
                      <label>{t("Preferred Time")}
                        <select value={apptTime} onChange={e => setApptTime(e.target.value)}>
                          <option value="09:30 AM">09:30 AM</option>
                          <option value="10:30 AM">10:30 AM</option>
                          <option value="12:00 PM">12:00 PM</option>
                          <option value="03:00 PM">03:00 PM</option>
                          <option value="05:00 PM">05:00 PM</option>
                        </select>
                      </label>
                      <label className="span-2">{t("Reason for visit")}
                        <input value={apptReason} onChange={e => setApptReason(e.target.value)} maxLength="300" placeholder={t("e.g. Wound dressing check or follow-up")} />
                      </label>
                      <div className="span-2 form-actions">
                        <button type="submit" className="primary-btn"><CheckCircle2 size={16} /> {t("Confirm Appointment")}</button>
                      </div>
                    </form>
                  </section>
                )}

                {appointments.length > 0 && (
                  <section className="panel" style={{ marginTop: 18 }}>
                    <div className="panel-head">
                      <div>
                        <h3>{t("Your Appointments")}</h3>
                        <p>{appointments.length} {t("scheduled")}</p>
                      </div>
                    </div>
                    <div className="patient-case-list">
                      {appointments.map(item => (
                        <div className="patient-case-row" key={item.id}>
                          <span className="patient-case-marker"><Stethoscope size={16} /></span>
                          <div>
                            <b>{item.doctorName} · {t(item.specialty)}</b>
                            <span>{item.date} · {item.time} · {item.reason}</span>
                          </div>
                          <span className="status good" style={{ marginLeft: "auto" }}><i />{t("Confirmed")}</span>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </>
            )}

            {section === "Products" && (
              <>
                <div className="patient-store-notice"><ShieldCheck size={17} /><span>{t("Example catalogue only. Products shown are not a care recommendation. Check with your healthcare professional before using wound-care supplies.")}</span></div>
                <div className="patient-store-toolbar">
                  <div className="patient-product-search"><Search size={16} /><input value={search} onChange={event => setSearch(event.target.value)} placeholder={t("Search supplies")} aria-label={t("Search supplies")} /></div>
                  <div className="patient-store-actions">
                    <span>{visibleProducts.length} {t("products")}</span>
                    <button type="button" className="patient-cart-toggle" onClick={() => setCartOpen(open => !open)} aria-expanded={cartOpen} aria-label={t("Shopping cart")}>
                      <ShoppingCart size={16} /><span>{cartCount} {t(cartCount === 1 ? "item" : "items")}</span><b>₹{cartSubtotal.toLocaleString(getLocale())}</b>
                    </button>
                  </div>
                </div>
                {cartMessage && <p className="patient-cart-message" role="status">{t(cartMessage)}</p>}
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
                {cartOpen && (
                  <section className="patient-cart-panel" aria-label={t("Shopping cart")}>
                    <div className="patient-cart-heading"><div><h2>{t("Your cart")}</h2><span>{cartCount} {t(cartCount === 1 ? "item" : "items")}</span></div><b>₹{cartSubtotal.toLocaleString(getLocale())}</b></div>
                    {cartItems.length ? (
                      <div className="patient-cart-items">{cartItems.map(item => (
                        <div className="patient-cart-item" key={item.id}>
                          <div className="patient-cart-product"><b>{t(item.name)}</b><span>₹{item.price.toLocaleString(getLocale())} {t("each")}</span></div>
                          <div className="patient-cart-controls">
                            <button type="button" aria-label={`${t("Decrease")} ${t(item.name)} ${t("quantity")}`} onClick={() => updateCartQuantity(item, item.quantity - 1)}>−</button>
                            <span>{item.quantity}</span>
                            <button type="button" aria-label={`${t("Increase")} ${t(item.name)} ${t("quantity")}`} onClick={() => updateCartQuantity(item, item.quantity + 1)} disabled={item.quantity >= item.stock}>+</button>
                            <button type="button" className="patient-cart-remove" onClick={() => removeFromCart(item.id)}>{t("Remove")}</button>
                          </div>
                        </div>
                      ))}</div>
                    ) : <p className="patient-cart-empty">{t("Your cart is empty. Add a product to get started.")}</p>}
                    <div className="patient-cart-subtotal"><span>{t("Subtotal")}</span><b>₹{cartSubtotal.toLocaleString(getLocale())}</b></div>
                    {cartItems.length > 0 && (
                      <form className="checkout-form-box form-grid" onSubmit={placePatientOrder}>
                        <label>{t("Recipient Name")}<input required value={orderRecipient} onChange={e => setOrderRecipient(e.target.value)} placeholder={user.name} /></label>
                        <label>{t("Payment Method")}
                          <select value={orderPayment} onChange={e => setOrderPayment(e.target.value)}>
                            <option value="UPI / QR">UPI / QR</option>
                            <option value="Cash on Delivery">{t("Cash on Delivery")}</option>
                            <option value="Card">{t("Card")}</option>
                          </select>
                        </label>
                        <label className="span-2">{t("Delivery Address")}<input required value={orderAddress} onChange={e => setOrderAddress(e.target.value)} placeholder={t("Enter your delivery address")} /></label>
                        <div className="span-2 form-actions">
                          <button type="submit" className="primary-btn"><CheckCircle2 size={16} /> {t("Place Order")} · ₹{cartSubtotal.toLocaleString(getLocale())}</button>
                        </div>
                      </form>
                    )}
                  </section>
                )}
                <div className="patient-category-list">{categories.map(item => <button key={item} type="button" className={category === item ? "active" : ""} onClick={() => setCategory(item)}>{t(item)}</button>)}</div>
                {visibleProducts.length ? (
                  <div className="patient-product-grid">{visibleProducts.map(product => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      onAdd={addToCart}
                      onBuyNow={buyNowProduct}
                      cartQuantity={cart.find(item => item.productId === product.id)?.quantity || 0}
                    />
                  ))}</div>
                ) : <EmptyState title="No products found" text="Try another search or choose a different category." />}
              </>
            )}

            {section === "Reviews" && (
              <div className="patient-review-layout">
                <section className="patient-panel">
                  <PanelHeading icon={Star} title="Share feedback" subtitle="Tell your care team about your experience with SmartHeal" />
                  <form className="patient-review-form" onSubmit={submitReview}>
                    <fieldset className="patient-rating-picker">
                      <legend>{t("Your rating")}</legend>
                      <div>{[1, 2, 3, 4, 5].map(value => (
                        <button key={value} type="button" aria-label={`${value} star${value === 1 ? "" : "s"}`} aria-pressed={reviewRating === value} onClick={() => setReviewRating(value)}>{value <= reviewRating ? "★" : "☆"}</button>
                      ))}</div>
                    </fieldset>
                    <label>{t("Review")}<textarea value={reviewMessage} onChange={event => setReviewMessage(event.target.value)} minLength={1} maxLength={1000} rows={5} placeholder={t("Share your feedback with the care team...")} required /></label>
                    {reviewError && <p className="patient-upload-error" role="alert">{t(reviewError)}</p>}
                    {reviewSuccess && <p className="patient-upload-success" role="status"><CheckCircle2 size={16} />{t(reviewSuccess)}</p>}
                    <div className="patient-photo-actions"><button className="patient-submit" type="submit" disabled={reviewSubmitting || !reviewMessage.trim()}>{reviewSubmitting ? t("Saving...") : t("Submit review")}</button><span>{t("For urgent or medical questions, contact your care team directly.")}</span></div>
                  </form>
                </section>
                <section className="patient-panel">
                  <PanelHeading icon={ClipboardList} title="Your previous reviews" subtitle={`${reviews.length} ${t("submitted")}`} />
                  {reviews.length ? <div className="patient-review-list">{reviews.map(review => (
                    <article className="patient-review-item" key={review.id}>
                      <div className="patient-review-heading"><span>{"★".repeat(review.rating)}{"☆".repeat(5 - review.rating)}</span><time>{formatDate(review.created_at)}</time></div>
                      <p>{review.message}</p>
                    </article>
                  ))}</div> : <EmptyState title="No reviews yet" text="Your submitted feedback will appear here." />}
                </section>
              </div>
            )}
            </>
          )}
          <footer>
            <span>© 2026 SmartHeal · {t("Your care information, in one place")}</span>
            <span className="api-status"><i className="online" />{t("Private patient record")}</span>
          </footer>
        </div>
      </main>
    </div>
  );
}

function PatientStat({ icon: Icon, label, value, detail }) {
  return <div className="patient-stat-card"><span><Icon size={18} /></span><div><small>{t(label)}</small><b>{value}</b><i>{t(detail)}</i></div></div>;
}

function getRecoveryAssistantResponse(query) {
  if (/\b(uncontrolled bleeding|bleeding (?:won't|will not|doesn't) stop|soaking through (?:the )?dressing|rapidly worsening|spreading redness|red streaks|severe pain|high fever)\b/.test(query)) {
    return "These symptoms may need urgent assessment. Please seek urgent medical care now; if you may be in immediate danger, contact local emergency services. I can't assess symptoms through this chat.";
  }
  if (/\b(infect(?:ion|ed)?|pus|drainage|discharg|odor|odour|bad smell|redness|warmth|swelling|fever)\b/.test(query)) {
    return "Increasing or spreading redness, warmth, swelling, worsening pain, pus or cloudy drainage, unpleasant odor, or fever can be warning signs, but they don't confirm an infection. Contact your care team promptly, especially if symptoms are new or worsening. Seek urgent care for severe or rapidly worsening symptoms.";
  }
  if (/\b(bleed|bleeding)\b/.test(query)) {
    return "I can't assess bleeding through chat. Heavy bleeding, bleeding that won't stop, or blood soaking through a dressing needs urgent medical care. For other bleeding concerns, follow your care team's instructions and contact them.";
  }
  if (/\b(clean|cleaning|wash|dressing|bandage|wound care|care for my wound)\b/.test(query)) {
    return "Follow the wound-care and dressing instructions from your clinician, since care depends on the wound. Wash your hands before and after touching a dressing, and use only products your care team has approved. Contact them if you don't have instructions or are unsure what to do.";
  }
  if (/\b(antibiotic|medicine|medication|ointment|cream|treatment|what should i use)\b/.test(query)) {
    return "I can't recommend medicines, creams, or a treatment plan. Follow your clinician's instructions and contact your care team before starting, stopping, or changing wound treatments.";
  }
  if (/\b(pain|sore|hurts|hurt|itch|itching)\b/.test(query)) {
    return "I can't determine the cause of pain or itching. Contact your care team about new, worsening, or persistent symptoms; seek urgent care if symptoms are severe or rapidly worsening.";
  }
  if (/\b(progress|healing|heal|measure|history|recovery)\b/.test(query)) {
    return "Healing time varies, and your care team is best placed to assess your wound. In SmartHeal, Healing Process graphs measurements entered by your care team. A photo alone doesn't estimate healing; any clearly labeled demo values are examples, not your data.";
  }
  if (/\b(photo|upload|image|report)\b/.test(query)) {
    return "Use Upload Photo to submit a wound photo and optional reported symptoms or pain level for care-team review. Photos are not automatically diagnosed.";
  }
  if (/^(hi|hello|hey|good morning|good afternoon|good evening)[.!?\s]*$/.test(query)) {
    return "Hi! I can help you navigate your SmartHeal record and answer some general wound-care questions. What would you like to know?";
  }
  if (/\bhow\b.{0,40}\b(work|use|navigate)\b/.test(query)) {
    return "SmartHeal lets you share wound photos and reported symptoms for care-team review. Wound Analysis shows review information, not an automatic diagnosis. Healing Process graphs measurements entered by your care team; when there are none, its clearly labeled demo chart is not your data. Use the side menu to move between sections.";
  }
  return "I can share general wound-care information and help you navigate SmartHeal, but I can't diagnose a wound or recommend personalized treatment. For advice about your wound, contact your care team. Seek urgent care for severe or rapidly worsening symptoms.";
}

function RecoveryAssistant({ onNavigate }) {
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState([{
    id: "welcome",
    role: "assistant",
    text: "Hello! I can help you navigate your SmartHeal record and answer some general wound-care questions. I can't diagnose or recommend personalized treatment.",
  }]);

  function sendMessage(event) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    const query = text.toLowerCase();
    const response = getRecoveryAssistantResponse(query);
    const timestamp = Date.now();
    setMessages(current => [
      ...current,
      { id: `${timestamp}-user`, role: "user", text },
      { id: `${timestamp}-assistant`, role: "assistant", text: response },
    ]);
    setDraft("");
  }

  return <section className="patient-panel patient-recovery-assistant">
    <PanelHeading icon={HeartPulse} title="Recovery Assistant" subtitle="General information and help navigating your care record" />
    <p className="patient-assistant-disclaimer">{t("General information only—not a diagnosis or personalized treatment. Messages stay on this page and are not monitored by your care team.")}</p>
    <div className="patient-chat-messages" aria-live="polite">
      {messages.map(message => <div className={`patient-chat-message ${message.role}`} key={message.id}>{message.role === "assistant" ? t(message.text) : message.text}</div>)}
    </div>
    <div className="patient-assistant-shortcuts">
      <button type="button" onClick={() => onNavigate("Upload Photo")}>{t("Upload a photo")}</button>
      <button type="button" onClick={() => onNavigate("Healing Process")}>{t("View healing progress")}</button>
    </div>
    <form className="patient-chat-form" onSubmit={sendMessage}>
      <input value={draft} onChange={event => setDraft(event.target.value)} aria-label={t("Ask the recovery assistant")} placeholder={t("Ask a general wound-care or record question")} />
      <button type="submit" disabled={!draft.trim()}>{t("Send")}</button>
    </form>
  </section>;
}

function PanelHeading({ icon: Icon, title, subtitle, action }) {
  return <div className="patient-panel-heading"><div className="patient-panel-title"><span><Icon size={17} /></span><div><h2>{t(title)}</h2><p>{t(subtitle)}</p></div></div>{action}</div>;
}

function ProgressPanel({ cases, measurements, large = false, linked = true }) {
  return <section className={`patient-panel patient-progress-panel ${large ? "large" : ""}`}>
    <PanelHeading icon={Activity} title="Wound measurement trend" subtitle="Recorded dimensions · estimated area = length × width" />
    {!linked ? <EmptyState title="Your patient record is not linked yet" text="Your record and wound updates will show here after your account is linked." /> : cases.length ? cases.map(woundCase => {
      const chartData = measurements
        .filter(item => item.wound_case_id === woundCase.id)
        .map((item,index) => ({ ...item, label: t("Visit {number}", { number: index + 1 }) }));
      const latestMeasurement = chartData[chartData.length - 1];
      return <div className="patient-progress-case" key={woundCase.id}>
        <h3>{t(chartData.length === 1 ? "Baseline wound measurement" : "Wound measurement trend")} · {t(woundCase.wound_type)} · #{woundCase.id}</h3>
        <div className="patient-case-progress-meta">
          <div><span>{t("Status")}</span><b>{t(woundCase.status)}</b></div>
          <div><span>{t("Opened")}</span><b>{formatDate(woundCase.created_at)}</b></div>
          <div><span>{t("Measurements recorded")}</span><b>{chartData.length}</b></div>
        </div>
        {chartData.length ? (
          <>
            <div className="patient-trend-summary">
              <div><span>{t("Latest recorded area")}</span><b>{latestMeasurement.area.toLocaleString(getLocale())} <small>mm²</small></b></div>
              <i>{t("Last recorded")} {latestMeasurement.date}</i>
            </div>
            <div className="patient-chart">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                  <defs><linearGradient id={`patientAreaFill-${woundCase.id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#4a8de8" stopOpacity={0.22} /><stop offset="95%" stopColor="#4a8de8" stopOpacity={0.01} /></linearGradient></defs>
                  <CartesianGrid strokeDasharray="3 5" vertical={false} stroke="#edf1f6" />
                  <XAxis dataKey="label" tickFormatter={value => t(value)} axisLine={false} tickLine={false} tick={{ fill: "#8995a7", fontSize: 10 }} />
                  <YAxis unit=" mm²" axisLine={false} tickLine={false} width={66} tick={{ fill: "#8995a7", fontSize: 10 }} />
                  <Tooltip labelFormatter={(label,payload) => payload?.[0]?.payload?.date ? `${label} · ${payload[0].payload.date}` : label} formatter={(value,item,payload) => [`${Number(value).toLocaleString(getLocale())} mm² · ${payload.payload.length_mm} × ${payload.payload.width_mm} mm`, t("Approx. area")]} />
                  <Area type="monotone" dataKey="area" stroke="#3979e8" strokeWidth={2.5} fill={`url(#patientAreaFill-${woundCase.id})`} dot={{ r: 3, fill: "#3979e8", strokeWidth: 0 }} activeDot={{ r: 5 }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <p className="patient-chart-disclaimer">{t(chartData.length === 1 ? "Only one visit is recorded. Add a later clinician-measured length and width to assess change; healing progress is not established by one reading." : "Area is a simple estimate from dimensions entered by your care team. It is not an automated wound diagnosis.")}</p>
          </>
        ) : <EmptyState title="No measurements recorded yet" text="Your graph appears after your care team adds wound dimensions to the linked patient record." />}
      </div>;
    }) : <EmptyState title="No wound case recorded yet" text="Your care team needs to link a wound case before its measurements can appear here." />}
  </section>;
}

function PhotoGallery({ photos, emptyText, onDelete, deletingPhotoId }) {
  return photos.length ? (
    <div className="patient-photo-gallery">{photos.map(photo => (
      <figure key={photo.id}>
        <img src={`/api/patient/images/${photo.id}`} alt={t("Wound photo shared with your care team")} loading="lazy" />
        <figcaption>
          <span><Camera size={13} /> {formatDate(photo.created_at)}{photo.review_status && photo.review_status !== "Previously saved" ? ` · ${t(photo.review_status)}` : ""}</span>
          {onDelete && <button type="button" className="patient-photo-delete" onClick={() => onDelete(photo)} disabled={deletingPhotoId === photo.id} aria-label={t("Delete photo from {date}", { date: formatDate(photo.created_at) })}>
            <Trash2 size={13} />{deletingPhotoId === photo.id ? t("Deleting...") : t("Delete")}
          </button>}
        </figcaption>
        {photo.symptoms && <p className="patient-photo-symptoms">{t("Reported symptoms:")} {photo.symptoms.split(",").map(value => t(value.trim())).join(", ")}</p>}
        {photo.pain_level !== null && photo.pain_level !== undefined && <p className="patient-photo-symptoms">{t("Reported pain level:")} {photo.pain_level}/5</p>}
      </figure>
    ))}</div>
  ) : <div className="patient-photo-empty"><ImagePlus size={19} /><span>{emptyText}</span></div>;
}

function ProductCard({ product, compact = false, onAdd, onBuyNow, cartQuantity = 0 }) {
  const stock = Number.isFinite(product.stock) ? product.stock : 0;
  const disabled = stock === 0 || cartQuantity >= stock;
  return <article className={`patient-product-card ${compact ? "compact" : ""}`}>
    <div className="patient-product-art"><Package size={27} /><span>{t(product.category)}</span></div>
    <div className="patient-product-details">
      <small>{t(product.category)}</small>
      <h3>{t(product.name)}</h3>
      <div className="patient-product-meta"><b>₹{product.price.toLocaleString(getLocale())}</b><span>{stock} {t("in stock")}</span></div>
      {onAdd && (
        <div className="product-actions-row">
          <button
            type="button"
            className="secondary-btn"
            onClick={() => onAdd(product)}
            disabled={disabled}
          >
            {t(stock === 0 ? "Out of stock" : cartQuantity >= stock ? "Stock limit reached" : "Add to cart")}
          </button>
          {onBuyNow && (
            <button
              type="button"
              className="primary-btn"
              onClick={() => onBuyNow(product)}
              disabled={disabled}
            >
              {t("Buy Now")}
            </button>
          )}
        </div>
      )}
    </div>
  </article>;
}

function EmptyState({ title, text }) {
  return <div className="patient-empty-state"><span><HeartPulse size={19} /></span><b>{t(title)}</b><p>{t(text)}</p></div>;
}

export default PatientPortal;
