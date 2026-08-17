import Link from "next/link";
import { BLUE, ORANGE, CHAR, PAPER, INK, FONT } from "@/lib/theme";

export default function About() {
  return (
    <div style={S.page}>
      <div style={S.inner}>
        <p style={S.eyebrow}>About</p>
        <h1 style={S.h1}>Why FitPattrn exists</h1>

        <p style={S.p}>
          Before fabric becomes clothing, it is cut using a sewing pattern — a guide
          showing the shape and size of every piece.
        </p>
        <p style={S.p}>
          Most sewing patterns come in standard sizes. But real bodies do not always fit
          neatly into one size. Someone’s waist may match one size while their hips match
          another, so the pattern must be adjusted before the garment is made.
        </p>
        <p style={S.p}>FitPattrn gives you a better starting point.</p>
        <p style={S.p}>
          Enter your measurements, choose a garment and your preferred fit, and FitPattrn
          creates a sewing pattern based on those measurements. You can download the
          pattern, print it, and use it to cut your fabric.
        </p>
        <p style={S.p}>
          You do not need to know how to create a pattern yourself. FitPattrn handles the
          calculations and pattern-making process. You — or someone who sews for you —
          can then use the pattern to make the garment.
        </p>

        <h2 style={S.h2}>How it started</h2>
        <p style={S.p}>
          When I was studying pattern-making, creating one pattern by hand could take us
          hours. A small mistake in a measurement or calculation could affect the entire
          pattern, forcing us to erase, redraw, or start again.
        </p>
        <p style={S.p}>
          Mistakes were common, even while we were following the correct steps. I kept
          wondering why we were spending so much time repeating calculations and drawing
          lines that software could handle for us.
        </p>
        <p style={S.p}>That question became FitPattrn.</p>
        <p style={S.p}>
          The goal is not to replace the skill and creativity behind making clothes. It is
          to make the technical starting point faster, easier, and more accurate.
        </p>

        <h2 style={S.h2}>Where FitPattrn is going</h2>
        <p style={S.p}>
          FitPattrn currently creates skirt and bodice patterns for non-stretch, woven
          fabrics. Each new garment will be added carefully and tested before it is
          released.
        </p>
        <p style={S.p}>Skirts were only the beginning.</p>
        <p style={S.p}>
          FitPattrn is being built to grow into a complete custom-pattern platform
          covering womenswear, menswear, childrenswear, swimwear, activewear, and more —
          serving home sewists, fashion students, designers, tailors, and fashion
          businesses.
        </p>
        <p style={S.p}>
          The vision is simple: make professional pattern-making technology easier to use
          and give more people access to patterns built around real measurements.
        </p>
        <p style={S.tagline}>Patterns that actually fit.</p>
        <p style={S.p}>
          Visit the <Link href="/faq" style={S.link}>FAQ</Link> to see what is currently
          available and what is coming next.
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
  h2: { fontSize: 20, fontWeight: 700, margin: "32px 0 14px", color: INK },
  p: { fontSize: 15, lineHeight: 1.75, color: "#5A5650", margin: "0 0 18px" },
  tagline: { fontSize: 18, fontWeight: 700, color: BLUE, margin: "8px 0 18px", fontStyle: "italic" },
  link: { color: BLUE, fontWeight: 600 },
  cta: { display: "inline-block", marginTop: 8, background: ORANGE, color: "#fff", borderRadius: 9, padding: "12px 20px", fontSize: 14, fontWeight: 700, textDecoration: "none" },
};
