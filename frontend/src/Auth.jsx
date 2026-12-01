import React, { useState } from "react";
import { ArrowLeft, ArrowRight, HeartPulse, LockKeyhole, Mail, ShieldCheck, Stethoscope, UserRound } from "lucide-react";
import { api } from "./services/api";

function Auth({ onAuthenticated, initialError, initialRole = "doctor", onBack }) {
  const [mode, setMode] = useState("login");
  const [role, setRole] = useState(initialRole);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [connectionError, setConnectionError] = useState(initialError);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setConnectionError("");
    const form = new FormData(event.currentTarget);
    const payload = {
      email: form.get("email"),
      password: form.get("password"),
      role
    };
    if (mode === "register") payload.name = form.get("name");

    try {
      const response = await api.post(`/auth/${mode}`, payload);
      onAuthenticated(response.data.user);
    } catch (requestError) {
      setError(requestError.response?.data?.error || "Could not reach SmartHeal. Check that the backend is running.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page auth-standalone">
      <section className="auth-content">
        <div className="auth-card">
          {onBack && <button type="button" className="auth-back" onClick={onBack}><ArrowLeft size={14} /> Back to portal selection</button>}
          <div className="auth-mobile-brand"><HeartPulse size={23} /> SmartHeal</div>
          <div className="auth-heading">
            <div className="auth-icon"><LockKeyhole size={21} /></div>
            <div className="auth-kicker">YOUR WORKSPACE</div>
            <h2>{mode === "login" ? "Welcome back" : "Create your account"}</h2>
            <p>{mode === "login" ? `Sign in to your ${role === "doctor" ? "clinical" : "patient"} workspace.` : "Set up an account to start using SmartHeal."}</p>
          </div>

          {(error || connectionError) && <div className="auth-error" role="alert">{error || connectionError}</div>}

          <form className="auth-form" onSubmit={submit}>
            <fieldset className="auth-role-picker">
              <legend>{mode === "login" ? "Choose your sign-in area" : "Create account as"}</legend>
              <div>
                <button type="button" className={role === "doctor" ? "selected" : ""} aria-pressed={role === "doctor"} onClick={() => setRole("doctor")}><Stethoscope size={17} />Doctor</button>
                <button type="button" className={role === "patient" ? "selected" : ""} aria-pressed={role === "patient"} onClick={() => setRole("patient")}><UserRound size={17} />Patient</button>
              </div>
              {role === "patient" && <small>Your care team must link your record before it appears here.</small>}
            </fieldset>
            {mode === "register" && (
              <label>
                Full name
                <span className="auth-input-wrap"><UserRound size={17} /><input name="name" autoComplete="name" placeholder="Your name" maxLength="120" required /></span>
              </label>
            )}
            <label>
              Email address
              <span className="auth-input-wrap"><Mail size={17} /><input name="email" type="email" autoComplete="email" placeholder="you@example.com" maxLength="254" required /></span>
            </label>
            <label>
              Password
              <span className="auth-input-wrap"><LockKeyhole size={17} /><input name="password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} placeholder={mode === "login" ? "Enter your password" : "At least 8 characters"} minLength={mode === "register" ? 8 : undefined} required /></span>
            </label>
            <button className="auth-submit" type="submit" disabled={busy}>
              {busy ? "Please wait..." : mode === "login" ? "Sign in" : "Create account"}
              {!busy && <ArrowRight size={17} />}
            </button>
          </form>

          <div className="auth-switch">
            {mode === "login" ? "New to SmartHeal?" : "Already have an account?"}
            <button type="button" onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(""); }}>
              {mode === "login" ? "Create an account" : "Sign in"}
            </button>
          </div>
          <div className="auth-footnote"><ShieldCheck size={14} /> Your password is stored securely as a one-way hash.</div>
        </div>
        <footer className="auth-footer">© 2026 SmartHeal · Professional Wound Healing Management</footer>
      </section>
    </main>
  );
}

export default Auth;
