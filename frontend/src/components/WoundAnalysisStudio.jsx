import React, { useEffect, useState } from "react";
import {
  Activity, AlertTriangle, CheckCircle2, Download, Eye, Layers, Maximize2,
  Microscope, Ruler, ShieldAlert, ShieldCheck, Sparkles, X, XCircle
} from "lucide-react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend,
  Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis
} from "recharts";
import { getLocale, t, useLanguage } from "../i18n";

const CHECK_LABELS = {
  image_quality: "Image Quality & Exposure",
  scene_authenticity: "Clinical Scene Authenticity",
  dermal_context: "Skin & Periwound Context",
  lesion_localization: "Wound Lesion Localization",
  tissue_texture: "Biological Tissue Texture",
};

const TISSUE_COLORS = {
  Granulation: "#e11d48",
  Slough: "#f59e0b",
  Necrotic: "#6d28d9",
  Epithelial: "#ec4899",
};

function localizeObservation(obs) {
  if (!obs || typeof obs !== "string") return obs;
  let match = obs.match(
    /^Segmented wound area covers ([\d.]+)% of frame \((\d+) px²; est\. ([\d.]+) × ([\d.]+) mm\)\.$/
  );
  if (match) {
    return t(
      "Segmented wound area covers {coverage}% of frame ({areaPx} px²; est. {length} × {width} mm).",
      { coverage: match[1], areaPx: match[2], length: match[3], width: match[4] }
    );
  }
  match = obs.match(
    /^Tissue composition: ([\d.]+)% granulation, ([\d.]+)% slough\/fibrin, ([\d.]+)% necrotic\/eschar, ([\d.]+)% epithelial edge\.$/
  );
  if (match) {
    return t(
      "Tissue composition: {gran}% granulation, {slough}% slough/fibrin, {necro}% necrotic/eschar, {epi}% epithelial edge.",
      { gran: match[1], slough: match[2], necro: match[3], epi: match[4] }
    );
  }
  match = obs.match(
    /^Periwound erythema occupies ([\d.]+)% of the surrounding border \(Redness Index: ([\d.]+)\/100, ΔE: ([\d.]+)\)\.$/
  );
  if (match) {
    return t(
      "Periwound erythema occupies {erythema}% of the surrounding border (Redness Index: {redness}/100, ΔE: {deltaE}).",
      { erythema: match[1], redness: match[2], deltaE: match[3] }
    );
  }
  return t(obs);
}

export function WoundRejectionCard({ rejection, onDismiss }) {
  useLanguage();
  if (!rejection) return null;
  const validation = rejection.validation || {};
  const checks = validation.checks || {};
  const reasons = validation.rejection_reasons?.length
    ? validation.rejection_reasons
    : [rejection.error || "Image rejected: does not appear to be a valid clinical wound photograph."];

  return (
    <section className="ip-rejection-card" role="alert">
      <div className="ip-rejection-head">
        <div className="ip-rejection-badge">
          <ShieldAlert size={22} />
        </div>
        <div className="ip-rejection-title">
          <div className="ip-rejection-kicker">{t("WOUND IP SCREENING · REJECTED")}</div>
          <h3>{t("Non-Wound Image Rejected")}</h3>
          <p>{t(reasons[0])}</p>
        </div>
        <div className="ip-rejection-score">
          <span>{t("Confidence")}</span>
          <strong>{Number(validation.confidence ?? 0).toFixed(1)}%</strong>
          <small>{t("Min. 56% required")}</small>
        </div>
        {onDismiss && (
          <button type="button" className="ip-icon-close" onClick={onDismiss} aria-label={t("Dismiss alert")}>
            <X size={16} />
          </button>
        )}
      </div>

      {reasons.length > 1 && (
        <ul className="ip-rejection-reasons">
          {reasons.map((reason, idx) => (
            <li key={idx}><AlertTriangle size={14} /><span>{t(reason)}</span></li>
          ))}
        </ul>
      )}

      {Object.keys(checks).length > 0 && (
        <div className="ip-check-grid">
          {Object.entries(checks).map(([key, item]) => (
            <div className={`ip-check-item ${item.passed ? "passed" : "failed"}`} key={key}>
              <div className="ip-check-top">
                {item.passed ? <CheckCircle2 size={15} /> : <XCircle size={15} />}
                <b>{t(CHECK_LABELS[key] || key)}</b>
                <span>{Number(item.score ?? 0).toFixed(0)}/100</span>
              </div>
              <div className="ip-check-bar"><i style={{ width: `${Math.min(100, Math.max(0, item.score || 0))}%` }} /></div>
              <small>{item.detail}</small>
            </div>
          ))}
        </div>
      )}

      <div className="ip-rejection-foot">
        <ShieldCheck size={15} />
        <span>{t("Only genuine wound photographs (cuts, ulcers, burns, incisions, abrasions) are accepted for clinical storage and analysis.")}</span>
      </div>
    </section>
  );
}

export function WoundAnalysisStudio({
  analysis,
  originalImageUrl,
  title = "Automated Wound Image Processing & Analysis",
  subtitle,
  meta = {},
}) {
  useLanguage();
  const [viewMode, setViewMode] = useState("grid");
  const [activeLayer, setActiveLayer] = useState("overlay");
  const [lightbox, setLightbox] = useState(null);

  useEffect(() => {
    if (!lightbox) return;
    const onKey = (e) => {
      if (e.key === "Escape") setLightbox(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightbox]);

  if (!analysis) return null;

  const morph = analysis.morphometrics || {};
  const tissue = analysis.tissue || {};
  const color = analysis.colorimetry || {};
  const clinical = analysis.clinical || {};
  const imgs = analysis.generated_images || {};
  const checks = analysis.validation?.checks || {};
  const histogram = Array.isArray(analysis.histogram) ? analysis.histogram : [];

  const layers = [
    {
      key: "overlay",
      label: t("Contour & Bounding Box"),
      desc: t("Segmented wound boundary, centroid crosshair, and morphometric bounding box"),
      url: imgs.overlay_url,
    },
    {
      key: "mask",
      label: t("Morphological Mask"),
      desc: t("Binary region-of-interest isolation after multi-colorspace thresholding & hole fill"),
      url: imgs.mask_url,
    },
    {
      key: "tissue",
      label: t("Tissue Classification Map"),
      desc: t("Pixel-wise CIE LAB classification of granulation, slough, necrotic & epithelial zones"),
      url: imgs.tissue_url,
    },
    {
      key: "heatmap",
      label: t("Erythema Heatmap"),
      desc: t("False-color vascularity & periwound inflammation intensity distribution"),
      url: imgs.heatmap_url,
    },
  ];
  if (originalImageUrl) {
    layers.unshift({
      key: "original",
      label: t("Original Upload"),
      desc: t("Source clinical photograph submitted for IP processing"),
      url: originalImageUrl,
    });
  }

  const currentLayer = layers.find(item => item.key === activeLayer) || layers[0];

  const tissueChartData = [
    { name: t("Granulation"), value: Number(tissue.granulation_pct ?? 0), fill: TISSUE_COLORS.Granulation },
    { name: t("Slough"), value: Number(tissue.slough_pct ?? 0), fill: TISSUE_COLORS.Slough },
    { name: t("Necrotic"), value: Number(tissue.necrotic_pct ?? 0), fill: TISSUE_COLORS.Necrotic },
    { name: t("Epithelial"), value: Number(tissue.epithelial_pct ?? 0), fill: TISSUE_COLORS.Epithelial },
  ];

  const validationChartData = Object.entries(checks).map(([key, item]) => {
    const localized = t(CHECK_LABELS[key] || key);
    return {
      name: localized,
      short: localized.split(" ")[0],
      score: Number(item.score ?? 0),
      passed: item.passed,
    };
  });

  const riskTone =
    clinical.risk_level === "Low"
      ? "good"
      : clinical.risk_level === "Elevated"
        ? "danger"
        : "warn";

  const healingScore = Number(clinical.healing_score ?? 0);
  const scoreTone = healingScore >= 72 ? "good" : healingScore >= 48 ? "warn" : "danger";
  const mmUnit = t("mm");
  const mm2Unit = t("mm²");

  return (
    <section className="ip-studio-card">
      <header className="ip-studio-header">
        <div className="ip-studio-heading">
          <div className="ip-studio-eyebrow">
            <Microscope size={14} />
            <span>{t("SMARTHEAL CLINICAL IP ENGINE")}</span>
          </div>
          <h3>{t(title)}</h3>
          <p>{subtitle || (meta.createdAt ? t("Processed {date}", { date: new Date(meta.createdAt).toLocaleString(getLocale()) }) : t("Multi-colorspace segmentation, tissue quantification, and morphometric analysis"))}</p>
        </div>

        <div className="ip-studio-badges">
          <div className={`ip-score-pill ${scoreTone}`}>
            <span>{t("Healing Score")}</span>
            <strong>{healingScore.toFixed(1)}<small>/100</small></strong>
          </div>
          <div className="ip-score-pill blue">
            <span>{t("Wound Confidence")}</span>
            <strong>{Number(analysis.confidence ?? 0).toFixed(1)}%</strong>
          </div>
          <div className={`ip-stage-pill ${riskTone}`}>
            <b>{t(clinical.wound_stage || "Analyzed")}</b>
            <span>{t("Risk")}: {t(clinical.risk_level || "Moderate")}</span>
          </div>
        </div>
      </header>

      {(meta.patientName || meta.symptoms || (meta.painLevel !== undefined && meta.painLevel !== null) || meta.notes) && (
        <div className="ip-meta-strip">
          {meta.patientName && <span><b>{t("Patient")}:</b> {meta.patientName}</span>}
          {meta.symptoms && <span><b>{t("Reported symptoms:")}</b> {meta.symptoms.split(",").map(v => t(v.trim())).join(", ")}</span>}
          {meta.painLevel !== undefined && meta.painLevel !== null && <span><b>{t("Pain rating")}:</b> {meta.painLevel}/5</span>}
          {meta.notes && <span><b>{t("Notes")}:</b> {meta.notes}</span>}
        </div>
      )}

      {/* Generated Image Processing Visualizations */}
      <div className="ip-section-block">
        <div className="ip-section-toolbar">
          <div>
            <h4><Layers size={16} /> {t("Generated Diagnostic Output Images")}</h4>
            <p>{t("Click any generated output to inspect full-resolution details or download PNG.")}</p>
          </div>
          <div className="ip-view-toggle">
            <button type="button" className={viewMode === "grid" ? "active" : ""} onClick={() => setViewMode("grid")}>
              {t("All Outputs Grid")}
            </button>
            <button type="button" className={viewMode === "tabs" ? "active" : ""} onClick={() => setViewMode("tabs")}>
              {t("Focused Inspector")}
            </button>
          </div>
        </div>

        {viewMode === "grid" ? (
          <div className="ip-generated-grid">
            {layers.map(layer => (
              <figure className="ip-generated-tile" key={layer.key}>
                <div className="ip-tile-media" onClick={() => setLightbox(layer)}>
                  <img src={layer.url} alt={layer.label} loading="lazy" />
                  <span className="ip-tile-zoom"><Maximize2 size={14} /> {t("Inspect")}</span>
                </div>
                <figcaption>
                  <div>
                    <b>{layer.label}</b>
                    <small>{layer.desc}</small>
                  </div>
                  <div className="ip-tile-actions">
                    <button type="button" onClick={() => setLightbox(layer)} title={t("Zoom image")}><Eye size={14} /></button>
                    <a href={layer.url} download={`smartheal-${layer.key}.png`} title={t("Download PNG")}><Download size={14} /></a>
                  </div>
                </figcaption>
              </figure>
            ))}
          </div>
        ) : (
          <div className="ip-focused-inspector">
            <div className="ip-layer-tabs">
              {layers.map(layer => (
                <button
                  type="button"
                  key={layer.key}
                  className={currentLayer.key === layer.key ? "active" : ""}
                  onClick={() => setActiveLayer(layer.key)}
                >
                  {layer.label}
                </button>
              ))}
            </div>
            {currentLayer && (
              <div className="ip-focused-stage">
                <img src={currentLayer.url} alt={currentLayer.label} onClick={() => setLightbox(currentLayer)} />
                <div className="ip-focused-caption">
                  <div>
                    <b>{currentLayer.label}</b>
                    <p>{currentLayer.desc}</p>
                  </div>
                  <div className="ip-focused-btns">
                    <button type="button" className="secondary-btn" onClick={() => setLightbox(currentLayer)}><Maximize2 size={14} /> {t("Fullscreen")}</button>
                    <a className="primary-btn" href={currentLayer.url} download={`smartheal-${currentLayer.key}.png`}><Download size={14} /> {t("Download PNG")}</a>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Morphometric & Colorimetric KPI Strip */}
      <div className="ip-section-block">
        <div className="ip-section-toolbar">
          <div>
            <h4><Ruler size={16} /> {t("Morphometric & Colorimetric Measurements")}</h4>
            <p>{morph.calibrated ? t("Calibrated using clinician-supplied dimensions.") : t("Estimated via macro clinical camera scale (enter Length × Width mm for calibrated precision).")}</p>
          </div>
          <span className={`ip-cal-pill ${morph.calibrated ? "calibrated" : ""}`}>
            {morph.calibrated ? t("Clinician Calibrated") : t("IP Scale Estimate")}
          </span>
        </div>

        <div className="ip-kpi-grid">
          <div className="ip-kpi-box">
            <span>{t("Est. Dimensions")}</span>
            <strong>{morph.estimated_length_mm ?? "—"} × {morph.estimated_width_mm ?? "—"} <small>{mmUnit}</small></strong>
            <small>{t("Bounding box L × W")}</small>
          </div>
          <div className="ip-kpi-box">
            <span>{t("Wound Area")}</span>
            <strong>{Number(morph.estimated_area_mm2 ?? 0).toLocaleString(getLocale())} <small>{mm2Unit}</small></strong>
            <small>{Number(morph.area_px ?? 0).toLocaleString(getLocale())} px² ({morph.coverage_pct ?? 0}% {t("frame")})</small>
          </div>
          <div className="ip-kpi-box">
            <span>{t("Contour Perimeter")}</span>
            <strong>{Number(morph.perimeter_px ?? 0).toLocaleString(getLocale())} <small>px</small></strong>
            <small>{t("Circularity index")}: {morph.circularity ?? "0.00"}</small>
          </div>
          <div className="ip-kpi-box">
            <span>{t("Redness / Erythema")}</span>
            <strong>{Number(color.redness_index ?? 0).toFixed(1)}<small>/100</small></strong>
            <small>{t("Periwound border")}: {tissue.erythema_pct ?? 0}%</small>
          </div>
          <div className="ip-kpi-box">
            <span>{t("Wound Contrast (ΔE)")}</span>
            <strong>{Number(color.contrast_delta_e ?? 0).toFixed(1)}</strong>
            <small>{t("CIE76 vs surrounding skin")}</small>
          </div>
          <div className="ip-kpi-box">
            <span>{t("Texture Variance")}</span>
            <strong>{Number(color.texture_variance ?? 0).toFixed(1)}</strong>
            <small>{t("Edge density")}: {color.edge_density_pct ?? 0}%</small>
          </div>
        </div>
      </div>

      {/* Interactive IP Graphs */}
      <div className="ip-charts-grid">
        <div className="ip-chart-card">
          <div className="ip-chart-head">
            <div>
              <h5>{t("Clinical Tissue Composition (%)")}</h5>
              <p>{t("Pixel-level distribution across wound bed zones")}</p>
            </div>
          </div>
          <div className="ip-chart-split">
            <div className="ip-chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={tissueChartData} layout="vertical" margin={{ top: 4, right: 20, left: 10, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 4" horizontal={false} stroke="#e2e8f0" />
                  <XAxis type="number" domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: "#64748b" }} />
                  <YAxis type="category" dataKey="name" width={90} tick={{ fontSize: 11, fill: "#334155", fontWeight: 600 }} />
                  <Tooltip formatter={(val) => [`${val}%`, t("Tissue Share")]} />
                  <Bar dataKey="value" radius={[0, 6, 6, 0]} barSize={20}>
                    {tissueChartData.map((entry) => (
                      <Cell key={entry.name} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="ip-chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={tissueChartData.filter(d => d.value > 0)}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={45}
                    outerRadius={74}
                    paddingAngle={3}
                  >
                    {tissueChartData.filter(d => d.value > 0).map((entry) => (
                      <Cell key={entry.name} fill={entry.fill} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val) => [`${val}%`, t("Share")]} />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        <div className="ip-chart-card">
          <div className="ip-chart-head">
            <div>
              <h5>{t("Wound ROI RGB Color Histogram")}</h5>
              <p>{t("Normalized 32-bin Red, Green & Blue intensity inside segmented wound")}</p>
            </div>
          </div>
          <div className="ip-chart-box tall">
            {histogram.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={histogram} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 4" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="bin" tick={{ fontSize: 10, fill: "#64748b" }} />
                  <YAxis unit="%" tick={{ fontSize: 10, fill: "#64748b" }} />
                  <Tooltip labelFormatter={(_, p) => p?.[0]?.payload?.range ? `${t("Intensity")} ${p[0].payload.range}` : ""} />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Area type="monotone" dataKey="red" name={t("Red")} stroke="#ef4444" fill="#ef4444" fillOpacity={0.18} strokeWidth={2} />
                  <Area type="monotone" dataKey="green" name={t("Green")} stroke="#10b981" fill="#10b981" fillOpacity={0.14} strokeWidth={2} />
                  <Area type="monotone" dataKey="blue" name={t("Blue")} stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.14} strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="ip-empty-mini">{t("Histogram unavailable for this record.")}</div>
            )}
          </div>
        </div>
      </div>

      {/* Validation Gates + Clinical Observations */}
      <div className="ip-bottom-split">
        <div className="ip-chart-card">
          <div className="ip-chart-head">
            <div>
              <h5>{t("5-Gate Wound Validation Scores")}</h5>
              <p>{t("Automated screening checks passed before analysis")}</p>
            </div>
          </div>
          <div className="ip-chart-box">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={validationChartData} margin={{ top: 8, right: 12, left: -15, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 4" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="short" tick={{ fontSize: 11, fill: "#475569" }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: "#64748b" }} />
                <Tooltip formatter={(val) => [`${val}/100`, t("Gate Score")]} />
                <Bar dataKey="score" radius={[6, 6, 0, 0]} barSize={32} fill="#2563eb" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="ip-observations-card">
          <div className="ip-chart-head">
            <div>
              <h5><Sparkles size={15} /> {t("Clinical IP Findings & Observations")}</h5>
              <p>{t("Quantitative summary generated from segmented wound region")}</p>
            </div>
          </div>
          <ul>
            {(clinical.observations || []).map((obs, idx) => (
              <li key={idx}><Activity size={14} /><span>{localizeObservation(obs)}</span></li>
            ))}
          </ul>
          <div className="ip-clinical-disclaimer">
            <ShieldCheck size={15} />
            <span>{t("IP-assisted morphometric & tissue metrics support clinical documentation and tracking. Final diagnosis and treatment decisions must be made by a qualified healthcare professional.")}</span>
          </div>
        </div>
      </div>

      {/* Fullscreen Lightbox Modal */}
      {lightbox && (
        <div className="ip-lightbox" role="dialog" aria-modal="true" onClick={() => setLightbox(null)}>
          <div className="ip-lightbox-inner" onClick={e => e.stopPropagation()}>
            <div className="ip-lightbox-bar">
              <div>
                <b>{lightbox.label}</b>
                <small>{lightbox.desc}</small>
              </div>
              <div className="ip-lightbox-actions">
                <a className="primary-btn" href={lightbox.url} download={`smartheal-${lightbox.key}.png`}>
                  <Download size={14} /> {t("Download PNG")}
                </a>
                <button type="button" className="ip-icon-close" onClick={() => setLightbox(null)} aria-label={t("Close")}>
                  <X size={18} />
                </button>
              </div>
            </div>
            <img src={lightbox.url} alt={lightbox.label} />
          </div>
        </div>
      )}
    </section>
  );
}
