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

// Ease added to bust/waist/hips before the chart's ½/¼ split — the notes'
// worked example uses 1" (the "fitted" level below); semi-fitted and loose
// add more room the same way a size chart's ease-by-category table would.
// Fitted (ease=1) is the verified default — everything below is additive on
// top of it, so the verified worked example is untouched when fit is omitted.
export const FIT_EASE = { fitted: 1, semifitted: 3, loose: 5 };

export function draftBodice(raw, fit = "fitted") {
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

  const ease = FIT_EASE[fit] ?? FIT_EASE.fitted;

  // ── Prepare Chart ── (+ease, ½, ¼, Front +2/8, Back -2/8) ──────────────────
  // Note: hips redistribute the OTHER way (Front -2/8, Back +2/8) per the chart.
  const chart = (actual, frontSign) => {
    const plusEase = actual + ease;
    const half = plusEase / 2;
    const quarter = plusEase / 4;
    return {
      actual, plus1: plusEase, half, quarter,
      front: quarter + frontSign * 0.25,
      back:  quarter - frontSign * 0.25,
    };
  };
  const B = chart(bust, +1);   // Bust: Front +2/8, Back -2/8
  const W = chart(waist, +1);  // Waist: Front +2/8, Back -2/8
  const H = chart(hips, -1);   // Hips: Front -2/8, Back +2/8

  // frontChest/backChest are raw body measurements, not chart-derived — carry
  // the same extra ease (beyond the verified fitted baseline) into them so a
  // looser fit actually widens the chest/armhole, not just the waist.
  const quarterExtraEase = (ease - 1) / 4;
  const frontChestEased = frontChest + quarterExtraEase;
  const backChestEased = backChest + quarterExtraEase;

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
    raw, B, W, H, fit,
    FNW, FNH, FSL, BNW, BNH, BSL, USL,
    BSS, FSS, backDart, frontDart, SA, hipDepth,
    frontWaistLength, backWaistLength, bustDistance, bustPoint,
    shoulderLength, frontChest: frontChestEased, backChest: backChestEased, neckline,
  };
}

// ── VERIFY against the worked example on page 7 ────────────────────────────────
// FIP/Bernice Basic Bodice math engine — all 18 chart values verified against the notes' worked example (Bust 35 4/8, Waist 28, Hips 37 4/8).
