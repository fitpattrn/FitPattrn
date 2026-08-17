import Link from "next/link";
import { BLUE, ORANGE, CHAR, PAPER, INK, FONT } from "@/lib/theme";
import { PRICE_DISPLAY } from "@/lib/pricing";

const STEPS = [
  { n: "1", title: "Measure yourself", body: "Grab a soft tape. We walk you through every measurement with a \"how to measure\" guide for each one." },
  { n: "2", title: "Pick your garment & style", body: "Skirt or bodice today, drafted to your own numbers — not a size chart. Choose a silhouette that suits you." },
  { n: "3", title: "Print & sew", body: "Download a tiled PDF, tape the A4 sheets together, cut, and sew. No pattern shop, no guessing your size." },
];

const GARMENTS = [
  { id: "skirt", label: "Skirt", body: "Straight, pencil, or A-line in three widths — drafted from your waist, hip, and length.", tag: "5 styles" },
  { id: "bodice", label: "Bodice", body: "A fitted foundation block for tops, dresses, and blouses, drafted from 11 body measurements.", tag: "New" },
];

export default function Home() {
  return (
    <div style={S.page}>
      <section style={S.hero}>
        <p style={S.eyebrow}>Made-to-measure sewing patterns</p>
        <h1 style={S.h1}>Patterns that actually fit.</h1>
        <p style={S.heroBody}>
          Enter your own measurements, pick a silhouette, and download a print-at-home
          pattern drafted for your body — not a standard size. No sewing pattern shop,
          no guesswork.
        </p>
        <div style={S.heroActions}>
          <Link href="/create" style={S.primaryBtn}>Start your pattern</Link>
          <Link href="/size-guide" style={S.ghostBtn}>See what you’ll need to measure</Link>
        </div>
        <p style={S.heroNote}>{PRICE_DISPLAY} per pattern · instant download · print at home on A4</p>
      </section>

      <section style={S.section}>
        <p style={S.eyebrow}>How it works</p>
        <div style={S.stepsRow}>
          {STEPS.map((s) => (
            <div key={s.n} style={S.stepCard}>
              <span style={S.stepNum}>{s.n}</span>
              <h3 style={S.stepTitle}>{s.title}</h3>
              <p style={S.stepBody}>{s.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section style={S.section}>
        <p style={S.eyebrow}>What you can make</p>
        <div style={S.garmentGrid}>
          {GARMENTS.map((g) => (
            <Link key={g.id} href="/create" style={S.garmentCard}>
              <div style={S.garmentHead}>
                <span style={S.garmentLabel}>{g.label}</span>
                <span style={S.garmentTag}>{g.tag}</span>
              </div>
              <p style={S.garmentBody}>{g.body}</p>
              <span style={S.garmentCta}>Start this pattern →</span>
            </Link>
          ))}
        </div>
        <p style={S.fabricNote}>
          All patterns are drafted for non-stretch (woven) fabric — not for knits or stretch fabric.
        </p>
      </section>

      <section style={S.faqTeaser}>
        <div style={S.faqTeaserInner}>
          <div>
            <h3 style={S.faqTeaserTitle}>Questions before you start?</h3>
            <p style={S.faqTeaserBody}>Fabric, printing, sizing, payment methods — it’s all in the FAQ.</p>
          </div>
          <Link href="/faq" style={S.ghostBtn}>Read the FAQ</Link>
        </div>
      </section>
    </div>
  );
}

const S = {
  page: { minHeight: "100vh", background: PAPER, fontFamily: FONT, color: INK },
  hero: { maxWidth: 720, margin: "0 auto", padding: "64px 28px 40px", textAlign: "center" },
  eyebrow: { textTransform: "uppercase", fontSize: 11, letterSpacing: "1.5px", fontWeight: 700, color: ORANGE, margin: "0 0 10px" },
  h1: { fontSize: 40, fontWeight: 800, letterSpacing: "-0.5px", margin: "0 0 16px", color: INK },
  heroBody: { fontSize: 16, lineHeight: 1.6, color: "#5A5650", margin: "0 auto 26px", maxWidth: 560 },
  heroActions: { display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap", marginBottom: 14 },
  heroNote: { fontSize: 12.5, color: "#8B8780" },
  primaryBtn: { background: ORANGE, color: "#fff", border: "none", borderRadius: 9, padding: "13px 22px", fontSize: 15, fontWeight: 700, cursor: "pointer", fontFamily: FONT, textDecoration: "none", display: "inline-block" },
  ghostBtn: { background: "transparent", color: BLUE, border: `1px solid ${BLUE}`, borderRadius: 9, padding: "11px 20px", fontSize: 14, fontWeight: 600, cursor: "pointer", fontFamily: FONT, textDecoration: "none", display: "inline-block" },
  section: { maxWidth: 1160, margin: "0 auto", padding: "24px 28px 48px" },
  stepsRow: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 18 },
  stepCard: { background: "#fff", border: "1px solid #E2DED7", borderRadius: 14, padding: 22 },
  stepNum: { display: "inline-flex", alignItems: "center", justifyContent: "center", width: 30, height: 30, borderRadius: "50%", background: BLUE, color: "#fff", fontWeight: 700, fontSize: 14, marginBottom: 12 },
  stepTitle: { fontSize: 16, fontWeight: 700, margin: "0 0 8px", color: INK },
  stepBody: { fontSize: 13.5, lineHeight: 1.6, color: "#6B6760", margin: 0 },
  garmentGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 18, marginBottom: 16 },
  garmentCard: { background: "#fff", border: "1px solid #E2DED7", borderRadius: 14, padding: 22, textDecoration: "none", color: INK, display: "flex", flexDirection: "column", gap: 10 },
  garmentHead: { display: "flex", alignItems: "center", justifyContent: "space-between" },
  garmentLabel: { fontSize: 19, fontWeight: 700 },
  garmentTag: { fontSize: 11, fontWeight: 700, color: BLUE, background: "#EAF2F8", borderRadius: 999, padding: "3px 10px" },
  garmentBody: { fontSize: 13.5, lineHeight: 1.6, color: "#6B6760", margin: 0, flex: 1 },
  garmentCta: { fontSize: 13, fontWeight: 700, color: ORANGE },
  fabricNote: { fontSize: 12, color: "#8B8780", textAlign: "center", fontStyle: "italic" },
  faqTeaser: { borderTop: "1px solid #E2DED7", background: "#FBFAF8" },
  faqTeaserInner: { maxWidth: 1160, margin: "0 auto", padding: "28px 28px", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 16 },
  faqTeaserTitle: { fontSize: 17, fontWeight: 700, margin: "0 0 4px", color: INK },
  faqTeaserBody: { fontSize: 13.5, color: "#6B6760", margin: 0 },
};
