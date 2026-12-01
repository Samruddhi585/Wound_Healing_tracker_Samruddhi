import React from "react";
import { ArrowRight, HeartPulse, ShieldCheck, Stethoscope, UserRound } from "lucide-react";

function Welcome({ onSelectPortal, initialError }) {
  return (
    <main className="welcome-page">
      <header className="welcome-header">
        <div className="welcome-brand"><span><HeartPulse size={22} /></span><b>SmartHeal</b></div>
        <div className="welcome-secure"><ShieldCheck size={16} /> Wound care workspace</div>
      </header>

      <section className="welcome-content">
        <div className="welcome-intro">
          <div className="welcome-kicker"><span /> PROFESSIONAL WOUND CARE</div>
          <h1>A clearer view of care, for everyone.</h1>
          <p>Keep wound-care work organised and make it easier for patients and care teams to stay connected.</p>
        </div>

        {initialError && <div className="auth-error welcome-error" role="alert">{initialError}</div>}

        <div className="welcome-portals">
          <article className="welcome-portal-card doctor-portal-card">
            <div className="welcome-portal-icon"><Stethoscope size={22} /></div>
            <div className="welcome-portal-copy">
              <span>FOR CARE TEAMS</span>
              <h2>Doctor workspace</h2>
              <p>Manage patient records, wound cases and follow-ups in your clinical workspace.</p>
            </div>
            <button type="button" onClick={() => onSelectPortal("doctor")}>Continue as Doctor <ArrowRight size={17} /></button>
          </article>

          <article className="welcome-portal-card patient-portal-card">
            <div className="welcome-portal-icon"><UserRound size={22} /></div>
            <div className="welcome-portal-copy">
              <span>FOR PATIENTS</span>
              <h2>Patient portal</h2>
              <p>Sign in to view the patient information your care team has linked to your account.</p>
            </div>
            <button type="button" onClick={() => onSelectPortal("patient")}>Continue as Patient <ArrowRight size={17} /></button>
          </article>
        </div>
      </section>

      <footer className="welcome-footer">© 2026 SmartHeal · Professional Wound Healing Management</footer>
    </main>
  );
}

export default Welcome;
