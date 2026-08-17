"use client";

import React, { useState, useMemo, useEffect } from "react";
import { BLUE, ORANGE, CHAR, PAPER, INK, FONT } from "@/lib/theme";
import { GARMENTS, SKIRT_FIELDS, BODICE_FIELDS, BODICE_FITS, BUST_SHAPING_STYLES, NECKLINE_STYLES, SLEEVE_STYLES } from "@/lib/measurements";
import { PRICE_DISPLAY } from "@/lib/pricing";

// ── FitPattrn — client UI only ───────────────────────────────────────────────
// The drafting engine (draftSkirt/draftBodice, panel geometry, the PDF
// builder) lives on the server at app/api/generate-pattern/route.js. This
// file holds ONLY the forms, the style pickers, and safe stylized flat
// sketches. The real pattern math never ships to the browser, so it can't be
// read via view-source.

// ── style labels (display only) ──────────────────────────────────────────────
const SKIRT_STYLES = [
  { id: "straight", label: "Straight" },
  { id: "pencil", label: "Pencil" },
  { id: "semi", label: "Semi A-line" },
  { id: "medium", label: "Medium A-line" },
  { id: "full", label: "Full A-line" },
];
const STYLE_LABELS = {
  straight: "Straight", pencil: "Pencil", semi: "Semi A-line",
  medium: "Medium A-line", full: "Full A-line",
};
function styleLabelOf(id) { return STYLE_LABELS[id] || "Straight"; }

// Minimal sketch data — ONLY what the flat sketches need. Not the draft;
// just the raw measurements the customer typed plus trivial proportions.
// No panel geometry, no darts, no seam allowances — nothing that reveals
// the real pattern.
function sketchData(garment, m, necklineStyle, sleeveType, fit, dartStyle) {
  const n = (v) => Number(v) || 0;
  if (garment === "bodice") {
    return {
      bust: n(m.bust), waist: n(m.waist), hips: n(m.hips),
      neckline: n(m.neckline), upperArm: n(m.upperArm),
      necklineStyle, sleeveType, fit, dartStyle,
    };
  }
  const skirtLength = n(m.skirtLength);
  return {
    waist: n(m.waist),
    hip: n(m.hip),
    skirtLength,
    pleat: skirtLength > 16 ? { down: 16, wide: 2 } : null,
  };
}

// ── server calls ─────────────────────────────────────────────────────────────
// order takes { garment, m, style, necklineStyle, sleeveType, fit, dartStyle,
// paymentSessionId } — an options object rather than positional args, since
// that's a lot of similar-looking string fields and positional order was
// getting risky. paymentSessionId is only set once a "paid" order returns
// from PayMongo (see handleGenerate) — the server verifies it before
// releasing a "final" PDF, so it's harmless to send undefined otherwise.
async function fetchPreview(order, maxPreview = 3) {
  const { garment, m: measurements, style, necklineStyle, sleeveType, fit, dartStyle } = order;
  const res = await fetch("/api/generate-pattern", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode: "preview", garment, measurements, style, necklineStyle, sleeveType, fit, dartStyle, maxPreview }),
  });
  if (!res.ok) throw new Error("preview failed");
  return res.json(); // { images, total }
}

async function downloadFromServer(order, mode) {
  const { garment, m: measurements, style, necklineStyle, sleeveType, fit, dartStyle, paymentSessionId } = order;
  const res = await fetch("/api/generate-pattern", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode, garment, measurements, style, necklineStyle, sleeveType, fit, dartStyle, paymentSessionId }),
  });
  if (!res.ok) {
    if (res.status === 402) throw new Error("payment not verified");
    throw new Error(`${mode} failed`);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = mode === "trial" ? `fitpattrn-${garment}-TRIAL.pdf` : `fitpattrn-${garment}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ── stylized flat sketch: skirt (safe — no real drafting math) ───────────────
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
            <text x={cx + 5} y={topY + zipLenPx / 2} fontSize="7" fill={ORANGE}>zipper 7&quot;</text>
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

// ── stylized flat sketch: bodice (safe — no real drafting math) ──────────────
const SLEEVE_LEN_PX = { sleeveless: 0, short: 16, elbow: 38, long: 62 };

function sleeveShapePath(shoulderX, shoulderY, dir, sleeveLen) {
  const capY = shoulderY - 3;
  const outX = shoulderX + dir * (10 + sleeveLen * 0.15);
  const hemOutX = shoulderX + dir * (7 + sleeveLen * 0.25);
  const hemInX = shoulderX + dir * 3;
  const hemY = shoulderY + sleeveLen;
  const underarmY = shoulderY + 8;
  return `M ${shoulderX} ${capY} L ${outX} ${shoulderY + 4} L ${hemOutX} ${hemY} L ${hemInX} ${hemY} L ${shoulderX} ${underarmY} Z`;
}

const FIT_WIDTH_MUL = { fitted: 1, semifitted: 1.06, loose: 1.14 };

function BodiceFlat({ d, view }) {
  const isBack = view === "back";
  const necklineStyle = d.necklineStyle || "crew";
  const dartStyle = d.dartStyle || "waist";
  const isV = necklineStyle === "v" && !isBack;
  const fitMul = FIT_WIDTH_MUL[d.fit] || 1;
  const pxPerIn = 60 / 35;
  const bustW = Math.max((d.bust || 35.5) * pxPerIn * fitMul, 30);
  const waistW = Math.max((d.waist || 28) * pxPerIn * fitMul, 22);
  const shoulderW = bustW * 0.62;
  const neckWMul = necklineStyle === "boat" ? 1.5 : necklineStyle === "scoop" ? 1.1 : 1;
  const neckW = Math.max((d.neckline || 14.5) * 0.55 * neckWMul, 10);
  const cx = 110;
  const neckY = 24;
  const shoulderY = 40;
  const bustY = 92;
  const waistY = 150;

  const nL = cx - neckW / 2, nR = cx + neckW / 2;
  const shL = cx - shoulderW / 2, shR = cx + shoulderW / 2;
  const bL = cx - bustW / 2, bR = cx + bustW / 2;
  const wL = cx - waistW / 2, wR = cx + waistW / 2;

  const dip = necklineStyle === "scoop" && !isBack ? 34 : necklineStyle === "boat" ? 6 : isBack ? 6 : 14;
  const neckClose = isV
    ? `L ${cx} ${neckY + 42} L ${nL} ${neckY}`
    : `Q ${cx} ${neckY + dip} ${nL} ${neckY}`;

  const outline = `M ${nL} ${neckY}
    L ${shL} ${shoulderY}
    Q ${bL - 6} ${(shoulderY + bustY) / 2} ${bL} ${bustY}
    Q ${bL + 2} ${(bustY + waistY) / 2} ${wL} ${waistY}
    L ${wR} ${waistY}
    Q ${bR - 2} ${(bustY + waistY) / 2} ${bR} ${bustY}
    Q ${bR + 6} ${(shoulderY + bustY) / 2} ${shR} ${shoulderY}
    L ${nR} ${neckY}
    ${neckClose} Z`;

  const sleeveLen = SLEEVE_LEN_PX[d.sleeveType] || 0;

  return (
    <div style={S.flatBox}>
      <svg viewBox={`0 0 220 ${waistY + 20}`} style={{ width: "100%", height: "auto" }}>
        {sleeveLen > 0 && (
          <>
            <path d={sleeveShapePath(shL, shoulderY, -1, sleeveLen)} fill="rgba(31,111,168,0.05)" stroke={BLUE} strokeWidth="1.4" />
            <path d={sleeveShapePath(shR, shoulderY, 1, sleeveLen)} fill="rgba(31,111,168,0.05)" stroke={BLUE} strokeWidth="1.4" />
          </>
        )}
        <path d={outline} fill="rgba(31,111,168,0.05)" stroke={BLUE} strokeWidth="1.6" />
        {isBack ? (
          <>
            <line x1={cx} y1={neckY + 4} x2={cx} y2={waistY} stroke={CHAR} strokeWidth="0.8" />
            <line x1={cx - shoulderW * 0.24} y1={waistY - 26} x2={cx - shoulderW * 0.1} y2={waistY} stroke={CHAR} strokeWidth="0.7" strokeDasharray="2 2" />
            <line x1={cx + shoulderW * 0.24} y1={waistY - 26} x2={cx + shoulderW * 0.1} y2={waistY} stroke={CHAR} strokeWidth="0.7" strokeDasharray="2 2" />
          </>
        ) : dartStyle === "princess" ? (
          <>
            <path d={`M ${cx - shoulderW * 0.15} ${shoulderY + 6} Q ${cx - shoulderW * 0.3} ${bustY} ${cx - shoulderW * 0.18} ${waistY}`} fill="none" stroke={BLUE} strokeWidth="1.1" />
            <path d={`M ${cx + shoulderW * 0.15} ${shoulderY + 6} Q ${cx + shoulderW * 0.3} ${bustY} ${cx + shoulderW * 0.18} ${waistY}`} fill="none" stroke={BLUE} strokeWidth="1.1" />
            <circle cx={cx - shoulderW * 0.2} cy={bustY} r="1.6" fill={ORANGE} />
            <circle cx={cx + shoulderW * 0.2} cy={bustY} r="1.6" fill={ORANGE} />
          </>
        ) : dartStyle === "shoulder" ? (
          <>
            <line x1={cx - shoulderW * 0.15} y1={shoulderY + 6} x2={cx - shoulderW * 0.2} y2={bustY} stroke={CHAR} strokeWidth="0.7" strokeDasharray="2 2" />
            <line x1={cx + shoulderW * 0.15} y1={shoulderY + 6} x2={cx + shoulderW * 0.2} y2={bustY} stroke={CHAR} strokeWidth="0.7" strokeDasharray="2 2" />
            <line x1={cx} y1={bustY + 12} x2={cx} y2={waistY} stroke={CHAR} strokeWidth="0.7" strokeDasharray="2 2" />
            <circle cx={cx - shoulderW * 0.2} cy={bustY} r="1.6" fill={ORANGE} />
            <circle cx={cx + shoulderW * 0.2} cy={bustY} r="1.6" fill={ORANGE} />
          </>
        ) : dartStyle === "side" ? (
          <>
            <line x1={cx - shoulderW * 0.34} y1={bustY} x2={cx - shoulderW * 0.2} y2={bustY} stroke={CHAR} strokeWidth="0.7" strokeDasharray="2 2" />
            <line x1={cx + shoulderW * 0.34} y1={bustY} x2={cx + shoulderW * 0.2} y2={bustY} stroke={CHAR} strokeWidth="0.7" strokeDasharray="2 2" />
            <line x1={cx} y1={bustY + 12} x2={cx} y2={waistY} stroke={CHAR} strokeWidth="0.7" strokeDasharray="2 2" />
            <circle cx={cx - shoulderW * 0.2} cy={bustY} r="1.6" fill={ORANGE} />
            <circle cx={cx + shoulderW * 0.2} cy={bustY} r="1.6" fill={ORANGE} />
          </>
        ) : (
          <>
            <line x1={cx - shoulderW * 0.2} y1={bustY} x2={cx - shoulderW * 0.14} y2={waistY} stroke={CHAR} strokeWidth="0.7" strokeDasharray="2 2" />
            <line x1={cx + shoulderW * 0.2} y1={bustY} x2={cx + shoulderW * 0.14} y2={waistY} stroke={CHAR} strokeWidth="0.7" strokeDasharray="2 2" />
            <circle cx={cx - shoulderW * 0.2} cy={bustY} r="1.6" fill={ORANGE} />
            <circle cx={cx + shoulderW * 0.2} cy={bustY} r="1.6" fill={ORANGE} />
          </>
        )}
      </svg>
      <span style={S.flatLabel}>{isBack ? "Back" : "Front"}</span>
    </div>
  );
}

const DEFAULTS = Object.fromEntries(
  [...SKIRT_FIELDS, ...BODICE_FIELDS].map((f) => [f.id, f.def])
);

// Reads a just-paid order back out of sessionStorage (see handleGenerate's
// "paid" branch). Used as lazy initial state below so the return-from-
// PayMongo hydration doesn't require setState calls inside an effect.
function readPaidOrder() {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  if (params.get("paid") !== "1") return null;
  try {
    return JSON.parse(window.sessionStorage.getItem("fitpattrn_order") || "null");
  } catch (e) {
    return null;
  }
}

export default function CreatePattern() {
  const [garment, setGarment] = useState(() => readPaidOrder()?.garment || "skirt");
  const [m, setM] = useState(() => readPaidOrder()?.m || DEFAULTS);
  const [openHow, setOpenHow] = useState(null);
  const [style, setStyle] = useState(() => {
    const saved = readPaidOrder();
    if (saved?.style) return saved.style;
    return saved?.garment === "bodice" ? "fitted" : "straight";
  });
  const [necklineStyle, setNecklineStyle] = useState(() => readPaidOrder()?.necklineStyle || "crew");
  const [sleeveType, setSleeveType] = useState(() => readPaidOrder()?.sleeveType || "sleeveless");
  const [fit, setFit] = useState(() => readPaidOrder()?.fit || "fitted");
  const [dartStyle, setDartStyle] = useState(() => readPaidOrder()?.dartStyle || "waist");
  const [preview, setPreview] = useState(null);
  const [previewing, setPreviewing] = useState(false);
  const [generated, setGenerated] = useState(() => (readPaidOrder() ? "paid" : null));
  const [paying, setPaying] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const set = (id, v) => setM((p) => ({ ...p, [id]: v === "" ? "" : Number(v) }));

  const FIELDS = garment === "bodice" ? BODICE_FIELDS : SKIRT_FIELDS;
  const groups = garment === "bodice" ? [...new Set(BODICE_FIELDS.map((f) => f.group))] : null;
  const showSleeveMeasurements = garment === "bodice" && sleeveType !== "sleeveless";
  const currentOrder = () => ({ garment, m, style, necklineStyle, sleeveType, fit, dartStyle });

  const switchGarment = (g) => {
    setGarment(g);
    setStyle(g === "bodice" ? "fitted" : "straight");
    setGenerated(null);
    setPreview(null);
    setOpenHow(null);
  };

  // sketch-only derived data for the flat preview (no real drafting math)
  const d = useMemo(
    () => sketchData(garment, m, necklineStyle, sleeveType, fit, dartStyle),
    [garment, m, necklineStyle, sleeveType, fit, dartStyle]
  );

  const showPreview = async () => {
    setPreviewing(true);
    try {
      const { images, total } = await fetchPreview(currentOrder(), 3);
      setPreview({ imgs: images, total });
    } catch (e) {
      setPreview({ imgs: [], total: 0 });
    }
    setPreviewing(false);
  };

  const handleGenerate = async (tier) => {
    const styleDesc = garment === "bodice"
      ? `${BODICE_FITS.find((f) => f.id === fit)?.label || "Fitted"} ${NECKLINE_STYLES.find((n) => n.id === necklineStyle)?.label || "Crew neck"}, ${SLEEVE_STYLES.find((s) => s.id === sleeveType)?.label || "Sleeveless"}, ${BUST_SHAPING_STYLES.find((b) => b.id === dartStyle)?.label || "Waist dart"}`
      : styleLabelOf(style);
    if (tier === "paid") {
      setPaying(true);
      try {
        const res = await fetch("/api/create-payment", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ productName: `FitPattrn — ${styleDesc} ${garment} pattern` }),
        });
        const data = await res.json();
        if (data.checkoutUrl && data.sessionId) {
          // Save the order together with the PayMongo session id *before*
          // redirecting — the server verifies this id against PayMongo on
          // return, so without it the download would 402.
          if (typeof window !== "undefined") {
            window.sessionStorage.setItem("fitpattrn_order", JSON.stringify({ ...currentOrder(), paymentSessionId: data.sessionId }));
          }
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
        await downloadFromServer(currentOrder(), "trial");
        setGenerated("trial");
      } catch (e) {
        alert("Could not build the trial pattern. Please try again.");
      }
      setDownloading(false);
    }
  };

  // On return from PayMongo with ?paid=1, garment/m/style/generated were
  // already hydrated from sessionStorage by the lazy initial state above;
  // this effect only performs the actual side effects (fetching the clean
  // PDF and cleaning up the URL), so it needs no setState of its own. Reads
  // straight from sessionStorage (via readPaidOrder) rather than currentOrder()
  // — currentOrder() only reflects component state, which never carries
  // paymentSessionId, and that's required for the server to verify payment.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("paid") === "1") {
      downloadFromServer(readPaidOrder() || currentOrder(), "final").catch(() => {
        alert("Payment received, but the download didn't start. Use the download button below.");
      });
      window.history.replaceState({}, "", window.location.pathname);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const redownloadPaid = async () => {
    const saved = (() => {
      try { return JSON.parse(window.sessionStorage.getItem("fitpattrn_order") || "null"); }
      catch (e) { return null; }
    })();
    setDownloading(true);
    try {
      await downloadFromServer(saved || currentOrder(), "final");
    } catch (e) {
      alert("Could not build the pattern. Please try again.");
    }
    setDownloading(false);
  };

  return (
    <div style={S.app}>
      <main style={S.main}>
        <section>
          <p style={S.eyebrow}>Step 1 — What are you making?</p>
          <div style={S.garmentRow}>
            {GARMENTS.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => switchGarment(g.id)}
                style={{ ...S.garmentBtn, ...(garment === g.id ? S.garmentOn : {}) }}
              >
                <span style={S.garmentLabel}>{g.label}</span>
                <span style={S.garmentNote}>{g.note}</span>
              </button>
            ))}
          </div>

          <p style={S.eyebrow}>Step 2 — Measurements</p>
          <h2 style={S.h2}>Enter in inches</h2>
          <p style={S.measTip}>
            Use a soft measuring tape and wear fitted clothing or underwear. Keep the tape snug, not tight — and have someone help if you can, it’s more accurate.
          </p>

          {groups ? (
            groups
              .filter((g) => g !== "Sleeve" || showSleeveMeasurements)
              .map((g) => (
                <div key={g} style={S.fieldGroup}>
                  <p style={S.fieldGroupTitle}>{g}</p>
                  <div style={S.fields}>
                    {FIELDS.filter((f) => f.group === g).map((f) => (
                      <FieldInput key={f.id} f={f} m={m} set={set} openHow={openHow} setOpenHow={setOpenHow} />
                    ))}
                  </div>
                </div>
              ))
          ) : (
            <div style={S.fields}>
              {FIELDS.map((f) => (
                <FieldInput key={f.id} f={f} m={m} set={set} openHow={openHow} setOpenHow={setOpenHow} />
              ))}
            </div>
          )}

          {garment === "bodice" ? (
            <>
              <p style={{ ...S.eyebrow, marginTop: 24 }}>Fit</p>
              <div style={S.styleRow}>
                {BODICE_FITS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => { setFit(f.id); setGenerated(null); setPreview(null); }}
                    style={{ ...S.styleBtn, ...(fit === f.id ? S.styleOn : {}) }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <p style={{ ...S.eyebrow, marginTop: 18 }}>Bust shaping style</p>
              <div style={S.styleRow}>
                {BUST_SHAPING_STYLES.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => { setDartStyle(b.id); setGenerated(null); setPreview(null); }}
                    style={{ ...S.styleBtn, ...(dartStyle === b.id ? S.styleOn : {}) }}
                  >
                    {b.label}
                  </button>
                ))}
              </div>

              <p style={{ ...S.eyebrow, marginTop: 18 }}>Neckline</p>
              <div style={S.styleRow}>
                {NECKLINE_STYLES.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => { setNecklineStyle(n.id); setGenerated(null); setPreview(null); }}
                    style={{ ...S.styleBtn, ...(necklineStyle === n.id ? S.styleOn : {}) }}
                  >
                    {n.label}
                  </button>
                ))}
              </div>

              <p style={{ ...S.eyebrow, marginTop: 18 }}>Sleeve</p>
              <div style={S.styleRow}>
                {SLEEVE_STYLES.map((sv) => (
                  <button
                    key={sv.id}
                    type="button"
                    onClick={() => { setSleeveType(sv.id); setGenerated(null); setPreview(null); }}
                    style={{ ...S.styleBtn, ...(sleeveType === sv.id ? S.styleOn : {}) }}
                  >
                    {sv.label}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <p style={{ ...S.eyebrow, marginTop: 24 }}>Skirt style</p>
              <div style={S.styleRow}>
                {SKIRT_STYLES.map((st) => (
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
            {garment === "bodice"
              ? `Seam allowances: neckline 1/4", shoulder 1/2", armhole 3/8", side 1/2", center back 3/4", hem 1 1/4"${showSleeveMeasurements ? " (sleeve cap 3/8\", hem 1 1/4\")" : ""}. ${dartStyle === "princess" ? "Bust shaping is built into the princess seam; Center Front and Side Front are separate pieces." : "Darts shape the bust and back; Center Front and Center Back are cut on the straight grain."}`
              : "Seam allowances: waist 1/4\", side 1/2\", center back 3/4\", hem 1 1/4\". Center Back has the zipper and kick pleat; Center Front is cut on the fold."}
          </p>
        </section>

        <section style={S.previewCol}>
          <div style={S.flatHeadRow}>
            <span style={S.flatMiniTitle}>How it will look</span>
            <span style={S.flatStyleTag}>
              {garment === "bodice"
                ? `${BODICE_FITS.find((f) => f.id === fit)?.label}, ${NECKLINE_STYLES.find((n) => n.id === necklineStyle)?.label}, ${SLEEVE_STYLES.find((s) => s.id === sleeveType)?.label}`
                : styleLabelOf(style)}
            </span>
          </div>
          <div style={S.flatStageMini}>
            {garment === "bodice" ? (
              <>
                <BodiceFlat d={d} view="front" />
                <BodiceFlat d={d} view="back" />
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
                  {paying ? "Processing payment…" : `Generate pattern — ${PRICE_DISPLAY}`}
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

function FieldInput({ f, m, set, openHow, setOpenHow }) {
  return (
    <div style={S.field}>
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
  );
}

const S = {
  app: { minHeight: "100vh", background: PAPER, fontFamily: FONT, color: INK },
  main: { maxWidth: 1160, margin: "0 auto", padding: "32px 28px 64px", display: "grid", gridTemplateColumns: "1fr 1.1fr", gap: 36, alignItems: "start" },
  eyebrow: { textTransform: "uppercase", fontSize: 11, letterSpacing: "1.5px", fontWeight: 700, color: ORANGE, margin: "0 0 6px" },
  h2: { fontSize: 22, fontWeight: 700, margin: "0 0 18px" },
  garmentRow: { display: "flex", gap: 10, marginBottom: 22, flexWrap: "wrap" },
  garmentBtn: { flex: "1 1 160px", textAlign: "left", border: "1px solid #D9D5CE", background: "#fff", borderRadius: 10, padding: "12px 14px", cursor: "pointer", fontFamily: FONT, display: "flex", flexDirection: "column", gap: 2 },
  garmentOn: { border: `1px solid ${BLUE}`, boxShadow: `0 0 0 1px ${BLUE}` },
  garmentLabel: { fontWeight: 700, fontSize: 15, color: INK },
  garmentNote: { fontSize: 12, color: "#8B8780" },
  fieldGroup: { marginBottom: 14 },
  fieldGroupTitle: { fontSize: 12, fontWeight: 700, color: CHAR, margin: "0 0 8px", opacity: 0.8 },
  fields: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 },
  field: { display: "flex", flexDirection: "column", gap: 3 },
  fieldLabel: { fontWeight: 600, fontSize: 14 },
  fieldHint: { fontSize: 12, color: "#8B8780" },
  styleRow: { display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 4 },
  styleBtn: { border: "1px solid #D9D5CE", background: "transparent", color: CHAR, borderRadius: 999, padding: "8px 14px", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: FONT },
  styleOn: { background: BLUE, color: "#fff", border: `1px solid ${BLUE}` },
  measTip: { fontSize: 12.5, color: "#6B6760", lineHeight: 1.6, margin: "-8px 0 16px", background: "#F7F5F0", padding: "10px 12px", borderRadius: 8, border: "1px solid #ECE8E1" },
  howBtn: { alignSelf: "flex-start", marginTop: 6, background: "transparent", border: "none", color: BLUE, fontSize: 12, fontWeight: 600, cursor: "pointer", padding: 0, fontFamily: FONT, textDecoration: "underline" },
  howText: { fontSize: 12.5, color: "#5A5650", lineHeight: 1.6, marginTop: 6, background: "#F7F5F0", padding: "10px 12px", borderRadius: 8, border: "1px solid #ECE8E1" },
  inputWrap: { position: "relative", marginTop: 4 },
  input: { width: "100%", padding: "11px 38px 11px 12px", border: "1px solid #D9D5CE", borderRadius: 8, fontSize: 15, background: "#fff", boxSizing: "border-box", fontFamily: FONT },
  unit: { position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", color: "#A8A39A", fontSize: 13, fontWeight: 600 },
  saNote: { fontSize: 12, color: "#8B8780", marginTop: 14, lineHeight: 1.6 },
  previewCol: { position: "sticky", top: 24, background: "#fff", border: "1px solid #E2DED7", borderRadius: 14, padding: 18, boxShadow: "0 8px 30px rgba(0,0,0,.05)" },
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
  primaryBtn: { background: ORANGE, color: "#fff", border: "none", borderRadius: 9, padding: "13px 16px", fontSize: 15, fontWeight: 700, cursor: "pointer", fontFamily: FONT },
  ghostBtn: { background: "transparent", color: BLUE, border: `1px solid ${BLUE}`, borderRadius: 9, padding: "11px 16px", fontSize: 14, fontWeight: 600, cursor: "pointer", fontFamily: FONT },
  payNote: { fontSize: 11, color: "#B0ABA2", textAlign: "center", margin: "2px 0 0" },
  previewBox: { border: "1px solid #E2DED7", borderRadius: 10, padding: 10, background: "#FBFAF8", marginBottom: 4 },
  previewLabel: { fontSize: 11.5, color: "#6B6760", margin: "0 0 8px", fontWeight: 600 },
  thumbStrip: { display: "flex", gap: 8, overflowX: "auto" },
  thumbWrap: { flex: "0 0 auto", display: "flex", flexDirection: "column", alignItems: "center", gap: 4 },
  thumb: { width: 110, height: 155, border: "1px solid #D9D5CE", borderRadius: 4, background: "#fff", pointerEvents: "none" },
  thumbNum: { fontSize: 10, color: "#8B8780" },
};
