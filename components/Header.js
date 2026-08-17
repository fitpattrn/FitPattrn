"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BLUE, CHAR, FONT } from "@/lib/theme";

const NAV = [
  { href: "/", label: "Home" },
  { href: "/create", label: "Create" },
  { href: "/size-guide", label: "Size guide" },
  { href: "/faq", label: "FAQ" },
  { href: "/about", label: "About" },
];

export default function Header() {
  const pathname = usePathname();
  return (
    <header style={S.header}>
      <Link href="/" style={S.logoLink}>
        <img src="/fitpattrn-logo.png" alt="FitPattrn — Patterns that actually fit" style={S.logoImg} />
      </Link>
      <nav style={S.nav}>
        {NAV.map((item) => {
          const active = item.href === "/" ? pathname === "/" : pathname?.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              style={{ ...S.link, ...(active ? S.linkActive : {}) }}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}

const S = {
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "16px 28px",
    borderBottom: "1px solid #E2DED7",
    background: "#FBFAF8",
    flexWrap: "wrap",
    gap: 14,
    fontFamily: FONT,
  },
  logoLink: { display: "flex", alignItems: "center" },
  logoImg: { height: 42, width: "auto", display: "block" },
  nav: { display: "flex", flexWrap: "wrap", gap: 22, alignItems: "center" },
  link: {
    color: CHAR,
    fontSize: 14,
    fontWeight: 600,
    textDecoration: "none",
    opacity: 0.75,
  },
  linkActive: { color: BLUE, opacity: 1 },
};
