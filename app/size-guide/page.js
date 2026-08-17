"use client";

import { useState } from "react";
import { BLUE, ORANGE, CHAR, PAPER, INK, FONT } from "@/lib/theme";
import { GARMENTS, SKIRT_FIELDS, BODICE_FIELDS } from "@/lib/measurements";

export default function SizeGuide() {
  const [garment, setGarment] = useState("skirt");
  const fields = garment === "bodice" ? BODICE_FIELDS : SKIRT_FIELDS;
  const groups = garment === "bodice" ? [...new Set(BODICE_FIELDS.map((f) => f.group))] : null;

  return (
    <div style={S.page}>
      <div style={S.header}>
        <p style={S.eyebrow}>Size guide</p>
        <h1 style={S.h1}>How to measure yourself</h1>
        <p style={S.body}>
          Use a soft measuring tape and wear fitted clothing or underwear. Keep the tape
          snug, not tight — and have someone help if you can, it’s more accurate.
        </p>
      </div>

      <div style={S.tabs}>
        {GARMENTS.map((g) => (
          <button
            key={g.id}
            type="button"
            onClick={() => setGarment(g.id)}
            style={{ ...S.tab, ...(garment === g.id ? S.tabOn : {}) }}
          >
            {g.label}
          </button>
        ))}
      </div>

      {groups ? (
        groups.map((g) => (
          <div key={g} style={S.group}>
            <p style={S.groupTitle}>{g}</p>
            <div style={S.grid}>
              {fields.filter((f) => f.group === g).map((f) => <FieldCard key={f.id} f={f} />)}
            </div>
          </div>
        ))
      ) : (
        <div style={S.grid}>
          {fields.map((f) => <FieldCard key={f.id} f={f} />)}
        </div>
      )}
    </div>
  );
}

function FieldCard({ f }) {
  return (
    <div style={S.card}>
      <div style={S.cardHead}>
        <span style={S.cardLabel}>{f.label}</span>
        <span style={S.cardHint}>{f.hint}</span>
      </div>
      <p style={S.cardHow}>{f.how}</p>
    </div>
  );
}

const S = {
  page: { minHeight: "100vh", background: PAPER, fontFamily: FONT, color: INK },
  header: { maxWidth: 720, margin: "0 auto", padding: "48px 28px 8px" },
  eyebrow: { textTransform: "uppercase", fontSize: 11, letterSpacing: "1.5px", fontWeight: 700, color: ORANGE, margin: "0 0 8px" },
  h1: { fontSize: 30, fontWeight: 800, margin: "0 0 12px" },
  body: { fontSize: 14.5, lineHeight: 1.6, color: "#6B6760", margin: 0 },
  tabs: { display: "flex", gap: 8, maxWidth: 1100, margin: "24px auto 8px", padding: "0 28px" },
  tab: { border: "1px solid #D9D5CE", background: "#fff", color: CHAR, borderRadius: 999, padding: "8px 16px", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: FONT },
  tabOn: { background: BLUE, color: "#fff", border: `1px solid ${BLUE}` },
  group: { maxWidth: 1100, margin: "0 auto", padding: "16px 28px 0" },
  groupTitle: { fontSize: 13, fontWeight: 700, color: CHAR, opacity: 0.8, margin: "0 0 10px" },
  grid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 14, marginBottom: 8 },
  card: { background: "#fff", border: "1px solid #E2DED7", borderRadius: 12, padding: 16 },
  cardHead: { display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8, marginBottom: 6 },
  cardLabel: { fontWeight: 700, fontSize: 14.5, color: INK },
  cardHint: { fontSize: 11.5, color: "#8B8780" },
  cardHow: { fontSize: 13, lineHeight: 1.6, color: "#5A5650", margin: 0 },
};
