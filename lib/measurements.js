// ── Shared measurement field metadata ───────────────────────────────────────
// Labels, hints, defaults, and "how to measure" copy — used by both the
// /create form and the /size-guide reference page, so they can't drift.

export const GARMENTS = [
  { id: "skirt", label: "Skirt", note: "5 silhouettes, from pencil to full A-line" },
  { id: "bodice", label: "Bodice", note: "Fitted block — top, dress or blouse foundation" },
];

export const SKIRT_FIELDS = [
  { id: "waist", label: "Waist", hint: "Natural waistline", def: 28,
    how: "Find your natural waistline — the narrowest part of your torso, usually just above the belly button. Wrap the tape around, keep it level and snug but not tight, and breathe normally. Don’t suck in." },
  { id: "hip", label: "Hip", hint: "Fullest part", def: 37.5,
    how: "Stand with feet together. Measure around the fullest part of your hips and seat (usually 7–8 inches below the waist). Keep the tape level all the way around and parallel to the floor." },
  { id: "bustDistance", label: "Bust distance", hint: "Apex to apex", def: 7,
    how: "Measure the horizontal distance from one bust point (apex) to the other, while wearing your usual bra. This sets where the front darts point." },
  { id: "skirtLength", label: "Skirt length", hint: "Waist to hem", def: 22,
    how: "Decide where you want the hem to fall. Measure straight down from your natural waistline to that point (e.g. the knee for standard length). Stand naturally while measuring." },
];

export const BODICE_FIELDS = [
  { id: "bust", label: "Bust", hint: "Fullest part", def: 35.5, group: "Torso",
    how: "Wrap the tape around the fullest part of your bust and straight across your shoulder blades, level all the way around. Wear the bra you'll wear under the finished garment." },
  { id: "waist", label: "Waist", hint: "Natural waistline", def: 28, group: "Torso",
    how: "Find your natural waistline — the narrowest part of your torso. Wrap the tape around, keep it level and snug but not tight." },
  { id: "hips", label: "Hip", hint: "Fullest part", def: 37.5, group: "Torso",
    how: "Stand with feet together. Measure around the fullest part of your hips and seat, tape level all the way around." },
  { id: "frontWaistLength", label: "Front waist length", hint: "Neck to waist, front", def: 16.5, group: "Torso",
    how: "Measure from the small hollow at the base of your neck (center front), straight down over the bust point, to your natural waistline." },
  { id: "backWaistLength", label: "Back waist length", hint: "Neck to waist, back", def: 15.75, group: "Torso",
    how: "Measure from the prominent bone at the base of your neck (center back), straight down your spine, to your natural waistline." },
  { id: "bustDistance", label: "Bust distance", hint: "Apex to apex", def: 7, group: "Bust & darts",
    how: "Measure the horizontal distance from one bust point (apex) to the other, while wearing your usual bra." },
  { id: "bustPoint", label: "Bust point", hint: "Shoulder to apex", def: 10, group: "Bust & darts",
    how: "Measure from the top of your shoulder, where a shoulder seam would sit, straight down to the bust point. This tells us where the dart should point." },
  { id: "shoulderLength", label: "Shoulder length", hint: "Neck to shoulder tip", def: 5, group: "Shoulder & neck",
    how: "Measure along the top of your shoulder, from the base of your neck to the shoulder bone, where a set-in sleeve seam would sit." },
  { id: "frontChest", label: "Front chest", hint: "Armhole to armhole, front", def: 13, group: "Shoulder & neck",
    how: "Measure straight across your front, armhole to armhole, about 2–3 inches below the base of your neck (above the bust)." },
  { id: "backChest", label: "Back chest", hint: "Armhole to armhole, back", def: 14, group: "Shoulder & neck",
    how: "Measure straight across your back, armhole to armhole, about 4 inches down from the base of your neck." },
  { id: "neckline", label: "Neckline", hint: "Full neck circumference", def: 14.5, group: "Shoulder & neck",
    how: "Wrap the tape around the base of your neck, where a crew neckline would sit. Keep it snug but not tight." },
  { id: "upperArm", label: "Upper arm", hint: "Fullest part of the bicep", def: 11, group: "Sleeve",
    how: "Bend your elbow slightly and measure around the fullest part of your upper arm, between your shoulder and elbow. Only needed if you're adding a sleeve." },
];

// Fit, bust shaping, neckline, and sleeve choices for the bodice — used by
// /create's pickers and (by id) by lib/bodice-engine.js / lib/bodice-panels.js.
export const BODICE_FITS = [
  { id: "fitted", label: "Fitted" },
  { id: "semifitted", label: "Semi-fitted" },
  { id: "loose", label: "Loose fit" },
];
// "Bust shaping style" — where the bust dart's shaping goes. Princess seam
// isn't technically a dart (the shaping is absorbed into a seam instead),
// but it lives in the same picker since it's the same underlying choice.
export const BUST_SHAPING_STYLES = [
  { id: "waist", label: "Waist dart" },
  { id: "shoulder", label: "Shoulder dart" },
  { id: "side", label: "Side dart" },
  { id: "princess", label: "Princess seam" },
];
export const NECKLINE_STYLES = [
  { id: "crew", label: "Crew neck" },
  { id: "scoop", label: "Scoop neck" },
  { id: "v", label: "V-neck" },
  { id: "boat", label: "Boat neck" },
];
export const SLEEVE_STYLES = [
  { id: "sleeveless", label: "Sleeveless" },
  { id: "short", label: "Short sleeve" },
  { id: "elbow", label: "Elbow sleeve" },
  { id: "long", label: "Long sleeve" },
];
