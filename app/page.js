"use client";

import React, { useState, useMemo, useEffect } from "react";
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



// ── Skirt style variations (from Bernice notes) ──────────────────────────────
const STYLES = [
  { id: "straight", label: "Straight" },
  { id: "pencil", label: "Pencil" },
  { id: "semi", label: "Semi A-line" },
  { id: "medium", label: "Medium A-line" },
  { id: "full", label: "Full A-line" },
];

// Returns hem treatment per panel: { hemOut } in inches added at the side-seam hem.
// Negative = taper IN (pencil). Positive = flare OUT (A-lines).
function hemTreatment(style, isBack) {
  switch (style) {
    case "pencil": return { hemOut: -0.75 };                 // square in 6/8"
    case "semi":   return { hemOut: 3 };                      // 1-dart, spread 3"
    case "medium": return { hemOut: isBack ? 6 : 3 };         // back 6", front 3"
    case "full":   return { hemOut: isBack ? 6 : 6, fss: 3 }; // medium + 3" FSS
    default:       return { hemOut: 0 };                      // straight
  }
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
  const ht = hemTreatment(d.style || "straight", isBack);
  const flare = ht.hemOut;
  const hemSideX = X(hipW + flare);
  // Level the hem: when flared, the side hem drops so the hem hangs level.
  const hemDrop = flare > 0 ? Math.min(flare * 0.35, 1.5) : 0; // inches, capped
  const myLevel = my;                    // CF/CB hem stays at length
  const mySide = my + hemDrop * MM;      // side hem dropped for flare
  line(sx, wy, swx, swy);
  line(swx, swy, ex, hy);
  // blended side seam: hip -> hem with a gentle outward curve (approx with midpoint)
  segs.push({ x1: ex, y1: hy, x2: hemSideX, y2: mySide, style: "net", curve: { cx: ex + (hemSideX-ex)*0.55, cy: hy + (mySide-hy)*0.45 } });
  // blended hem curve from side (dropped) up to straight edge (level)
  segs.push({ x1: hemSideX, y1: mySide, x2: sx, y2: myLevel, style: "net", curve: { cx: (hemSideX+sx)/2, cy: myLevel + hemDrop*MM*0.5 } });
  line(sx, myLevel, sx, wy);
  line(sx, hy, ex, hy, "dash");
  const gx = X(hipW * 0.5);
  line(gx, hy - 15, gx, hy + 15, "grain");
  const dart = (c, o, dep) => { const cx = X(c), half = (o / 2) * MM, ty = Y(dep); line(cx - half, wy, cx, ty); line(cx + half, wy, cx, ty); };

  // Connecting notches with a number + label. Matching numbers on front/back
  // panels mark seams that sew together.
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
    // label text placed just inside the panel from the notch
    if (num || label) {
      const tx = edge === "top" ? nx : edge === "bottom" ? nx : nx - m * dirIn * 2.6;
      const ty = edge === "top" ? ny + 7 : edge === "bottom" ? ny - 5 : ny + 1.2;
      const txt = (num ? num + " " : "") + (label || "");
      segs.push({ label: txt, lx: tx, ly: ty, anchor: edge === "side" || !edge ? (isBack ? "start" : "end") : "center", style: "label" });
    }
  };

  // ① SIDE SEAM AT HIP — front side ↔ back side
  notch(ex, hy, "side", "", "side");
  // ② SIDE SEAM AT HEM — front side ↔ back side
  notch(hemSideX, mySide, "bottom", "", "side");
  // ④ HIP on straight edge — alignment (front CF ↔ back CB)
  notch(sx, hy, "side", "", "hip");
  // ORIGINAL HEM on straight edge (no pairing number, just a guide)
  notch(sx, myLevel, "bottom", "", "hem");

  if (isBack) {
    dart(sideWaist / 2, d.backDart.opening, d.backDart.depth);
    const dc = X(sideWaist / 2), dh = (d.backDart.opening / 2) * MM;
    notch(dc - dh, wy, "top", "", "dart");
    notch(dc + dh, wy, "top", "", "");
    line(sx, Y(0), sx, Y(7), "zip");
    // ③ ZIPPER STOP (7" below center back) + lining notch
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
  doc.setFontSize(20); doc.setTextColor(31, 111, 168); doc.text("FitPattrn", PMARGIN, 30);
  doc.setFontSize(11); doc.setTextColor(60); doc.text(`${d.styleLabel || "Straight"} Skirt — made to measure`, PMARGIN, 40);
  doc.setFontSize(9); doc.setTextColor(90);
  doc.text(`Waist ${f8(d.waist)}"  Hip ${f8(d.hip)}"  Bust dist ${f8(d.bust)}"  Length ${f8(d.skirtLength)}"`, PMARGIN, 52);
  doc.setLineWidth(0.3); doc.setDrawColor(0); doc.rect(PMARGIN, 65, 50, 50);
  doc.setFontSize(8); doc.setTextColor(60); doc.text("Print at 100% (no scaling). This square must measure 50mm.", PMARGIN, 122);
  doc.text("Tape sheets matching the overlap edges and the page grid.", PMARGIN, 128);
  doc.setTextColor(90);
  doc.text("Drafted for non-stretch (woven) fabric. Not for knits or stretch fabric.", PMARGIN, 134);
  doc.setFontSize(8); doc.setTextColor(60);
  doc.text("Notches (small triangle marks) help you align and join the pieces:", PMARGIN, 148);
  doc.text("\u2022 'side' notches on Front and Back mark the side seams that sew together.", PMARGIN, 154);
  doc.text("\u2022 'hip' marks the hip line for alignment. 'zipper end' marks where the back zipper stops.", PMARGIN, 160);
  doc.text("\u2022 'dart' marks fold points at the waist. Match labels on Front and Back when sewing.", PMARGIN, 166);
  if (watermark) { doc.setFontSize(16); doc.setTextColor(200); doc.text("TRIAL COPY — watermarked", PMARGIN, 140); }
}

// Waistband: a long strip, cut 2, with a lengthwise fold line and notches.
function waistbandSegments(d) {
  const wb = d.waistband;            // { length, width } in inches
  const segs = [];
  const line = (x1, y1, x2, y2, style) => segs.push({ x1, y1, x2, y2, style: style || "net" });
  const sa = 0.5;                    // 4/8" seam allowance around the band
  const L = wb.length, W = wb.width;
  const ox = sa, oy = sa;            // net rectangle offset by SA
  const X = (i) => (ox + i) * MM;
  const Y = (i) => (oy + i) * MM;
  // net rectangle
  line(X(0), Y(0), X(L), Y(0));
  line(X(L), Y(0), X(L), Y(W));
  line(X(L), Y(W), X(0), Y(W));
  line(X(0), Y(W), X(0), Y(0));
  // lengthwise fold line down the middle
  line(X(0), Y(W / 2), X(L), Y(W / 2), "dash");
  // SA cut line
  line(X(-sa) , Y(-sa), X(L + sa), Y(-sa), "cut");
  line(X(L + sa), Y(-sa), X(L + sa), Y(W + sa), "cut");
  line(X(L + sa), Y(W + sa), X(-sa), Y(W + sa), "cut");
  line(X(-sa), Y(W + sa), X(-sa), Y(-sa), "cut");
  // notches: center back (at 6/8 from right end per overlap), side seams at quarter points
  const cbAt = L - 0.75;             // CB end (overlap side)
  segs.push({ x1: X(cbAt) - 2.2, y1: Y(0), x2: X(cbAt), y2: Y(0) + 2.2, style: "notch" });
  segs.push({ x1: X(cbAt), y1: Y(0) + 2.2, x2: X(cbAt) + 2.2, y2: Y(0), style: "notch" });
  segs.push({ label: "center back", lx: X(cbAt), ly: Y(0) + 7, anchor: "center", style: "label" });
  // side seam marks roughly half-waist along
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

function styleLabelOf(id){const m={straight:"Straight",pencil:"Pencil",semi:"Semi A-line",medium:"Medium A-line",full:"Full A-line"};return m[id]||"Straight";}

// Build a preview: first N pages of the (watermarked) pattern as PNG data URLs.
// Build a preview by generating a SEPARATE one-page PDF for each preview page.
// jsPDF's pageNumber export is unreliable (returns page 1 each time), so we
// rebuild a single-page doc per page and turn each into its own data URL.
function buildPreviewImages(d, maxPages) {
  const full = buildPatternPDF({ ...d, styleLabel: styleLabelOf(d.style) }, true);
  const total = full.getNumberOfPages();
  const n = Math.min(maxPages, total);
  const imgs = [];
  for (let p = 1; p <= n; p++) {
    try {
      imgs.push(renderSinglePage(d, p));
    } catch (e) {}
  }
  return { imgs, total };
}

// Render exactly one page of the pattern to a data URL.
function renderSinglePage(d, pageIndex) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const dd = { ...d, styleLabel: styleLabelOf(d.style) };
  if (pageIndex === 1) {
    drawCover(doc, dd, true);
    return doc.output("dataurlstring");
  }
  // pages 2+ are tiles. Build the full doc, find which panel+tile this index is,
  // and redraw just that tile onto a fresh page.
  const back = panelSegments(dd, "back");
  const front = panelSegments(dd, "front");
  const backCount = tileCount(back);
  const tileIdx = pageIndex - 1; // 1-based tile number across back then front
  let panel, localIdx;
  if (tileIdx <= backCount) { panel = back; localIdx = tileIdx; }
  else { panel = front; localIdx = tileIdx - backCount; }
  drawSingleTile(doc, panel, localIdx, true);
  return doc.output("dataurlstring");
}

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

function downloadPattern(d, watermark) {
  d = { ...d, styleLabel: styleLabelOf(d.style) };
  const doc = buildPatternPDF(d, watermark);
  doc.save(watermark ? "fitpattrn-skirt-TRIAL.pdf" : "fitpattrn-skirt.pdf");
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

export default function FitPattrn() {
  const [m, setM] = useState(Object.fromEntries(FIELDS.map((f) => [f.id, f.def])));
  const [showSA, setShowSA] = useState(true);
  const [openHow, setOpenHow] = useState(null);
  const [style, setStyle] = useState("straight");
  const [preview, setPreview] = useState(null);
  const [previewing, setPreviewing] = useState(false);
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

  d.style = style;

  const showPreview = () => {
    setPreviewing(true);
    setTimeout(() => {
      try {
        const { imgs, total } = buildPreviewImages(d, 3);
        setPreview({ imgs, total });
      } catch (e) { setPreview({ imgs: [], total: 0 }); }
      setPreviewing(false);
    }, 50);
  };

  const handleGenerate = async (tier) => {
    if (tier === "paid") {
      setPaying(true);
      try {
        // Remember the chosen measurements/style so we can build the PDF on return.
        if (typeof window !== "undefined") {
          window.sessionStorage.setItem("fitpattrn_order", JSON.stringify({ m, style }));
        }
        const res = await fetch("/api/create-payment", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ productName: `FitPattrn — ${styleLabelOf(style)} skirt pattern` }),
        });
        const data = await res.json();
        if (data.checkoutUrl) {
          window.location.href = data.checkoutUrl; // go to PayMongo's secure page
          return;
        }
        setPaying(false);
        alert(data.error || "Could not start payment. Please try again.");
      } catch (e) {
        setPaying(false);
        alert("Could not reach the payment service. Please try again.");
      }
    } else {
      setGenerated("trial");
      downloadPattern(d, true);
    }
  };

  // When the customer returns from PayMongo with ?paid=1, build & download the clean PDF.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("paid") === "1") {
      try {
        const saved = JSON.parse(window.sessionStorage.getItem("fitpattrn_order") || "null");
        const dd = saved ? draftSkirt({
          waist: Number(saved.m.waist) || 0,
          hip: Number(saved.m.hip) || 0,
          bustDistance: Number(saved.m.bustDistance) || 0,
          skirtLength: Number(saved.m.skirtLength) || 0,
        }) : d;
        if (saved) dd.style = saved.style;
        setGenerated("paid");
        downloadPattern(dd, false);
      } catch (e) {
        setGenerated("paid");
        downloadPattern(d, false);
      }
      // clean the URL so a refresh doesn't re-download
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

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
            Use a soft measuring tape and wear fitted clothing or underwear. Keep the tape snug, not tight — and have someone help if you can, it’s more accurate.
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
                  {openHow === f.id ? "✕ Close" : "How to measure"}
                </button>
                {openHow === f.id && <p style={S.howText}>{f.how}</p>}
              </div>
            ))}
          </div>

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

          <p style={S.saNote}>
            Seam allowances: waist {f8(d.SA.waist)}", side {f8(d.SA.side)}", center back {f8(d.SA.cb)}", hem {f8(d.SA.hem)}". Center Back has the zipper and kick pleat; Center Front is cut on the fold.
          </p>
        </section>

        <section style={S.previewCol}>
          <div style={S.flatHeadRow}>
            <span style={S.flatMiniTitle}>How it will look</span>
            <span style={S.flatStyleTag}>{styleLabelOf(style)}</span>
          </div>
          <div style={S.flatStageMini}>
            <SkirtFlat style={style} d={d} view="front" />
            <SkirtFlat style={style} d={d} view="back" />
          </div>
          <p style={S.fabricNoteMini}>
            Drafted for non-stretch (woven) fabric. Not for knits or stretch fabric.
          </p>

          <div style={{ ...S.previewHead, marginTop: 18 }}>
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
                <button style={S.ghostBtn} onClick={() => handleGenerate("trial")}>
                  Try one free (watermarked)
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

  const htD = hemTreatment(d.style || "straight", isBack);
  const flareD = htD.hemOut;
  const hemSideX = x(hipW + flareD);
  const hemDropPx = flareD > 0 ? Math.min(flareD * 0.35, 1.5) * scale : 0;
  const sideHemY = hemY + hemDropPx;
  parts.push(
    <path key="net" d={`M ${straightX} ${waistY}
      Q ${(straightX + swX) / 2} ${waistY} ${swX} ${swY}
      Q ${sideX} ${(swY + hipY) / 2} ${sideX} ${hipY}
      Q ${sideX + (hemSideX - sideX) * 0.55} ${hipY + (sideHemY - hipY) * 0.45} ${hemSideX} ${sideHemY}
      Q ${(hemSideX + straightX) / 2} ${hemY + hemDropPx * 0.5} ${straightX} ${hemY}
      L ${straightX} ${waistY} Z`}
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

  const notch = (nx, ny, key, label) => (
    <g key={key}>
      <rect x={nx - 1.4} y={ny - 5} width="2.8" height="6" fill={CHAR} />
      {label && <text x={nx + (isBack ? 5 : -5)} y={ny - 1} fontSize="7" fontWeight="600" fill={CHAR} textAnchor={isBack ? "start" : "end"}>{label}</text>}
    </g>
  );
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
    parts.push(notch(straightX, y(7), "zn1", "zipper end"));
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

  parts.push(notch(sideX, hipY, "hipnS", "side"));
  parts.push(notch(straightX, hipY, "hipnC", "hip"));
  parts.push(notch(hemSideX, sideHemY, "hemnS", "side"));

  parts.push(
    <text key="lblTopS" x={straightX} y={PAD - 10} fontSize="9.5" fill={INK} textAnchor="middle" fontWeight="700">
      {isBack ? "Center Back (zipper)" : "Center Front (fold)"}
    </text>
  );
  parts.push(
    <text key="lblTopE" x={sideX} y={PAD - 10} fontSize="9.5" fill={CHAR} textAnchor="middle">side</text>
  );
  parts.push(
    <text key="lblBottom" x={x(hipW * 0.5)} y={hemY + 20} fontSize="12" fontWeight="800" fill={col} textAnchor="middle">
      {isBack ? "Center Back · cut twice" : "Center Front · cut on fold"}
    </text>
  );

  return parts;
}

// Technical flat sketch of the finished skirt, reshaped per style.
function SkirtFlat({ style, d, view }) {
  const isBack = view === "back";
  // Widths scale with the actual waist/hip. Reference: 28" waist -> 60px, 37.5" hip -> 78px.
  const pxPerInW = 60 / 28;
  const waistW = Math.max((d.waist || 28) * pxPerInW, 24);
  const hipW = Math.max((d.hip || 37.5) * (78 / 37.5), 30);
  // hem = hip width adjusted by style flare/taper (in inches, then to px)
  const hemFlareIn = { straight: 0, pencil: -3, semi: 6, medium: 9, full: 13 };
  const hemW = Math.max(hipW + (hemFlareIn[style] || 0) * (78 / 37.5), 20);
  const cx = 110;
  const topY = 30;
  const hipY = 70;
  // Scale the hem position by actual skirt length. Reference: 22" -> hemY 235.
  // Waist-to-hip stays fixed (hip is ~8.5" down); only hip-to-hem scales.
  const lenIn = Math.max(d.skirtLength || 22, 4);
  const hipToHemIn = Math.max(lenIn - 8.5, 1);      // inches below hip
  const pxPerIn = (235 - hipY) / (22 - 8.5);        // calibrate so 22" matches old layout
  const hemY = hipY + hipToHemIn * pxPerIn;
  const hemDrop = hemW > hipW ? Math.min((hemW - hipW) * 0.12, 16) : 0;
  // Zipper length: real 7" zipper, scaled the same way as the skirt length (vertical px/in).
  const zipLenPx = 7 * pxPerIn;

  const wL = cx - waistW / 2, wR = cx + waistW / 2;
  const hL = cx - hipW / 2, hR = cx + hipW / 2;
  const mL = cx - hemW / 2, mR = cx + hemW / 2;

  // body outline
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
        {/* waistband */}
        <rect x={wL} y={topY - 12} width={waistW} height={12} rx={2}
          fill="none" stroke={BLUE} strokeWidth="1.5" />
        {/* body */}
        <path d={outline} fill="rgba(31,111,168,0.05)" stroke={BLUE} strokeWidth="1.6" />
        {/* darts (front = 2 per side hint, back = 1) */}
        {isBack ? (
          <>
            <line x1={cx - waistW * 0.23} y1={topY} x2={cx - waistW * 0.23} y2={topY + 34} stroke={CHAR} strokeWidth="0.8" />
            <line x1={cx + waistW * 0.23} y1={topY} x2={cx + waistW * 0.23} y2={topY + 34} stroke={CHAR} strokeWidth="0.8" />
            {/* CB zipper — drawn at true 7" length, scaled to the sketch */}
            <line x1={cx} y1={topY} x2={cx} y2={topY + zipLenPx} stroke={ORANGE} strokeWidth="2" />
            <line x1={cx - 2.5} y1={topY + zipLenPx} x2={cx + 2.5} y2={topY + zipLenPx} stroke={ORANGE} strokeWidth="1.5" />
            <text x={cx + 5} y={topY + zipLenPx / 2} fontSize="7" fill={ORANGE}>zipper 7"</text>
            {/* kick pleat hint when long */}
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
            {/* CF fold line */}
            <line x1={cx} y1={topY} x2={cx} y2={hemY + hemDrop} stroke={CHAR} strokeWidth="0.5" strokeDasharray="2 3" opacity="0.5" />
          </>
        )}
        {/* hem stitch line */}
        <path d={`M ${mL + 4} ${hemY + hemDrop - 4} Q ${cx} ${hemY + hemDrop + 5} ${mR - 4} ${hemY + hemDrop - 4}`}
          fill="none" stroke={CHAR} strokeWidth="0.5" strokeDasharray="2 2" opacity="0.6" />
      </svg>
      <span style={S.flatLabel}>{isBack ? "Back" : "Front"}</span>
    </div>
  );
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
  styleRow: { display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 4 },
  styleBtn: { border: "1px solid #D9D5CE", background: "transparent", color: CHAR, borderRadius: 999, padding: "8px 14px", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: font },
  styleOn: { background: BLUE, color: "#fff", borderColor: BLUE },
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
  flatStage: { display: "flex", gap: 14, justifyContent: "center", background: "#FBFAF8", border: "1px solid #E8E4DD", borderRadius: 10, padding: "14px 10px" },
  flatStageMini: { display: "flex", gap: 10, justifyContent: "center", background: "#FBFAF8", border: "1px solid #E8E4DD", borderRadius: 8, padding: "8px 10px" },
  flatHeadRow: { display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 },
  flatMiniTitle: { fontSize: 12, fontWeight: 700, color: INK },
  fabricNoteMini: { fontSize: 10.5, color: "#8B8780", lineHeight: 1.4, margin: "5px 0 0", textAlign: "center", fontStyle: "italic" },
  flatBox: { flex: "1 1 0", maxWidth: 92, display: "flex", flexDirection: "column", alignItems: "center", gap: 3 },
  flatLabel: { fontSize: 11, color: "#8B8780", fontWeight: 600 },
  flatStyleTag: { fontSize: 12, color: BLUE, fontWeight: 700 },
  fabricNote: { fontSize: 12, color: "#6B6760", lineHeight: 1.5, margin: "8px 0 0", textAlign: "center", fontStyle: "italic" },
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
