// ── Bodice panel geometry — APPROXIMATE flat-pattern draft ──────────────────
// lib/bodice-engine.js computes the verified chart numbers from the FIP/
// Bernice notes (worked example checked on page 7). This file turns those
// numbers into an actual 2D flat pattern (front + back panels) so they can
// be tiled onto A4 sheets by the same PDF machinery the skirt uses.
//
// IMPORTANT: the neckline/shoulder/armhole curves and the "cut" (seam-
// allowance) outline are a best-effort, stylized construction — the same
// fidelity level as the skirt engine's hem curves, NOT a couture-grade
// draft. Straight-line segments and simple quadratic curves only, built
// from the engine's verified numbers plus a few standard flat-pattern
// conventions (shoulder tip solved as a true seam length via Pythagoras,
// darts pointing at a bust-point mark, etc).

const MM = 25.4;

// ── segment shape contract (matches app/api/generate-pattern/route.js) ──────
// { x1, y1, x2, y2, style: "net"|"cut"|"dash"|"grain"|"notch", curve?: {cx,cy} }
// { label, lx, ly, anchor, style: "label" }

function shoulderTip(neckShoulderX, neckShoulderY, shoulderLevelY, shoulderLength) {
  const drop = Math.max(shoulderLevelY - neckShoulderY, 0.1);
  const dx = Math.sqrt(Math.max(shoulderLength * shoulderLength - drop * drop, 0.5));
  return { x: neckShoulderX + dx, y: shoulderLevelY };
}

export function bodicePanelSegments(d, kind) {
  const isBack = kind === "back";
  const sa = d.SA;

  const NW = isBack ? d.BNW : d.FNW;       // neckline width
  const NH = isBack ? d.BNH : d.FNH;       // neckline height
  const SLvl = isBack ? d.BSL : d.FSL;     // shoulder level (depth from neck top)
  const chestW = isBack ? d.backChest : d.frontChest;
  const sideX = isBack ? d.BSS : d.FSS;    // waist-side X offset
  const waistLen = isBack ? d.backWaistLength : d.frontWaistLength;
  const dart = isBack ? d.backDart : d.frontDart;

  const tip = shoulderTip(NW, NH, SLvl, d.shoulderLength);
  const underarm = { x: chestW, y: d.USL };
  const waistSide = { x: sideX, y: waistLen };
  const waistCenter = { x: 0, y: waistLen };

  const leftSA = isBack ? sa.cb : 0;   // CB has a seam; CF is cut on the fold
  const topSA = sa.neckline;
  const shoulderSA = sa.shoulder;
  const armholeSA = sa.armhole;
  const sideSA = sa.side;
  const hemSA = sa.hem;

  const X = (i) => (leftSA + i) * MM;
  const Y = (i) => (topSA + i) * MM;

  const segs = [];
  const line = (x1, y1, x2, y2, style) => segs.push({ x1, y1, x2, y2, style: style || "net" });
  const label = (lx, ly, text, anchor) => segs.push({ label: text, lx, ly, anchor: anchor || "center", style: "label" });
  const notch = (nx, ny, dirX, dirY, text) => {
    const m = 2.2;
    segs.push({ x1: nx, y1: ny, x2: nx + dirX * m, y2: ny + dirY * m, style: "notch" });
    if (text) label(nx + dirX * m * 2.6, ny + dirY * m * 2.6, text, "center");
  };

  // ── net (stitch) lines ──────────────────────────────────────────────────
  const neckCurveCtrl = { x: X(NW * 0.35), y: Y(NH * 0.15) };
  segs.push({ x1: X(0), y1: Y(0), x2: X(NW), y2: Y(NH), style: "net", curve: { cx: neckCurveCtrl.x, cy: neckCurveCtrl.y } });
  line(X(NW), Y(NH), X(tip.x), Y(tip.y)); // shoulder seam
  const armCurveCtrl = { x: X((tip.x + underarm.x) / 2 + 4), y: Y((tip.y + underarm.y) / 2) };
  segs.push({ x1: X(tip.x), y1: Y(tip.y), x2: X(underarm.x), y2: Y(underarm.y), style: "net", curve: { cx: armCurveCtrl.x, cy: armCurveCtrl.y } });
  line(X(underarm.x), Y(underarm.y), X(waistSide.x), Y(waistSide.y)); // side seam
  line(X(waistSide.x), Y(waistSide.y), X(waistCenter.x), Y(waistCenter.y)); // waistline
  line(X(0), Y(waistLen), X(0), Y(0)); // CF / CB

  // grainline, parallel to CF/CB
  const gx = X(chestW * 0.42);
  line(gx, Y(NH + 5), gx, Y(waistLen - 5), "grain");

  // ── darts ────────────────────────────────────────────────────────────────
  const waistY = Y(waistLen);
  const drawDart = (centerX, opening, depth) => {
    const cx = X(centerX), half = (opening / 2) * MM, apexY = waistY - depth * MM;
    line(cx - half, waistY, cx, apexY);
    line(cx + half, waistY, cx, apexY);
    notch(cx - half, waistY, 0, -1, "dart");
    notch(cx + half, waistY, 0, -1, "");
    return { x: cx, y: apexY };
  };

  if (isBack) {
    drawDart(sideX / 2, dart.opening, dart.depth);
  } else {
    const d1 = d.bustDistance / 2;
    const d2 = (d1 + sideX) / 2;
    const apex = drawDart(d1, dart.opening, dart.depth);
    drawDart(d2, dart.opening, dart.depth);
    // bust-point reference mark, labeled with the raw shoulder-to-apex
    // measurement (BP) — the dart itself uses the engine's verified
    // opening/depth; this mark is informational, same spirit as printed
    // bust-point dots on commercial patterns.
    segs.push({ x1: apex.x - 1.6, y1: apex.y, x2: apex.x + 1.6, y2: apex.y, style: "notch" });
    segs.push({ x1: apex.x, y1: apex.y - 1.6, x2: apex.x, y2: apex.y + 1.6, style: "notch" });
    label(apex.x + 6, apex.y + 3, `bust pt (BP ${d.bustPoint}")`, "start");
  }

  // side / shoulder / waist notches for matching front to back
  notch(X(underarm.x), Y(underarm.y), 1, 0, "underarm");
  notch(X(waistSide.x), Y(waistSide.y), 0, 1, "side");
  notch(X(tip.x), Y(tip.y), 0, -1, "shoulder");

  // ── cut (seam allowance) outline — constant per-edge offset, same
  // simplification the skirt engine uses (not a true curve-normal offset) ──
  const cut = (x1, y1, x2, y2) => line(x1, y1, x2, y2, "cut");
  const neckTopSA = X(0) - 0, neckTopY = Y(0) - topSA * MM;
  const neckShoulderCutX = X(NW) + 0, neckShoulderCutY = Y(NH) - topSA * MM * 0.4;
  const tipCutX = X(tip.x) + shoulderSA * MM * 0.3, tipCutY = Y(tip.y) - shoulderSA * MM;
  const underarmCutX = X(underarm.x) + armholeSA * MM, underarmCutY = Y(underarm.y);
  const waistSideCutX = X(waistSide.x) + sideSA * MM, waistSideCutY = Y(waistSide.y) + hemSA * MM;
  const waistCenterCutX = X(0) - leftSA * MM, waistCenterCutY = Y(waistLen) + hemSA * MM;
  const neckCenterCutX = X(0) - leftSA * MM, neckCenterCutY = Y(0) - topSA * MM;

  cut(neckCenterCutX, neckCenterCutY, neckShoulderCutX, neckShoulderCutY);
  cut(neckShoulderCutX, neckShoulderCutY, tipCutX, tipCutY);
  cut(tipCutX, tipCutY, underarmCutX, underarmCutY);
  cut(underarmCutX, underarmCutY, waistSideCutX, waistSideCutY);
  cut(waistSideCutX, waistSideCutY, waistCenterCutX, waistCenterCutY);
  cut(waistCenterCutX, waistCenterCutY, neckCenterCutX, neckCenterCutY);

  const bboxW = Math.max(waistSideCutX, underarmCutX, tipCutX, neckShoulderCutX) + 4;
  const bboxH = Math.max(waistCenterCutY, waistSideCutY) + 4;

  return {
    segs, bboxW, bboxH,
    label: isBack ? "Back Bodice · cut twice" : "Front Bodice · cut on fold",
  };
}
