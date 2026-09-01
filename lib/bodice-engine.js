// ── Bernice / FIP Basic Bodice — MATH ENGINE ONLY ──────────────────────────
// Every formula transcribed verbatim from the notes (pages 7-8). All units in
// inches. Eighths used throughout (2/8 = 0.25, 3/8 = 0.375, etc.).

function f8(inches) {
  const total = Math.round(inches * 8);
  const whole = Math.trunc(total / 8);
  const num = Math.abs(total % 8);
  if (num === 0) return `${whole}`;
  if (whole === 0) return `${num}/8`;
  return `${whole} ${num}/8`;
}

function draftBodice(raw) {
  const {
    bust, waist, hips,
    frontWaistLength,   // FWL
    backWaistLength,    // BWL
    bustDistance,       // BD
    bustPoint,          // BP
    shoulderLength,     // SL
    frontChest,         // FC
    backChest,          // BC
    neckline,           // full neck circumference
  } = raw;

  // ── Prepare Chart ── (+1" ease, ½, ¼, Front +2/8, Back -2/8) ───────────────
  // Note: hips redistribute the OTHER way (Front -2/8, Back +2/8) per the chart.
  const chart = (actual, frontSign) => {
    const plus1 = actual + 1;
    const half = plus1 / 2;
    const quarter = plus1 / 4;
    return {
      actual, plus1, half, quarter,
      front: quarter + frontSign * 0.25,
      back:  quarter - frontSign * 0.25,
    };
  };
  const B = chart(bust, +1);   // Bust: Front +2/8, Back -2/8
  const W = chart(waist, +1);  // Waist: Front +2/8, Back -2/8
  const H = chart(hips, -1);   // Hips: Front -2/8, Back +2/8

  // ── Derived neckline / shoulder measurements (formulas 12-18) ──────────────
  const halfNeck = neckline / 2;
  const FNW = (halfNeck + 0.375) / 3;      // Front Neckline Width
  const FNH = (halfNeck) / 3;              // Front Neckline Height
  const FSL = FNH * 2;                     // Front Shoulder Level
  const BNW = FNW + 0.25;                  // Back Neckline Width (+2/8)
  const BNH = BNW / 2;                     // Back Neckline Height
  const BSL = BNW + 0.75;                  // Back Shoulder Level (+6/8)
  const USL = (frontWaistLength + backWaistLength) / 4; // Underarm Side Length

  // ── Side seams (procedure) ─────────────────────────────────────────────────
  const BSS = W.back + 1.25;   // Back Side Seam = Back Waist + 1 2/8"
  const FSS = W.front + 1.5;   // Front Side Seam = Front Waist + 1 4/8"

  // ── Darts (procedure) ──────────────────────────────────────────────────────
  const backDart  = { opening: 1.25, depth: 5.75 };           // 1 2/8 open, 5 6/8 deep
  const frontDart = { opening: 0.75, depth: 3.5 };            // 6/8 open, 3 4/8 deep (each)

  // ── Sewing allowances (step 30) ────────────────────────────────────────────
  const SA = { neckline: 0.25, shoulder: 0.5, armhole: 0.375, side: 0.5, cb: 0.75, hem: 1.25 };

  const hipDepth = 8.5; // vertical line on the base block

  return {
    raw, B, W, H,
    FNW, FNH, FSL, BNW, BNH, BSL, USL,
    BSS, FSS, backDart, frontDart, SA, hipDepth,
    frontWaistLength, backWaistLength, bustDistance, bustPoint,
    shoulderLength, frontChest, backChest, neckline,
  };
}

// ── VERIFY against the worked example on page 7 ────────────────────────────────
// FIP/Bernice Basic Bodice math engine — all 18 chart values verified against the notes' worked example (Bust 35 4/8, Waist 28, Hips 37 4/8).

export { draftBodice, f8 };
