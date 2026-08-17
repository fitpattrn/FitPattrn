import Link from "next/link";
import { CHAR, FONT } from "@/lib/theme";

export default function Footer() {
  return (
    <footer style={S.footer}>
      <div style={S.inner}>
        <span style={S.brand}>FitPattrn</span>
        <nav style={S.links}>
          <Link href="/create" style={S.link}>Create a pattern</Link>
          <Link href="/size-guide" style={S.link}>Size guide</Link>
          <Link href="/faq" style={S.link}>FAQ</Link>
          <Link href="/about" style={S.link}>About</Link>
        </nav>
        <span style={S.copy}>© {new Date().getFullYear()} FitPattrn. Made-to-measure sewing patterns.</span>
      </div>
    </footer>
  );
}

const S = {
  footer: {
    borderTop: "1px solid #E2DED7",
    background: "#FBFAF8",
    marginTop: 48,
    fontFamily: FONT,
  },
  inner: {
    maxWidth: 1160,
    margin: "0 auto",
    padding: "28px 28px 36px",
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 16,
  },
  brand: { fontWeight: 800, fontSize: 15, color: CHAR },
  links: { display: "flex", flexWrap: "wrap", gap: 18 },
  link: { color: CHAR, fontSize: 13, fontWeight: 600, textDecoration: "none", opacity: 0.75 },
  copy: { fontSize: 12, color: "#8B8780" },
};
