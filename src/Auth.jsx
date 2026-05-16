import { useState } from 'react';
import { supabase } from './supabase.js';

const C = {
  bg: "#0f1923", bgCard: "rgba(255,255,255,0.05)", bgInput: "rgba(255,255,255,0.07)",
  border: "rgba(255,255,255,0.07)", text: "#e4e9ee", textMuted: "#6b7f8e",
  accent: "#4fb8e6", accentGlow: "rgba(79,184,230,0.15)", green: "#5ce0a0", red: "#f87171",
};
const font = "'Nunito','Segoe UI',system-ui,sans-serif";

export default function Auth() {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    setError(""); setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setError(error.message);
    setLoading(false);
  };
  const handleRegister = async () => {
    setError(""); setLoading(true);
    const { error } = await supabase.auth.signUp({ email, password });
    if (error) { setError(error.message); setLoading(false); return; }
    setMode("sent"); setLoading(false);
  };
  const handleMagicLink = async () => {
    setError(""); setLoading(true);
    const { error } = await supabase.auth.signInWithOtp({ email });
    if (error) { setError(error.message); setLoading(false); return; }
    setMode("sent"); setLoading(false);
  };

  if (mode === "sent") return (
    <div style={{ fontFamily: font, background: C.bg, color: C.text, minHeight: "100vh", display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", padding: 24 }}>
      <div style={{ textAlign: "center", maxWidth: 360 }}>
        <div style={{ fontSize: 48, marginBottom: 16 }}>📬</div>
        <div style={{ fontSize: 22, fontWeight: 700, marginBottom: 8 }}>Check deine Mails!</div>
        <div style={{ fontSize: 14, color: C.textMuted, lineHeight: 1.6 }}>Wir haben dir einen Link an <strong style={{ color: C.accent }}>{email}</strong> geschickt.</div>
        <button onClick={() => setMode("login")} style={{ marginTop: 24, background: "none", border: `1px solid ${C.border}`, borderRadius: 10, padding: "10px 20px", color: C.textMuted, fontSize: 14, cursor: "pointer" }}>← Zurück zum Login</button>
      </div>
    </div>
  );

  return (
    <div style={{ fontFamily: font, background: C.bg, color: C.text, minHeight: "100vh", display: "flex", flexDirection: "column", justifyContent: "center", padding: 24, maxWidth: 430, margin: "0 auto" }}>
      <div style={{ textAlign: "center", marginBottom: 40 }}>
        <div style={{ fontSize: 48, marginBottom: 8 }}>🏋️</div>
        <div style={{ fontSize: 28, fontWeight: 800 }}><span style={{ color: C.accent }}>Fit</span>Life Coach</div>
        <div style={{ color: C.textMuted, fontSize: 13, marginTop: 4 }}>{mode === "login" ? "Willkommen zurück!" : mode === "register" ? "Erstelle deinen Account" : "Login per E-Mail-Link"}</div>
      </div>
      <div style={{ background: C.bgCard, borderRadius: 16, padding: 20, border: `1px solid ${C.border}`, marginBottom: 16 }}>
        <div style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 12, color: C.textMuted, marginBottom: 4 }}>E-Mail</div>
          <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="deine@email.de" style={{ width: "100%", background: C.bgInput, border: `1px solid ${C.border}`, borderRadius: 10, padding: "12px 14px", color: C.text, fontSize: 15, outline: "none" }} />
        </div>
        {mode !== "magic" && <div style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 12, color: C.textMuted, marginBottom: 4 }}>Passwort</div>
          <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Mindestens 6 Zeichen" onKeyDown={e => { if (e.key === "Enter") mode === "login" ? handleLogin() : handleRegister(); }} style={{ width: "100%", background: C.bgInput, border: `1px solid ${C.border}`, borderRadius: 10, padding: "12px 14px", color: C.text, fontSize: 15, outline: "none" }} />
        </div>}
        {error && <div style={{ fontSize: 13, color: C.red, marginBottom: 12, padding: "8px 12px", background: "rgba(248,113,113,0.1)", borderRadius: 8 }}>{error}</div>}
        <button onClick={mode === "login" ? handleLogin : mode === "register" ? handleRegister : handleMagicLink} disabled={loading || !email} style={{ width: "100%", padding: "13px 20px", borderRadius: 12, border: "none", fontSize: 15, fontWeight: 700, background: loading || !email ? "rgba(255,255,255,0.1)" : `linear-gradient(135deg, ${C.accent}, #3a9fd4)`, color: loading || !email ? C.textMuted : "#fff", cursor: loading || !email ? "default" : "pointer" }}>
          {loading ? "Moment..." : mode === "login" ? "Einloggen" : mode === "register" ? "Account erstellen" : "Magic Link senden"}
        </button>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "center" }}>
        {mode === "login" && <>
          <button onClick={() => setMode("register")} style={{ background: "none", border: "none", color: C.accent, fontSize: 14, cursor: "pointer" }}>Noch kein Account? <strong>Registrieren</strong></button>
          <button onClick={() => setMode("magic")} style={{ background: "none", border: "none", color: C.textMuted, fontSize: 13, cursor: "pointer" }}>Login per E-Mail-Link (ohne Passwort)</button>
        </>}
        {mode === "register" && <button onClick={() => setMode("login")} style={{ background: "none", border: "none", color: C.accent, fontSize: 14, cursor: "pointer" }}>Schon registriert? <strong>Einloggen</strong></button>}
        {mode === "magic" && <button onClick={() => setMode("login")} style={{ background: "none", border: "none", color: C.accent, fontSize: 14, cursor: "pointer" }}>← Zurück zum normalen Login</button>}
      </div>
    </div>
  );
}
