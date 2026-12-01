import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity, ArrowRight, BadgeCheck, Camera, CalendarDays, CheckCircle2, Clock3,
  ClipboardList, HeartPulse, ImagePlus, LogOut, Package, RefreshCw, Search,
  ShieldCheck, ShoppingCart, Star, Trash2, UserRound, UploadCloud
} from "lucide-react";
import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis
} from "recharts";
import { api } from "./services/api";
import { getLocale, LanguageSelector, localizeRecordValue, t, useLanguage } from "./i18n";

const sections = ["Overview", "Wound Analysis", "Upload Photo", "Healing Process", "All Records", "Products", "Reviews"];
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
const demoAnalysisSymptoms = [
  "Dry, sensitive skin",
  "Intense itching",
  "Red, inflamed skin",
  "Dark colored patches",
  "Rough, leathery patches",
  "Oozing or crusting",
  "Swelling"
];
const demoAnalysisActions = [
  "Moisturize regularly with fragrance-free products",
  "Avoid triggers like harsh soaps and allergens",
  "Use mild, non-soap cleansers",
  "Apply topical corticosteroids as prescribed",
  "Take shorter, lukewarm showers",
  "Consult a dermatologist for proper treatment"
];
const demoCaseUpdates = [
  { id: "demo-review", title: "Example case update", detail: "Demo entry · not part of your care record" },
  { id: "demo-follow-up", title: "Example follow-up note", detail: "Sample only · not a real appointment" },
];
const formatDate = value => value ? new Date(value).toLocaleDateString(getLocale(), {
  day: "numeric", month: "short", year: "numeric"
}) : t("Not recorded");
const demoHealingMeasurements = [
  { date: "Week 1", area: 640 },
  { date: "Week 2", area: 590 },
  { date: "Week 3", area: 525 },
  { date: "Week 4", area: 460 },
  { date: "Week 5", area: 390 },
  { date: "Week 6", area: 330 },
];

function PatientPortal({ user, onLogout, products }) {
  const { language } = useLanguage();
  const [patient, setPatient] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [section, setSection] = useState("Overview");
  const [category, setCategory] = useState("All");
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [cartMessage, setCartMessage] = useState("");
  const [photo, setPhoto] = useState(null);
  const [photoError, setPhotoError] = useState("");
  const [photoMessage, setPhotoMessage] = useState("");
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

  async function loadRecord() {
    setLoading(true);
    setError("");
    setPhotoUploadEnabled(false);
    try {
      const response = await api.get("/patient/record");
      setPatient(response.data.patient);
      setReviews(response.data.reviews || []);
      setPhotoUploadEnabled(response.data.photo_upload_enabled === true);
      setPhotoUploadMode(response.data.photo_upload_mode || "");
    } catch (requestError) {
      setError(requestError.response?.data?.error || "Unable to load your patient record. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setCart([]);
    setCartOpen(false);
    setCartMessage("");
    loadRecord();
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
    setPhotoMessage("");
    try {
      await api.post("/patient/images", formData);
      setPhoto(null);
      setPhotoConfirmed(false);
      setSelectedSymptoms([]);
      setPainLevel(null);
      photoForm.current?.reset();
      setPhotoMessage("Photo and report submitted for care-team review.");
      await loadRecord();
    } catch (requestError) {
      setPhotoError(requestError.response?.data?.error || "Could not upload this photo. Please try again.");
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
      area: Math.round(item.length_mm * item.width_mm * 10) / 10,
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
  const latestMeasurement = measurements[measurements.length - 1];
  const recentActivity = useMemo(() => [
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
  ].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, 6), [photos, patientCases]);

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

  return (
    <div className="patient-portal" lang={language}>
      <header className="patient-topbar">
        <div className="patient-brand"><span><HeartPulse size={22} /></span><b>SmartHeal</b><i>{t("Patient portal")}</i></div>
        <div className="patient-account">
          <LanguageSelector />
          <div className="patient-account-name"><b>{user.name}</b><span>{user.email}</span></div>
          <button type="button" className="patient-signout" onClick={signOut}><LogOut size={16} />{t("Sign out")}</button>
        </div>
      </header>

      <div className="patient-layout">
        <nav className="patient-nav" aria-label={t("Patient portal")}>
          <div className="patient-nav-heading">{t("MY CARE")}</div>
          {sections.map(item => (
            <button key={item} type="button" className={section === item ? "active" : ""} onClick={() => setSection(item)}>
              {item === "Overview" && <Activity size={16} />}
              {item === "All Records" && <ClipboardList size={16} />}
              {item === "Wound Analysis" && <CalendarDays size={16} />}
              {item === "Upload Photo" && <Camera size={16} />}
              {item === "Healing Process" && <Activity size={16} />}
              {item === "Products" && <Package size={16} />}
              {item === "Reviews" && <Star size={16} />}
              {t(item)}
            </button>
          ))}
        </nav>

        <main className="patient-content">
        <div className="patient-welcome">
          <div>
            <div className="eyebrow">{t("YOUR CARE SPACE")}</div>
            <h1>{section === "Overview" ? `${t("Welcome")}, ${patientName.trim().split(/\s+/)[0]}` : t(section)}</h1>
            <p>{section === "Overview"
              ? t("Share wound updates with your care team and follow the measurements they record.")
              : section === "Products"
                ? t("Browse an example catalogue of wound-care supplies.")
                : t("Your care-team updates, wound photos and recorded measurements in one place.")}</p>
          </div>
          <div className="patient-head-actions">
            {patient && <span className="patient-secure-label"><ShieldCheck size={15} /> {t("Private patient record")}</span>}
            <button type="button" className="patient-refresh" onClick={loadRecord} disabled={loading}><RefreshCw size={14} /> {t("Refresh")}</button>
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
              <>
                <div className="patient-dashboard-stack">
                  <section className="patient-recovery-hero">
                    <div>
                      <span>{t("YOUR CARE JOURNEY")}</span>
                      <h2>{t("Track Your Wound Recovery Journey")}</h2>
                      <p>{t("Share wound photos and reported symptoms with your care team. Healing trends use measurements recorded in your patient record.")}</p>
                    </div>
                    <button type="button" className="patient-submit" onClick={() => setSection("Upload Photo")}>{t("Get Started")} <ArrowRight size={16} /></button>
                  </section>
                  <div className="patient-recovery-features">
                    <article><span><Camera size={18} /></span><b>{t("Photo review")}</b><p>{t("Share a wound photo and symptoms for care-team review. Photos are not automatically diagnosed.")}</p></article>
                    <article><span><Activity size={18} /></span><b>{t("Progress tracking")}</b><p>{t("See your photo history and actual dimensions recorded by your care team.")}</p></article>
                    <article><span><HeartPulse size={18} /></span><b>{t("Recovery Assistant")}</b><p>{t("Get general wound-care information and help navigating your record.")}</p></article>
                  </div>
                  <section className="patient-panel patient-report-cta">
                    <PanelHeading icon={UploadCloud} title="Share a wound update" subtitle="Send a photo, optional pain rating and symptoms to your care team" />
                    <p>{t("Submissions are marked for human review. SmartHeal does not generate an automatic diagnosis or treatment plan.")}</p>
                    <button type="button" className="patient-submit" onClick={() => setSection("Upload Photo")}>{t("Start a photo report")} <ArrowRight size={16} /></button>
                  </section>
                  <section className="patient-panel">
                    <PanelHeading icon={Clock3} title="Recent activity" subtitle="Latest entries in your patient record" />
                    {recentActivity.length ? <div className="patient-activity-list">{recentActivity.map(item => {
                      const Icon = item.icon;
                      return <article className="patient-activity-item" key={item.id}>
                        <span><Icon size={16} /></span>
                        <div><b>{t(item.title)}</b><small>{t(item.detail)}</small></div>
                        <time>{formatDate(item.createdAt)}</time>
                      </article>;
                    })}</div> : <EmptyState title="No recent activity" text="Photos and case updates from your care team will appear here." />}
                  </section>
                  <RecoveryAssistant onNavigate={setSection} />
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
                  <section className="patient-panel patient-catalog-preview">
                    <PanelHeading icon={Package} title="Wound-care products" subtitle="Browse the example product catalogue" action={<button className="patient-text-link" type="button" onClick={() => setSection("Products")}>{t("View products")} <ArrowRight size={15} /></button>} />
                    <div className="patient-product-preview">{products.slice(0, 4).map(product => <ProductCard key={product.id} product={product} compact />)}</div>
                  </section>
                </div>
              </>
            )}

            {section === "Wound Analysis" && (
              patient ? (
                <>
                  <div className="patient-stats-grid">
                    <PatientStat icon={BadgeCheck} label="Care status" value={t(patient.status)} detail={t("Record dated {date}", { date: localizeRecordValue(patient.last) })} />
                    <PatientStat icon={ClipboardList} label="Case updates" value={patientCases.length} detail="Shared by your care team" />
                    <PatientStat icon={ImagePlus} label="Wound photos" value={photos.length} detail="Available in your record" />
                  </div>
                  <section className="patient-panel">
                    <PanelHeading icon={ShieldCheck} title="Photo review results" subtitle="Latest photo submission and care-team review status" />
                    {latestPhoto ? (
                      <>
                        <div className="patient-review-result-row">
                          <span><Clock3 size={17} /></span>
                          <div><b>{t(latestPhoto.review_status)}</b><small>{t("Submitted")} {formatDate(latestPhoto.created_at)}</small></div>
                        </div>
                        <p className="patient-review-result-symptoms"><b>{t("Reported symptoms:")}</b> {latestPhoto.symptoms ? latestPhoto.symptoms.split(",").map(value => t(value.trim())).join(", ") : t("None selected")}</p>
                        {latestPhoto.pain_level !== null && latestPhoto.pain_level !== undefined && <p className="patient-review-result-symptoms"><b>{t("Reported pain level:")}</b> {latestPhoto.pain_level}/5</p>}
                        <div className="patient-analysis-note"><ShieldCheck size={17} /><p>{t("No automatic skin or wound diagnosis, confidence score, or treatment recommendations are generated. Your photo and reported symptoms are available for care-team review.")}</p></div>
                      </>
                    ) : <EmptyState title="No photo review available" text="Submit a photo for care-team review to see its status and reported symptoms here." />}
                  </section>
                  <section className="patient-panel patient-demo-analysis">
                    <PanelHeading icon={Activity} title="Example analysis results" subtitle="Static demo content · not generated from your photo" action={<span className="patient-demo-badge">{t("DEMO ONLY")}</span>} />
                    <div className="patient-demo-result-meta">
                      <strong>{t("85% confidence")} <span>{t("(example only)")}</span></strong>
                      <span>{t("Demo preview ·")} {new Date().toLocaleDateString(getLocale(), { day: "numeric", month: "long", year: "numeric" })}</span>
                    </div>
                    <div className="patient-demo-condition">
                      <h3>{t("Eczema (Atopic Dermatitis)")}</h3>
                      <p>{t("A common condition that can make skin red and itchy. It is common in children but can occur at any age. Eczema is long-lasting (chronic) and may flare periodically.")}</p>
                    </div>
                    <div className="patient-demo-result-grid">
                      <div>
                        <h4>{t("Common symptoms")}</h4>
                        <ul>{demoAnalysisSymptoms.map(symptom => <li key={symptom}>{t(symptom)}</li>)}</ul>
                      </div>
                      <div>
                        <h4>{t("Example actions from the supplied mockup")}</h4>
                        <ul>{demoAnalysisActions.map(action => <li key={action}>{t(action)}</li>)}</ul>
                      </div>
                    </div>
                    <div className="patient-analysis-note"><ShieldCheck size={17} /><p>{t("This is sample UI content only. It is not based on your photo, symptoms, or patient record and is not a diagnosis or personalized medical advice. Contact your care team with wound concerns.")}</p></div>
                    <div className="patient-demo-actions">
                      <button type="button" disabled title={t("Unavailable for demo content")}><CalendarDays size={15} />{t("Set Reminder")}</button>
                      <button type="button" disabled title={t("Unavailable for demo content")}><ClipboardList size={15} />{t("Save to History")}</button>
                      <span>{t("Actions are unavailable for this demo result.")}</span>
                    </div>
                  </section>
                  <section className="patient-panel">
                    <PanelHeading icon={Camera} title="Recent wound photos" subtitle="Photos linked to your patient record" action={<button className="patient-text-link" type="button" onClick={() => setSection("Upload Photo")}>{t("Upload photo")} <ArrowRight size={15} /></button>} />
                    <PhotoGallery photos={[...photos].reverse().slice(0, 4)} emptyText="No photos have been added to your linked record yet." />
                  </section>
                  <section className="patient-panel">
                    <PanelHeading
                      icon={ClipboardList}
                      title="Recent case updates"
                      subtitle={patientCases.length ? "Updates shared by your care team" : "Illustrative examples · not part of your care record"}
                      action={!patientCases.length && <span className="patient-demo-badge">{t("DEMO ONLY")}</span>}
                    />
                    <div className="patient-case-list">
                      {(patientCases.length ? patientCases.slice(0, 3).map(item => ({
                        id: item.id,
                        title: t(item.wound_type),
                        detail: `${t(item.status)} · ${formatDate(item.created_at)}`,
                      })) : demoCaseUpdates).map(item => (
                        <div className="patient-case-row" key={item.id}>
                          <span className="patient-case-marker"><ClipboardList size={16} /></span>
                          <div><b>{t(item.title)}</b><span>{t(item.detail)}</span></div>
                        </div>
                      ))}
                    </div>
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
                    <div className="patient-timeline-heading"><h2>{t("Wound photos")}</h2><button className="patient-text-link" type="button" onClick={() => setSection("Upload Photo")}>{t("Add photo")} <ArrowRight size={14} /></button></div>
                    <PhotoGallery photos={[...photos].reverse()} emptyText="No photos are attached to this record yet." />
                    <div className="patient-care-note"><ShieldCheck size={18} /><p>{t("These details are shared with you by your care team. Contact them if information looks incorrect or you have questions about your care.")}</p></div>
                  </>
                ) : <EmptyState title="Your record will appear here" text={`Ask your care team to link your patient record to ${user.email}. Only your linked record can be shown here.`} />}
              </section>
            )}

            {section === "Healing Process" && (
              <>
                <ProgressPanel measurements={measurements} latestMeasurement={latestMeasurement} large demoWhenEmpty />
              </>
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
                    <label className="patient-photo-attestation"><input type="checkbox" checked={photoConfirmed} onChange={event => setPhotoConfirmed(event.target.checked)} /><span>{t("I confirm this photo shows a wound and is intended for my care team. SmartHeal does not automatically verify or diagnose it.")}</span></label>
                    {photoError && <p className="patient-upload-error" role="alert">{t(photoError)}</p>}
                    {photoMessage && <p className="patient-upload-success" role="status"><CheckCircle2 size={16} />{t(photoMessage)}</p>}
                    <div className="patient-photo-actions"><button className="patient-submit" type="submit" disabled={uploading || !photo || !photoConfirmed || !photoUploadEnabled}><UploadCloud size={16} />{uploading ? t("Uploading...") : t("Submit for care-team review")}</button><span>{!photo ? t("Choose a photo to continue.") : !photoConfirmed ? t("Confirm the photo is ready for care-team review to enable submission.") : t("Your photo and reported symptoms will be marked pending care-team review.")}</span></div>
                  </form>
                  <div className="patient-analysis-note"><ShieldCheck size={17} /><p>{t(photoUploadMode === "pending_review" ? "Photo content is not automatically screened or diagnosed. Submit only wound images; non-wound images may also be uploaded. Every photo is marked pending care-team review." : "Photo uploads are paused because no validated local wound-image classifier is configured. Existing photos remain available to view or delete.")}</p></div>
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
                    <p className="patient-cart-disclaimer">{t("Demo cart only. It does not place orders or process payments.")}</p>
                  </section>
                )}
                <div className="patient-category-list">{categories.map(item => <button key={item} type="button" className={category === item ? "active" : ""} onClick={() => setCategory(item)}>{t(item)}</button>)}</div>
                {visibleProducts.length ? (
                  <div className="patient-product-grid">{visibleProducts.map(product => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      onAdd={addToCart}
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
        </main>
      </div>
      <footer className="patient-footer">© 2026 SmartHeal · {t("Your care information, in one place")}</footer>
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

function ProgressPanel({ measurements, latestMeasurement, large = false, onView, demoWhenEmpty = false }) {
  const isDemo = demoWhenEmpty && measurements.length === 0;
  const chartData = isDemo
    ? demoHealingMeasurements.map(item => ({ ...item, label: item.date }))
    : measurements.map(item => ({ ...item, label: item.date }));
  return <section className={`patient-panel patient-progress-panel ${large ? "large" : ""}`}>
    <PanelHeading icon={Activity} title="Wound measurement trend" subtitle={isDemo ? "Illustrative sample only · not part of your medical record" : "Recorded dimensions · estimated area = length × width"} action={isDemo ? <span className="patient-demo-badge">{t("DEMO")}</span> : onView && <button className="patient-text-link" type="button" onClick={onView}>{t("Analysis")} <ArrowRight size={15} /></button>} />
    {chartData.length ? (
      <>
        <div className="patient-trend-summary">
          {isDemo
            ? <><div><span>{t("Sample area trend")}</span><b>{t("Illustrative")}</b></div><i>{t("Sample values · not patient data")}</i></>
            : <><div><span>{t("Latest recorded area")}</span><b>{latestMeasurement.area.toLocaleString(getLocale())} <small>mm²</small></b></div><i>{t("Last recorded")} {latestMeasurement.date}</i></>}
        </div>
        <div className="patient-chart">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
              <defs><linearGradient id="patientAreaFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={isDemo ? "#d39a43" : "#4a8de8"} stopOpacity={0.22} /><stop offset="95%" stopColor={isDemo ? "#d39a43" : "#4a8de8"} stopOpacity={0.01} /></linearGradient></defs>
              <CartesianGrid strokeDasharray="3 5" vertical={false} stroke="#edf1f6" />
              <XAxis dataKey="label" tickFormatter={value => t(value)} axisLine={false} tickLine={false} tick={{ fill: "#8995a7", fontSize: 10 }} />
              <YAxis unit=" mm²" axisLine={false} tickLine={false} width={66} tick={{ fill: "#8995a7", fontSize: 10 }} />
              <Tooltip formatter={value => [`${Number(value).toLocaleString(getLocale())} mm²`, t("Approx. area")]} />
              <Area type="monotone" dataKey="area" stroke={isDemo ? "#b77b21" : "#3979e8"} strokeWidth={2.5} fill="url(#patientAreaFill)" dot={{ r: 3, fill: isDemo ? "#b77b21" : "#3979e8", strokeWidth: 0 }} activeDot={{ r: 5 }} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <p className="patient-chart-disclaimer">{t(isDemo ? "Illustrative sample values only. They are not patient measurements, a healing prediction, or medical advice." : "Area is a simple estimate from dimensions entered by your care team. It is not an automated wound diagnosis.")}</p>
      </>
    ) : <EmptyState title="No measurements recorded yet" text="Your graph appears after your care team adds wound dimensions to the linked patient record." />}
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

function ProductCard({ product, compact = false, onAdd, cartQuantity = 0 }) {
  const stock = Number.isFinite(product.stock) ? product.stock : 0;
  return <article className={`patient-product-card ${compact ? "compact" : ""}`}>
    <div className="patient-product-art"><Package size={27} /><span>{t(product.category)}</span></div>
    <div className="patient-product-details">
      <small>{t(product.category)}</small>
      <h3>{t(product.name)}</h3>
      <div className="patient-product-meta"><b>₹{product.price.toLocaleString(getLocale())}</b><span>{stock} {t("in stock")}</span></div>
      {onAdd && <button
        type="button"
        className="patient-product-add"
        onClick={() => onAdd(product)}
        disabled={stock === 0 || cartQuantity >= stock}
      >
        {t(stock === 0 ? "Out of stock" : cartQuantity >= stock ? "Stock limit reached" : "Add to cart")}
      </button>}
    </div>
  </article>;
}

function EmptyState({ title, text }) {
  return <div className="patient-empty-state"><span><HeartPulse size={19} /></span><b>{t(title)}</b><p>{t(text)}</p></div>;
}

export default PatientPortal;
