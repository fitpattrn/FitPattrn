// app/api/generate-pattern/route.js
// ── FitPattrn server-side drafting engine ───────────────────────────────────
// The drafting math, panel geometry, and PDF assembly live ONLY here, on the
// server. The browser sends measurements up; this route returns the finished
// PDF (and watermarked preview images). The formulas never ship to the client,
// so they can't be read via view-source / dev tools.
//
// POST body: { mode: "preview" | "final", measurements: {...}, style, maxPreview, paymentSessionId }
//   preview -> returns { images: [dataURL...], total }  (watermarked)
//   final   -> returns the PDF as application/pdf (clean, no watermark) — only
//              after paymentSessionId is verified as paid against PayMongo's
//              API (see verifyPaymentSession below). No local database is
//              involved: verification is a live check against PayMongo on
//              every "final" request, so a session that's actually paid can
//              be re-downloaded (matches the UI's "redownload" button) but an
//              unpaid or fabricated session id is rejected every time.

import { jsPDF } from "jspdf";
import { draftBodice } from "@/lib/bodice-engine";
import { bodicePanelSegments, sleevePanelSegments, princessFrontPanels } from "@/lib/bodice-panels";
import { BODICE_FITS, BUST_SHAPING_STYLES, NECKLINE_STYLES, SLEEVE_STYLES } from "@/lib/measurements";
import { PRICE_CENTAVOS } from "@/lib/pricing";

// ── payment verification ─────────────────────────────────────────────────────
// Confirms the given PayMongo Checkout Session actually has a paid payment
// attached, for the exact amount FitPattrn charges. Fails closed: any
// missing key, network error, unexpected response shape, or mismatch returns
// false rather than throwing — the caller treats that as "not paid".
async function verifyPaymentSession(sessionId) {
  if (!sessionId || typeof sessionId !== "string") return false;
  const secret = process.env.PAYMONGO_SECRET_KEY;
  if (!secret) return false;
  try {
    const res = await fetch(`https://api.paymongo.com/v1/checkout_sessions/${encodeURIComponent(sessionId)}`, {
      headers: { Authorization: "Basic " + Buffer.from(secret + ":").toString("base64") },
    });
    if (!res.ok) return false;
    const json = await res.json();
    const payments = json?.data?.attributes?.payments;
    if (!Array.isArray(payments)) return false;
    return payments.some((p) => p?.attributes?.status === "paid" && p?.attributes?.amount === PRICE_CENTAVOS);
  } catch (e) {
    return false;
  }
}

const BODICE_FIT_LABELS = Object.fromEntries(BODICE_FITS.map((f) => [f.id, f.label]));
const DART_STYLE_LABELS = Object.fromEntries(BUST_SHAPING_STYLES.map((b) => [b.id, b.label]));
const NECKLINE_LABELS = Object.fromEntries(NECKLINE_STYLES.map((n) => [n.id, n.label]));
const SLEEVE_LABELS = Object.fromEntries(SLEEVE_STYLES.map((s) => [s.id, s.label]));

// ── constants ────────────────────────────────────────────────────────────────
const MM = 25.4;
const A4 = { w: 210, h: 297 };
const PMARGIN = 10;
const POVERLAP = 10;

// ── eighths formatting ───────────────────────────────────────────────────────
function f8(inches) {
  const total = Math.round(inches * 8);
  const whole = Math.trunc(total / 8);
  const num = Math.abs(total % 8);
  if (num === 0) return `${whole}`;
  if (whole === 0) return `${num}/8`;
  return `${whole} ${num}/8`;
}

// ── core draft ───────────────────────────────────────────────────────────────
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

const STYLE_LABELS = {
  straight: "Straight", pencil: "Pencil", semi: "Semi A-line",
  medium: "Medium A-line", full: "Full A-line",
  fitted: "Fitted", semifitted: "Semi-fitted", loose: "Loose fit",
};
function styleLabelOf(id) { return STYLE_LABELS[id] || "Straight"; }

// hem treatment per panel — from Bernice notes
function hemTreatment(style, isBack) {
  switch (style) {
    case "pencil": return { hemOut: -0.75 };
    case "semi":   return { hemOut: 3 };
    case "medium": return { hemOut: isBack ? 6 : 3 };
    case "full":   return { hemOut: isBack ? 6 : 6, fss: 3 };
    default:       return { hemOut: 0 };
  }
}

// ── panel geometry ───────────────────────────────────────────────────────────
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
  const ht = hemTreatment(d.style || "straight", isBack);
  const flare = ht.hemOut;
  const hemSideX = X(hipW + flare);
  const hemDrop = flare > 0 ? Math.min(flare * 0.35, 1.5) : 0;
  const myLevel = my;
  const mySide = my + hemDrop * MM;
  line(sx, wy, swx, swy);
  line(swx, swy, ex, hy);
  segs.push({ x1: ex, y1: hy, x2: hemSideX, y2: mySide, style: "net", curve: { cx: ex + (hemSideX-ex)*0.55, cy: hy + (mySide-hy)*0.45 } });
  segs.push({ x1: hemSideX, y1: mySide, x2: sx, y2: myLevel, style: "net", curve: { cx: (hemSideX+sx)/2, cy: myLevel + hemDrop*MM*0.5 } });
  line(sx, myLevel, sx, wy);
  line(sx, hy, ex, hy, "dash");
  const gx = X(hipW * 0.5);
  line(gx, hy - 15, gx, hy + 15, "grain");
  const dart = (c, o, dep) => { const cx = X(c), half = (o / 2) * MM, ty = Y(dep); line(cx - half, wy, cx, ty); line(cx + half, wy, cx, ty); };

  const dirIn = isBack ? 1 : -1;
  const notch = (nx, ny, edge, num, label) => {
    const m = 2.2;
    if (edge === "top") {
      segs.push({ x1: nx - m, y1: ny, x2: nx, y2: ny + m, style: "notch" });
      segs.push({ x1: nx, y1: ny + m, x2: nx + m, y2: ny, style: "notch" });
    } else if (edge === "bottom") {
      segs.push({ x1: nx - m, y1: ny, x2: nx, y2: ny - m, style: "notch" });
      segs.push({ x1: nx, y1: ny - m, x2: nx + m, y2: ny, style: "notch" });
    } else {
      segs.push({ x1: nx, y1: ny - m, x2: nx - m * dirIn, y2: ny, style: "notch" });
      segs.push({ x1: nx - m * dirIn, y1: ny, x2: nx, y2: ny + m, style: "notch" });
    }
    if (num || label) {
      const tx = edge === "top" ? nx : edge === "bottom" ? nx : nx - m * dirIn * 2.6;
      const ty = edge === "top" ? ny + 7 : edge === "bottom" ? ny - 5 : ny + 1.2;
      const txt = (num ? num + " " : "") + (label || "");
      segs.push({ label: txt, lx: tx, ly: ty, anchor: edge === "side" || !edge ? (isBack ? "start" : "end") : "center", style: "label" });
    }
  };

  notch(ex, hy, "side", "", "side");
  notch(hemSideX, mySide, "bottom", "", "side");
  notch(sx, hy, "side", "", "hip");
  notch(sx, myLevel, "bottom", "", "hem");

  if (isBack) {
    dart(sideWaist / 2, d.backDart.opening, d.backDart.depth);
    const dc = X(sideWaist / 2), dh = (d.backDart.opening / 2) * MM;
    notch(dc - dh, wy, "top", "", "dart");
    notch(dc + dh, wy, "top", "", "");
    line(sx, Y(0), sx, Y(7), "zip");
    notch(sx, Y(7), "side", "", "zipper end");
    notch(sx, Y(7.5), "side", "", "lining");
    if (d.pleat) { line(sx, Y(d.pleat.down), X(d.pleat.wide), Y(d.pleat.down), "dash"); line(X(d.pleat.wide), Y(d.pleat.down), X(d.pleat.wide), my, "dash"); }
  } else {
    const d1 = d.halfBust, d2 = (d1 + sideWaist) / 2;
    dart(d1, d.frontDart.opening, d.frontDart.depth);
    dart(d2, d.frontDart.opening, d.frontDart.depth);
    const fh = (d.frontDart.opening / 2) * MM;
    notch(X(d1) - fh, wy, "top", "", "dart"); notch(X(d1) + fh, wy, "top", "", "");
    notch(X(d2) - fh, wy, "top", "", "dart"); notch(X(d2) + fh, wy, "top", "", "");
  }
  line(sx - leftSA * MM, wy - topSA * MM, swx + sideSA * MM, swy - topSA * MM, "cut");
  line(swx + sideSA * MM, swy - topSA * MM, ex + sideSA * MM, hy, "cut");
  line(ex + sideSA * MM, hy, hemSideX + sideSA * MM, mySide + hemSA * MM, "cut");
  line(hemSideX + sideSA * MM, mySide + hemSA * MM, sx - leftSA * MM, myLevel + hemSA * MM, "cut");
  line(sx - leftSA * MM, my + hemSA * MM, sx - leftSA * MM, wy - topSA * MM, "cut");
  const flareMax = Math.max(0, hemTreatment(d.style || "straight", isBack).hemOut);
  const hemDropMax = flareMax > 0 ? Math.min(flareMax * 0.35, 1.5) : 0;
  const bboxW = (leftSA + hipW + flareMax + sideSA) * MM;
  const bboxH = (topSA + d.skirtLength + hemDropMax + hemSA) * MM;
  return { segs, bboxW, bboxH, label: isBack ? "Center Back · cut twice" : "Center Front · cut on fold" };
}

// ── tiling PDF engine ────────────────────────────────────────────────────────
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
        if (s.style === "label") {
          const lx = PMARGIN + (s.lx - offX), ly = PMARGIN + (s.ly - offY);
          if (lx < PMARGIN || lx > A4.w - PMARGIN || ly < PMARGIN || ly > A4.h - PMARGIN) continue;
          doc.setFontSize(7); doc.setTextColor(40); doc.setLineDashPattern([], 0);
          doc.text(s.label, lx, ly, { align: s.anchor === "end" ? "right" : s.anchor === "start" ? "left" : "center" });
          continue;
        }
        const x1 = PMARGIN + (s.x1 - offX), y1 = PMARGIN + (s.y1 - offY);
        const x2 = PMARGIN + (s.x2 - offX), y2 = PMARGIN + (s.y2 - offY);
        if (Math.max(x1, x2) < PMARGIN || Math.min(x1, x2) > A4.w - PMARGIN) continue;
        if (Math.max(y1, y2) < PMARGIN || Math.min(y1, y2) > A4.h - PMARGIN) continue;
        if (s.style === "cut") { doc.setLineWidth(0.3); doc.setDrawColor(224, 133, 34); doc.setLineDashPattern([2, 1], 0); }
        else if (s.style === "dash") { doc.setLineWidth(0.2); doc.setDrawColor(120); doc.setLineDashPattern([1.5, 1], 0); }
        else if (s.style === "zip") { doc.setLineWidth(0.8); doc.setDrawColor(224, 133, 34); doc.setLineDashPattern([], 0); }
        else if (s.style === "grain") { doc.setLineWidth(0.4); doc.setDrawColor(80); doc.setLineDashPattern([], 0); }
        else if (s.style === "notch") { doc.setLineWidth(0.5); doc.setDrawColor(40); doc.setLineDashPattern([], 0); }
        else { doc.setLineWidth(0.4); doc.setDrawColor(31, 111, 168); doc.setLineDashPattern([], 0); }
        if (s.curve) {
          const cx = PMARGIN + (s.curve.cx - offX), cy = PMARGIN + (s.curve.cy - offY);
          doc.lines([[cx - x1, cy - y1, cx - x1, cy - y1, x2 - x1, y2 - y1]], x1, y1, [1, 1], "S", false);
        } else {
          doc.line(x1, y1, x2, y2);
        }
      }
      doc.setLineDashPattern([], 0);
      doc.setFontSize(40); doc.setTextColor(235);
      doc.text(`${page}/${cols * rows}`, A4.w / 2, A4.h / 2, { align: "center" });
      doc.setFontSize(8); doc.setTextColor(120);
      doc.text(`${panel.label} — sheet ${page} of ${cols * rows} (row ${r + 1}, col ${c + 1})`, PMARGIN, A4.h - 4);
      if (watermark) { doc.setFontSize(30); doc.setTextColor(210); doc.text("FITPATTRN · TRIAL", A4.w / 2, A4.h / 2 + 30, { align: "center", angle: 24 }); }
    }
  }
  return cols * rows;
}

function measurementSummary(d, garment) {
  if (garment === "bodice") {
    return `Bust ${f8(d.raw.bust)}"  Waist ${f8(d.raw.waist)}"  Hips ${f8(d.raw.hips)}"  Front waist len ${f8(d.frontWaistLength)}"`;
  }
  return `Waist ${f8(d.waist)}"  Hip ${f8(d.hip)}"  Bust dist ${f8(d.bust)}"  Length ${f8(d.skirtLength)}"`;
}

function drawCover(doc, d, watermark, garment) {
  const title = garment === "bodice"
    ? `${BODICE_FIT_LABELS[d.fit] || "Fitted"} ${NECKLINE_LABELS[d.necklineStyle] || "Crew neck"}, ${SLEEVE_LABELS[d.sleeveType] || "Sleeveless"}, ${DART_STYLE_LABELS[d.dartStyle] || "Waist dart"} Bodice`
    : `${d.styleLabel || "Straight"} Skirt`;
  doc.setFontSize(20); doc.setTextColor(31, 111, 168); doc.text("FitPattrn", PMARGIN, 30);
  doc.setFontSize(11); doc.setTextColor(60); doc.text(`${title} \u2014 made to measure`, PMARGIN, 40);
  doc.setFontSize(9); doc.setTextColor(90);
  doc.text(measurementSummary(d, garment), PMARGIN, 52);
  doc.setLineWidth(0.3); doc.setDrawColor(0); doc.rect(PMARGIN, 65, 50, 50);
  doc.setFontSize(8); doc.setTextColor(60); doc.text("Print at 100% (no scaling). This square must measure 50mm.", PMARGIN, 122);
  doc.text("Tape sheets matching the overlap edges and the page grid.", PMARGIN, 128);
  doc.setTextColor(90);
  doc.text("Drafted for non-stretch (woven) fabric. Not for knits or stretch fabric.", PMARGIN, 134);
  doc.setFontSize(8); doc.setTextColor(60);
  doc.text("Notches (small triangle marks) help you align and join the pieces:", PMARGIN, 148);
  doc.text("\u2022 'side' notches on Front and Back mark the side seams that sew together.", PMARGIN, 154);
  let ny = 160;
  if (garment === "bodice") {
    doc.text("\u2022 'shoulder' and 'underarm' notches match Front to Back at the shoulder and armhole.", PMARGIN, ny); ny += 6;
    if (d.dartStyle === "princess") {
      doc.text("\u2022 'princess' notches match Center Front to Side Front along the curved seam.", PMARGIN, ny); ny += 6;
    } else {
      doc.text("\u2022 'dart' marks fold points. Match labels on Front and Back when sewing.", PMARGIN, ny); ny += 6;
    }
    if (d.sleeveType && d.sleeveType !== "sleeveless") {
      doc.text("\u2022 On the sleeve: single notch = front armhole, double notch = back armhole.", PMARGIN, ny); ny += 6;
    }
  } else {
    doc.text("\u2022 'hip' marks the hip line for alignment. 'zipper end' marks where the back zipper stops.", PMARGIN, ny); ny += 6;
    doc.text("\u2022 'dart' marks fold points at the waist. Match labels on Front and Back when sewing.", PMARGIN, ny); ny += 6;
  }
  if (watermark) { doc.setFontSize(16); doc.setTextColor(200); doc.text("TRIAL COPY \u2014 watermarked", PMARGIN, 140); }
}

function waistbandSegments(d) {
  const wb = d.waistband;
  const segs = [];
  const line = (x1, y1, x2, y2, style) => segs.push({ x1, y1, x2, y2, style: style || "net" });
  const sa = 0.5;
  const L = wb.length, W = wb.width;
  const ox = sa, oy = sa;
  const X = (i) => (ox + i) * MM;
  const Y = (i) => (oy + i) * MM;
  line(X(0), Y(0), X(L), Y(0));
  line(X(L), Y(0), X(L), Y(W));
  line(X(L), Y(W), X(0), Y(W));
  line(X(0), Y(W), X(0), Y(0));
  line(X(0), Y(W / 2), X(L), Y(W / 2), "dash");
  line(X(-sa), Y(-sa), X(L + sa), Y(-sa), "cut");
  line(X(L + sa), Y(-sa), X(L + sa), Y(W + sa), "cut");
  line(X(L + sa), Y(W + sa), X(-sa), Y(W + sa), "cut");
  line(X(-sa), Y(W + sa), X(-sa), Y(-sa), "cut");
  const cbAt = L - 0.75;
  segs.push({ x1: X(cbAt) - 2.2, y1: Y(0), x2: X(cbAt), y2: Y(0) + 2.2, style: "notch" });
  segs.push({ x1: X(cbAt), y1: Y(0) + 2.2, x2: X(cbAt) + 2.2, y2: Y(0), style: "notch" });
  segs.push({ label: "center back", lx: X(cbAt), ly: Y(0) + 7, anchor: "center", style: "label" });
  const halfWaist = (L - 1.75) / 2 + 0.5;
  for (const pos of [halfWaist]) {
    segs.push({ x1: X(pos) - 2.2, y1: Y(0), x2: X(pos), y2: Y(0) + 2.2, style: "notch" });
    segs.push({ x1: X(pos), y1: Y(0) + 2.2, x2: X(pos) + 2.2, y2: Y(0), style: "notch" });
    segs.push({ label: "side", lx: X(pos), ly: Y(0) + 7, anchor: "center", style: "label" });
  }
  segs.push({ label: "fold", lx: X(2), ly: Y(W / 2) - 1.5, anchor: "center", style: "label" });
  const bboxW = (L + sa * 2) * MM;
  const bboxH = (W + sa * 2) * MM;
  return { segs, bboxW, bboxH, label: "Waistband \u00b7 cut twice" };
}

// ── panel dispatch (skirt vs bodice) ─────────────────────────────────────────
function getPanels(d, garment) {
  if (garment === "bodice") {
    const front = d.dartStyle === "princess" ? princessFrontPanels(d) : [bodicePanelSegments(d, "front")];
    const panels = [bodicePanelSegments(d, "back"), ...front];
    if (d.sleeveType && d.sleeveType !== "sleeveless") panels.push(sleevePanelSegments(d));
    return panels;
  }
  return [panelSegments(d, "back"), panelSegments(d, "front")];
}

function buildPatternPDF(d, watermark, garment) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  drawCover(doc, d, watermark, garment);
  for (const panel of getPanels(d, garment)) tilePanel(doc, panel, watermark);
  return doc;
}

// ── single-page preview rendering ────────────────────────────────────────────
function tileCount(panel) {
  const usableW = A4.w - PMARGIN * 2, usableH = A4.h - PMARGIN * 2;
  const stepW = usableW - POVERLAP, stepH = usableH - POVERLAP;
  const cols = Math.ceil(panel.bboxW / stepW), rows = Math.ceil(panel.bboxH / stepH);
  return cols * rows;
}

function drawSingleTile(doc, panel, localIdx, watermark) {
  const usableW = A4.w - PMARGIN * 2, usableH = A4.h - PMARGIN * 2;
  const stepW = usableW - POVERLAP, stepH = usableH - POVERLAP;
  const cols = Math.ceil(panel.bboxW / stepW), rows = Math.ceil(panel.bboxH / stepH);
  const idx0 = localIdx - 1;
  const r = Math.floor(idx0 / cols), c = idx0 % cols;
  const offX = c * stepW, offY = r * stepH;
  doc.setLineWidth(0.2); doc.setDrawColor(180); doc.setLineDashPattern([], 0);
  doc.rect(PMARGIN, PMARGIN, usableW, usableH);
  for (const s of panel.segs) {
    if (s.style === "label") {
      const lx = PMARGIN + (s.lx - offX), ly = PMARGIN + (s.ly - offY);
      if (lx < PMARGIN || lx > A4.w - PMARGIN || ly < PMARGIN || ly > A4.h - PMARGIN) continue;
      doc.setFontSize(7); doc.setTextColor(40); doc.setLineDashPattern([], 0);
      doc.text(s.label, lx, ly, { align: s.anchor === "end" ? "right" : s.anchor === "start" ? "left" : "center" });
      continue;
    }
    const x1 = PMARGIN + (s.x1 - offX), y1 = PMARGIN + (s.y1 - offY);
    const x2 = PMARGIN + (s.x2 - offX), y2 = PMARGIN + (s.y2 - offY);
    if (Math.max(x1, x2) < PMARGIN || Math.min(x1, x2) > A4.w - PMARGIN) continue;
    if (Math.max(y1, y2) < PMARGIN || Math.min(y1, y2) > A4.h - PMARGIN) continue;
    if (s.style === "cut") { doc.setLineWidth(0.3); doc.setDrawColor(224, 133, 34); doc.setLineDashPattern([2, 1], 0); }
    else if (s.style === "dash") { doc.setLineWidth(0.2); doc.setDrawColor(120); doc.setLineDashPattern([1.5, 1], 0); }
    else if (s.style === "zip") { doc.setLineWidth(0.8); doc.setDrawColor(224, 133, 34); doc.setLineDashPattern([], 0); }
    else if (s.style === "grain") { doc.setLineWidth(0.4); doc.setDrawColor(80); doc.setLineDashPattern([], 0); }
    else if (s.style === "notch") { doc.setLineWidth(0.5); doc.setDrawColor(40); doc.setLineDashPattern([], 0); }
    else { doc.setLineWidth(0.4); doc.setDrawColor(31, 111, 168); doc.setLineDashPattern([], 0); }
    if (s.curve) {
      const cx = PMARGIN + (s.curve.cx - offX), cy = PMARGIN + (s.curve.cy - offY);
      doc.lines([[cx - x1, cy - y1, cx - x1, cy - y1, x2 - x1, y2 - y1]], x1, y1, [1, 1], "S", false);
    } else { doc.line(x1, y1, x2, y2); }
  }
  doc.setLineDashPattern([], 0);
  doc.setFontSize(40); doc.setTextColor(235);
  doc.text(`${localIdx}/${cols * rows}`, A4.w / 2, A4.h / 2, { align: "center" });
  doc.setFontSize(8); doc.setTextColor(120);
  doc.text(`${panel.label} — sheet ${localIdx} of ${cols * rows} (row ${r + 1}, col ${c + 1})`, PMARGIN, A4.h - 4);
  if (watermark) { doc.setFontSize(30); doc.setTextColor(210); doc.text("FITPATTRN · TRIAL", A4.w / 2, A4.h / 2 + 30, { align: "center", angle: 24 }); }
}

function renderSinglePage(d, pageIndex, garment) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const dd = { ...d, styleLabel: styleLabelOf(d.style) };
  if (pageIndex === 1) {
    drawCover(doc, dd, true, garment);
    return doc.output("dataurlstring");
  }
  let tileIdx = pageIndex - 1;
  let panel, localIdx;
  for (const p of getPanels(dd, garment)) {
    const count = tileCount(p);
    if (tileIdx <= count) { panel = p; localIdx = tileIdx; break; }
    tileIdx -= count;
  }
  drawSingleTile(doc, panel, localIdx, true);
  return doc.output("dataurlstring");
}

function buildPreviewImages(d, maxPages, garment) {
  const dd = { ...d, style: d.style, styleLabel: styleLabelOf(d.style) };
  const full = buildPatternPDF(dd, true, garment);
  const total = full.getNumberOfPages();
  const n = Math.min(maxPages, total);
  const imgs = [];
  for (let p = 1; p <= n; p++) {
    try { imgs.push(renderSinglePage(dd, p, garment)); } catch (e) {}
  }
  return { imgs, total };
}

// ── input sanitation ─────────────────────────────────────────────────────────
function buildDraft(measurements, style, garment, necklineStyle, sleeveType, fit, dartStyle) {
  const num = (v, fallback) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : fallback;
  };
  if (garment === "bodice") {
    const raw = {
      bust: num(measurements?.bust, 35.5),
      waist: num(measurements?.waist, 28),
      hips: num(measurements?.hips, 37.5),
      frontWaistLength: num(measurements?.frontWaistLength, 16.5),
      backWaistLength: num(measurements?.backWaistLength, 15.75),
      bustDistance: num(measurements?.bustDistance, 7),
      bustPoint: num(measurements?.bustPoint, 10),
      shoulderLength: num(measurements?.shoulderLength, 5),
      frontChest: num(measurements?.frontChest, 13),
      backChest: num(measurements?.backChest, 14),
      neckline: num(measurements?.neckline, 14.5),
      upperArm: num(measurements?.upperArm, 11),
    };
    const fitId = BODICE_FIT_LABELS[fit] ? fit : "fitted";
    const d = draftBodice(raw, fitId);
    d.style = fitId;
    d.necklineStyle = NECKLINE_LABELS[necklineStyle] ? necklineStyle : "crew";
    d.sleeveType = SLEEVE_LABELS[sleeveType] ? sleeveType : "sleeveless";
    d.dartStyle = DART_STYLE_LABELS[dartStyle] ? dartStyle : "waist";
    d.upperArm = raw.upperArm;
    return d;
  }
  const d = draftSkirt({
    waist: num(measurements?.waist, 28),
    hip: num(measurements?.hip, 37.5),
    bustDistance: num(measurements?.bustDistance, 7),
    skirtLength: num(measurements?.skirtLength, 22),
  });
  d.style = STYLE_LABELS[style] ? style : "straight";
  return d;
}

// ── route handler ────────────────────────────────────────────────────────────
export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch (e) {
    return new Response(JSON.stringify({ error: "Invalid request body" }), {
      status: 400, headers: { "Content-Type": "application/json" },
    });
  }

  const { mode, measurements, style, maxPreview, necklineStyle, sleeveType, fit, dartStyle, paymentSessionId } = body || {};
  const garment = body?.garment === "bodice" ? "bodice" : "skirt";
  const d = buildDraft(measurements, style, garment, necklineStyle, sleeveType, fit, dartStyle);

  if (mode === "preview") {
    const { imgs, total } = buildPreviewImages(d, Math.min(Number(maxPreview) || 3, 6), garment);
    return new Response(JSON.stringify({ images: imgs, total }), {
      status: 200, headers: { "Content-Type": "application/json" },
    });
  }

  if (mode === "final" || mode === "trial") {
    // "trial" is the free watermarked download — full pattern, no payment
    // needed. "final" is the paid clean copy and must be verified.
    if (mode === "final") {
      const paid = await verifyPaymentSession(paymentSessionId);
      if (!paid) {
        return new Response(JSON.stringify({ error: "Payment not verified. Please complete checkout before downloading." }), {
          status: 402, headers: { "Content-Type": "application/json" },
        });
      }
    }
    const dd = { ...d, styleLabel: styleLabelOf(d.style) };
    const doc = buildPatternPDF(dd, mode === "trial", garment);
    const arraybuffer = doc.output("arraybuffer");
    return new Response(Buffer.from(arraybuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="fitpattrn-${garment}${mode === "trial" ? "-TRIAL" : ""}.pdf"`,
      },
    });
  }

  return new Response(JSON.stringify({ error: "Unknown mode" }), {
    status: 400, headers: { "Content-Type": "application/json" },
  });
}
