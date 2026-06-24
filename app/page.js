"use client";

import React, { useState, useMemo, useRef } from "react";

// ── FitPattrn ────────────────────────────────────────────────────────────────
// Brand tokens pulled from the logo:
//   blue   #1F6FA8   (primary / structure)
//   orange #E08522   (accent / call-to-action, "the fit")
//   char   #3F4348   (charcoal text / pattern lines)
//   paper  #F2F0EC   (light ground)
//   ink    #2A2D31
const BLUE = "#1F6FA8";
const ORANGE = "#E08522";
const CHAR = "#3F4348";
const PAPER = "#F2F0EC";
const INK = "#2A2D31";

const DESIGNS = [
  { id: "shift", name: "Shift Dress", note: "Clean A-line, darted bust" },
  { id: "blouse", name: "Classic Blouse", note: "Set-in sleeve, button front" },
  { id: "skirt", name: "Pencil Skirt", note: "Back-vent, waist-darted" },
];

const FIELDS = [
  { id: "bust", label: "Bust", hint: "Around fullest part", def: 36 },
  { id: "waist", label: "Waist", hint: "Natural waistline", def: 28 },
  { id: "hip", label: "Hip", hint: "Around fullest part", def: 38 },
  { id: "backLength", label: "Back length", hint: "Nape to waist", def: 16 },
  { id: "shoulder", label: "Shoulder", hint: "Seam to seam", def: 15 },
];

export default function FitPattrn() {
  const [m, setM] = useState(
    Object.fromEntries(FIELDS.map((f) => [f.id, f.def]))
  );
  const [design, setDesign] = useState(DESIGNS[0].id);
  const [generated, setGenerated] = useState(null); // 'trial' | 'paid' | null
  const [paying, setPaying] = useState(false);
  const previewRef = useRef(null);

  const set = (id, v) =>
    setM((prev) => ({ ...prev, [id]: v === "" ? "" : Number(v) }));

  // Live block draft — a simple bodice/skirt block scaled from measurements.
  // Not a production sloper; it's a faithful-feeling visual that redraws live.
  const draft = useMemo(() => {
    const bust = Number(m.bust) || 0;
    const waist = Number(m.waist) || 0;
    const hip = Number(m.hip) || 0;
    const len = Number(m.backLength) || 0;
    const sh = Number(m.shoulder) || 0;
    const scale = 6; // px per inch in the preview
    const halfBust = (bust / 2) * scale * 0.5;
    const halfWaist = (waist / 2) * scale * 0.5;
    const halfHip = (hip / 2) * scale * 0.5;
    const bodyLen = len * scale;
    const shoulderW = (sh / 2) * scale;
    return { halfBust, halfWaist, halfHip, bodyLen, shoulderW, scale };
  }, [m]);

  const handleGenerate = (tier) => {
    if (tier === "paid") {
      setPaying(true);
      // Stubbed payment step — wire PayMongo/PayPal here later.
      setTimeout(() => {
        setPaying(false);
        setGenerated("paid");
      }, 1400);
    } else {
      setGenerated("trial");
    }
  };

  return (
    <div style={S.app}>
      <Header />
      <main style={S.main}>
        {/* LEFT — inputs */}
        <section style={S.panel}>
          <p style={S.eyebrow}>Step 1 — Your measurements</p>
          <h2 style={S.h2}>Enter in inches</h2>
          <div style={S.fields}>
            {FIELDS.map((f) => (
              <label key={f.id} style={S.field}>
                <span style={S.fieldLabel}>{f.label}</span>
                <span style={S.fieldHint}>{f.hint}</span>
                <div style={S.inputWrap}>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step={0.25}
                    value={m[f.id]}
                    onChange={(e) => set(f.id, e.target.value)}
                    style={S.input}
                    aria-label={`${f.label} in inches`}
                  />
                  <span style={S.unit}>in</span>
                </div>
              </label>
            ))}
          </div>

          <p style={{ ...S.eyebrow, marginTop: 28 }}>Step 2 — Choose a design</p>
          <div style={S.designs}>
            {DESIGNS.map((d) => {
              const active = d.id === design;
              return (
                <button
                  key={d.id}
                  onClick={() => {
                    setDesign(d.id);
                    setGenerated(null);
                  }}
                  style={{
                    ...S.designCard,
                    borderColor: active ? BLUE : "#D9D5CE",
                    background: active ? "#fff" : "transparent",
                    boxShadow: active
                      ? "0 1px 0 #fff inset, 0 6px 18px rgba(31,111,168,.12)"
                      : "none",
                  }}
                >
                  <span
                    style={{
                      ...S.designDot,
                      background: active ? ORANGE : "#C9C4BB",
                    }}
                  />
                  <span style={S.designName}>{d.name}</span>
                  <span style={S.designNote}>{d.note}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* RIGHT — live preview + generate */}
        <section style={S.previewCol}>
          <div style={S.previewHead}>
            <p style={S.eyebrow}>Live preview</p>
            <span style={S.previewTag}>updates as you type</span>
          </div>

          <div style={S.previewStage} ref={previewRef}>
            <PatternSVG design={design} draft={draft} watermark={generated !== "paid"} />
          </div>

          <div style={S.genBlock}>
            {generated === "paid" ? (
              <div style={S.paidBox}>
                <strong style={{ color: BLUE }}>Your pattern is ready.</strong>
                <p style={S.paidSub}>Full-scale, tiled, no watermark.</p>
                <button style={S.primaryBtn} onClick={() => alert("Downloading printable PDF… (stub)")}>
                  Download printable PDF
                </button>
              </div>
            ) : generated === "trial" ? (
              <div style={S.trialBox}>
                <p style={S.trialMsg}>
                  Trial pattern generated — preview is watermarked. Print it, check the
                  fit, then unlock the clean full-scale PDF.
                </p>
                <button style={S.primaryBtn} disabled={paying} onClick={() => handleGenerate("paid")}>
                  {paying ? "Processing payment…" : "Unlock full pattern — ₱249"}
                </button>
                <button style={S.ghostBtn} onClick={() => alert("Downloading watermarked trial… (stub)")}>
                  Download watermarked trial
                </button>
              </div>
            ) : (
              <div style={S.trialBox}>
                <button style={S.primaryBtn} disabled={paying} onClick={() => handleGenerate("paid")}>
                  {paying ? "Processing payment…" : "Generate pattern — ₱249"}
                </button>
                <button style={S.ghostBtn} onClick={() => handleGenerate("trial")}>
                  Try one free (watermarked)
                </button>
                <p style={S.payNote}>Payment step is stubbed — wire PayMongo / PayPal here.</p>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

function Header() {
  return (
    <header style={S.header}>
      <div style={S.logo}>
        <Mark />
        <div style={S.wordmark}>
          <span style={{ color: BLUE }}>Fit</span>
          <span style={{ color: ORANGE }}>Pattrn</span>
        </div>
      </div>
      <span style={S.tagline}>Patterns that actually fit</span>
    </header>
  );
}

// Compact geometric mark echoing the logo's interlocked "F"
function Mark() {
  return (
    <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
      <rect x="2" y="2" width="13" height="13" rx="2" fill={BLUE} />
      <rect x="17" y="2" width="13" height="13" rx="2" fill={ORANGE} />
      <rect x="2" y="17" width="13" height="13" rx="2" fill={CHAR} />
      <rect x="17" y="17" width="13" height="13" rx="2" fill={BLUE} opacity="0.55" />
    </svg>
  );
}

// Live pattern drawing — schematic block that scales with measurements.
function PatternSVG({ design, draft, watermark }) {
  const { halfBust, halfWaist, halfHip, bodyLen, shoulderW } = draft;
  const cx = 150;
  const top = 36;

  let shape;
  if (design === "skirt") {
    const w = Math.max(halfHip, halfWaist);
    shape = (
      <path
        d={`M ${cx - halfWaist} ${top}
            L ${cx + halfWaist} ${top}
            L ${cx + halfHip} ${top + bodyLen * 0.5}
            L ${cx + halfHip - 4} ${top + bodyLen + 20}
            L ${cx - halfHip + 4} ${top + bodyLen + 20}
            L ${cx - halfHip} ${top + bodyLen * 0.5} Z`}
        fill="none"
        stroke={CHAR}
        strokeWidth="1.5"
      />
    );
  } else {
    // bodice-style block (shift / blouse)
    shape = (
      <path
        d={`M ${cx - shoulderW} ${top}
            L ${cx + shoulderW} ${top}
            L ${cx + halfBust} ${top + 36}
            L ${cx + halfWaist} ${top + bodyLen}
            ${design === "shift" ? `L ${cx + halfHip} ${top + bodyLen + 40}` : ""}
            ${design === "shift" ? `L ${cx - halfHip} ${top + bodyLen + 40}` : ""}
            L ${cx - halfWaist} ${top + bodyLen}
            L ${cx - halfBust} ${top + 36} Z`}
        fill="none"
        stroke={CHAR}
        strokeWidth="1.5"
      />
    );
  }

  return (
    <svg viewBox="0 0 300 340" style={{ width: "100%", height: "100%" }}>
      {/* grid */}
      <defs>
        <pattern id="grid" width="15" height="15" patternUnits="userSpaceOnUse">
          <path d="M 15 0 L 0 0 0 15" fill="none" stroke="#E4E0D9" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width="300" height="340" fill="url(#grid)" />

      {/* center front line */}
      <line x1={cx} y1="20" x2={cx} y2="320" stroke={BLUE} strokeWidth="1" strokeDasharray="4 4" opacity="0.6" />
      {shape}

      {/* notch + grainline accents */}
      <line x1={cx} y1={top + 14} x2={cx} y2={top + 70} stroke={ORANGE} strokeWidth="2" />
      <polygon points={`${cx - 4},${top + 14} ${cx + 4},${top + 14} ${cx},${top + 8}`} fill={ORANGE} />
      <polygon points={`${cx - 4},${top + 70} ${cx + 4},${top + 70} ${cx},${top + 76}`} fill={ORANGE} />

      {watermark && (
        <text
          x="150"
          y="180"
          textAnchor="middle"
          fontSize="22"
          fontWeight="800"
          fill={CHAR}
          opacity="0.13"
          transform="rotate(-24 150 180)"
          style={{ letterSpacing: "2px" }}
        >
          FITPATTRN · TRIAL
        </text>
      )}
    </svg>
  );
}

const font =
  "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";

const S = {
  app: { minHeight: "100vh", background: PAPER, fontFamily: font, color: INK },
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "20px 28px",
    borderBottom: "1px solid #E2DED7",
    background: "#FBFAF8",
    flexWrap: "wrap",
    gap: 10,
  },
  logo: { display: "flex", alignItems: "center", gap: 12 },
  wordmark: { fontSize: 26, fontWeight: 800, letterSpacing: "-0.5px" },
  tagline: { color: CHAR, fontSize: 14, fontStyle: "italic", opacity: 0.8 },
  main: {
    maxWidth: 1080,
    margin: "0 auto",
    padding: "32px 28px 64px",
    display: "grid",
    gridTemplateColumns: "1.1fr 1fr",
    gap: 36,
    alignItems: "start",
  },
  panel: {},
  eyebrow: {
    textTransform: "uppercase",
    fontSize: 11,
    letterSpacing: "1.5px",
    fontWeight: 700,
    color: ORANGE,
    margin: "0 0 6px",
  },
  h2: { fontSize: 22, fontWeight: 700, margin: "0 0 18px", color: INK },
  fields: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 },
  field: { display: "flex", flexDirection: "column", gap: 3 },
  fieldLabel: { fontWeight: 600, fontSize: 14 },
  fieldHint: { fontSize: 12, color: "#8B8780" },
  inputWrap: { position: "relative", marginTop: 4 },
  input: {
    width: "100%",
    padding: "11px 38px 11px 12px",
    border: "1px solid #D9D5CE",
    borderRadius: 8,
    fontSize: 15,
    background: "#fff",
    boxSizing: "border-box",
    fontFamily: font,
  },
  unit: {
    position: "absolute",
    right: 12,
    top: "50%",
    transform: "translateY(-50%)",
    color: "#A8A39A",
    fontSize: 13,
    fontWeight: 600,
  },
  designs: { display: "flex", flexDirection: "column", gap: 10 },
  designCard: {
    display: "grid",
    gridTemplateColumns: "auto 1fr",
    gridTemplateRows: "auto auto",
    columnGap: 12,
    rowGap: 2,
    textAlign: "left",
    padding: "12px 14px",
    border: "1px solid #D9D5CE",
    borderRadius: 10,
    cursor: "pointer",
    fontFamily: font,
  },
  designDot: { width: 12, height: 12, borderRadius: 3, gridRow: "1 / 3", alignSelf: "center" },
  designName: { fontWeight: 700, fontSize: 15 },
  designNote: { fontSize: 12, color: "#8B8780" },
  previewCol: {
    position: "sticky",
    top: 24,
    background: "#fff",
    border: "1px solid #E2DED7",
    borderRadius: 14,
    padding: 18,
    boxShadow: "0 8px 30px rgba(0,0,0,.05)",
  },
  previewHead: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  previewTag: { fontSize: 11, color: "#A8A39A", fontStyle: "italic" },
  previewStage: {
    aspectRatio: "300 / 340",
    background: PAPER,
    border: "1px solid #E8E4DD",
    borderRadius: 10,
    overflow: "hidden",
  },
  genBlock: { marginTop: 16 },
  trialBox: { display: "flex", flexDirection: "column", gap: 10 },
  paidBox: { display: "flex", flexDirection: "column", gap: 6, textAlign: "center" },
  paidSub: { margin: 0, fontSize: 13, color: "#8B8780" },
  trialMsg: { margin: "0 0 4px", fontSize: 13, color: CHAR, lineHeight: 1.5 },
  primaryBtn: {
    background: ORANGE,
    color: "#fff",
    border: "none",
    borderRadius: 9,
    padding: "13px 16px",
    fontSize: 15,
    fontWeight: 700,
    cursor: "pointer",
    fontFamily: font,
  },
  ghostBtn: {
    background: "transparent",
    color: BLUE,
    border: `1px solid ${BLUE}`,
    borderRadius: 9,
    padding: "11px 16px",
    fontSize: 14,
    fontWeight: 600,
    cursor: "pointer",
    fontFamily: font,
  },
  payNote: { fontSize: 11, color: "#B0ABA2", textAlign: "center", margin: "2px 0 0" },
};
