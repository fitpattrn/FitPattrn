"use client";

import React, { useState, useMemo, useEffect } from "react";

// ── FitPattrn — client UI only ───────────────────────────────────────────────
// The drafting engine (draftSkirt, panelSegments, the PDF builder) now lives on
// the server at app/api/generate-pattern/route.js. This file holds ONLY the
// form, the style picker, and the safe stylized SkirtFlat sketch. The real
// pattern math never ships to the browser, so it can't be read via view-source.
const BLUE = "#1F6FA8";
const ORANGE = "#E08522";
const CHAR = "#3F4348";
const PAPER = "#F2F0EC";
const INK = "#2A2D31";

// ── style labels (display only) ──────────────────────────────────────────────
const STYLES = [
  { id: "straight", label: "Straight" },
  { id: "pencil", label: "Pencil" },
  { id: "semi", label: "Semi A-line" },
  { id: "medium", label: "Medium A-line" },
  { id: "full", label: "Full A-line" },
];
function styleLabelOf(id) {
  const m = { straight: "Straight", pencil: "Pencil", semi: "Semi A-line", medium: "Medium A-line", full: "Full A-line" };
  return m[id] || "Straight";
}

// Minimal sketch data — ONLY what SkirtFlat needs. This is not the draft; it's
// the raw measurements the customer typed plus a trivial pleat hint. No panel
// geometry, no darts, no seam allowances — nothing that reveals the pattern.
function sketchData(m) {
  const n = (v) => Number(v) || 0;
  const skirtLength = n(m.skirtLength);
  return {
    waist: n(m.waist),
    hip: n(m.hip),
    skirtLength,
    pleat: skirtLength > 16 ? { down: 16, wide: 2 } : null,
  };
}

// ── server calls ─────────────────────────────────────────────────────────────
async function fetchPreview(measurements, style, garmentType, maxPreview = 3) {
  const res = await fetch("/api/generate-pattern", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode: "preview", measurements, style, garmentType, maxPreview }),
  });
  if (!res.ok) throw new Error("preview failed");
  return res.json(); // { images, total }
}

async function downloadFromServer(measurements, style, garmentType, mode) {
  const res = await fetch("/api/generate-pattern", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode, measurements, style, garmentType }),
  });
  if (!res.ok) throw new Error(`${mode} failed`);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  const base = garmentType === "bodice" ? "fitpattrn-bodice" : "fitpattrn-skirt";
  a.download = mode === "trial" ? `${base}-TRIAL.pdf` : `${base}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ── stylized flat sketch (safe — no real drafting math) ──────────────────────
function SkirtFlat({ style, d, view }) {
  const isBack = view === "back";
  const pxPerInW = 60 / 28;
  const waistW = Math.max((d.waist || 28) * pxPerInW, 24);
  const hipW = Math.max((d.hip || 37.5) * (78 / 37.5), 30);
  const hemFlareIn = { straight: 0, pencil: -3, semi: 6, medium: 9, full: 13 };
  const hemW = Math.max(hipW + (hemFlareIn[style] || 0) * (78 / 37.5), 20);
  const cx = 110;
  const topY = 30;
  const hipY = 70;
  const lenIn = Math.max(d.skirtLength || 22, 4);
  const hipToHemIn = Math.max(lenIn - 8.5, 1);
  const pxPerIn = (235 - hipY) / (22 - 8.5);
  const hemY = hipY + hipToHemIn * pxPerIn;
  const hemDrop = hemW > hipW ? Math.min((hemW - hipW) * 0.12, 16) : 0;
  const zipLenPx = 7 * pxPerIn;

  const wL = cx - waistW / 2, wR = cx + waistW / 2;
  const hL = cx - hipW / 2, hR = cx + hipW / 2;
  const mL = cx - hemW / 2, mR = cx + hemW / 2;

  const outline = `M ${wL} ${topY}
    Q ${wL - 2} ${hipY - 8} ${hL} ${hipY}
    Q ${hL - (mL < hL ? 4 : -2)} ${(hipY + hemY) / 2} ${mL} ${hemY + hemDrop}
    Q ${cx} ${hemY + hemDrop + 10} ${mR} ${hemY + hemDrop}
    Q ${hR + (mR > hR ? 4 : -2)} ${(hipY + hemY) / 2} ${hR} ${hipY}
    Q ${wR + 2} ${hipY - 8} ${wR} ${topY}
    Q ${cx} ${topY - 8} ${wL} ${topY} Z`;

  return (
    <div style={S.flatBox}>
      <svg viewBox={`0 0 220 ${Math.round(hemY + hemDrop + 28)}`} style={{ width: "100%", height: "auto" }}>
        <rect x={wL} y={topY - 12} width={waistW} height={12} rx={2}
          fill="none" stroke={BLUE} strokeWidth="1.5" />
        <path d={outline} fill="rgba(31,111,168,0.05)" stroke={BLUE} strokeWidth="1.6" />
        {isBack ? (
          <>
            <line x1={cx - waistW * 0.23} y1={topY} x2={cx - waistW * 0.23} y2={topY + 34} stroke={CHAR} strokeWidth="0.8" />
            <line x1={cx + waistW * 0.23} y1={topY} x2={cx + waistW * 0.23} y2={topY + 34} stroke={CHAR} strokeWidth="0.8" />
            <line x1={cx} y1={topY} x2={cx} y2={topY + zipLenPx} stroke={ORANGE} strokeWidth="2" />
            <line x1={cx - 2.5} y1={topY + zipLenPx} x2={cx + 2.5} y2={topY + zipLenPx} stroke={ORANGE} strokeWidth="1.5" />
            <text x={cx + 5} y={topY + zipLenPx / 2} fontSize="7" fill={ORANGE}>zipper 7"</text>
            {d.pleat && (
              <line x1={cx} y1={hemY - 40} x2={cx} y2={hemY + hemDrop} stroke={CHAR} strokeWidth="0.8" strokeDasharray="3 2" />
            )}
          </>
        ) : (
          <>
            <line x1={cx - waistW * 0.33} y1={topY} x2={cx - waistW * 0.33} y2={topY + 26} stroke={CHAR} strokeWidth="0.8" />
            <line x1={cx - waistW * 0.13} y1={topY} x2={cx - waistW * 0.13} y2={topY + 26} stroke={CHAR} strokeWidth="0.8" />
            <line x1={cx + waistW * 0.13} y1={topY} x2={cx + waistW * 0.13} y2={topY + 26} stroke={CHAR} strokeWidth="0.8" />
            <line x1={cx + waistW * 0.33} y1={topY} x2={cx + waistW * 0.33} y2={topY + 26} stroke={CHAR} strokeWidth="0.8" />
            <line x1={cx} y1={topY} x2={cx} y2={hemY + hemDrop} stroke={CHAR} strokeWidth="0.5" strokeDasharray="2 3" opacity="0.5" />
          </>
        )}
        <path d={`M ${mL + 4} ${hemY + hemDrop - 4} Q ${cx} ${hemY + hemDrop + 5} ${mR - 4} ${hemY + hemDrop - 4}`}
          fill="none" stroke={CHAR} strokeWidth="0.5" strokeDasharray="2 2" opacity="0.6" />
      </svg>
      <span style={S.flatLabel}>{isBack ? "Back" : "Front"}</span>
    </div>
  );
}

const FIELDS = [
  { id: "waist", label: "Waist", hint: "Natural waistline", def: 28,
    how: "Find your natural waistline — the narrowest part of your torso, usually just above the belly button. Wrap the tape around, keep it level and snug but not tight, and breathe normally. Don’t suck in." },
  { id: "hip", label: "Hip", hint: "Fullest part", def: 37.5,
    how: "Stand with feet together. Measure around the fullest part of your hips and seat (usually 7–8 inches below the waist). Keep the tape level all the way around and parallel to the floor." },
  { id: "bustDistance", label: "Bust distance", hint: "Apex to apex", def: 7,
    how: "Measure the horizontal distance from one bust point (apex) to the other, while wearing your usual bra. This sets where the front darts point." },
  { id: "skirtLength", label: "Skirt length", hint: "Waist to hem", def: 22,
    how: "Decide where you want the hem to fall. Measure straight down from your natural waistline to that point (e.g. the knee for standard length). Stand naturally while measuring." },
];

const BODICE_FIELDS = [
  { id: "bust", label: "Bust", hint: "Fullest part", def: 35.5,
    how: "Wearing your usual bra, measure around the fullest part of your bust, keeping the tape level and snug but not tight." },
  { id: "waist", label: "Waist", hint: "Natural waistline", def: 28,
    how: "Find your natural waistline — the narrowest part of your torso — and wrap the tape around, level and snug." },
  { id: "hips", label: "Hip", hint: "Fullest part", def: 37.5,
    how: "Measure around the fullest part of your hips and seat, keeping the tape level and parallel to the floor." },
  { id: "frontWaistLength", label: "Front waist length", hint: "Shoulder to waist (front)", def: 15,
    how: "Measure from the top of your shoulder, over the bust point, straight down to your natural waistline." },
  { id: "backWaistLength", label: "Back waist length", hint: "Nape to waist (back)", def: 15.5,
    how: "Measure from the bony point at the base of your neck (nape), straight down your spine to your natural waistline." },
  { id: "bustDistance", label: "Bust distance", hint: "Apex to apex", def: 7,
    how: "Measure the horizontal distance from one bust point (apex) to the other." },
  { id: "bustPoint", label: "Bust point length", hint: "Shoulder to apex", def: 10,
    how: "Measure from the top of your shoulder (near the neck) down to the bust point (apex)." },
  { id: "shoulderLength", label: "Shoulder length", hint: "Neck to shoulder tip", def: 5,
    how: "Measure along the top of your shoulder from the base of your neck to the outer shoulder point (where a sleeve seam would sit)." },
  { id: "frontChest", label: "Front chest", hint: "Across chest, armhole to armhole", def: 6.5,
    how: "Measure straight across the front, from one armhole crease to the other, about 2-3 inches below the shoulder." },
  { id: "backChest", label: "Back chest", hint: "Across back, armhole to armhole", def: 7,
    how: "Measure straight across the back, from one armhole crease to the other, at the same level as the front chest." },
  { id: "neckline", label: "Neck circumference", hint: "Full neck", def: 14.5,
    how: "Wrap the tape around the base of your neck, where a collar would sit." },
];

// ── stylized bodice flat sketch (safe — no real drafting math) ───────────────
function BodiceFlat({ d, view }) {
  const isBack = view === "back";
  const pxPerInBust = 78 / 35.5;
  const bustW = Math.max((d.bust || 35.5) * pxPerInBust * 0.52, 26);
  const waistW = Math.max((d.waist || 28) * pxPerInBust * 0.52, 20);
  const shoulderW = Math.max(bustW * 0.42, 16);
  const cx = 110, neckY = 22;
  const lenIn = isBack ? (d.backWaistLength || 15.5) : (d.frontWaistLength || 15);
  const pxPerIn = 150 / 15;
  const waistY = neckY + Math.max(lenIn, 8) * pxPerIn * 0.72;
  const armY = neckY + (waistY - neckY) * 0.34;
  const neckHalf = shoulderW * 0.32;

  const sL = cx - shoulderW / 2, sR = cx + shoulderW / 2;
  const bL = cx - bustW / 2, bR = cx + bustW / 2;
  const wL = cx - waistW / 2, wR = cx + waistW / 2;

  const outline = `M ${cx - neckHalf} ${neckY}
    L ${sL} ${neckY + 6}
    Q ${bL - 3} ${armY - 4} ${bL} ${armY}
    Q ${bL + 2} ${(armY + waistY) / 2} ${wL} ${waistY}
    L ${wR} ${waistY}
    Q ${bR - 2} ${(armY + waistY) / 2} ${bR} ${armY}
    Q ${bR + 3} ${armY - 4} ${sR} ${neckY + 6}
    L ${cx + neckHalf} ${neckY}
    Q ${cx} ${neckY - (isBack ? 4 : 10)} ${cx - neckHalf} ${neckY} Z`;

  return (
    <div style={S.flatBox}>
      <svg viewBox={`0 0 220 ${Math.round(waistY + 20)}`} style={{ width: "100%", height: "auto" }}>
        <path d={outline} fill="rgba(31,111,168,0.05)" stroke={BLUE} strokeWidth="1.6" />
        {isBack ? (
          <line x1={cx} y1={neckY} x2={cx} y2={waistY} stroke={CHAR} strokeWidth="0.6" strokeDasharray="2 3" opacity="0.5" />
        ) : (
          <>
            <line x1={cx - bustW * 0.16} y1={armY + 4} x2={cx - bustW * 0.16} y2={waistY - 6} stroke={CHAR} strokeWidth="0.8" />
            <line x1={cx + bustW * 0.16} y1={armY + 4} x2={cx + bustW * 0.16} y2={waistY - 6} stroke={CHAR} strokeWidth="0.8" />
          </>
        )}
        <line x1={cx - waistW * 0.22} y1={waistY - 20} x2={cx - waistW * 0.22} y2={waistY} stroke={CHAR} strokeWidth="0.6" opacity="0.5" />
        <line x1={cx + waistW * 0.22} y1={waistY - 20} x2={cx + waistW * 0.22} y2={waistY} stroke={CHAR} strokeWidth="0.6" opacity="0.5" />
      </svg>
      <span style={S.flatLabel}>{isBack ? "Back" : "Front"}</span>
    </div>
  );
}

const GARMENTS = [
  { id: "skirt", label: "Skirt" },
  { id: "bodice", label: "Bodice" },
];

export default function FitPattrn() {
  const [garmentType, setGarmentType] = useState("skirt");
  const [m, setM] = useState(Object.fromEntries([...FIELDS, ...BODICE_FIELDS].map((f) => [f.id, f.def])));
  const [openHow, setOpenHow] = useState(null);
  const [style, setStyle] = useState("straight");
  const [preview, setPreview] = useState(null);
  const [previewing, setPreviewing] = useState(false);
  const [generated, setGenerated] = useState(null);
  const [paying, setPaying] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const activeFields = garmentType === "bodice" ? BODICE_FIELDS : FIELDS;
  const set = (id, v) => setM((p) => ({ ...p, [id]: v === "" ? "" : Number(v) }));

  // sketch-only derived data for SkirtFlat (no real drafting math)
  const d = useMemo(() => sketchData(m), [m]);

  const showPreview = async () => {
    setPreviewing(true);
    try {
      const { images, total } = await fetchPreview(m, style, garmentType, 3);
      setPreview({ imgs: images, total });
    } catch (e) {
      setPreview({ imgs: [], total: 0 });
    }
    setPreviewing(false);
  };

  const handleGenerate = async (tier) => {
    const productLabel = garmentType === "bodice" ? "bodice pattern" : `${styleLabelOf(style)} skirt pattern`;
    if (tier === "paid") {
      setPaying(true);
      try {
        if (typeof window !== "undefined") {
          window.sessionStorage.setItem("fitpattrn_order", JSON.stringify({ m, style, garmentType }));
        }
        const res = await fetch("/api/create-payment", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ productName: `FitPattrn — ${productLabel}` }),
        });
        const data = await res.json();
        if (data.checkoutUrl) {
          window.location.href = data.checkoutUrl; // PayMongo secure page
          return;
        }
        setPaying(false);
        alert(data.error || "Could not start payment. Please try again.");
      } catch (e) {
        setPaying(false);
        alert("Could not reach the payment service. Please try again.");
      }
    } else {
      // free trial — watermarked PDF from the server
      setDownloading(true);
      try {
        await downloadFromServer(m, style, garmentType, "trial");
        setGenerated("trial");
      } catch (e) {
        alert("Could not build the trial pattern. Please try again.");
      }
      setDownloading(false);
    }
  };

  // On return from PayMongo with ?paid=1, fetch the clean PDF from the server.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("paid") === "1") {
      const saved = (() => {
        try { return JSON.parse(window.sessionStorage.getItem("fitpattrn_order") || "null"); }
        catch (e) { return null; }
      })();
      const useM = saved ? saved.m : m;
      const useStyle = saved ? saved.style : style;
      const useGarmentType = saved ? saved.garmentType : garmentType;
      setGenerated("paid");
      downloadFromServer(useM, useStyle, useGarmentType, "final").catch(() => {
        alert("Payment received, but the download didn't start. Use the download button below.");
      });
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  const redownloadPaid = async () => {
    const saved = (() => {
      try { return JSON.parse(window.sessionStorage.getItem("fitpattrn_order") || "null"); }
      catch (e) { return null; }
    })();
    setDownloading(true);
    try {
      await downloadFromServer(
        saved ? saved.m : m,
        saved ? saved.style : style,
        saved ? saved.garmentType : garmentType,
        "final"
      );
    } catch (e) {
      alert("Could not build the pattern. Please try again.");
    }
    setDownloading(false);
  };

  return (
    <div style={S.app}>
      <header style={S.header}>
        <img src="/fitpattrn-logo.png" alt="FitPattrn — Patterns that actually fit" style={S.logoImg} />
      </header>

      <main style={S.main}>
        <section>
          <p style={S.eyebrow}>Garment</p>
          <div style={S.styleRow}>
            {GARMENTS.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => { setGarmentType(g.id); setGenerated(null); setPreview(null); }}
                style={{ ...S.styleBtn, ...(garmentType === g.id ? S.styleOn : {}) }}
              >
                {g.label}
              </button>
            ))}
          </div>

          <p style={{ ...S.eyebrow, marginTop: 20 }}>Step 1 — Measurements</p>
          <h2 style={S.h2}>Enter in inches</h2>
          <p style={S.measTip}>
            Use a soft measuring tape and wear fitted clothing or underwear. Keep the tape snug, not tight — and have someone help if you can, it’s more accurate.
          </p>
          <div style={S.fields}>
            {activeFields.map((f) => (
              <div key={f.id} style={S.field}>
                <span style={S.fieldLabel}>{f.label}</span>
                <span style={S.fieldHint}>{f.hint}</span>
                <div style={S.inputWrap}>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step={0.125}
                    value={m[f.id]}
                    onChange={(e) => set(f.id, e.target.value)}
                    style={S.input}
                  />
                  <span style={S.unit}>in</span>
                </div>
                <button
                  type="button"
                  onClick={() => setOpenHow(openHow === f.id ? null : f.id)}
                  style={S.howBtn}
                >
                  {openHow === f.id ? "✕ Close" : "How to measure"}
                </button>
                {openHow === f.id && <p style={S.howText}>{f.how}</p>}
              </div>
            ))}
          </div>

          {garmentType === "skirt" && (
            <>
              <p style={{ ...S.eyebrow, marginTop: 24 }}>Skirt style</p>
              <div style={S.styleRow}>
                {STYLES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => { setStyle(st.id); setGenerated(null); setPreview(null); }}
                    style={{ ...S.styleBtn, ...(style === st.id ? S.styleOn : {}) }}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </>
          )}

          <p style={S.saNote}>
            {garmentType === "bodice"
              ? 'Seam allowances: neckline 1/4", shoulder 1/2", armhole 3/8", side 1/2", center back 3/4", waist 1 1/4". Center Back is cut twice; Center Front is cut on the fold.'
              : 'Seam allowances: waist 1/4", side 1/2", center back 3/4", hem 1 1/4". Center Back has the zipper and kick pleat; Center Front is cut on the fold.'}
          </p>
        </section>

        <section style={S.previewCol}>
          <div style={S.flatHeadRow}>
            <span style={S.flatMiniTitle}>How it will look</span>
            <span style={S.flatStyleTag}>{garmentType === "bodice" ? "Basic Bodice" : styleLabelOf(style)}</span>
          </div>
          <div style={S.flatStageMini}>
            {garmentType === "bodice" ? (
              <>
                <BodiceFlat d={m} view="front" />
                <BodiceFlat d={m} view="back" />
              </>
            ) : (
              <>
                <SkirtFlat style={style} d={d} view="front" />
                <SkirtFlat style={style} d={d} view="back" />
              </>
            )}
          </div>
          <p style={S.fabricNoteMini}>
            Drafted for non-stretch (woven) fabric. Not for knits or stretch fabric.
          </p>

          <div style={S.genBlock}>
            {generated === "paid" ? (
              <div style={S.paidBox}>
                <strong style={{ color: BLUE }}>Pattern ready.</strong>
                <p style={S.paidSub}>Tiled 1:1 on A4, no watermark.</p>
                <button style={S.primaryBtn} disabled={downloading} onClick={redownloadPaid}>
                  {downloading ? "Building…" : "Download pattern PDF (1:1 A4)"}
                </button>
              </div>
            ) : (
              <div style={S.trialBox}>
                {preview && preview.imgs.length > 0 && (
                  <div style={S.previewBox}>
                    <p style={S.previewLabel}>Preview — first {preview.imgs.length} of {preview.total} pages (watermarked)</p>
                    <div style={S.thumbStrip}>
                      {preview.imgs.map((src8, i) => (
                        <div key={i} style={S.thumbWrap}>
                          <iframe title={`page ${i + 1}`} src={src8} style={S.thumb} />
                          <span style={S.thumbNum}>{i === 0 ? "Cover" : `Sheet ${i}`}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                <button style={S.ghostBtn} disabled={previewing} onClick={showPreview}>
                  {previewing ? "Building preview…" : preview ? "Refresh preview" : "Preview pattern"}
                </button>
                <button style={S.primaryBtn} disabled={paying} onClick={() => handleGenerate("paid")}>
                  {paying ? "Processing payment…" : "Generate pattern — ₱249"}
                </button>
                <button style={S.ghostBtn} disabled={downloading} onClick={() => handleGenerate("trial")}>
                  {downloading ? "Building…" : "Try one free (watermarked)"}
                </button>
                <p style={S.payNote}>Secure payment by PayMongo — cards, GCash, Maya, GrabPay & more.</p>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

const font = "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";

const S = {
  app: { minHeight: "100vh", background: PAPER, fontFamily: font, color: INK },
  header: { display: "flex", alignItems: "center", justifyContent: "space-between", padding: "20px 28px", borderBottom: "1px solid #E2DED7", background: "#FBFAF8", flexWrap: "wrap", gap: 10 },
  logo: { display: "flex", alignItems: "center", gap: 12 },
  logoImg: { height: 46, width: "auto", display: "block" },
  wordmark: { fontSize: 26, fontWeight: 800, letterSpacing: "-0.5px" },
  tagline: { color: CHAR, fontSize: 14, fontStyle: "italic", opacity: 0.8 },
  main: { maxWidth: 1160, margin: "0 auto", padding: "32px 28px 64px", display: "grid", gridTemplateColumns: "1fr 1.1fr", gap: 36, alignItems: "start" },
  eyebrow: { textTransform: "uppercase", fontSize: 11, letterSpacing: "1.5px", fontWeight: 700, color: ORANGE, margin: "0 0 6px" },
  h2: { fontSize: 22, fontWeight: 700, margin: "0 0 18px" },
  fields: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 },
  field: { display: "flex", flexDirection: "column", gap: 3 },
  fieldLabel: { fontWeight: 600, fontSize: 14 },
  fieldHint: { fontSize: 12, color: "#8B8780" },
  styleRow: { display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 4 },
  styleBtn: { border: "1px solid #D9D5CE", background: "transparent", color: CHAR, borderRadius: 999, padding: "8px 14px", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: font },
  styleOn: { background: BLUE, color: "#fff", borderColor: BLUE },
  measTip: { fontSize: 12.5, color: "#6B6760", lineHeight: 1.6, margin: "-8px 0 16px", background: "#F7F5F0", padding: "10px 12px", borderRadius: 8, border: "1px solid #ECE8E1" },
  howBtn: { alignSelf: "flex-start", marginTop: 6, background: "transparent", border: "none", color: BLUE, fontSize: 12, fontWeight: 600, cursor: "pointer", padding: 0, fontFamily: font, textDecoration: "underline" },
  howText: { fontSize: 12.5, color: "#5A5650", lineHeight: 1.6, marginTop: 6, background: "#F7F5F0", padding: "10px 12px", borderRadius: 8, border: "1px solid #ECE8E1" },
  inputWrap: { position: "relative", marginTop: 4 },
  input: { width: "100%", padding: "11px 38px 11px 12px", border: "1px solid #D9D5CE", borderRadius: 8, fontSize: 15, background: "#fff", boxSizing: "border-box", fontFamily: font },
  unit: { position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", color: "#A8A39A", fontSize: 13, fontWeight: 600 },
  saNote: { fontSize: 12, color: "#8B8780", marginTop: 14, lineHeight: 1.6 },
  previewCol: { position: "sticky", top: 24, background: "#fff", border: "1px solid #E2DED7", borderRadius: 14, padding: 18, boxShadow: "0 8px 30px rgba(0,0,0,.05)" },
  previewHead: { display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12, gap: 12 },
  previewTitle: { fontSize: 13, fontWeight: 700, color: INK },
  flatStageMini: { display: "flex", gap: 10, justifyContent: "center", background: "#FBFAF8", border: "1px solid #E8E4DD", borderRadius: 8, padding: "8px 10px" },
  flatHeadRow: { display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 },
  flatMiniTitle: { fontSize: 12, fontWeight: 700, color: INK },
  fabricNoteMini: { fontSize: 10.5, color: "#8B8780", lineHeight: 1.4, margin: "5px 0 0", textAlign: "center", fontStyle: "italic" },
  flatBox: { flex: "1 1 0", maxWidth: 92, display: "flex", flexDirection: "column", alignItems: "center", gap: 3 },
  flatLabel: { fontSize: 11, color: "#8B8780", fontWeight: 600 },
  flatStyleTag: { fontSize: 12, color: BLUE, fontWeight: 700 },
  genBlock: { marginTop: 16 },
  trialBox: { display: "flex", flexDirection: "column", gap: 10 },
  paidBox: { display: "flex", flexDirection: "column", gap: 6, textAlign: "center" },
  paidSub: { margin: 0, fontSize: 13, color: "#8B8780" },
  primaryBtn: { background: ORANGE, color: "#fff", border: "none", borderRadius: 9, padding: "13px 16px", fontSize: 15, fontWeight: 700, cursor: "pointer", fontFamily: font },
  ghostBtn: { background: "transparent", color: BLUE, border: `1px solid ${BLUE}`, borderRadius: 9, padding: "11px 16px", fontSize: 14, fontWeight: 600, cursor: "pointer", fontFamily: font },
  payNote: { fontSize: 11, color: "#B0ABA2", textAlign: "center", margin: "2px 0 0" },
  previewBox: { border: "1px solid #E2DED7", borderRadius: 10, padding: 10, background: "#FBFAF8", marginBottom: 4 },
  previewLabel: { fontSize: 11.5, color: "#6B6760", margin: "0 0 8px", fontWeight: 600 },
  thumbStrip: { display: "flex", gap: 8, overflowX: "auto" },
  thumbWrap: { flex: "0 0 auto", display: "flex", flexDirection: "column", alignItems: "center", gap: 4 },
  thumb: { width: 110, height: 155, border: "1px solid #D9D5CE", borderRadius: 4, background: "#fff", pointerEvents: "none" },
  thumbNum: { fontSize: 10, color: "#8B8780" },
};
