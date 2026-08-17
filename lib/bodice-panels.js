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

// ── neckline shape presets ───────────────────────────────────────────────────
// widthAdd/shoulderDrop nudge the shoulder-seam neck point; centerDrop moves
// the CF/CB neck point down (how deep the neckline sits at center). "both"
// styles (boat) reshape both panels; others (scoop/v) only reshape the front
// — the back stays the standard block neckline, same as most real garments.
// ids match lib/measurements.js's NECKLINE_STYLES, the client-facing labels.
const NECKLINE_PRESETS = {
  crew: { widthAdd: 0, centerDrop: 0, shoulderDrop: 0, v: false, both: false },
  scoop: { widthAdd: 0.5, centerDrop: 3.5, shoulderDrop: 0.5, v: false, both: false },
  v: { widthAdd: 0, centerDrop: 5.5, shoulderDrop: 0, v: true, both: false },
  boat: { widthAdd: 1.5, centerDrop: 0.4, shoulderDrop: 0.8, v: false, both: true },
};

export function bodicePanelSegments(d, kind) {
  const isBack = kind === "back";
  const sa = d.SA;

  const preset = NECKLINE_PRESETS[d.necklineStyle] || NECKLINE_PRESETS.crew;
  const affectsThisPanel = preset.both || !isBack;
  const NWbase = isBack ? d.BNW : d.FNW;   // neckline width (base, from the chart)
  const NHbase = isBack ? d.BNH : d.FNH;   // neckline height (base, from the chart)
  const NW = affectsThisPanel ? NWbase + preset.widthAdd : NWbase;
  const shoulderNeckY = affectsThisPanel ? NHbase + preset.shoulderDrop : NHbase;
  const centerY = affectsThisPanel ? preset.centerDrop : 0;
  const isV = preset.v && !isBack;

  const SLvl = isBack ? d.BSL : d.FSL;     // shoulder level (depth from neck top)
  const chestW = isBack ? d.backChest : d.frontChest;
  const sideX = isBack ? d.BSS : d.FSS;    // waist-side X offset
  const waistLen = isBack ? d.backWaistLength : d.frontWaistLength;
  const dart = isBack ? d.backDart : d.frontDart;

  const tip = shoulderTip(NW, shoulderNeckY, SLvl, d.shoulderLength);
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
  if (isV) {
    // V-neck: straight diagonal edge from the CF drop point to the shoulder.
    line(X(0), Y(centerY), X(NW), Y(shoulderNeckY));
  } else {
    const neckCurveCtrl = { x: X(NW * 0.35), y: Y(centerY + (shoulderNeckY - centerY) * 0.15) };
    segs.push({ x1: X(0), y1: Y(centerY), x2: X(NW), y2: Y(shoulderNeckY), style: "net", curve: { cx: neckCurveCtrl.x, cy: neckCurveCtrl.y } });
  }
  line(X(NW), Y(shoulderNeckY), X(tip.x), Y(tip.y)); // shoulder seam
  const armCurveCtrl = { x: X((tip.x + underarm.x) / 2 + 4), y: Y((tip.y + underarm.y) / 2) };
  segs.push({ x1: X(tip.x), y1: Y(tip.y), x2: X(underarm.x), y2: Y(underarm.y), style: "net", curve: { cx: armCurveCtrl.x, cy: armCurveCtrl.y } });
  line(X(underarm.x), Y(underarm.y), X(waistSide.x), Y(waistSide.y)); // side seam
  line(X(waistSide.x), Y(waistSide.y), X(waistCenter.x), Y(waistCenter.y)); // waistline
  line(X(0), Y(waistLen), X(0), Y(centerY)); // CF / CB

  // grainline, parallel to CF/CB
  const gx = X(chestW * 0.42);
  line(gx, Y(Math.max(shoulderNeckY, centerY) + 5), gx, Y(waistLen - 5), "grain");

  // ── darts ────────────────────────────────────────────────────────────────
  // Bust shaping style (front only — the back dart is always a plain waist
  // dart). "waist" (default) keeps the original two-dart front; "shoulder"
  // and "side" relocate the bust-shaping dart to that seam instead, same
  // technique real patternmaking calls dart manipulation — the underlying
  // bust point stays exactly where the verified numbers put it, only the
  // seam it's approached from changes. "princess" is handled entirely by
  // princessFrontPanels() below, which splits the front into two pieces.
  const waistY = Y(waistLen);
  const drawDart = (centerX, opening, depth) => {
    const cx = X(centerX), half = (opening / 2) * MM, apexY = waistY - depth * MM;
    line(cx - half, waistY, cx, apexY);
    line(cx + half, waistY, cx, apexY);
    notch(cx - half, waistY, 0, -1, "dart");
    notch(cx + half, waistY, 0, -1, "");
    return { x: cx, y: apexY };
  };
  // Legs placed along an arbitrary seam (already in mm), both converging on
  // a fixed apex — used for shoulder/side dart relocation.
  const dartToApex = (baseX, baseY, dirX, dirY, opening, apex) => {
    const len = Math.hypot(dirX, dirY) || 1;
    const ux = dirX / len, uy = dirY / len;
    const half = (opening / 2) * MM;
    const aX = baseX - ux * half, aY = baseY - uy * half;
    const bX = baseX + ux * half, bY = baseY + uy * half;
    line(aX, aY, apex.x, apex.y);
    line(bX, bY, apex.x, apex.y);
    notch(aX, aY, 0, -1, "dart");
    notch(bX, bY, 0, -1, "");
  };

  if (isBack) {
    drawDart(sideX / 2, dart.opening, dart.depth);
  } else {
    const d1 = d.bustDistance / 2;
    const apex = { x: X(d1), y: waistY - dart.depth * MM };
    const dartStyle = d.dartStyle || "waist";

    if (dartStyle === "shoulder") {
      drawDart(d1, dart.opening, dart.depth); // waist dart still shapes the waist
      const shNeckMM = { x: X(NW), y: Y(shoulderNeckY) };
      const tipMM = { x: X(tip.x), y: Y(tip.y) };
      const midMM = { x: (shNeckMM.x + tipMM.x) / 2, y: (shNeckMM.y + tipMM.y) / 2 };
      dartToApex(midMM.x, midMM.y, tipMM.x - shNeckMM.x, tipMM.y - shNeckMM.y, dart.opening, apex);
    } else if (dartStyle === "side") {
      drawDart(d1, dart.opening, dart.depth);
      const underarmMM = { x: X(underarm.x), y: Y(underarm.y) };
      const waistSideMM = { x: X(waistSide.x), y: Y(waistSide.y) };
      const t = 0.3; // bust-level point along the side seam, closer to the underarm than the waist
      const baseMM = { x: underarmMM.x + (waistSideMM.x - underarmMM.x) * t, y: underarmMM.y + (waistSideMM.y - underarmMM.y) * t };
      dartToApex(baseMM.x, baseMM.y, waistSideMM.x - underarmMM.x, waistSideMM.y - underarmMM.y, dart.opening, apex);
    } else {
      const d2 = (d1 + sideX) / 2;
      drawDart(d1, dart.opening, dart.depth);
      drawDart(d2, dart.opening, dart.depth);
    }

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
  const neckShoulderCutX = X(NW) + 0, neckShoulderCutY = Y(shoulderNeckY) - topSA * MM * 0.4;
  const tipCutX = X(tip.x) + shoulderSA * MM * 0.3, tipCutY = Y(tip.y) - shoulderSA * MM;
  const underarmCutX = X(underarm.x) + armholeSA * MM, underarmCutY = Y(underarm.y);
  const waistSideCutX = X(waistSide.x) + sideSA * MM, waistSideCutY = Y(waistSide.y) + hemSA * MM;
  const waistCenterCutX = X(0) - leftSA * MM, waistCenterCutY = Y(waistLen) + hemSA * MM;
  const neckCenterCutX = X(0) - leftSA * MM, neckCenterCutY = Y(centerY) - topSA * MM;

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

// ── sleeve ────────────────────────────────────────────────────────────────
// A single, simplified symmetric set-in sleeve (front and back cap treated
// as mirror images — real slopers often shape them slightly differently,
// but that's beyond this fidelity level). Sized from an armhole-length
// estimate (chord distance between the shoulder tip and underarm point,
// front + back, with a curve-vs-chord fudge factor) plus the customer's
// upper-arm measurement. Length follows a preset per sleeveType, same
// pattern as the skirt engine's style-driven hem presets. ids match
// lib/measurements.js's SLEEVE_STYLES, the client-facing labels.
const SLEEVE_LENGTH_IN = { short: 3, elbow: 12, long: 18.5 };

function estimateArmholeLen(d) {
  const frontTip = shoulderTip(d.FNW, d.FNH, d.FSL, d.shoulderLength);
  const backTip = shoulderTip(d.BNW, d.BNH, d.BSL, d.shoulderLength);
  const frontChord = Math.hypot(d.frontChest - frontTip.x, d.USL - frontTip.y);
  const backChord = Math.hypot(d.backChest - backTip.x, d.USL - backTip.y);
  return (frontChord + backChord) * 1.08; // curves run a bit longer than their chords
}

export function sleevePanelSegments(d) {
  const sa = d.SA;
  const capSA = sa.armhole, sideSA = sa.side, hemSA = sa.hem;

  const AH = estimateArmholeLen(d);
  const capHeight = AH / 3.2;
  const bicep = (d.upperArm || 11) + 2; // + wearing ease
  const halfBicep = bicep / 2;
  const length = SLEEVE_LENGTH_IN[d.sleeveType] || SLEEVE_LENGTH_IN.short;
  const hemHalf = Math.max(halfBicep - 0.75, halfBicep * 0.7); // gentle taper to the hem

  const ox = halfBicep + capSA + sideSA + 0.2; // keeps every "cut" point >= 0 for tiling
  const oy = capSA;
  const X = (i) => (ox + i) * MM;
  const Y = (i) => (oy + i) * MM;

  const segs = [];
  const line = (x1, y1, x2, y2, style) => segs.push({ x1, y1, x2, y2, style: style || "net" });
  const label = (lx, ly, text, anchor) => segs.push({ label: text, lx, ly, anchor: anchor || "center", style: "label" });
  const notch = (nx, ny, dirX, dirY, text) => {
    const m = 2.2;
    segs.push({ x1: nx, y1: ny, x2: nx + dirX * m, y2: ny + dirY * m, style: "notch" });
    if (text) label(nx + dirX * m * 2.6, ny + dirY * m * 2.6, text, "center");
  };

  // cap curves: peak (shoulder point) down to each bicep corner
  segs.push({ x1: X(0), y1: Y(0), x2: X(halfBicep), y2: Y(capHeight), style: "net", curve: { cx: X(halfBicep * 0.55), cy: Y(capHeight * 0.35) } });
  segs.push({ x1: X(0), y1: Y(0), x2: X(-halfBicep), y2: Y(capHeight), style: "net", curve: { cx: X(-halfBicep * 0.6), cy: Y(capHeight * 0.3) } });
  // underarm seams down to the hem, and the hem itself
  line(X(halfBicep), Y(capHeight), X(hemHalf), Y(capHeight + length));
  line(X(-hemHalf), Y(capHeight + length), X(-halfBicep), Y(capHeight));
  line(X(-hemHalf), Y(capHeight + length), X(hemHalf), Y(capHeight + length));

  // grainline through the sleeve center
  line(X(0), Y(capHeight * 0.2), X(0), Y(capHeight + length - 3), "grain");

  // notches: right side = front (single), left side = back (double) —
  // matches the "underarm" notch on the bodice's front/back armhole
  notch(X(halfBicep), Y(capHeight), 1, 0, "front");
  notch(X(-halfBicep), Y(capHeight) - 3, -1, 0, "");
  notch(X(-halfBicep), Y(capHeight) + 3, -1, 0, "back");
  notch(X(0), Y(0), 0, -1, "shoulder");

  // ── cut (seam allowance) outline — same constant-offset simplification ──
  const cut = (x1, y1, x2, y2) => line(x1, y1, x2, y2, "cut");
  const peakCutY = Y(0) - capSA * MM;
  const rCapCutX = X(halfBicep) + capSA * MM * 0.5, capCutY = Y(capHeight) - capSA * MM * 0.2;
  const lCapCutX = X(-halfBicep) - capSA * MM * 0.5;
  const rHemCutX = X(hemHalf) + sideSA * MM, hemCutY = Y(capHeight + length) + hemSA * MM;
  const lHemCutX = X(-hemHalf) - sideSA * MM;

  cut(X(0), peakCutY, rCapCutX, capCutY);
  cut(X(0), peakCutY, lCapCutX, capCutY);
  cut(rCapCutX, capCutY, rHemCutX, hemCutY);
  cut(lCapCutX, capCutY, lHemCutX, hemCutY);
  cut(lHemCutX, hemCutY, rHemCutX, hemCutY);

  const bboxW = Math.max(rHemCutX, rCapCutX) + 4;
  const bboxH = hemCutY + 4;

  return { segs, bboxW, bboxH, label: "Sleeve · cut twice" };
}

// ── princess seam front (dartStyle === "princess") ──────────────────────────
// Splits the front into two pieces along a seam from the shoulder, past the
// bust point, down to the waist — the classic way of moving bust shaping
// into a seam instead of a dart. Duplicates the neckline/shoulder/armhole
// setup from bodicePanelSegments() rather than sharing it, since the two
// pieces diverge partway through construction; kept at the same fidelity
// level (straight lines + simple quadratic curves, constant-offset SA).
// Only ever used for the front — the back keeps its plain waist dart.
export function princessFrontPanels(d) {
  const sa = d.SA;
  const preset = NECKLINE_PRESETS[d.necklineStyle] || NECKLINE_PRESETS.crew;
  const NW = d.FNW + preset.widthAdd;
  const shoulderNeckY = d.FNH + preset.shoulderDrop;
  const centerY = preset.centerDrop;
  const isV = preset.v;

  const tip = shoulderTip(NW, shoulderNeckY, d.FSL, d.shoulderLength);
  const underarm = { x: d.frontChest, y: d.USL };
  const waistSide = { x: d.FSS, y: d.frontWaistLength };
  const waistLen = d.frontWaistLength;
  const dart = d.frontDart;

  const topSA = sa.neckline, shoulderSA = sa.shoulder, armholeSA = sa.armhole, sideSA = sa.side, hemSA = sa.hem;
  const princessSA = sa.side; // no dedicated princess-seam allowance in the notes; side SA stands in

  const X = (i) => i * MM; // CF at 0, no left SA — cut on the fold, same as the un-split front
  const Y = (i) => (topSA + i) * MM;

  const d1 = d.bustDistance / 2;
  const M = { x: (NW + tip.x) / 2, y: (shoulderNeckY + tip.y) / 2 }; // princess seam leaves the shoulder here
  const W1 = { x: d1, y: waistLen }; // and meets the waist here — where the waist dart used to sit
  const apexIn = { x: d1, y: waistLen - dart.depth };
  const seamCtrl = { x: apexIn.x + 1.1, y: apexIn.y - 0.4 }; // bulges the seam out around the bust point

  function buildPanel(isSide) {
    const segs = [];
    const line = (x1, y1, x2, y2, style) => segs.push({ x1, y1, x2, y2, style: style || "net" });
    const label = (lx, ly, text, anchor) => segs.push({ label: text, lx, ly, anchor: anchor || "center", style: "label" });
    const notch = (nx, ny, dirX, dirY, text) => {
      const m = 2.2;
      segs.push({ x1: nx, y1: ny, x2: nx + dirX * m, y2: ny + dirY * m, style: "notch" });
      if (text) label(nx + dirX * m * 2.6, ny + dirY * m * 2.6, text, "center");
    };
    const cut = (x1, y1, x2, y2) => line(x1, y1, x2, y2, "cut");

    if (!isSide) {
      // ── center front ──
      if (isV) {
        line(X(0), Y(centerY), X(NW), Y(shoulderNeckY));
      } else {
        const ctrl = { x: X(NW * 0.35), y: Y(centerY + (shoulderNeckY - centerY) * 0.15) };
        segs.push({ x1: X(0), y1: Y(centerY), x2: X(NW), y2: Y(shoulderNeckY), style: "net", curve: { cx: ctrl.x, cy: ctrl.y } });
      }
      line(X(NW), Y(shoulderNeckY), X(M.x), Y(M.y)); // partial shoulder, to the princess seam
      segs.push({ x1: X(M.x), y1: Y(M.y), x2: X(W1.x), y2: Y(W1.y), style: "net", curve: { cx: X(seamCtrl.x), cy: Y(seamCtrl.y) } });
      line(X(W1.x), Y(W1.y), X(0), Y(waistLen)); // waistline
      line(X(0), Y(waistLen), X(0), Y(centerY)); // CF

      notch(X(M.x), Y(M.y), 0, -1, "princess");
      notch(X(W1.x), Y(W1.y), 0, 1, "");

      const gx = X(NW * 0.6);
      line(gx, Y(shoulderNeckY + 5), gx, Y(waistLen - 5), "grain");

      const neckCenterCutX = X(0), neckCenterCutY = Y(centerY) - topSA * MM;
      const neckShoulderCutX = X(NW), neckShoulderCutY = Y(shoulderNeckY) - topSA * MM * 0.4;
      const mCutX = X(M.x) + shoulderSA * MM * 0.3, mCutY = Y(M.y) - shoulderSA * MM * 0.3;
      const w1CutX = X(W1.x) + princessSA * MM * 0.3, w1CutY = Y(W1.y) + hemSA * MM;
      const cfBottomCutX = X(0), cfBottomCutY = Y(waistLen) + hemSA * MM;

      cut(neckCenterCutX, neckCenterCutY, neckShoulderCutX, neckShoulderCutY);
      cut(neckShoulderCutX, neckShoulderCutY, mCutX, mCutY);
      cut(mCutX, mCutY, w1CutX, w1CutY);
      cut(w1CutX, w1CutY, cfBottomCutX, cfBottomCutY);
      cut(cfBottomCutX, cfBottomCutY, neckCenterCutX, neckCenterCutY);

      const bboxW = Math.max(mCutX, w1CutX, neckShoulderCutX) + 4;
      const bboxH = Math.max(cfBottomCutY, w1CutY) + 4;
      return { segs, bboxW, bboxH, label: "Center Front Bodice · cut on fold" };
    }

    // ── side front ──
    line(X(M.x), Y(M.y), X(tip.x), Y(tip.y)); // partial shoulder, from the princess seam
    const armCurveCtrl = { x: X((tip.x + underarm.x) / 2 + 4), y: Y((tip.y + underarm.y) / 2) };
    segs.push({ x1: X(tip.x), y1: Y(tip.y), x2: X(underarm.x), y2: Y(underarm.y), style: "net", curve: { cx: armCurveCtrl.x, cy: armCurveCtrl.y } });
    line(X(underarm.x), Y(underarm.y), X(waistSide.x), Y(waistSide.y)); // side seam
    line(X(waistSide.x), Y(waistSide.y), X(W1.x), Y(waistLen)); // waistline
    segs.push({ x1: X(W1.x), y1: Y(waistLen), x2: X(M.x), y2: Y(M.y), style: "net", curve: { cx: X(seamCtrl.x), cy: Y(seamCtrl.y) } });

    notch(X(underarm.x), Y(underarm.y), 1, 0, "underarm");
    notch(X(waistSide.x), Y(waistSide.y), 0, 1, "side");
    notch(X(tip.x), Y(tip.y), 0, -1, "shoulder");
    notch(X(M.x), Y(M.y), 0, -1, "princess");
    notch(X(W1.x), Y(waistLen), 0, 1, "");

    // bust-point reference — still useful for fitting even with no dart here
    const apexMM = { x: X(apexIn.x), y: Y(apexIn.y) };
    segs.push({ x1: apexMM.x - 1.6, y1: apexMM.y, x2: apexMM.x + 1.6, y2: apexMM.y, style: "notch" });
    segs.push({ x1: apexMM.x, y1: apexMM.y - 1.6, x2: apexMM.x, y2: apexMM.y + 1.6, style: "notch" });
    label(apexMM.x + 6, apexMM.y + 3, `bust pt (BP ${d.bustPoint}")`, "start");

    const gx = X((tip.x + underarm.x) / 2);
    line(gx, Y(M.y + 5), gx, Y(waistLen - 5), "grain");

    const mCutX = X(M.x) - shoulderSA * MM * 0.3, mCutY = Y(M.y) - shoulderSA * MM;
    const tipCutX = X(tip.x) + shoulderSA * MM * 0.3, tipCutY = Y(tip.y) - shoulderSA * MM;
    const underarmCutX = X(underarm.x) + armholeSA * MM, underarmCutY = Y(underarm.y);
    const waistSideCutX = X(waistSide.x) + sideSA * MM, waistSideCutY = Y(waistSide.y) + hemSA * MM;
    const w1CutX = X(W1.x) - princessSA * MM * 0.3, w1CutY = Y(waistLen) + hemSA * MM;

    cut(mCutX, mCutY, tipCutX, tipCutY);
    cut(tipCutX, tipCutY, underarmCutX, underarmCutY);
    cut(underarmCutX, underarmCutY, waistSideCutX, waistSideCutY);
    cut(waistSideCutX, waistSideCutY, w1CutX, w1CutY);
    cut(w1CutX, w1CutY, mCutX, mCutY);

    const bboxW = Math.max(tipCutX, underarmCutX, waistSideCutX) + 4;
    const bboxH = Math.max(waistSideCutY, w1CutY) + 4;
    return { segs, bboxW, bboxH, label: "Side Front Bodice · cut twice" };
  }

  return [buildPanel(false), buildPanel(true)];
}
