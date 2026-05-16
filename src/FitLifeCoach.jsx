import { useState, useEffect, useRef } from "react";
import * as db from "./database.js";

// ─── Tokens ───
const C = {
  bg: "#0f1923", bgCard: "rgba(255,255,255,0.05)", bgInput: "rgba(255,255,255,0.07)",
  border: "rgba(255,255,255,0.07)", text: "#e4e9ee", textMuted: "#6b7f8e",
  accent: "#4fb8e6", accentGlow: "rgba(79,184,230,0.15)",
  green: "#5ce0a0", greenDim: "rgba(92,224,160,0.15)",
  orange: "#eda04f", orangeDim: "rgba(237,160,79,0.15)",
  pink: "#e8729a", pinkDim: "rgba(232,114,154,0.15)",
  purple: "#a78bfa", red: "#f87171", redDim: "rgba(248,113,113,0.15)",
};
const font = "'Nunito','Segoe UI',system-ui,sans-serif";
const todayStr = () => new Date().toISOString().slice(0, 10);

const EMPTY = {
  profile: { name: "", startWeight: 0, goalWeight: 0, height: 0, age: 0, gender: "", activityFactor: 1.55, setupDone: false },
  bodyLogs: {}, foodLogs: {}, moveLogs: {},
  workoutTypes: ["Tanzen", "Fitness", "Spaziergang", "Radfahren", "Yoga", "Schwimmen"],
  points: 0, badges: [],
};

// ─── Calorie Calculation (Mifflin-St Jeor) ───
function calcDailyCalories(profile, currentWeight) {
  const w = currentWeight || profile.startWeight;
  if (!w || !profile.height || !profile.age || !profile.gender) return 2000;
  const bmr = profile.gender === "male"
    ? 10 * w + 6.25 * profile.height - 5 * profile.age + 5
    : 10 * w + 6.25 * profile.height - 5 * profile.age - 161;
  const tdee = bmr * (profile.activityFactor || 1.55);
  return Math.round(Math.max(1200, tdee - 400));
}

// ─── Streak ───
function calcStreak(data) {
  let streak = 0;
  const d = new Date(todayStr());
  while (true) {
    const ds = d.toISOString().slice(0, 10);
    const hasBody = !!data.bodyLogs[ds]?.weight;
    const hasFood = (data.foodLogs[ds]?.meals || []).length > 0;
    const hasMove = (data.moveLogs?.[ds]?.workouts || []).length > 0 || data.moveLogs?.[ds]?.workShiftLevel;
    if (hasBody || hasFood || hasMove) { streak++; d.setDate(d.getDate() - 1); } else break;
  }
  return streak;
}

// ─── Badge Definitions ───
const BADGE_DEFS = [
  { id: "first_log", name: "Erster Schritt", icon: "🌱", desc: "Erster Eintrag erstellt", check: (s) => s.totalLogs >= 1 },
  { id: "streak_3", name: "Durchhalter", icon: "🔥", desc: "3 Tage am Stück", check: (s) => s.streak >= 3 },
  { id: "streak_7", name: "Wochenkrieger", icon: "⚡", desc: "7-Tage-Streak", check: (s) => s.streak >= 7 },
  { id: "streak_14", name: "Zweiwochenprofi", icon: "💫", desc: "14-Tage-Streak", check: (s) => s.streak >= 14 },
  { id: "streak_30", name: "Unstoppable", icon: "👑", desc: "30-Tage-Streak", check: (s) => s.streak >= 30 },
  { id: "kg_1", name: "Erstes Kilo", icon: "📉", desc: "1 kg abgenommen", check: (s) => s.kgLost >= 1 },
  { id: "kg_5", name: "Fünf runter", icon: "🎯", desc: "5 kg abgenommen", check: (s) => s.kgLost >= 5 },
  { id: "kg_10", name: "Zweistellig", icon: "🏆", desc: "10 kg abgenommen", check: (s) => s.kgLost >= 10 },
  { id: "workouts_5", name: "Anfänger", icon: "💪", desc: "5 Workouts geloggt", check: (s) => s.totalWorkouts >= 5 },
  { id: "workouts_20", name: "Sportler", icon: "🥇", desc: "20 Workouts geloggt", check: (s) => s.totalWorkouts >= 20 },
  { id: "meals_10", name: "Gesund-Esser", icon: "🥗", desc: "10 Mahlzeiten geloggt", check: (s) => s.totalMeals >= 10 },
  { id: "meals_50", name: "Ernährungs-Pro", icon: "🍽", desc: "50 Mahlzeiten geloggt", check: (s) => s.totalMeals >= 50 },
  { id: "photo_1", name: "Fotograf", icon: "📸", desc: "Erstes Essens-Foto", check: (s) => s.photoMeals >= 1 },
  { id: "points_100", name: "Sammler", icon: "💎", desc: "100 Punkte erreicht", check: (s) => s.points >= 100 },
  { id: "points_500", name: "Punktekönig", icon: "💰", desc: "500 Punkte erreicht", check: (s) => s.points >= 500 },
  { id: "points_1000", name: "Legende", icon: "🌟", desc: "1000 Punkte erreicht", check: (s) => s.points >= 1000 },
];

function calcStats(data) {
  const days = Object.keys(data.bodyLogs);
  const allMeals = Object.values(data.foodLogs || {}).flatMap(d => d.meals || []);
  const allWorkouts = Object.values(data.moveLogs || {}).flatMap(d => d.workouts || []);
  const sorted = Object.entries(data.bodyLogs).filter(([, v]) => v.weight).sort(([a], [b]) => b.localeCompare(a));
  const currentWeight = sorted.length ? sorted[0][1].weight : data.profile.startWeight;
  return {
    streak: calcStreak(data),
    totalLogs: days.length + Object.keys(data.foodLogs || {}).length + Object.keys(data.moveLogs || {}).length,
    kgLost: Math.max(0, data.profile.startWeight - currentWeight),
    totalWorkouts: allWorkouts.length, totalMeals: allMeals.length,
    photoMeals: allMeals.filter(m => m.hasPhoto).length, points: data.points,
  };
}

function getEarnedBadges(data) {
  return BADGE_DEFS.filter(b => b.check(calcStats(data))).map(b => b.id);
}

// ─── Weekly Challenges ───
function getWeeklyChallenges(data) {
  const today = new Date(todayStr());
  const monday = new Date(today); monday.setDate(today.getDate() - (today.getDay() === 0 ? 6 : today.getDay() - 1));
  const weekDays = [];
  for (let i = 0; i < 7; i++) { const d = new Date(monday); d.setDate(monday.getDate() + i); weekDays.push(d.toISOString().slice(0, 10)); }
  const pastDays = weekDays.filter(d => d <= todayStr());
  return [
    { area: "Körper", icon: "⚖️", color: C.accent, title: "5x wiegen diese Woche", progress: pastDays.filter(d => data.bodyLogs[d]?.weight).length, goal: 5, points: 50 },
    { area: "Ernährung", icon: "🥗", color: C.green, title: "4 Tage alle 3 Mahlzeiten", progress: pastDays.filter(d => (data.foodLogs[d]?.meals || []).length >= 3).length, goal: 4, points: 50 },
    { area: "Ernährung", icon: "🟢", color: C.green, title: "10 gesunde Mahlzeiten", progress: pastDays.flatMap(d => (data.foodLogs[d]?.meals || []).filter(m => m.rating === "healthy")).length, goal: 10, points: 75 },
    { area: "Bewegung", icon: "💪", color: C.orange, title: "3 Workouts diese Woche", progress: pastDays.filter(d => (data.moveLogs?.[d]?.workouts || []).length > 0).length, goal: 3, points: 50 },
  ];
}

const MEAL_TYPES = [
  { id: "breakfast", label: "Frühstück", icon: "🍳", time: "07:00–10:00" },
  { id: "lunch", label: "Mittagessen", icon: "🍝", time: "11:30–14:00" },
  { id: "dinner", label: "Abendessen", icon: "🥘", time: "17:00–21:00" },
  { id: "snack", label: "Snack", icon: "🍎", time: "Optional" },
];
const RATINGS = [
  { id: "healthy", label: "Gesund", icon: "🟢", color: C.green },
  { id: "medium", label: "Mittel", icon: "🟡", color: C.orange },
  { id: "unhealthy", label: "Ungesund", icon: "🔴", color: C.red },
];
const INTENSITIES = [
  { id: "leicht", label: "Leicht", icon: "🟢", color: C.green, factor: 0.5 },
  { id: "mittel", label: "Mittel", icon: "🟡", color: C.orange, factor: 0.75 },
  { id: "hoch", label: "Hoch", icon: "🔴", color: C.pink, factor: 1.0 },
];
const WORK_LEVELS = [
  { id: "sitzend", label: "Überwiegend sitzend", steps: 3000, cal: 150, icon: "🪑" },
  { id: "gemischt", label: "Sitzen + Laufen gemischt", steps: 6000, cal: 280, icon: "🚶" },
  { id: "aktiv", label: "Überwiegend auf den Beinen", steps: 10000, cal: 420, icon: "🏃" },
  { id: "schwer", label: "Körperlich anstrengend", steps: 14000, cal: 600, icon: "💪" },
];

// ─── AI Functions ───
async function analyzeFood(imageBase64) {
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514", max_tokens: 1000,
        system: `Du bist ein Ernährungsexperte. Analysiere das Foto und antworte NUR mit diesem JSON-Format, ohne Markdown-Backticks:
{"food":"Name des Essens auf Deutsch","calories":geschätzte Kalorien als Zahl,"rating":"healthy" oder "medium" oder "unhealthy","details":"1 Satz Beschreibung"}`,
        messages: [{ role: "user", content: [
          { type: "image", source: { type: "base64", media_type: "image/jpeg", data: imageBase64 } },
          { type: "text", text: "Was ist auf diesem Teller? Schätze die Kalorien." }
        ] }],
      }),
    });
    const data = await res.json();
    const text = data.content?.map(b => b.text || "").join("") || "";
    return JSON.parse(text.replace(/```json|```/g, "").trim());
  } catch (e) { console.error("AI analysis failed:", e); return null; }
}

async function askCoach(data, prompt) {
  try {
    const stats = calcStats(data);
    const sorted = Object.entries(data.bodyLogs).filter(([, v]) => v.weight).sort(([a], [b]) => b.localeCompare(a));
    const cw = sorted.length ? sorted[0][1].weight : data.profile.startWeight;
    const system = `Du bist der FitLife Coach für ${data.profile.name}. Gewicht: ${cw}kg (Start ${data.profile.startWeight}kg, Ziel ${data.profile.goalWeight}kg). Streak: ${stats.streak}. Punkte: ${data.points}. Workouts: ${stats.totalWorkouts}. Mahlzeiten: ${stats.totalMeals}. Antworte auf Deutsch, max 2 Sätze. Wechsle zwischen motivierend 💪, analytisch 📊 und feiernd 🎉.`;
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: "claude-sonnet-4-20250514", max_tokens: 200, system, messages: [{ role: "user", content: prompt }] }),
    });
    const d = await res.json();
    return d.content?.map(b => b.text || "").join("") || "Weiter so! 💪";
  } catch { return "Weiter so! Du machst das großartig! 💪"; }
}

function estimateWorkoutCal(duration, intensity, weightKg) {
  const met = 5.0 * (INTENSITIES.find(i => i.id === intensity)?.factor || 0.75);
  return Math.round(met * (weightKg || 75) * (duration / 60));
}

// ─── Proactive Coach Triggers ───
function detectCoachTrigger(data) {
  const now = Date.now();
  const lastCheck = data.lastCoachCheck || 0;
  if ((now - lastCheck) / (1000 * 60 * 60) < 4) return null;
  const streak = calcStreak(data);
  const sorted = Object.entries(data.bodyLogs).filter(([, v]) => v.weight).sort(([a], [b]) => a.localeCompare(b));
  const weights = sorted.map(([, v]) => v.weight);
  if (weights.length >= 3) {
    const recent = weights[weights.length - 1], prev = weights[weights.length - 3];
    if (recent > prev + 0.5) return { type: "weight_up", ctx: `Gewicht stieg von ${prev} auf ${recent} kg` };
    if (recent < prev - 0.8) return { type: "weight_down", ctx: `Gewicht fiel von ${prev} auf ${recent} kg` };
  }
  if ([7, 14, 21, 30, 50, 100].includes(streak)) return { type: "streak_milestone", ctx: `${streak}-Tage-Streak!` };
  const yd = new Date(); yd.setDate(yd.getDate() - 1); const yds = yd.toISOString().slice(0, 10);
  const db2 = new Date(); db2.setDate(db2.getDate() - 2); const dbs = db2.toISOString().slice(0, 10);
  if ((data.bodyLogs[dbs] || data.foodLogs[dbs]?.meals?.length) && !(data.bodyLogs[yds] || data.foodLogs[yds]?.meals?.length)) return { type: "streak_broken", ctx: "Gestern nichts eingetragen" };
  if ((now - lastCheck) / (1000 * 60 * 60) > 7 * 24) return { type: "weekly", ctx: "Wöchentliches Check-in" };
  if (new Date().getHours() >= 14 && (data.foodLogs[todayStr()]?.meals || []).length === 0) return { type: "missing_meals", ctx: "Noch keine Mahlzeit heute" };
  const almostDone = getWeeklyChallenges(data).find(c => c.progress === c.goal - 1);
  if (almostDone) return { type: "challenge_close", ctx: `"${almostDone.title}" — nur noch 1!` };
  return null;
}

// ─── UI Components ───
function Card({ children, style, glow }) {
  return <div style={{ background: glow ? C.accentGlow : C.bgCard, borderRadius: 16, padding: "18px 16px", border: `1px solid ${glow ? "rgba(79,184,230,0.2)" : C.border}`, ...style }}>{children}</div>;
}
function Label({ children }) {
  return <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: 1.4, color: C.textMuted, marginBottom: 10 }}>{children}</div>;
}
function Input({ label, value, onChange, unit, type = "number", placeholder }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ fontSize: 12, color: C.textMuted, marginBottom: 4 }}>{label}</div>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <input type={type} inputMode={type === "number" ? "decimal" : "text"} placeholder={placeholder}
          value={value} onChange={(e) => onChange(e.target.value)}
          style={{ flex: 1, background: C.bgInput, border: `1px solid ${C.border}`, borderRadius: 10, padding: "10px 14px", color: C.text, fontSize: 15, outline: "none", WebkitAppearance: "none" }} />
        {unit && <span style={{ fontSize: 13, color: C.textMuted, minWidth: 24 }}>{unit}</span>}
      </div>
    </div>
  );
}
function Btn({ children, onClick, style, secondary, disabled }) {
  return <button onClick={onClick} disabled={disabled} style={{
    background: secondary ? "rgba(79,184,230,0.1)" : disabled ? "rgba(255,255,255,0.1)" : `linear-gradient(135deg, ${C.accent}, #3a9fd4)`,
    border: secondary ? `1px solid rgba(79,184,230,0.3)` : "none", borderRadius: 12, padding: "13px 20px",
    color: secondary ? C.accent : disabled ? C.textMuted : "#fff", fontSize: 15, fontWeight: 700,
    cursor: disabled ? "default" : "pointer", width: "100%", letterSpacing: 0.3, opacity: disabled ? 0.5 : 1, ...style,
  }}>{children}</button>;
}
function ProgressRing({ percent, size = 160, stroke = 10, color = C.green }) {
  const r = (size - stroke) / 2, circ = 2 * Math.PI * r;
  const offset = circ - (Math.min(100, Math.max(0, percent)) / 100) * circ;
  return (
    <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={stroke} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke}
        strokeDasharray={circ} strokeDashoffset={offset} strokeLinecap="round" style={{ transition: "stroke-dashoffset 0.8s ease" }} />
    </svg>
  );
}
function WeightChart({ logs, goalWeight }) {
  const entries = Object.entries(logs).filter(([, v]) => v.weight).sort(([a], [b]) => a.localeCompare(b)).slice(-14).map(([d, v]) => ({ date: d, w: v.weight }));
  if (entries.length < 2) return <div style={{ fontSize: 13, color: C.textMuted, textAlign: "center", padding: 16 }}>Mindestens 2 Einträge für den Verlauf</div>;
  const vals = entries.map(e => e.w), mn = Math.min(...vals, goalWeight || Infinity) - 0.5, mx = Math.max(...vals) + 0.5;
  const W = 320, H = 100, px = 16, py = 12;
  const pts = entries.map((e, i) => ({ x: px + (i / (entries.length - 1)) * (W - 2 * px), y: py + ((mx - e.w) / (mx - mn)) * (H - 2 * py) }));
  const goalY = goalWeight ? py + ((mx - goalWeight) / (mx - mn)) * (H - 2 * py) : null;
  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H + 20}`}>
      {goalY != null && goalY > 0 && goalY < H && <><line x1={px} y1={goalY} x2={W - px} y2={goalY} stroke={C.green} strokeWidth="0.8" strokeDasharray="4 3" opacity="0.5" /><text x={W - px} y={goalY - 4} textAnchor="end" fill={C.green} fontSize="10" opacity="0.7">Ziel</text></>}
      <path d={pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x} ${p.y}`).join(" ")} fill="none" stroke={C.accent} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      {pts.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r="3" fill={C.accent} />)}
    </svg>
  );
}
function getMilestones(startW, goalW) {
  if (!startW || !goalW || startW <= goalW) return [];
  const total = startW - goalW, steps = [], interval = total <= 5 ? 1 : total <= 15 ? 2 : total <= 30 ? 5 : 10;
  for (let i = interval; i <= total; i += interval) {
    const labels = { 1: "🌱 Erster Schritt", 2: "👣 Ins Rollen", 3: "🎯 Dranbleiben zahlt sich aus", 5: "⭐ Fünf geschafft!", 10: "🔥 Zweistellig!", 15: "💪 Halbzeit-Held", 20: "🏆 Zwanzig runter!", 25: "🚀 Zielgerade" };
    steps.push({ kg: i, label: labels[i] || `🏅 ${i} kg geschafft`, targetWeight: startW - i });
  }
  if (!steps.length || steps[steps.length - 1].kg !== total) steps.push({ kg: total, label: "🎉 Ziel erreicht!", targetWeight: goalW });
  return steps;
}

// ═══════════════════════════════════════
// SETUP SCREEN
// ═══════════════════════════════════════
function SetupScreen({ onDone }) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [startW, setStartW] = useState("");
  const [goalW, setGoalW] = useState("");
  const [height, setHeight] = useState("");
  const [age, setAge] = useState("");
  const [gender, setGender] = useState("");
  const steps = [
    { title: "Wie heißt du?", sub: "Dein Coach möchte dich kennenlernen 👋", field: <Input label="Vorname" value={name} onChange={setName} type="text" placeholder="z.B. Alex" /> },
    { title: "Wie alt bist du?", sub: "Für die Berechnung deines Grundumsatzes 🔬", field: <Input label="Alter" value={age} onChange={setAge} unit="Jahre" placeholder="z.B. 32" /> },
    { title: "Dein Geschlecht?", sub: "Männer und Frauen haben unterschiedlichen Stoffwechsel", field: (
      <div style={{ display: "flex", gap: 10 }}>
        {[{ id: "male", label: "Männlich", icon: "♂️" }, { id: "female", label: "Weiblich", icon: "♀️" }].map(g => (
          <button key={g.id} onClick={() => setGender(g.id)} style={{
            flex: 1, padding: "16px 12px", borderRadius: 12, cursor: "pointer", fontSize: 15, fontWeight: 600,
            background: gender === g.id ? C.accentGlow : C.bgInput, border: `1.5px solid ${gender === g.id ? C.accent : C.border}`,
            color: gender === g.id ? C.accent : C.text, display: "flex", flexDirection: "column", alignItems: "center", gap: 6,
          }}><span style={{ fontSize: 24 }}>{g.icon}</span>{g.label}</button>
        ))}
      </div>
    ) },
    { title: "Aktuelles Gewicht?", sub: "Nur der Startpunkt 💪", field: <Input label="Gewicht" value={startW} onChange={setStartW} unit="kg" placeholder="z.B. 85" /> },
    { title: "Dein Zielgewicht?", sub: "Wohin soll die Reise gehen? 🎯", field: <Input label="Zielgewicht" value={goalW} onChange={setGoalW} unit="kg" placeholder="z.B. 75" /> },
    { title: "Deine Größe?", sub: "Für BMI und bessere Tipps 📏", field: <Input label="Größe" value={height} onChange={setHeight} unit="cm" placeholder="z.B. 178" /> },
  ];
  const canNext = [name, age, gender, startW, goalW, height][step];
  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", justifyContent: "center", padding: 24, maxWidth: 430, margin: "0 auto" }}>
      <div style={{ textAlign: "center", marginBottom: 40 }}>
        <div style={{ fontSize: 48, marginBottom: 8 }}>🏋️</div>
        <div style={{ fontSize: 22, fontWeight: 800 }}><span style={{ color: C.accent }}>Fit</span>Life Coach</div>
        <div style={{ fontSize: 13, color: C.textMuted, marginTop: 4 }}>Schritt {step + 1} von {steps.length}</div>
        <div style={{ display: "flex", gap: 4, justifyContent: "center", marginTop: 10 }}>
          {steps.map((_, i) => <div key={i} style={{ width: 32, height: 4, borderRadius: 2, background: i <= step ? C.accent : "rgba(255,255,255,0.1)" }} />)}
        </div>
      </div>
      <Card style={{ marginBottom: 20 }}>
        <div style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>{steps[step].title}</div>
        <div style={{ fontSize: 13, color: C.textMuted, marginBottom: 20 }}>{steps[step].sub}</div>
        {steps[step].field}
      </Card>
      <div style={{ display: "flex", gap: 10 }}>
        {step > 0 && <Btn secondary onClick={() => setStep(step - 1)} style={{ width: "auto", padding: "13px 24px" }}>←</Btn>}
        <Btn disabled={!canNext} onClick={() => {
          if (step < steps.length - 1) setStep(step + 1);
          else onDone({ name, age: +age, gender, startWeight: +startW, goalWeight: +goalW, height: +height, activityFactor: 1.55, setupDone: true });
        }}>{step === steps.length - 1 ? "Los geht's! 🚀" : "Weiter →"}</Btn>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════
// BODY TAB
// ═══════════════════════════════════════
function BodyTab({ data, setData, userId }) {
  const today = todayStr();
  const todayLog = data.bodyLogs[today] || {};
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ weight: "", bodyFat: "", muscleMass: "", water: "", bmi: "", visceralFat: "", boneMass: "" });
  const { startWeight, goalWeight } = data.profile;
  const sorted = Object.entries(data.bodyLogs).filter(([, v]) => v.weight).sort(([a], [b]) => b.localeCompare(a));
  const currentWeight = sorted.length > 0 ? sorted[0][1].weight : startWeight;
  const totalToLose = startWeight - goalWeight;
  const kgLost = Math.max(0, startWeight - currentWeight);
  const percent = totalToLose > 0 ? Math.round((kgLost / totalToLose) * 100) : 0;
  const milestones = getMilestones(startWeight, goalWeight);

  const saveEntry = async () => {
    const values = { weight: +form.weight || null, bodyFat: +form.bodyFat || null, muscleMass: +form.muscleMass || null, water: +form.water || null, bmi: +form.bmi || null, visceralFat: +form.visceralFat || null, boneMass: +form.boneMass || null };
    const newPts = data.points + 10;
    setData({ ...data, bodyLogs: { ...data.bodyLogs, [today]: values }, points: newPts });
    setShowForm(false); setForm({ weight: "", bodyFat: "", muscleMass: "", water: "", bmi: "", visceralFat: "", boneMass: "" });
    await db.saveBodyLog(userId, today, values);
    await db.updateProfileMeta(userId, { points: newPts });
  };

  return (
    <div style={{ padding: "20px 18px" }}>
      <Card style={{ marginBottom: 14, textAlign: "center" }}>
        <div style={{ position: "relative", display: "inline-block" }}>
          <ProgressRing percent={percent} />
          <div style={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%,-50%)", textAlign: "center" }}>
            <div style={{ fontSize: 28, fontWeight: 800, color: C.green }}>{percent}%</div>
            <div style={{ fontSize: 11, color: C.textMuted }}>zum Ziel</div>
          </div>
        </div>
        <div style={{ fontSize: 14, color: C.textMuted, marginTop: 8 }}>{currentWeight} kg → {goalWeight} kg</div>
      </Card>
      {milestones.length > 0 && <Card style={{ marginBottom: 14 }}>
        <Label>Etappenziele</Label>
        {milestones.map((m, i) => {
          const done = currentWeight <= m.targetWeight;
          return <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 0", opacity: done ? 1 : 0.5 }}>
            <div style={{ width: 20, height: 20, borderRadius: 6, background: done ? C.green : "transparent", border: done ? "none" : "1.5px solid rgba(255,255,255,0.15)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, color: "#0f1923", fontWeight: 700, flexShrink: 0 }}>{done ? "✓" : ""}</div>
            <span style={{ fontSize: 13, color: done ? C.green : C.textMuted }}>{m.label} ({m.targetWeight} kg)</span>
          </div>;
        })}
      </Card>}
      {todayLog.weight ? (
        <Card style={{ marginBottom: 14 }}>
          <Label>Heutige Werte</Label>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {[{ l: "Gewicht", v: todayLog.weight, u: "kg", c: C.accent }, { l: "Körperfett", v: todayLog.bodyFat, u: "%", c: C.orange }, { l: "Muskeln", v: todayLog.muscleMass, u: "kg", c: C.green }, { l: "Wasser", v: todayLog.water, u: "%", c: C.accent }, { l: "BMI", v: todayLog.bmi, u: "", c: C.purple }, { l: "Viszeral", v: todayLog.visceralFat, u: "", c: C.pink }, { l: "Knochen", v: todayLog.boneMass, u: "kg", c: C.textMuted }].filter(x => x.v).map((x, i) => (
              <div key={i} style={{ padding: "8px 10px", background: "rgba(255,255,255,0.03)", borderRadius: 8 }}>
                <div style={{ fontSize: 11, color: C.textMuted }}>{x.l}</div>
                <div style={{ fontSize: 16, fontWeight: 700, color: x.c }}>{x.v}{x.u && <span style={{ fontSize: 11, color: C.textMuted, marginLeft: 2 }}>{x.u}</span>}</div>
              </div>
            ))}
          </div>
          <Btn secondary onClick={() => setShowForm(true)} style={{ marginTop: 12 }}>Werte aktualisieren</Btn>
        </Card>
      ) : (
        <Card style={{ marginBottom: 14 }}>
          <Label>{showForm ? "Werte eintragen" : "Noch kein Eintrag heute"}</Label>
          {showForm ? <>
            <Input label="Gewicht" value={form.weight} onChange={v => setForm({ ...form, weight: v })} unit="kg" placeholder="z.B. 83.5" />
            <Input label="Körperfett" value={form.bodyFat} onChange={v => setForm({ ...form, bodyFat: v })} unit="%" placeholder="z.B. 24.3" />
            <Input label="Muskelmasse" value={form.muscleMass} onChange={v => setForm({ ...form, muscleMass: v })} unit="kg" placeholder="z.B. 35.2" />
            <Input label="Wasseranteil" value={form.water} onChange={v => setForm({ ...form, water: v })} unit="%" placeholder="z.B. 55.1" />
            <Input label="BMI" value={form.bmi} onChange={v => setForm({ ...form, bmi: v })} placeholder="z.B. 26.4" />
            <Input label="Viszerales Fett" value={form.visceralFat} onChange={v => setForm({ ...form, visceralFat: v })} placeholder="z.B. 8" />
            <Input label="Knochenmasse" value={form.boneMass} onChange={v => setForm({ ...form, boneMass: v })} unit="kg" placeholder="z.B. 3.1" />
            <div style={{ display: "flex", gap: 10, marginTop: 8 }}>
              <Btn secondary onClick={() => setShowForm(false)} style={{ width: "auto" }}>Abbrechen</Btn>
              <Btn onClick={saveEntry}>Speichern ✓</Btn>
            </div>
          </> : <Btn onClick={() => setShowForm(true)}>Werte eintragen 📊</Btn>}
        </Card>
      )}
      <Card><Label>Gewichtsverlauf</Label><WeightChart logs={data.bodyLogs} goalWeight={goalWeight} /></Card>
    </div>
  );
}

// ═══════════════════════════════════════
// FOOD TAB
// ═══════════════════════════════════════
function FoodTab({ data, setData, userId }) {
  const [adding, setAdding] = useState(null);
  const [form, setForm] = useState({ desc: "", calories: "", rating: "medium" });
  const [analyzing, setAnalyzing] = useState(false);
  const [photoPreview, setPhotoPreview] = useState(null);
  const fileRef = useRef(null);
  const today = todayStr();
  const todayMeals = data.foodLogs[today]?.meals || [];
  const getMealsOfType = (type) => todayMeals.filter(m => m.type === type);
  const totalCal = todayMeals.reduce((s, m) => s + (m.calories || 0), 0);
  const mandatory = ["breakfast", "lunch", "dinner"];
  const mandatoryDone = mandatory.filter(t => getMealsOfType(t).length > 0).length;
  const sorted = Object.entries(data.bodyLogs).filter(([, v]) => v.weight).sort(([a], [b]) => b.localeCompare(a));
  const currentWeight = sorted.length > 0 ? sorted[0][1].weight : data.profile.startWeight;
  const calTarget = calcDailyCalories(data.profile, currentWeight);
  const calPercent = Math.min(100, Math.round((totalCal / calTarget) * 100));
  const calColor = totalCal > calTarget * 1.1 ? C.red : totalCal > calTarget * 0.9 ? C.orange : C.green;

  const handlePhoto = async (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    setAnalyzing(true);
    const reader = new FileReader();
    reader.onload = async (ev) => {
      setPhotoPreview(ev.target.result);
      const result = await analyzeFood(ev.target.result.split(",")[1]);
      if (result) setForm({ desc: result.food || "", calories: String(result.calories || ""), rating: result.rating || "medium" });
      setAnalyzing(false);
    };
    reader.readAsDataURL(file);
  };

  const saveMeal = async () => {
    if (!form.desc && !form.calories) return;
    const meal = { type: adding, desc: form.desc, calories: +form.calories || 0, rating: form.rating, time: new Date().toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }), hasPhoto: !!photoPreview };
    const newPts = data.points + 15;
    const existingMeals = data.foodLogs[today]?.meals || [];
    setData({ ...data, foodLogs: { ...data.foodLogs, [today]: { meals: [...existingMeals, meal] } }, points: newPts });
    setAdding(null); setForm({ desc: "", calories: "", rating: "medium" }); setPhotoPreview(null);
    await db.saveFoodMeal(userId, today, meal);
    await db.updateProfileMeta(userId, { points: newPts });
  };

  if (adding) {
    const mt = MEAL_TYPES.find(m => m.id === adding);
    return (
      <div style={{ padding: "20px 18px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 20 }}>
          <button onClick={() => { setAdding(null); setPhotoPreview(null); setForm({ desc: "", calories: "", rating: "medium" }); }} style={{ background: "none", border: "none", color: C.accent, fontSize: 16, cursor: "pointer", padding: 0 }}>← Zurück</button>
          <div style={{ fontSize: 18, fontWeight: 700 }}>{mt.icon} {mt.label}</div>
        </div>
        <Card style={{ marginBottom: 14, textAlign: "center" }}>
          <input type="file" accept="image/*" capture="environment" ref={fileRef} onChange={handlePhoto} style={{ display: "none" }} />
          {photoPreview ? <div><img src={photoPreview} alt="Essen" style={{ width: "100%", maxHeight: 200, objectFit: "cover", borderRadius: 12, marginBottom: 10 }} />{analyzing && <div style={{ fontSize: 14, color: C.accent, fontWeight: 600 }}>🔍 KI analysiert...</div>}</div>
            : <button onClick={() => fileRef.current?.click()} style={{ background: C.accentGlow, border: `2px dashed rgba(79,184,230,0.3)`, borderRadius: 16, padding: "28px 20px", width: "100%", cursor: "pointer", color: C.accent }}>
              <div style={{ fontSize: 32, marginBottom: 6 }}>📸</div><div style={{ fontSize: 15, fontWeight: 700 }}>Essen fotografieren</div><div style={{ fontSize: 12, color: C.textMuted, marginTop: 4 }}>KI erkennt und schätzt Kalorien</div>
            </button>}
        </Card>
        <Card style={{ marginBottom: 14 }}>
          <Label>Oder manuell eintragen</Label>
          <Input label="Was hast du gegessen?" value={form.desc} onChange={v => setForm({ ...form, desc: v })} type="text" placeholder="z.B. Vollkornbrot mit Avocado" />
          <Input label="Geschätzte Kalorien" value={form.calories} onChange={v => setForm({ ...form, calories: v })} unit="kcal" placeholder="z.B. 450" />
          <div style={{ fontSize: 12, color: C.textMuted, marginBottom: 8 }}>Bewertung</div>
          <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
            {RATINGS.map(r => <button key={r.id} onClick={() => setForm({ ...form, rating: r.id })} style={{ flex: 1, padding: "10px 8px", borderRadius: 10, cursor: "pointer", background: form.rating === r.id ? r.color + "22" : "rgba(255,255,255,0.03)", border: `1.5px solid ${form.rating === r.id ? r.color : C.border}`, color: form.rating === r.id ? r.color : C.textMuted, fontSize: 13, fontWeight: 600, display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}><span style={{ fontSize: 18 }}>{r.icon}</span>{r.label}</button>)}
          </div>
          <Btn onClick={saveMeal} disabled={!form.desc && !form.calories}>Mahlzeit speichern ✓</Btn>
        </Card>
      </div>
    );
  }

  return (
    <div style={{ padding: "20px 18px" }}>
      <Card style={{ marginBottom: 14 }} glow>
        <Label>Kalorien heute</Label>
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginBottom: 10 }}>
          <div><span style={{ fontSize: 32, fontWeight: 800, color: calColor }}>{totalCal}</span><span style={{ fontSize: 14, color: C.textMuted, marginLeft: 4 }}>von ~{calTarget} kcal</span></div>
          <div style={{ fontSize: 18, fontWeight: 700, color: calColor }}>{calPercent}%</div>
        </div>
        <div style={{ height: 8, borderRadius: 4, background: "rgba(255,255,255,0.06)", overflow: "hidden" }}><div style={{ width: `${calPercent}%`, height: "100%", borderRadius: 4, background: calColor, transition: "width 0.5s ease" }} /></div>
        <div style={{ display: "flex", justifyContent: "space-around", marginTop: 12 }}>
          {RATINGS.map(r => { const count = todayMeals.filter(m => m.rating === r.id).length; return <div key={r.id} style={{ textAlign: "center" }}><div style={{ fontSize: 18 }}>{r.icon}</div><div style={{ fontSize: 16, fontWeight: 700, color: r.color }}>{count}</div><div style={{ fontSize: 10, color: C.textMuted }}>{r.label}</div></div>; })}
        </div>
      </Card>
      <Card style={{ marginBottom: 14 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}><Label>Mahlzeiten</Label><span style={{ fontSize: 12, fontWeight: 700, color: mandatoryDone >= 3 ? C.green : C.textMuted }}>{mandatoryDone}/3 Pflicht</span></div>
        {MEAL_TYPES.map((mt, i) => {
          const meals = getMealsOfType(mt.id), done = meals.length > 0, isMandatory = mandatory.includes(mt.id);
          return <div key={mt.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 0", borderBottom: i < MEAL_TYPES.length - 1 ? `1px solid ${C.border}` : "none" }}>
            <div style={{ width: 36, height: 36, borderRadius: 10, flexShrink: 0, background: done ? C.greenDim : "rgba(255,255,255,0.03)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18 }}>{done ? "✓" : mt.icon}</div>
            <div style={{ flex: 1 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}><span style={{ fontSize: 14, fontWeight: 600, color: done ? C.green : C.text }}>{mt.label}</span>{isMandatory && !done && <span style={{ fontSize: 9, color: C.orange, fontWeight: 700, background: C.orangeDim, padding: "1px 6px", borderRadius: 4 }}>PFLICHT</span>}</div>
              {done ? <div>{meals.map((m, j) => <div key={j} style={{ fontSize: 12, color: C.textMuted }}>{m.desc} — {m.calories} kcal {m.hasPhoto && "📸"}</div>)}</div> : <div style={{ fontSize: 12, color: C.textMuted }}>{mt.time}</div>}
            </div>
            <button onClick={() => setAdding(mt.id)} style={{ background: done ? "rgba(255,255,255,0.05)" : C.accentGlow, border: "none", borderRadius: 8, padding: "6px 12px", color: C.accent, fontSize: 12, fontWeight: 600, cursor: "pointer" }}>{done ? "+" : "Eintragen"}</button>
          </div>;
        })}
      </Card>
    </div>
  );
}

// ═══════════════════════════════════════
// MOVE TAB
// ═══════════════════════════════════════
function MoveTab({ data, setData, userId }) {
  const [view, setView] = useState("overview");
  const [wForm, setWForm] = useState({ type: "", duration: "", intensity: "mittel", notes: "" });
  const [aForm, setAForm] = useState({ steps: "", distance: "", activeMinutes: "", activeCalories: "", flightsClimbed: "" });
  const [newType, setNewType] = useState("");
  const today = todayStr();
  const todayMove = data.moveLogs?.[today] || {};
  const workouts = todayMove.workouts || [];
  const types = data.workoutTypes || EMPTY.workoutTypes;
  const currentWeight = (() => { const s = Object.entries(data.bodyLogs).filter(([, v]) => v.weight).sort(([a], [b]) => b.localeCompare(a)); return s.length ? s[0][1].weight : data.profile.startWeight; })();
  const totalSteps = (todayMove.steps || 0) + (todayMove.workShiftSteps || 0);
  const totalActiveCal = (todayMove.activeCalories || 0) + workouts.reduce((s, w) => s + (w.calories || 0), 0) + (todayMove.workShiftCal || 0);
  const stepPercent = Math.min(100, Math.round((totalSteps / 10000) * 100));

  const saveWorkout = async () => {
    if (!wForm.type || !wForm.duration) return;
    const cal = estimateWorkoutCal(+wForm.duration, wForm.intensity, currentWeight);
    const workout = { type: wForm.type, duration: +wForm.duration, intensity: wForm.intensity, notes: wForm.notes, calories: cal, time: new Date().toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }) };
    const existing = data.moveLogs?.[today] || {};
    const newPts = data.points + 20;
    setData({ ...data, moveLogs: { ...data.moveLogs, [today]: { ...existing, workouts: [...(existing.workouts || []), workout] } }, points: newPts });
    setView("overview"); setWForm({ type: "", duration: "", intensity: "mittel", notes: "" });
    await db.saveWorkout(userId, today, workout);
    await db.updateProfileMeta(userId, { points: newPts });
  };

  const saveActivity = async () => {
    const existing = data.moveLogs?.[today] || {};
    const act = {};
    if (aForm.steps) act.steps = +aForm.steps; if (aForm.distance) act.distance = +aForm.distance;
    if (aForm.activeMinutes) act.activeMinutes = +aForm.activeMinutes; if (aForm.activeCalories) act.activeCalories = +aForm.activeCalories;
    if (aForm.flightsClimbed) act.flightsClimbed = +aForm.flightsClimbed;
    if (!Object.keys(act).length) return;
    const newPts = data.points + 5;
    setData({ ...data, moveLogs: { ...data.moveLogs, [today]: { ...existing, ...act } }, points: newPts });
    setView("overview"); setAForm({ steps: "", distance: "", activeMinutes: "", activeCalories: "", flightsClimbed: "" });
    await db.saveMoveLog(userId, today, { ...existing, ...act });
    await db.updateProfileMeta(userId, { points: newPts });
  };

  const saveWorkShift = async (level) => {
    const existing = data.moveLogs?.[today] || {};
    const vals = { ...existing, workShiftLevel: level.id, workShiftSteps: level.steps, workShiftCal: level.cal };
    const newPts = data.points + 5;
    setData({ ...data, moveLogs: { ...data.moveLogs, [today]: vals }, points: newPts }); setView("overview");
    await db.saveMoveLog(userId, today, vals);
    await db.updateProfileMeta(userId, { points: newPts });
  };

  const addWorkoutType = async () => {
    if (!newType.trim() || types.includes(newType.trim())) return;
    const newTypes = [...types, newType.trim()];
    setData({ ...data, workoutTypes: newTypes }); setNewType(""); setView("addWorkout");
    await db.updateProfileMeta(userId, { workoutTypes: newTypes });
  };

  if (view === "addWorkout") return (
    <div style={{ padding: "20px 18px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 20 }}>
        <button onClick={() => setView("overview")} style={{ background: "none", border: "none", color: C.accent, fontSize: 16, cursor: "pointer", padding: 0 }}>← Zurück</button>
        <div style={{ fontSize: 18, fontWeight: 700 }}>Workout loggen</div>
      </div>
      <Card style={{ marginBottom: 14 }}>
        <Label>Workout-Typ</Label>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
          {types.map(t => <button key={t} onClick={() => setWForm({ ...wForm, type: t })} style={{ padding: "8px 14px", borderRadius: 10, cursor: "pointer", fontSize: 13, fontWeight: 600, background: wForm.type === t ? C.accentGlow : "rgba(255,255,255,0.03)", border: `1.5px solid ${wForm.type === t ? C.accent : C.border}`, color: wForm.type === t ? C.accent : C.text }}>{t}</button>)}
          <button onClick={() => setView("addType")} style={{ padding: "8px 14px", borderRadius: 10, cursor: "pointer", fontSize: 13, fontWeight: 600, background: C.greenDim, border: "1.5px solid rgba(92,224,160,0.3)", color: C.green }}>+ Neu</button>
        </div>
        <Input label="Dauer" value={wForm.duration} onChange={v => setWForm({ ...wForm, duration: v })} unit="Min" placeholder="z.B. 45" />
        <div style={{ fontSize: 12, color: C.textMuted, marginBottom: 8 }}>Intensität</div>
        <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
          {INTENSITIES.map(r => <button key={r.id} onClick={() => setWForm({ ...wForm, intensity: r.id })} style={{ flex: 1, padding: "10px 6px", borderRadius: 10, cursor: "pointer", background: wForm.intensity === r.id ? r.color + "22" : "rgba(255,255,255,0.03)", border: `1.5px solid ${wForm.intensity === r.id ? r.color : C.border}`, color: wForm.intensity === r.id ? r.color : C.textMuted, fontSize: 13, fontWeight: 600, display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}><span style={{ fontSize: 18 }}>{r.icon}</span>{r.label}</button>)}
        </div>
        <Input label="Notizen" value={wForm.notes} onChange={v => setWForm({ ...wForm, notes: v })} type="text" placeholder="optional" />
        {wForm.type && wForm.duration && <div style={{ fontSize: 13, color: C.textMuted, textAlign: "center", margin: "8px 0" }}>≈ {estimateWorkoutCal(+wForm.duration, wForm.intensity, currentWeight)} kcal</div>}
        <Btn onClick={saveWorkout} disabled={!wForm.type || !wForm.duration}>Workout speichern ✓</Btn>
      </Card>
    </div>
  );

  if (view === "addType") return (
    <div style={{ padding: "20px 18px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 20 }}>
        <button onClick={() => setView("addWorkout")} style={{ background: "none", border: "none", color: C.accent, fontSize: 16, cursor: "pointer", padding: 0 }}>← Zurück</button>
        <div style={{ fontSize: 18, fontWeight: 700 }}>Neuer Workout-Typ</div>
      </div>
      <Card><Input label="Name" value={newType} onChange={setNewType} type="text" placeholder="z.B. Boxen" /><Btn onClick={addWorkoutType} disabled={!newType.trim()}>Hinzufügen ✓</Btn></Card>
    </div>
  );

  if (view === "activity") return (
    <div style={{ padding: "20px 18px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 20 }}>
        <button onClick={() => setView("overview")} style={{ background: "none", border: "none", color: C.accent, fontSize: 16, cursor: "pointer", padding: 0 }}>← Zurück</button>
        <div style={{ fontSize: 18, fontWeight: 700 }}>Aktivität eintragen</div>
      </div>
      <Card style={{ marginBottom: 14 }}>
        <Label>Apple Health Daten</Label>
        <Input label="Schritte" value={aForm.steps} onChange={v => setAForm({ ...aForm, steps: v })} placeholder="z.B. 8432" />
        <Input label="Distanz" value={aForm.distance} onChange={v => setAForm({ ...aForm, distance: v })} unit="km" placeholder="z.B. 5.2" />
        <Input label="Aktive Minuten" value={aForm.activeMinutes} onChange={v => setAForm({ ...aForm, activeMinutes: v })} unit="Min" placeholder="z.B. 45" />
        <Input label="Aktive Kalorien" value={aForm.activeCalories} onChange={v => setAForm({ ...aForm, activeCalories: v })} unit="kcal" placeholder="z.B. 320" />
        <Input label="Stockwerke" value={aForm.flightsClimbed} onChange={v => setAForm({ ...aForm, flightsClimbed: v })} placeholder="z.B. 12" />
        <Btn onClick={saveActivity}>Speichern ✓</Btn>
      </Card>
    </div>
  );

  if (view === "workShift") return (
    <div style={{ padding: "20px 18px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 20 }}>
        <button onClick={() => setView("overview")} style={{ background: "none", border: "none", color: C.accent, fontSize: 16, cursor: "pointer", padding: 0 }}>← Zurück</button>
        <div style={{ fontSize: 18, fontWeight: 700 }}>Arbeitsschicht</div>
      </div>
      <Card>
        <Label>Wie war dein Arbeitstag?</Label>
        <div style={{ fontSize: 12, color: C.textMuted, marginBottom: 14 }}>Schätzt Schritte & Kalorien wenn Handy am Schreibtisch liegt</div>
        {WORK_LEVELS.map(l => <button key={l.id} onClick={() => saveWorkShift(l)} style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", padding: "14px 12px", marginBottom: 8, background: todayMove.workShiftLevel === l.id ? C.accentGlow : "rgba(255,255,255,0.03)", border: `1.5px solid ${todayMove.workShiftLevel === l.id ? C.accent : C.border}`, borderRadius: 12, cursor: "pointer", textAlign: "left" }}>
          <span style={{ fontSize: 24 }}>{l.icon}</span><div style={{ flex: 1 }}><div style={{ fontSize: 14, fontWeight: 600, color: C.text }}>{l.label}</div><div style={{ fontSize: 12, color: C.textMuted }}>≈ {l.steps.toLocaleString()} Schritte · {l.cal} kcal</div></div>
        </button>)}
      </Card>
    </div>
  );

  return (
    <div style={{ padding: "20px 18px" }}>
      <Card style={{ marginBottom: 14 }} glow>
        <Label>Schritte heute</Label>
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginBottom: 10 }}>
          <div><span style={{ fontSize: 32, fontWeight: 800, color: C.green }}>{totalSteps.toLocaleString()}</span><span style={{ fontSize: 14, color: C.textMuted, marginLeft: 4 }}>/ 10.000</span></div>
          <div style={{ fontSize: 18, fontWeight: 700, color: C.green }}>{stepPercent}%</div>
        </div>
        <div style={{ height: 8, borderRadius: 4, background: "rgba(255,255,255,0.06)", overflow: "hidden" }}><div style={{ width: `${stepPercent}%`, height: "100%", borderRadius: 4, background: `linear-gradient(90deg, ${C.accent}, ${C.green})`, transition: "width 0.5s ease" }} /></div>
      </Card>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 14 }}>
        <Card style={{ textAlign: "center" }}><div style={{ fontSize: 22, fontWeight: 800, color: C.orange }}>{workouts.reduce((s, w) => s + (w.duration || 0), 0)}</div><div style={{ fontSize: 11, color: C.textMuted }}>Workout-Min</div></Card>
        <Card style={{ textAlign: "center" }}><div style={{ fontSize: 22, fontWeight: 800, color: C.pink }}>{totalActiveCal}</div><div style={{ fontSize: 11, color: C.textMuted }}>Aktive kcal</div></Card>
      </div>
      {workouts.length > 0 && <Card style={{ marginBottom: 14 }}>
        <Label>Heutige Workouts</Label>
        {workouts.map((w, i) => <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderBottom: i < workouts.length - 1 ? `1px solid ${C.border}` : "none" }}>
          <div style={{ fontSize: 14 }}>{INTENSITIES.find(x => x.id === w.intensity)?.icon || "🟡"}</div>
          <div style={{ flex: 1 }}><div style={{ fontSize: 13, fontWeight: 600, color: C.text }}>{w.type}</div><div style={{ fontSize: 11, color: C.textMuted }}>{w.duration} Min · {w.time}</div></div>
          <div style={{ fontSize: 14, fontWeight: 700, color: C.orange }}>{w.calories} kcal</div>
        </div>)}
      </Card>}
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <Btn onClick={() => setView("addWorkout")}>Workout loggen 💪</Btn>
        <Btn secondary onClick={() => setView("activity")}>Aktivität eintragen 📱</Btn>
        <Btn secondary onClick={() => setView("workShift")}>Arbeitsschicht 🏢</Btn>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════
// HOME TAB
// ═══════════════════════════════════════
function HomeTab({ data, setData, userId }) {
  const [coachNote, setCoachNote] = useState(data.lastCoachMsg || null);
  const [coachLoading, setCoachLoading] = useState(false);
  const { startWeight, goalWeight } = data.profile;
  const sorted = Object.entries(data.bodyLogs).filter(([, v]) => v.weight).sort(([a], [b]) => b.localeCompare(a));
  const currentWeight = sorted.length > 0 ? sorted[0][1].weight : startWeight;
  const kgLost = Math.max(0, startWeight - currentWeight);
  const totalToLose = startWeight - goalWeight;
  const percent = totalToLose > 0 ? Math.round((kgLost / totalToLose) * 100) : 0;
  const todayI = new Date().getDay(), todayIdx = todayI === 0 ? 6 : todayI - 1;
  const todayLog = data.bodyLogs[todayStr()] || {};
  const todayMeals = data.foodLogs[todayStr()]?.meals || [];
  const hasMealType = (t) => todayMeals.some(m => m.type === t);
  const hasWorkout = (data.moveLogs?.[todayStr()]?.workouts || []).length > 0;

  useEffect(() => {
    const trigger = detectCoachTrigger(data);
    if (trigger && !coachLoading) {
      setCoachLoading(true);
      const prompts = { weight_up: `Gewicht gestiegen. ${trigger.ctx}. Motiviere mich.`, weight_down: `${trigger.ctx} Feiere!`, streak_milestone: `${trigger.ctx}`, streak_broken: `${trigger.ctx} Hilf mir.`, weekly: `Wöchentliches Fazit.`, missing_meals: `${trigger.ctx}`, challenge_close: `${trigger.ctx}` };
      askCoach(data, prompts[trigger.type] || "Kurzes Update").then(async reply => {
        setCoachNote(reply); setCoachLoading(false);
        const updated = { ...data, lastCoachCheck: Date.now(), lastCoachMsg: reply };
        setData(updated);
        await db.updateProfileMeta(userId, { lastCoachCheck: Date.now(), lastCoachMsg: reply });
      }).catch(() => setCoachLoading(false));
    }
  }, []);

  const tasks = [{ done: !!todayLog.weight, label: "Gewicht eintragen" }, { done: hasMealType("breakfast"), label: "Frühstück loggen" }, { done: hasMealType("lunch"), label: "Mittagessen loggen" }, { done: hasMealType("dinner"), label: "Abendessen loggen" }, { done: hasWorkout, label: "Workout loggen" }];
  const doneCount = tasks.filter(t => t.done).length;

  return (
    <div style={{ padding: "20px 18px" }}>
      <div style={{ marginBottom: 22 }}>
        <div style={{ fontSize: 13, color: C.textMuted }}>{new Date().getHours() < 12 ? "Guten Morgen" : new Date().getHours() < 18 ? "Guten Tag" : "Guten Abend"}</div>
        <div style={{ fontSize: 24, fontWeight: 800, color: C.text, letterSpacing: -0.3 }}>{data.profile.name || "Champ"} 👋</div>
      </div>
      <div style={{ display: "flex", gap: 10, marginBottom: 14 }}>
        <Card style={{ flex: 1, textAlign: "center" }} glow><div style={{ fontSize: 28, fontWeight: 800, color: C.orange }}>🔥 {calcStreak(data)}</div><div style={{ fontSize: 11, color: C.textMuted, marginTop: 2 }}>Tage-Streak</div></Card>
        <Card style={{ flex: 1, textAlign: "center" }}><div style={{ fontSize: 28, fontWeight: 800, color: C.purple }}>💎 {data.points}</div><div style={{ fontSize: 11, color: C.textMuted, marginTop: 2 }}>Punkte</div></Card>
      </div>
      {(coachNote || coachLoading) && <Card style={{ marginBottom: 14, borderLeft: `3px solid ${C.accent}` }}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
          <span style={{ fontSize: 20, flexShrink: 0 }}>🤖</span>
          <div style={{ flex: 1 }}><div style={{ fontSize: 11, fontWeight: 700, color: C.accent, marginBottom: 4 }}>COACH SAGT</div>{coachLoading ? <div style={{ fontSize: 13, color: C.textMuted }}>Coach analysiert... 🤔</div> : <div style={{ fontSize: 13, color: C.text, lineHeight: 1.5 }}>{coachNote}</div>}</div>
        </div>
      </Card>}
      <Card style={{ marginBottom: 14 }}>
        <Label>Fortschritt zum Ziel</Label>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 10 }}>
          <div><span style={{ fontSize: 32, fontWeight: 800, color: C.green }}>{kgLost.toFixed(1)}</span><span style={{ fontSize: 14, color: C.textMuted, marginLeft: 4 }}>von {totalToLose > 0 ? totalToLose.toFixed(0) : "—"} kg</span></div>
          <div style={{ fontSize: 20, fontWeight: 800, color: C.accent }}>{percent}%</div>
        </div>
        <div style={{ height: 8, borderRadius: 4, background: "rgba(255,255,255,0.06)", overflow: "hidden" }}><div style={{ width: `${Math.min(100, percent)}%`, height: "100%", borderRadius: 4, background: `linear-gradient(90deg, ${C.accent}, ${C.green})`, transition: "width 0.6s ease" }} /></div>
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6, fontSize: 11, color: C.textMuted }}><span>{startWeight} kg</span><span>{goalWeight} kg</span></div>
      </Card>
      <Card style={{ marginBottom: 14 }}>
        <Label>Diese Woche</Label>
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          {["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((day, i) => {
            const d = new Date(); d.setDate(d.getDate() - (todayIdx - i)); const ds = d.toISOString().slice(0, 10);
            const logged = !!data.bodyLogs[ds] || (data.foodLogs[ds]?.meals?.length > 0) || (data.moveLogs[ds]?.workouts?.length > 0);
            return <div key={i} style={{ textAlign: "center" }}><div style={{ fontSize: 11, color: C.textMuted, marginBottom: 6 }}>{day}</div>
              <div style={{ width: 30, height: 30, borderRadius: "50%", background: logged ? `linear-gradient(135deg, ${C.accent}, ${C.green})` : "rgba(255,255,255,0.04)", border: `1.5px solid ${i === todayIdx ? C.accent : "transparent"}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, color: "#fff" }}>{logged ? "✓" : ""}</div>
            </div>;
          })}
        </div>
      </Card>
      <Card>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}><Label>Heute</Label><span style={{ fontSize: 12, fontWeight: 700, color: doneCount === tasks.length ? C.green : C.textMuted }}>{doneCount}/{tasks.length}</span></div>
        {tasks.map((t, i) => <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 0", borderBottom: i < tasks.length - 1 ? `1px solid ${C.border}` : "none" }}>
          <div style={{ width: 20, height: 20, borderRadius: 6, background: t.done ? C.green : "transparent", border: t.done ? "none" : "1.5px solid rgba(255,255,255,0.15)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, color: "#0f1923", fontWeight: 700, flexShrink: 0 }}>{t.done ? "✓" : ""}</div>
          <span style={{ fontSize: 14, color: t.done ? C.textMuted : C.text, textDecoration: t.done ? "line-through" : "none" }}>{t.label}</span>
        </div>)}
      </Card>
    </div>
  );
}

// ═══════════════════════════════════════
// REWARDS TAB
// ═══════════════════════════════════════
function RewardsTab({ data, setData, userId }) {
  const earned = getEarnedBadges(data);
  const challenges = getWeeklyChallenges(data);
  const level = Math.floor(data.points / 100);
  const levelProgress = data.points % 100;
  const [chatMsg, setChatMsg] = useState("");
  const [chatHistory, setChatHistory] = useState([]);
  const [chatLoading, setChatLoading] = useState(false);

  const sendChat = async () => {
    if (!chatMsg.trim() || chatLoading) return;
    const msg = chatMsg.trim(); setChatMsg("");
    setChatHistory(h => [...h, { role: "user", text: msg }]); setChatLoading(true);
    const reply = await askCoach(data, msg);
    setChatHistory(h => [...h, { role: "coach", text: reply }]); setChatLoading(false);
  };

  return (
    <div style={{ padding: "20px 18px" }}>
      <Card style={{ marginBottom: 14, textAlign: "center" }} glow>
        <div style={{ fontSize: 36, fontWeight: 800, color: C.accent }}>Level {level}</div>
        <div style={{ fontSize: 13, color: C.textMuted, marginBottom: 8 }}>{data.points} Punkte · {100 - levelProgress} bis Level {level + 1}</div>
        <div style={{ height: 8, borderRadius: 4, background: "rgba(255,255,255,0.06)", overflow: "hidden" }}><div style={{ width: `${levelProgress}%`, height: "100%", borderRadius: 4, background: `linear-gradient(90deg, ${C.accent}, ${C.purple})` }} /></div>
      </Card>
      <Card style={{ marginBottom: 14 }}>
        <Label>Wochen-Challenges</Label>
        {challenges.map((ch, i) => <div key={i} style={{ marginBottom: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: C.text }}>{ch.icon} {ch.title}</span>
            <span style={{ fontSize: 12, fontWeight: 700, color: ch.progress >= ch.goal ? C.green : C.textMuted }}>{ch.progress}/{ch.goal}</span>
          </div>
          <div style={{ height: 6, borderRadius: 3, background: "rgba(255,255,255,0.06)", overflow: "hidden" }}><div style={{ width: `${Math.min(100, (ch.progress / ch.goal) * 100)}%`, height: "100%", borderRadius: 3, background: ch.color, transition: "width 0.5s ease" }} /></div>
          {ch.progress >= ch.goal && <div style={{ fontSize: 11, color: C.green, marginTop: 2 }}>✓ Geschafft! +{ch.points} Punkte</div>}
        </div>)}
      </Card>
      <Card style={{ marginBottom: 14 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}><Label>Badges</Label><span style={{ fontSize: 12, color: C.textMuted }}>{earned.length}/{BADGE_DEFS.length}</span></div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
          {BADGE_DEFS.map(b => { const has = earned.includes(b.id); return <div key={b.id} style={{ textAlign: "center", padding: "12px 6px", borderRadius: 12, background: has ? C.accentGlow : "rgba(255,255,255,0.02)", border: `1px solid ${has ? "rgba(79,184,230,0.2)" : C.border}`, opacity: has ? 1 : 0.4 }}>
            <div style={{ fontSize: 24, marginBottom: 4 }}>{b.icon}</div><div style={{ fontSize: 11, fontWeight: 600, color: has ? C.text : C.textMuted }}>{b.name}</div><div style={{ fontSize: 9, color: C.textMuted, marginTop: 2 }}>{b.desc}</div>
          </div>; })}
        </div>
      </Card>
      <Card>
        <Label>Coach fragen</Label>
        <div style={{ maxHeight: 200, overflowY: "auto", marginBottom: 10 }}>
          {chatHistory.map((m, i) => <div key={i} style={{ marginBottom: 8, padding: "8px 12px", borderRadius: 10, background: m.role === "user" ? C.accentGlow : "rgba(255,255,255,0.03)", marginLeft: m.role === "user" ? 40 : 0, marginRight: m.role === "coach" ? 40 : 0 }}>
            <div style={{ fontSize: 13, color: C.text, lineHeight: 1.5 }}>{m.role === "coach" && <span style={{ marginRight: 4 }}>🤖</span>}{m.text}</div>
          </div>)}
          {chatLoading && <div style={{ fontSize: 13, color: C.textMuted, padding: "8px 12px" }}>🤖 Denkt nach...</div>}
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <input value={chatMsg} onChange={(e) => setChatMsg(e.target.value)} onKeyDown={(e) => e.key === "Enter" && sendChat()} placeholder="Frag deinen Coach..."
            style={{ flex: 1, background: C.bgInput, border: `1px solid ${C.border}`, borderRadius: 10, padding: "10px 14px", color: C.text, fontSize: 14, outline: "none" }} />
          <button onClick={sendChat} disabled={chatLoading || !chatMsg.trim()} style={{ background: `linear-gradient(135deg, ${C.accent}, #3a9fd4)`, border: "none", borderRadius: 10, padding: "10px 16px", color: "#fff", fontWeight: 700, cursor: "pointer", fontSize: 14 }}>→</button>
        </div>
      </Card>
    </div>
  );
}

// ═══════════════════════════════════════
// PROFILE EDIT
// ═══════════════════════════════════════
function ProfileEdit({ data, setData, onClose, userId, onLogout }) {
  const p = data.profile;
  const [name, setName] = useState(p.name || "");
  const [age, setAge] = useState(String(p.age || ""));
  const [gender, setGender] = useState(p.gender || "");
  const [startW, setStartW] = useState(String(p.startWeight || ""));
  const [goalW, setGoalW] = useState(String(p.goalWeight || ""));
  const [height, setHeight] = useState(String(p.height || ""));
  const sorted = Object.entries(data.bodyLogs).filter(([, v]) => v.weight).sort(([a], [b]) => b.localeCompare(a));
  const currentWeight = sorted.length > 0 ? sorted[0][1].weight : +startW;
  const previewCal = calcDailyCalories({ name, age: +age, gender, startWeight: +startW, goalWeight: +goalW, height: +height, activityFactor: p.activityFactor || 1.55 }, currentWeight);

  const doSave = async () => {
    const updatedProfile = { ...data.profile, name, age: +age, gender, startWeight: +startW, goalWeight: +goalW, height: +height };
    setData({ ...data, profile: updatedProfile }); onClose();
    await db.saveProfile(userId, updatedProfile);
  };

  return (
    <div style={{ padding: "20px 18px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 20 }}>
        <button onClick={onClose} style={{ background: "none", border: "none", color: C.accent, fontSize: 16, cursor: "pointer", padding: 0 }}>← Zurück</button>
        <div style={{ fontSize: 18, fontWeight: 700 }}>Profil bearbeiten</div>
      </div>
      <Card style={{ marginBottom: 14 }}>
        <Input label="Name" value={name} onChange={setName} type="text" placeholder="Dein Name" />
        <Input label="Alter" value={age} onChange={setAge} unit="Jahre" placeholder="z.B. 32" />
        <div style={{ fontSize: 12, color: C.textMuted, marginBottom: 8 }}>Geschlecht</div>
        <div style={{ display: "flex", gap: 10, marginBottom: 12 }}>
          {[{ id: "male", label: "Männlich", icon: "♂️" }, { id: "female", label: "Weiblich", icon: "♀️" }].map(g => (
            <button key={g.id} onClick={() => setGender(g.id)} style={{ flex: 1, padding: "12px 8px", borderRadius: 10, cursor: "pointer", fontSize: 14, fontWeight: 600, background: gender === g.id ? C.accentGlow : C.bgInput, border: `1.5px solid ${gender === g.id ? C.accent : C.border}`, color: gender === g.id ? C.accent : C.text }}>{g.icon} {g.label}</button>
          ))}
        </div>
        <Input label="Größe" value={height} onChange={setHeight} unit="cm" placeholder="z.B. 178" />
        <Input label="Startgewicht" value={startW} onChange={setStartW} unit="kg" placeholder="z.B. 85" />
        <Input label="Zielgewicht" value={goalW} onChange={setGoalW} unit="kg" placeholder="z.B. 75" />
      </Card>
      <Card style={{ marginBottom: 14, textAlign: "center" }} glow>
        <div style={{ fontSize: 12, color: C.textMuted, marginBottom: 4 }}>Dein berechnetes Tagesziel</div>
        <div style={{ fontSize: 28, fontWeight: 800, color: C.accent }}>{previewCal} kcal</div>
        <div style={{ fontSize: 11, color: C.textMuted, marginTop: 4 }}>Mifflin-St-Jeor · Aktivität moderat</div>
      </Card>
      <Btn onClick={doSave}>Speichern ✓</Btn>
      <button onClick={onLogout} style={{ width: "100%", marginTop: 16, padding: "13px 20px", borderRadius: 12, background: "rgba(248,113,113,0.1)", border: "1px solid rgba(248,113,113,0.3)", color: C.red, fontSize: 15, fontWeight: 700, cursor: "pointer" }}>Abmelden</button>
    </div>
  );
}

// ═══════════════════════════════════════
// MAIN APP COMPONENT
// ═══════════════════════════════════════
const TABS = [
  { id: "home", label: "Home", icon: "◉" }, { id: "body", label: "Körper", icon: "⚖" },
  { id: "move", label: "Bewegung", icon: "♦" }, { id: "food", label: "Ernährung", icon: "❋" },
  { id: "rewards", label: "Rewards", icon: "★" },
];

export default function FitLifeCoach({ userId, onLogout }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("home");
  const [showProfile, setShowProfile] = useState(false);

  useEffect(() => {
    db.loadAllData(userId).then(d => {
      setData({ ...EMPTY, ...d, profile: { ...EMPTY.profile, ...d.profile } });
      setLoading(false);
    }).catch(err => { console.error("Load failed:", err); setData(EMPTY); setLoading(false); });
  }, [userId]);

  const handleSetup = async (profile) => {
    setData({ ...EMPTY, profile });
    await db.saveProfile(userId, profile);
  };

  if (loading) return <div style={{ fontFamily: font, background: C.bg, color: C.text, minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}><div style={{ textAlign: "center" }}><div style={{ fontSize: 40, marginBottom: 12 }}>🏋️</div><div style={{ fontSize: 16, color: C.textMuted }}>Lädt deine Daten...</div></div></div>;
  if (!data.profile.setupDone) return <SetupScreen onDone={handleSetup} />;

  const renderTab = () => {
    if (showProfile) return <ProfileEdit data={data} setData={setData} onClose={() => setShowProfile(false)} userId={userId} onLogout={onLogout} />;
    switch (activeTab) {
      case "home": return <HomeTab data={data} setData={setData} userId={userId} />;
      case "body": return <BodyTab data={data} setData={setData} userId={userId} />;
      case "food": return <FoodTab data={data} setData={setData} userId={userId} />;
      case "move": return <MoveTab data={data} setData={setData} userId={userId} />;
      case "rewards": return <RewardsTab data={data} setData={setData} userId={userId} />;
      default: return null;
    }
  };

  return (
    <div style={{ fontFamily: font, background: C.bg, color: C.text, minHeight: "100vh", maxWidth: 430, margin: "0 auto", position: "relative", paddingBottom: 82, WebkitFontSmoothing: "antialiased" }}>
      <div style={{ padding: "16px 18px 8px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ fontSize: 18, fontWeight: 800, letterSpacing: -0.3 }}>
          <span style={{ color: C.accent }}>Fit</span><span style={{ color: C.text }}>Life</span>
          <span style={{ color: C.textMuted, fontWeight: 500, fontSize: 13, marginLeft: 4 }}>Coach</span>
        </div>
        <button onClick={() => setShowProfile(!showProfile)} style={{ background: showProfile ? C.accentGlow : C.bgCard, border: `1px solid ${C.border}`, borderRadius: 8, padding: "4px 10px", color: showProfile ? C.accent : C.textMuted, fontSize: 11, cursor: "pointer" }}>{showProfile ? "✕ Schließen" : "⚙ Profil"}</button>
      </div>
      {renderTab()}
      <div style={{ position: "fixed", bottom: 0, left: "50%", transform: "translateX(-50%)", width: "100%", maxWidth: 430, display: "flex", justifyContent: "space-around", alignItems: "center", height: 72, background: `linear-gradient(to top, ${C.bg} 70%, transparent)`, zIndex: 100, paddingBottom: 8 }}>
        {TABS.map(tab => { const active = activeTab === tab.id; return (
          <button key={tab.id} onClick={() => setActiveTab(tab.id)} style={{ background: "none", border: "none", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 3, padding: "6px 10px", color: active ? C.accent : C.textMuted, transition: "all 0.2s", transform: active ? "translateY(-2px)" : "none", position: "relative" }}>
            {active && <div style={{ position: "absolute", top: -4, width: 16, height: 3, borderRadius: 2, background: C.accent }} />}
            <span style={{ fontSize: 20, lineHeight: 1 }}>{tab.icon}</span>
            <span style={{ fontSize: 10, fontWeight: active ? 700 : 500, letterSpacing: 0.2 }}>{tab.label}</span>
          </button>
        ); })}
      </div>
    </div>
  );
}
