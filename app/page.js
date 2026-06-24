"use client";

import React, { useState, useMemo } from "react";
import { jsPDF } from "jspdf";

// ── FitPattrn — Basic Skirt Block ────────────────────────────────────────────
// CF panel (cut 1 on fold) = 2 darts, straight fold edge.
// CB panel (cut 2) = 1 dart, straight edge with zipper, kick pleat at 16" if len>16.
// Math validated against size-8 notes (Aleanza/MCRP). Inches & eighths.
const BLUE = "#1F6FA8";
const ORANGE = "#E08522";
const CHAR = "#3F4348";
const PAPER = "#F2F0EC";
const INK = "#2A2D31";
const RED = "#C0392B";

function f8(inches) {
  const total = Math.round(inches * 8);
  const whole = Math.trunc(total / 8);
  const num = Math.abs(total % 8);
  if (num === 0) return `${whole}`;
  if (whole === 0) return `${num}/8`;
  return `${whole} ${num}/8`;
}

function draftSkirt({ waist, hip, bustDistance, skirtLength, hipMovement = 1 }) {
  const hipWork = hip + hipMovement;
  const halfHip = hipWork / 2;
  const hipQuarter = hipWork / 4;
  const frontHip = hipQuarter - 0.25;
  const backHip = hipQuarter + 0.25;
  const waistQuarter = waist / 4;
  const frontWaist = waistQuarter + 0.25;
  const backWaist = waistQuarter - 0.25;
  const backSideSeam = backWaist + 1.25;
  const frontSideSeam = frontWaist + 1.5;
  const hipDepth = 8.5;
  const halfBust = bustDistance / 2;
  const backDart = { opening: 1.25, depth: 5.75 };
  const frontDart = { opening: 0.75, depth: 3.5 }; // each of the 2 front darts
  const SA = { waist: 0.25, side: 0.5, cb: 0.75, hem: 1.25 };
  const waistband = {
    length: 0.5 + 0.75 + waist + 0.5,
    width: 0.25 + 1.25 * 2 + 0.25,
  };
  const pleat = skirtLength > 16 ? { down: 16, wide: 2 } : null;
  return {
    hipWork, halfHip, hipQuarter, frontHip, backHip, waistQuarter,
    frontWaist, backWaist, backSideSeam, frontSideSeam, hipDepth,
    halfBust, backDart, frontDart, SA, waistband, pleat, skirtLength,
    waist, hip, bust: bustDistance,
  };
}


// ── A4 tiling PDF engine ─────────────────────────────────────────────────────
const MM = 25.4;
const A4 = { w: 210, h: 297 };
const PMARGIN = 10;
const POVERLAP = 10;

function panelSegments(d, kind) {
  const isBack = kind === "back";
  const hipW = isBack ? d.backHip : d.frontHip;
  const sideWaist = Math.min(isBack ? d.backSideSeam : d.frontSideSeam, hipW);
  const sa = d.SA;
  const leftSA = isBack ? sa.cb : 0;
  const sideSA = sa.side, topSA = sa.waist, hemSA = sa.hem;
  const X = (i) => (leftSA + i) * MM;
  const Y = (i) => (topSA + i) * MM;
  const segs = [];
  const line = (x1, y1, x2, y2, style) => segs.push({ x1, y1, x2, y2, style: style || "net" });
  const sx = X(0), ex = X(hipW), wy = Y(0), hy = Y(d.hipDepth), my = Y(d.skirtLength);
  const swx = X(sideWaist), swy = Y(-0.25);
  line(sx, wy, swx, swy);
  line(swx, swy, ex, hy);
  line(ex, hy, ex, my);
  line(ex, my, sx, my);
  line(sx, my, sx, wy);
  line(sx, hy, ex, hy, "dash");
  const gx = X(hipW * 0.5);
  line(gx, hy - 15, gx, hy + 15, "grain");
  const dart = (c, o, dep) => { const cx = X(c), half = (o / 2) * MM, ty = Y(dep); line(cx - half, wy, cx, ty); line(cx + half, wy, cx, ty); };
  if (isBack) {
    dart(sideWaist / 2, d.backDart.opening, d.backDart.depth);
    line(sx, Y(0), sx, Y(7), "zip");
    if (d.pleat) { line(sx, Y(d.pleat.down), X(d.pleat.wide), Y(d.pleat.down), "dash"); line(X(d.pleat.wide), Y(d.pleat.down), X(d.pleat.wide), my, "dash"); }
  } else {
    const d1 = d.halfBust, d2 = (d1 + sideWaist) / 2;
    dart(d1, d.frontDart.opening, d.frontDart.depth);
    dart(d2, d.frontDart.opening, d.frontDart.depth);
  }
  line(sx - leftSA * MM, wy - topSA * MM, swx + sideSA * MM, swy - topSA * MM, "cut");
  line(swx + sideSA * MM, swy - topSA * MM, ex + sideSA * MM, hy, "cut");
  line(ex + sideSA * MM, hy, ex + sideSA * MM, my + hemSA * MM, "cut");
  line(ex + sideSA * MM, my + hemSA * MM, sx - leftSA * MM, my + hemSA * MM, "cut");
  line(sx - leftSA * MM, my + hemSA * MM, sx - leftSA * MM, wy - topSA * MM, "cut");
  const bboxW = (leftSA + hipW + sideSA) * MM;
  const bboxH = (topSA + d.skirtLength + hemSA) * MM;
  return { segs, bboxW, bboxH, label: isBack ? "BACK \u00b7 cut 2" : "FRONT \u00b7 cut 1 on fold" };
}

function tilePanel(doc, panel, watermark) {
  const usableW = A4.w - PMARGIN * 2, usableH = A4.h - PMARGIN * 2;
  const stepW = usableW - POVERLAP, stepH = usableH - POVERLAP;
  const cols = Math.ceil(panel.bboxW / stepW), rows = Math.ceil(panel.bboxH / stepH);
  let page = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      page++;
      doc.addPage();
      const offX = c * stepW, offY = r * stepH;
      doc.setLineWidth(0.2); doc.setDrawColor(180); doc.setLineDashPattern([], 0);
      doc.rect(PMARGIN, PMARGIN, usableW, usableH);
      for (const s of panel.segs) {
        const x1 = PMARGIN + (s.x1 - offX), y1 = PMARGIN + (s.y1 - offY);
        const x2 = PMARGIN + (s.x2 - offX), y2 = PMARGIN + (s.y2 - offY);
        if (Math.max(x1, x2) < PMARGIN || Math.min(x1, x2) > A4.w - PMARGIN) continue;
        if (Math.max(y1, y2) < PMARGIN || Math.min(y1, y2) > A4.h - PMARGIN) continue;
        if (s.style === "cut") { doc.setLineWidth(0.3); doc.setDrawColor(224, 133, 34); doc.setLineDashPattern([2, 1], 0); }
        else if (s.style === "dash") { doc.setLineWidth(0.2); doc.setDrawColor(120); doc.setLineDashPattern([1.5, 1], 0); }
        else if (s.style === "zip") { doc.setLineWidth(0.8); doc.setDrawColor(224, 133, 34); doc.setLineDashPattern([], 0); }
        else if (s.style === "grain") { doc.setLineWidth(0.4); doc.setDrawColor(80); doc.setLineDashPattern([], 0); }
        else { doc.setLineWidth(0.4); doc.setDrawColor(31, 111, 168); doc.setLineDashPattern([], 0); }
        doc.line(x1, y1, x2, y2);
      }
      doc.setLineDashPattern([], 0);
      doc.setFontSize(40); doc.setTextColor(235);
      doc.text(`${page}/${cols * rows}`, A4.w / 2, A4.h / 2, { align: "center" });
      doc.setFontSize(8); doc.setTextColor(120);
      doc.text(`${panel.label} \u2014 sheet ${page} of ${cols * rows} (row ${r + 1}, col ${c + 1})`, PMARGIN, A4.h - 4);
      if (watermark) { doc.setFontSize(30); doc.setTextColor(210); doc.text("FITPATTRN \u00b7 TRIAL", A4.w / 2, A4.h / 2 + 30, { align: "center", angle: 24 }); }
    }
  }
  return cols * rows;
}

function buildPatternPDF(d, watermark) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  doc.setFontSize(20); doc.setTextColor(31, 111, 168); doc.text("FitPattrn", PMARGIN, 30);
  doc.setFontSize(11); doc.setTextColor(60); doc.text("Basic Skirt Block \u2014 made to measure", PMARGIN, 40);
  doc.setFontSize(9); doc.setTextColor(90);
  doc.text(`Waist ${f8(d.waist)}"  Hip ${f8(d.hip)}"  Bust dist ${f8(d.bust)}"  Length ${f8(d.skirtLength)}"`, PMARGIN, 52);
  doc.setLineWidth(0.3); doc.setDrawColor(0); doc.rect(PMARGIN, 65, 50, 50);
  doc.setFontSize(8); doc.text("Print at 100% (no scaling). This square must measure 50mm.", PMARGIN, 122);
  doc.text("Tape sheets matching the overlap edges and the page grid.", PMARGIN, 128);
  if (watermark) { doc.setFontSize(16); doc.setTextColor(200); doc.text("TRIAL COPY \u2014 watermarked", PMARGIN, 140); }
  tilePanel(doc, panelSegments(d, "back"), watermark);
  tilePanel(doc, panelSegments(d, "front"), watermark);
  return doc;
}

function downloadPattern(d, watermark) {
  const doc = buildPatternPDF(d, watermark);
  doc.save(watermark ? "fitpattrn-skirt-TRIAL.pdf" : "fitpattrn-skirt.pdf");
}

const FIELDS = [
  { id: "waist", label: "Waist", hint: "Natural waistline", def: 28,
    how: "Find your natural waistline \u2014 the narrowest part of your torso, usually just above the belly button. Wrap the tape around, keep it level and snug but not tight, and breathe normally. Don\u2019t suck in." },
  { id: "hip", label: "Hip", hint: "Fullest part", def: 37.5,
    how: "Stand with feet together. Measure around the fullest part of your hips and seat (usually 7\u20138 inches below the waist). Keep the tape level all the way around and parallel to the floor." },
  { id: "bustDistance", label: "Bust distance", hint: "Apex to apex", def: 7,
    how: "Measure the horizontal distance from one bust point (apex) to the other, while wearing your usual bra. This sets where the front darts point." },
  { id: "skirtLength", label: "Skirt length", hint: "Waist to hem", def: 22,
    how: "Decide where you want the hem to fall. Measure straight down from your natural waistline to that point (e.g. the knee for standard length). Stand naturally while measuring." },
];

export default function FitPattrn() {
  const [m, setM] = useState(Object.fromEntries(FIELDS.map((f) => [f.id, f.def])));
  const [showSA, setShowSA] = useState(true);
  const [openHow, setOpenHow] = useState(null);
  const [generated, setGenerated] = useState(null);
  const [paying, setPaying] = useState(false);

  const set = (id, v) => setM((p) => ({ ...p, [id]: v === "" ? "" : Number(v) }));

  const d = useMemo(
    () =>
      draftSkirt({
        waist: Number(m.waist) || 0,
        hip: Number(m.hip) || 0,
        bustDistance: Number(m.bustDistance) || 0,
        skirtLength: Number(m.skirtLength) || 0,
      }),
    [m]
  );

  const handleGenerate = (tier) => {
    if (tier === "paid") {
      setPaying(true);
      setTimeout(() => {
        setPaying(false);
        setGenerated("paid");
        downloadPattern(d, false);
      }, 1400);
    } else {
      setGenerated("trial");
      downloadPattern(d, true);
    }
  };

  return (
    <div style={S.app}>
      <header style={S.header}>
        <img src="/fitpattrn-logo.png" alt="FitPattrn — Patterns that actually fit" style={S.logoImg} />
      </header>

      <main style={S.main}>
        <section>
          <p style={S.eyebrow}>Step 1 — Measurements</p>
          <h2 style={S.h2}>Enter in inches</h2>
          <p style={S.measTip}>
            Use a soft measuring tape and wear fitted clothing or underwear. Keep the tape snug, not tight \u2014 and have someone help if you can, it\u2019s more accurate.
          </p>
          <div style={S.fields}>
            {FIELDS.map((f) => (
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
                  {openHow === f.id ? "\u2715 Close" : "How to measure"}
                </button>
                {openHow === f.id && <p style={S.howText}>{f.how}</p>}
              </div>
            ))}
          </div>

          <p style={{ ...S.eyebrow, marginTop: 24 }}>Derived draft values</p>
          <div style={S.derived}>
            <Row k="Square width (½ hip)" v={f8(d.halfHip)} />
            <Row k="Hip line below waist" v={f8(d.hipDepth)} />
            <Row k="Front hip / Back hip" v={`${f8(d.frontHip)} / ${f8(d.backHip)}`} />
            <Row k="Front waist / Back waist" v={`${f8(d.frontWaist)} / ${f8(d.backWaist)}`} />
            <Row k="Front SS / Back SS" v={`${f8(d.frontSideSeam)} / ${f8(d.backSideSeam)}`} />
            <Row k="CB dart (×1)" v={`${f8(d.backDart.opening)} × ${f8(d.backDart.depth)}`} />
            <Row k="CF darts (×2 each)" v={`${f8(d.frontDart.opening)} × ${f8(d.frontDart.depth)}`} />
            <Row k="Waistband (×2)" v={`${f8(d.waistband.length)} × ${f8(d.waistband.width)}`} />
            <Row k="Folded pleat" v={d.pleat ? 'Yes (len > 16")' : "No"} />
          </div>

          <p style={S.saNote}>
            Seam allowances: waist {f8(d.SA.waist)}", side {f8(d.SA.side)}", CB {f8(d.SA.cb)}", hem {f8(d.SA.hem)}". CB has zipper + kick pleat; CF on fold.
          </p>
        </section>

        <section style={S.previewCol}>
          <div style={S.previewHead}>
            <span style={S.previewTitle}>Cutting layout — both panels</span>
            <label style={S.saToggle}>
              <input type="checkbox" checked={showSA} onChange={(e) => setShowSA(e.target.checked)} />
              <span>Seam allowance</span>
            </label>
          </div>

          <div style={S.previewStage}>
            <BothPanels d={d} showSA={showSA} watermark={generated !== "paid"} />
          </div>

          <div style={S.genBlock}>
            {generated === "paid" ? (
              <div style={S.paidBox}>
                <strong style={{ color: BLUE }}>Pattern ready.</strong>
                <p style={S.paidSub}>Tiled 1:1 on A4, no watermark.</p>
                <button style={S.primaryBtn} onClick={() => downloadPattern(d, false)}>
                  Download pattern PDF (1:1 A4)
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

function Row({ k, v }) {
  return (
    <div style={S.derivedRow}>
      <span style={S.derivedK}>{k}</span>
      <span style={S.derivedV}>{v}</span>
    </div>
  );
}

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

// Draw one panel. kind: "back" | "front".
// back: straight edge LEFT (CB, zipper), side seam RIGHT, 1 dart, kick pleat.
// front: straight edge RIGHT (CF fold), side seam LEFT, 2 darts.
function drawPanel(d, kind, ox, scale, PAD, showSA) {
  const isBack = kind === "back";
  const hipW = isBack ? d.backHip : d.frontHip;
  const sideWaist = Math.min(isBack ? d.backSideSeam : d.frontSideSeam, hipW);
  const height = d.skirtLength;
  const col = isBack ? RED : BLUE;

  // i = distance from the straight (CB or CF-fold) edge.
  const x = (i) => ox + (isBack ? i : hipW - i) * scale;
  const y = (i) => PAD + i * scale;
  const sgn = isBack ? 1 : -1;

  const straightX = x(0);
  const sideX = x(hipW);
  const waistY = y(0);
  const hipY = y(d.hipDepth);
  const hemY = y(height);
  const swX = x(sideWaist);
  const swY = y(-0.25);
  const sa = d.SA;
  const off = (e) => (showSA ? e * scale : 0);

  const parts = [];

  if (showSA) {
    const cbOff = off(sa.cb) * sgn;
    const sideOff = off(sa.side) * sgn;
    parts.push(
      <path key="sa" d={`M ${straightX - cbOff} ${waistY - off(sa.waist)}
        L ${swX + sideOff} ${swY - off(sa.waist)}
        L ${sideX + sideOff} ${hipY}
        L ${sideX + sideOff} ${hemY + off(sa.hem)}
        L ${straightX - cbOff} ${hemY + off(sa.hem)} Z`}
        fill="none" stroke={ORANGE} strokeWidth="1.3" strokeDasharray="6 4" />
    );
  }

  parts.push(
    <path key="net" d={`M ${straightX} ${waistY}
      Q ${(straightX + swX) / 2} ${waistY} ${swX} ${swY}
      Q ${sideX} ${(swY + hipY) / 2} ${sideX} ${hipY}
      L ${sideX} ${hemY} L ${straightX} ${hemY} L ${straightX} ${waistY} Z`}
      fill="rgba(31,111,168,0.04)" stroke={col} strokeWidth="1.8" />
  );

  parts.push(
    <line key="hip" x1={straightX} y1={hipY} x2={sideX} y2={hipY} stroke={CHAR} strokeWidth="0.8" strokeDasharray="3 3" opacity="0.6" />
  );

  const gx = x(hipW * 0.5);
  parts.push(
    <g key="grain" stroke={CHAR} strokeWidth="1.2" fill={CHAR}>
      <line x1={gx} y1={hipY - 34} x2={gx} y2={hipY + 34} />
      <polygon points={`${gx-4},${hipY-28} ${gx+4},${hipY-28} ${gx},${hipY-34}`} />
      <polygon points={`${gx-4},${hipY+28} ${gx+4},${hipY+28} ${gx},${hipY+34}`} />
    </g>
  );

  const notch = (nx, ny, key) => <rect key={key} x={nx - 1.4} y={ny - 5} width="2.8" height="6" fill={CHAR} />;
  const dart = (cInch, opening, depth, key) => {
    const cx = x(cInch);
    const half = (opening / 2) * scale;
    const tipY = y(depth);
    return (
      <g key={key}>
        <line x1={cx - half} y1={waistY} x2={cx} y2={tipY} stroke={col} strokeWidth="1.4" />
        <line x1={cx + half} y1={waistY} x2={cx} y2={tipY} stroke={col} strokeWidth="1.4" />
        <circle cx={cx} cy={tipY - 4} r="1.6" fill={col} />
        {notch(cx - half, waistY, key + "n1")}
        {notch(cx + half, waistY, key + "n2")}
      </g>
    );
  };

  if (isBack) {
    parts.push(dart(sideWaist / 2, d.backDart.opening, d.backDart.depth, "bd"));
    parts.push(
      <line key="zip" x1={straightX} y1={y(0)} x2={straightX} y2={y(7)} stroke={ORANGE} strokeWidth="3" />
    );
    parts.push(notch(straightX, y(7), "zn1"));
    parts.push(notch(straightX, y(7.5), "zn2"));
    if (d.pleat) {
      const pX = x(d.pleat.wide);
      parts.push(
        <g key="pleat" stroke={CHAR} strokeWidth="1.1" fill="none" strokeDasharray="4 3">
          <line x1={straightX} y1={y(d.pleat.down)} x2={pX} y2={y(d.pleat.down)} />
          <line x1={pX} y1={y(d.pleat.down)} x2={pX} y2={hemY} />
        </g>
      );
      parts.push(
        <text key="pleatlbl" x={pX + (isBack ? 4 : -4)} y={y(d.pleat.down) + 14} fontSize="9" fill={CHAR}>pleat</text>
      );
    }
  } else {
    const d1 = d.halfBust;
    const d2 = (d1 + sideWaist) / 2;
    parts.push(dart(d1, d.frontDart.opening, d.frontDart.depth, "fd1"));
    parts.push(dart(d2, d.frontDart.opening, d.frontDart.depth, "fd2"));
  }

  parts.push(notch(sideX, hipY, "hipnS"));
  parts.push(notch(straightX, hipY, "hipnC"));

  parts.push(
    <text key="lblTopS" x={straightX} y={PAD - 10} fontSize="9.5" fill={INK} textAnchor="middle" fontWeight="700">
      {isBack ? "CB · zip" : "CF · FOLD"}
    </text>
  );
  parts.push(
    <text key="lblTopE" x={sideX} y={PAD - 10} fontSize="9.5" fill={CHAR} textAnchor="middle">side</text>
  );
  parts.push(
    <text key="lblBottom" x={x(hipW * 0.5)} y={hemY + 20} fontSize="12" fontWeight="800" fill={col} textAnchor="middle">
      {isBack ? "BACK · cut 2" : "FRONT · cut 1 fold"}
    </text>
  );

  return parts;
}

function BothPanels({ d, showSA, watermark }) {
  const scale = 12;
  const PAD = 44;
  const backW = d.backHip * scale;
  const frontW = d.frontHip * scale;
  const gap = 40;
  const total = backW + frontW + gap;
  const saPad = showSA ? 30 : 10;
  const vbW = total + saPad * 2 + 60;
  const vbH = d.skirtLength * scale + PAD * 2 + 30;
  const startX = (vbW - total) / 2;

  return (
    <svg viewBox={`0 0 ${vbW} ${vbH}`} style={{ width: "100%", height: "100%" }}>
      <defs>
        <pattern id="gr" width={scale} height={scale} patternUnits="userSpaceOnUse">
          <path d={`M ${scale} 0 L 0 0 0 ${scale}`} fill="none" stroke="#E4E0D9" strokeWidth="0.5" />
        </pattern>
      </defs>
      {drawPanel(d, "back", startX, scale, PAD, showSA)}
      {drawPanel(d, "front", startX + backW + gap, scale, PAD, showSA)}
      {watermark && (
        <text x={vbW / 2} y={vbH / 2} textAnchor="middle" fontSize="22" fontWeight="800"
          fill={CHAR} opacity="0.11" transform={`rotate(-22 ${vbW / 2} ${vbH / 2})`} style={{ letterSpacing: "2px" }}>
          FITPATTRN · TRIAL
        </text>
      )}
    </svg>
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
  measTip: { fontSize: 12.5, color: "#6B6760", lineHeight: 1.6, margin: "-8px 0 16px", background: "#F7F5F0", padding: "10px 12px", borderRadius: 8, border: "1px solid #ECE8E1" },
  howBtn: { alignSelf: "flex-start", marginTop: 6, background: "transparent", border: "none", color: BLUE, fontSize: 12, fontWeight: 600, cursor: "pointer", padding: 0, fontFamily: font, textDecoration: "underline" },
  howText: { fontSize: 12.5, color: "#5A5650", lineHeight: 1.6, marginTop: 6, background: "#F7F5F0", padding: "10px 12px", borderRadius: 8, border: "1px solid #ECE8E1" },
  inputWrap: { position: "relative", marginTop: 4 },
  input: { width: "100%", padding: "11px 38px 11px 12px", border: "1px solid #D9D5CE", borderRadius: 8, fontSize: 15, background: "#fff", boxSizing: "border-box", fontFamily: font },
  unit: { position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", color: "#A8A39A", fontSize: 13, fontWeight: 600 },
  derived: { background: "#fff", border: "1px solid #E2DED7", borderRadius: 10, padding: "6px 14px" },
  derivedRow: { display: "flex", justifyContent: "space-between", padding: "7px 0", borderBottom: "1px solid #F0EDE7", fontSize: 13 },
  derivedK: { color: "#6B6760" },
  derivedV: { fontWeight: 700, fontFamily: "ui-monospace, monospace" },
  saNote: { fontSize: 12, color: "#8B8780", marginTop: 14, lineHeight: 1.6 },
  previewCol: { position: "sticky", top: 24, background: "#fff", border: "1px solid #E2DED7", borderRadius: 14, padding: 18, boxShadow: "0 8px 30px rgba(0,0,0,.05)" },
  previewHead: { display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12, gap: 12 },
  previewTitle: { fontSize: 13, fontWeight: 700, color: INK },
  saToggle: { display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: CHAR, cursor: "pointer" },
  previewStage: { background: PAPER, border: "1px solid #E8E4DD", borderRadius: 10, overflow: "hidden", padding: 4 },
  genBlock: { marginTop: 16 },
  trialBox: { display: "flex", flexDirection: "column", gap: 10 },
  paidBox: { display: "flex", flexDirection: "column", gap: 6, textAlign: "center" },
  paidSub: { margin: 0, fontSize: 13, color: "#8B8780" },
  primaryBtn: { background: ORANGE, color: "#fff", border: "none", borderRadius: 9, padding: "13px 16px", fontSize: 15, fontWeight: 700, cursor: "pointer", fontFamily: font },
  ghostBtn: { background: "transparent", color: BLUE, border: `1px solid ${BLUE}`, borderRadius: 9, padding: "11px 16px", fontSize: 14, fontWeight: 600, cursor: "pointer", fontFamily: font },
  payNote: { fontSize: 11, color: "#B0ABA2", textAlign: "center", margin: "2px 0 0" },
};
