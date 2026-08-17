import Link from "next/link";
import { BLUE, ORANGE, CHAR, PAPER, INK, FONT } from "@/lib/theme";

export default function About() {
  return (
    <div style={S.page}>
      <div style={S.inner}>
        <p style={S.eyebrow}>About</p>
        <h1 style={S.h1}>Why FitPattrn exists</h1>
        <p style={S.p}>
          Standard-size sewing patterns are drafted around a size chart, not around you.
          If your measurements don’t line up with the closest size, you’re stuck grading
          between sizes or making a muslin just to find the starting point. FitPattrn
          skips that step: you enter your own measurements, and the pattern is drafted
          from those numbers directly.
        </p>
        <p style={S.p}>
          Every pattern is built on drafting methods used in home-sewing and dressmaking
          instruction — the same formulas a pattern-maker would use with pencil and
          paper, just run automatically and turned into a print-at-home PDF. Patterns are
          currently drafted for non-stretch, woven fabric.
        </p>
        <p style={S.p}>
          FitPattrn is a small, ongoing project — it started with a skirt block and is
          growing garment by garment. If there’s something you’d like to see supported,
          the <Link href="/faq" style={S.link}>FAQ</Link> is the best place to check what’s
          already covered.
        </p>
        <Link href="/create" style={S.cta}>Start your pattern</Link>
      </div>
    </div>
  );
}

const S = {
  page: { minHeight: "100vh", background: PAPER, fontFamily: FONT, color: INK },
  inner: { maxWidth: 640, margin: "0 auto", padding: "56px 28px 64px" },
  eyebrow: { textTransform: "uppercase", fontSize: 11, letterSpacing: "1.5px", fontWeight: 700, color: ORANGE, margin: "0 0 8px" },
  h1: { fontSize: 30, fontWeight: 800, margin: "0 0 20px" },
  p: { fontSize: 15, lineHeight: 1.75, color: "#5A5650", margin: "0 0 18px" },
  link: { color: BLUE, fontWeight: 600 },
  cta: { display: "inline-block", marginTop: 8, background: ORANGE, color: "#fff", borderRadius: 9, padding: "12px 20px", fontSize: 14, fontWeight: 700, textDecoration: "none" },
};
