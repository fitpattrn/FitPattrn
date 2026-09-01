// app/api/generate-pattern/route.js
// ── FitPattrn server-side drafting engine ───────────────────────────────────
// The drafting math, panel geometry, and PDF assembly live ONLY here, on the
// server. The browser sends measurements up; this route returns the finished
// PDF (and watermarked preview images). The formulas never ship to the client,
// so they can't be read via view-source / dev tools.
//
// POST body: { mode: "preview" | "final", measurements: {...}, style, maxPreview }
//   preview -> returns { images: [dataURL...], total }  (watermarked)
//   final   -> returns the PDF as application/pdf (clean, no watermark)
//
// IMPORTANT: gate the "final" branch behind a verified payment before launch
// (see the note in POST). Right now it trusts the client; that's fine for local
// testing but must be locked down before real money flows.

import { jsPDF } from "jspdf";
import { draftBodice } from "../../../lib/bodice-engine.js";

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

// ── bodice panel geometry (standard flat-pattern block, not from source notes) ─
// Built from the chart values in lib/bodice-engine.js using a generic bodice
// sloper construction: CF/CB neck point at the origin, neckline curve to the
// shoulder-neck point, shoulder seam, armhole curve down to the underarm
// (bust-level) point, a shaped side seam to the waist, and the waist line back
// to center. Seam allowances are added as an outward offset per edge (exact
// for straight edges, an approximation for the two curves) — reasonable for
// the small allowances used here (1/4"–3/4"), not a geometric guarantee.
function bodicePanelSegments(d, kind) {
  const isBack = kind === "back";
  const sa = d.SA;
  const NW = isBack ? d.BNW : d.FNW;
  const NH = isBack ? d.BNH : d.FNH;
  const shoulderLevel = isBack ? d.BSL : d.FSL;
  const chestW = isBack ? d.backChest : d.frontChest;
  const bustW = isBack ? d.B.back : d.B.front;
  const waistW = isBack ? d.W.back : d.W.front;
  const waistLen = isBack ? d.backWaistLength : d.frontWaistLength;
  const armDepth = Math.max(waistLen - d.USL, 3);
  const SL = d.shoulderLength;

  // shoulder point: on a line from the neck-shoulder point, length SL, ending
  // at the shoulder-level height
  const dy = Math.max(shoulderLevel - NH, 0.5);
  const dx = Math.sqrt(Math.max(SL * SL - dy * dy, 0.5));
  const spX = NW + dx, spY = shoulderLevel;

  const leftSA = isBack ? sa.cb : 0; // front is cut on fold — no SA at CF
  const X = (i) => (leftSA + i) * MM;
  const Y = (i) => i * MM;

  const N1 = [X(0), Y(0)];               // CF/CB neck point
  const N2 = [X(NW), Y(NH)];             // neckline / shoulder point
  const SP = [X(spX), Y(spY)];           // shoulder tip
  const UA = [X(bustW), Y(armDepth)];    // underarm point
  const WPt = [X(waistW), Y(waistLen)];  // waist point (side)
  const WC = [X(0), Y(waistLen)];        // waist point (center)

  // armhole control point: bulge outward from the SP–UA midpoint, rather than
  // an absolute height, so it always lands between the two endpoints. Chest
  // width (chestW) isn't a point on the armhole curve — it's a separate
  // cross-check measurement — so it's used only to nudge the bulge amount.
  const armCtrl = [
    X(spX + (bustW - spX) * 0.55 + Math.max(chestW - (spX + bustW) / 2, 0) * 0.3),
    Y((spY + armDepth) / 2 - (armDepth - spY) * 0.12),
  ];

  const segs = [];
  const line = (p1, p2, style) => segs.push({ x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], style: style || "net" });
  const curve = (p1, p2, ctrl, style) => segs.push({ x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], style: style || "net", curve: { cx: ctrl[0], cy: ctrl[1] } });

  // ── seamlines ──
  line(N1, WC, isBack ? "cb" : "fold");
  curve(N1, N2, [X(NW), Y(0)]);                       // neckline
  line(N2, SP);                                        // shoulder
  curve(SP, UA, armCtrl);                               // armhole
  curve(UA, WPt, [X((bustW + waistW) / 2 - 0.3), Y((armDepth + waistLen) / 2)]); // side seam
  line(WPt, WC, "dash");                                // waist line (reference — cut line carries the real edge)

  // ── grainline ──
  const gx = X(waistW * 0.45);
  segs.push({ x1: gx, y1: Y(armDepth * 0.6), x2: gx, y2: Y(waistLen * 0.9), style: "grain" });

  // ── darts ──
  const dart = (cx, o, dep, tipY) => {
    const half = (o / 2) * MM;
    const tip = [X(cx), Y(tipY)];
    line([X(cx) - half, Y(waistLen)], tip);
    line([X(cx) + half, Y(waistLen)], tip);
    return half;
  };
  if (isBack) {
    const cx = waistW * 0.55;
    const half = dart(cx, d.backDart.opening, d.backDart.depth, Math.max(waistLen - d.backDart.depth, 1));
    notch(segs, X(cx) - half, Y(waistLen), "top", "", "dart");
    notch(segs, X(cx) + half, Y(waistLen), "top", "", "");
  } else {
    const bpX = d.bustDistance / 2, bpY = Math.max(d.bustPoint - 1, armDepth * 0.6);
    const half1 = dart(bpX, d.frontDart.opening, d.frontDart.depth, bpY);
    notch(segs, X(bpX) - half1, Y(waistLen), "top", "", "dart");
    notch(segs, X(bpX) + half1, Y(waistLen), "top", "", "");
    const cx2 = (bpX + waistW) / 2;
    const half2 = dart(cx2, d.frontDart.opening, d.frontDart.depth, bpY);
    notch(segs, X(cx2) - half2, Y(waistLen), "top", "", "dart");
    notch(segs, X(cx2) + half2, Y(waistLen), "top", "", "");
  }

  // ── match notches ──
  notch(segs, ...SP, "top", "", "shoulder");
  notch(segs, ...UA, "side", "", "underarm");
  notch(segs, ...WPt, "bottom", "", "waist");

  // ── cut lines (seam allowance, outward offset per edge) ──
  const norm = (ax, ay, bx, by) => {
    const dx2 = bx - ax, dy2 = by - ay;
    const len = Math.hypot(dx2, dy2) || 1;
    return [dy2 / len, -dx2 / len]; // outward normal for a clockwise loop
  };
  const push = (p, n, amt) => [p[0] + n[0] * amt * MM, p[1] + n[1] * amt * MM];
  const nNeck = norm(...N1, ...N2), nShoulder = norm(...N2, ...SP);
  const nArm = norm(...SP, ...UA), nSide = norm(...UA, ...WPt), nWaist = norm(...WPt, ...WC);

  const cN1 = push(N1, nNeck, sa.neckline);
  const cN2 = push(N2, [(nNeck[0] + nShoulder[0]) / 2, (nNeck[1] + nShoulder[1]) / 2], (sa.neckline + sa.shoulder) / 2);
  const cSP = push(SP, [(nShoulder[0] + nArm[0]) / 2, (nShoulder[1] + nArm[1]) / 2], (sa.shoulder + sa.armhole) / 2);
  const cUA = push(UA, [(nArm[0] + nSide[0]) / 2, (nArm[1] + nSide[1]) / 2], (sa.armhole + sa.side) / 2);
  const cWPt = push(WPt, [(nSide[0] + nWaist[0]) / 2, (nSide[1] + nWaist[1]) / 2], (sa.side + sa.hem) / 2);
  const cWC = push(WC, nWaist, sa.hem);
  const cN1b = [X(0) - (isBack ? sa.cb * MM : 0), Y(0)];
  const cWCb = [X(0) - (isBack ? sa.cb * MM : 0), Y(waistLen) + sa.hem * MM];

  curve(cN1, cN2, push([X(NW), Y(0)], nNeck, sa.neckline), "cut");
  line(cN2, cSP, "cut");
  curve(cSP, cUA, push(armCtrl, nArm, sa.armhole), "cut");
  curve(cUA, cWPt, push([X((bustW + waistW) / 2 - 0.3), Y((armDepth + waistLen) / 2)], nSide, sa.side), "cut");
  line(cWPt, cWCb, "cut");
  line(cWCb, cN1b, "cut");
  line(cN1b, cN1, "cut");

  const bboxW = (leftSA + Math.max(bustW, waistW, spX) + sa.side + 1) * MM;
  const bboxH = (waistLen + sa.hem + 1) * MM;
  return {
    segs, bboxW, bboxH,
    label: isBack ? "Back Bodice · cut twice" : "Front Bodice · cut on fold",
  };
}

function notch(segs, nx, ny, edge, num, label) {
  const m = 2.2;
  const dirIn = 1;
  if (edge === "top") {
    segs.push({ x1: nx - m, y1: ny, x2: nx, y2: ny - m, style: "notch" });
    segs.push({ x1: nx, y1: ny - m, x2: nx + m, y2: ny, style: "notch" });
  } else if (edge === "bottom") {
    segs.push({ x1: nx - m, y1: ny, x2: nx, y2: ny + m, style: "notch" });
    segs.push({ x1: nx, y1: ny + m, x2: nx + m, y2: ny, style: "notch" });
  } else {
    segs.push({ x1: nx, y1: ny - m, x2: nx - m * dirIn, y2: ny, style: "notch" });
    segs.push({ x1: nx - m * dirIn, y1: ny, x2: nx, y2: ny + m, style: "notch" });
  }
  if (num || label) {
    const tx = edge === "side" ? nx + m * 2.6 : nx;
    const ty = edge === "top" ? ny - 7 : edge === "bottom" ? ny + 7 : ny + 1.2;
    const txt = (num ? num + " " : "") + (label || "");
    segs.push({ label: txt, lx: tx, ly: ty, anchor: edge === "side" ? "start" : "center", style: "label" });
  }
}

// ── skirt panel geometry ────────────────────────────────────────────────────
function panelSegments(d, kind) {
  if (d.garmentType === "bodice") return bodicePanelSegments(d, kind);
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

function drawCover(doc, d, watermark) {
  const isBodice = d.garmentType === "bodice";
  doc.setFontSize(20); doc.setTextColor(31, 111, 168); doc.text("FitPattrn", PMARGIN, 30);
  doc.setFontSize(11); doc.setTextColor(60);
  doc.text(isBodice ? "Basic Bodice — made to measure" : `${d.styleLabel || "Straight"} Skirt — made to measure`, PMARGIN, 40);
  doc.setFontSize(9); doc.setTextColor(90);
  if (isBodice) {
    doc.text(`Bust ${f8(d.raw.bust)}"  Waist ${f8(d.raw.waist)}"  FWL ${f8(d.frontWaistLength)}"  BWL ${f8(d.backWaistLength)}"`, PMARGIN, 52);
  } else {
    doc.text(`Waist ${f8(d.waist)}"  Hip ${f8(d.hip)}"  Bust dist ${f8(d.bust)}"  Length ${f8(d.skirtLength)}"`, PMARGIN, 52);
  }
  doc.setLineWidth(0.3); doc.setDrawColor(0); doc.rect(PMARGIN, 65, 50, 50);
  doc.setFontSize(8); doc.setTextColor(60); doc.text("Print at 100% (no scaling). This square must measure 50mm.", PMARGIN, 122);
  doc.text("Tape sheets matching the overlap edges and the page grid.", PMARGIN, 128);
  doc.setTextColor(90);
  doc.text("Drafted for non-stretch (woven) fabric. Not for knits or stretch fabric.", PMARGIN, 134);
  doc.setFontSize(8); doc.setTextColor(60);
  doc.text("Notches (small triangle marks) help you align and join the pieces:", PMARGIN, 148);
  doc.text("\u2022 'side' notches on Front and Back mark the side seams that sew together.", PMARGIN, 154);
  doc.text(isBodice
    ? "\u2022 'shoulder' and 'underarm' notches on Front and Back mark the shoulder and armhole match points."
    : "\u2022 'hip' marks the hip line for alignment. 'zipper end' marks where the back zipper stops.", PMARGIN, 160);
  doc.text("\u2022 'dart' marks fold points at the waist. Match labels on Front and Back when sewing.", PMARGIN, 166);
  if (watermark) { doc.setFontSize(16); doc.setTextColor(200); doc.text("TRIAL COPY — watermarked", PMARGIN, 140); }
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

function buildPatternPDF(d, watermark) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  drawCover(doc, d, watermark);
  tilePanel(doc, panelSegments(d, "back"), watermark);
  tilePanel(doc, panelSegments(d, "front"), watermark);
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

function renderSinglePage(d, pageIndex) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const dd = { ...d, styleLabel: styleLabelOf(d.style) };
  if (pageIndex === 1) {
    drawCover(doc, dd, true);
    return doc.output("dataurlstring");
  }
  const back = panelSegments(dd, "back");
  const front = panelSegments(dd, "front");
  const backCount = tileCount(back);
  const tileIdx = pageIndex - 1;
  let panel, localIdx;
  if (tileIdx <= backCount) { panel = back; localIdx = tileIdx; }
  else { panel = front; localIdx = tileIdx - backCount; }
  drawSingleTile(doc, panel, localIdx, true);
  return doc.output("dataurlstring");
}

function buildPreviewImages(d, maxPages) {
  const dd = { ...d, style: d.style, styleLabel: styleLabelOf(d.style) };
  const full = buildPatternPDF({ ...dd, styleLabel: styleLabelOf(dd.style) }, true);
  const total = full.getNumberOfPages();
  const n = Math.min(maxPages, total);
  const imgs = [];
  for (let p = 1; p <= n; p++) {
    try { imgs.push(renderSinglePage(dd, p)); } catch (e) {}
  }
  return { imgs, total };
}

// ── input sanitation ─────────────────────────────────────────────────────────
function num(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function buildDraft(measurements, style, garmentType) {
  if (garmentType === "bodice") {
    const d = draftBodice({
      bust: num(measurements?.bust, 35.5),
      waist: num(measurements?.waist, 28),
      hips: num(measurements?.hips, 37.5),
      frontWaistLength: num(measurements?.frontWaistLength, 15),
      backWaistLength: num(measurements?.backWaistLength, 15.5),
      bustDistance: num(measurements?.bustDistance, 7),
      bustPoint: num(measurements?.bustPoint, 10),
      shoulderLength: num(measurements?.shoulderLength, 5),
      frontChest: num(measurements?.frontChest, 6.5),
      backChest: num(measurements?.backChest, 7),
      neckline: num(measurements?.neckline, 14.5),
    });
    d.garmentType = "bodice";
    return d;
  }
  const d = draftSkirt({
    waist: num(measurements?.waist, 28),
    hip: num(measurements?.hip, 37.5),
    bustDistance: num(measurements?.bustDistance, 7),
    skirtLength: num(measurements?.skirtLength, 22),
  });
  d.style = STYLE_LABELS[style] ? style : "straight";
  d.garmentType = "skirt";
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

  const { mode, measurements, style, maxPreview, garmentType } = body || {};
  const d = buildDraft(measurements, style, garmentType);

  if (mode === "preview") {
    const { imgs, total } = buildPreviewImages(d, Math.min(Number(maxPreview) || 3, 6));
    return new Response(JSON.stringify({ images: imgs, total }), {
      status: 200, headers: { "Content-Type": "application/json" },
    });
  }

  if (mode === "final") {
    // ⚠️ BEFORE LAUNCH: verify the PayMongo payment here before generating the
    // clean PDF (e.g. check a paid session token / webhook record). As written,
    // this trusts the caller — fine for local testing, NOT for production.
    const dd = { ...d, styleLabel: styleLabelOf(d.style) };
    const doc = buildPatternPDF(dd, false);
    const arraybuffer = doc.output("arraybuffer");
    const filename = d.garmentType === "bodice" ? "fitpattrn-bodice.pdf" : "fitpattrn-skirt.pdf";
    return new Response(Buffer.from(arraybuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  }

  return new Response(JSON.stringify({ error: "Unknown mode" }), {
    status: 400, headers: { "Content-Type": "application/json" },
  });
}
