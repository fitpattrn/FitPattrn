import { ORANGE, CHAR, PAPER, INK, FONT } from "@/lib/theme";

const FAQS = [
  {
    q: "What fabric should I use?",
    a: "Every FitPattrn pattern is drafted for non-stretch (woven) fabric — cotton, linen, twill, and similar. It is not drafted for knits or stretch fabric; using a stretch fabric will change the fit.",
  },
  {
    q: "How do I print and assemble the pattern?",
    a: "The PDF is tiled across multiple A4 sheets. Print at 100% / \"no scaling\" — the cover page includes a 50mm test square so you can confirm your printer didn't rescale anything. Trim each sheet to the printed margin, then tape the sheets together matching the overlap edges and the page grid shown in the footer of each sheet.",
  },
  {
    q: "What measurements do I need?",
    a: "A skirt needs 4 measurements; a bodice needs 11, since it's a more fitted garment. Every field in the form has a \"how to measure\" explainer, and the full list is on the Size guide page.",
  },
  {
    q: "What if I mistype a measurement, or my size changes?",
    a: "Just go back to /create, adjust the numbers, and generate again. Each pattern is drafted fresh from whatever you enter — there's no saved \"account size\" to update.",
  },
  {
    q: "How accurate is the free trial?",
    a: "The free trial is the same draft as the paid pattern, watermarked and limited to a preview of the first few sheets so you can check the fit and layout before paying.",
  },
  {
    q: "What payment methods are accepted?",
    a: "Checkout is handled by PayMongo and accepts cards (Visa, Mastercard, JCB, Amex), GCash, Maya, GrabPay, QRPh, and online banking.",
  },
  {
    q: "Can I get a refund?",
    a: "Because each pattern is generated on demand from your own measurements, we don't offer refunds once a paid pattern has been downloaded. If something went wrong with your download or payment, contact us and we'll sort it out.",
  },
];

export default function FAQ() {
  return (
    <div style={S.page}>
      <div style={S.header}>
        <p style={S.eyebrow}>FAQ</p>
        <h1 style={S.h1}>Questions & answers</h1>
      </div>
      <div style={S.list}>
        {FAQS.map((f) => (
          <div key={f.q} style={S.item}>
            <h3 style={S.q}>{f.q}</h3>
            <p style={S.a}>{f.a}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

const S = {
  page: { minHeight: "100vh", background: PAPER, fontFamily: FONT, color: INK },
  header: { maxWidth: 720, margin: "0 auto", padding: "48px 28px 8px" },
  eyebrow: { textTransform: "uppercase", fontSize: 11, letterSpacing: "1.5px", fontWeight: 700, color: ORANGE, margin: "0 0 8px" },
  h1: { fontSize: 30, fontWeight: 800, margin: 0 },
  list: { maxWidth: 720, margin: "24px auto 0", padding: "0 28px 56px", display: "flex", flexDirection: "column", gap: 20 },
  item: { background: "#fff", border: "1px solid #E2DED7", borderRadius: 12, padding: "18px 20px" },
  q: { fontSize: 15.5, fontWeight: 700, margin: "0 0 8px", color: INK },
  a: { fontSize: 13.5, lineHeight: 1.65, color: "#5A5650", margin: 0 },
};
