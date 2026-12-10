import React from "react";
import { Activity, TrendingDown, TrendingUp } from "lucide-react";
import {
  Area, CartesianGrid, ComposedChart, Legend, Line, LineChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis
} from "recharts";
import { getLocale, t, useLanguage } from "../i18n";

export function LongitudinalWoundGraphs({ photos = [], title = "Longitudinal Wound Image Processing Trends" }) {
  useLanguage();
  const analyzed = [...photos]
    .filter(item => item?.analysis)
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));

  if (!analyzed.length) {
    return (
      <section className="panel ip-trend-empty">
        <div className="empty-state">
          <Activity size={26} />
          <b>{t("No analyzed wound scans yet")}</b>
          <span>{t("Upload a valid wound image to generate longitudinal healing score, area, and tissue composition graphs.")}</span>
        </div>
      </section>
    );
  }

  const series = analyzed.map((item, idx) => {
    const a = item.analysis;
    return {
      scan: t("Scan #{number}", { number: idx + 1 }),
      date: new Date(item.created_at).toLocaleDateString(getLocale(), { day: "numeric", month: "short" }),
      fullDate: new Date(item.created_at).toLocaleString(getLocale()),
      area_mm2: Number(a.morphometrics?.estimated_area_mm2 ?? 0),
      healing_score: Number(a.clinical?.healing_score ?? 0),
      granulation: Number(a.tissue?.granulation_pct ?? 0),
      slough: Number(a.tissue?.slough_pct ?? 0),
      necrotic: Number(a.tissue?.necrotic_pct ?? 0),
      erythema: Number(a.tissue?.erythema_pct ?? 0),
      redness_index: Number(a.colorimetry?.redness_index ?? 0),
    };
  });

  const first = series[0];
  const latest = series[series.length - 1];
  const areaDelta = series.length >= 2 ? latest.area_mm2 - first.area_mm2 : 0;
  const scoreDelta = series.length >= 2 ? latest.healing_score - first.healing_score : 0;
  const mm2Unit = t("mm²");

  return (
    <section className="panel ip-trends-panel">
      <div className="panel-head">
        <div>
          <h3>{t(title)}</h3>
          <p>
            {series.length === 1
              ? t("Quantitative healing progression computed across 1 analyzed wound scan")
              : t("Quantitative healing progression computed across {count} analyzed wound scans", { count: series.length })}
          </p>
        </div>
        <div className="ip-trend-deltas">
          <span className={`ip-delta-pill ${scoreDelta >= 0 ? "good" : "warn"}`}>
            <TrendingUp size={14} />
            {t("Healing Score")}: {latest.healing_score.toFixed(1)}/100
            {series.length >= 2 && ` (${scoreDelta >= 0 ? "+" : ""}${scoreDelta.toFixed(1)})`}
          </span>
          <span className={`ip-delta-pill ${areaDelta <= 0 ? "good" : "warn"}`}>
            <TrendingDown size={14} />
            {t("Latest Area")}: {latest.area_mm2.toFixed(1)} {mm2Unit}
            {series.length >= 2 && ` (${areaDelta >= 0 ? "+" : ""}${areaDelta.toFixed(1)})`}
          </span>
        </div>
      </div>

      <div className="ip-charts-grid">
        <div className="ip-chart-card">
          <div className="ip-chart-head">
            <div>
              <h5>{t("Wound Area (mm²) & Healing Score Trend")}</h5>
              <p>{t("Tracks lesion contraction vs. composite tissue healing score")}</p>
            </div>
          </div>
          <div className="ip-chart-box tall">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={series} margin={{ top: 10, right: 14, left: -6, bottom: 0 }}>
                <defs>
                  <linearGradient id="ipAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2563eb" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#2563eb" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 4" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="scan" tick={{ fontSize: 11, fill: "#475569" }} />
                <YAxis yAxisId="left" unit={` ${mm2Unit}`} tick={{ fontSize: 10, fill: "#64748b" }} />
                <YAxis yAxisId="right" orientation="right" domain={[0, 100]} unit="/100" tick={{ fontSize: 10, fill: "#059669" }} />
                <Tooltip labelFormatter={(_, p) => p?.[0]?.payload?.fullDate || ""} />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Area yAxisId="left" type="monotone" dataKey="area_mm2" name={t("Est. Area (mm²)")} stroke="#2563eb" fill="url(#ipAreaGrad)" strokeWidth={2.5} />
                <Line yAxisId="right" type="monotone" dataKey="healing_score" name={t("Healing Score")} stroke="#059669" strokeWidth={2.5} dot={{ r: 4 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="ip-chart-card">
          <div className="ip-chart-head">
            <div>
              <h5>{t("Tissue Composition & Erythema Evolution (%)")}</h5>
              <p>{t("Tracks granulation growth vs. slough, necrotic tissue & inflammation")}</p>
            </div>
          </div>
          <div className="ip-chart-box tall">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={series} margin={{ top: 10, right: 14, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 4" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="scan" tick={{ fontSize: 11, fill: "#475569" }} />
                <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 10, fill: "#64748b" }} />
                <Tooltip labelFormatter={(_, p) => p?.[0]?.payload?.fullDate || ""} />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Line type="monotone" dataKey="granulation" name={t("Granulation %")} stroke="#e11d48" strokeWidth={2.4} dot={{ r: 3.5 }} />
                <Line type="monotone" dataKey="slough" name={t("Slough %")} stroke="#f59e0b" strokeWidth={2} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="necrotic" name={t("Necrotic %")} stroke="#6d28d9" strokeWidth={2} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="redness_index" name={t("Redness Index")} stroke="#fb7185" strokeDasharray="4 4" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </section>
  );
}
