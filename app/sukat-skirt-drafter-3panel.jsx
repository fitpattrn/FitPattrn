import { useState, useMemo } from "react";

// ---------- eighths ----------
function parseEighths(str) {
  if (str == null) return NaN;
  const s = String(str).trim();
  if (s === "") return NaN;
  const mx = s.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mx) return +mx[1] + +mx[2] / +mx[3];
  const fr = s.match(/^(\d+)\/(\d+)$/);
  if (fr) return +fr[1] / +fr[2];
  const num = parseFloat(s);
  return isNaN(num) ? NaN : num;
}
function f8(val) {
  if (val == null || isNaN(val)) return "—";
  const neg = val < 0; let v = Math.abs(val);
  let w = Math.floor(v), e = Math.round((v - w) * 8);
  if (e === 8) { w++; e = 0; }
  const out = e === 0 ? `${w}` : w === 0 ? `${e}/8` : `${w} ${e}/8`;
  return (neg ? "-" : "") + out;
}

const C = {
  paper: "#f3f0e9", ink: "#20211d", blue: "#2e4a6b", red: "#b23a2e",
  tape: "#b08d4f", soft: "#6a6b60", rule: "#dcd7ca", paper2: "#eae5d8", grid: "#e3ddd0", green: "#4a6b3f",
};
const mono = "'Space Mono', ui-monospace, Menlo, monospace";
const sans = "'Space Grotesk', system-ui, sans-serif";
const serif = "'Fraunces', Georgia, serif";

// A4 geometry (inches)
const A4 = { w: 8.2677, h: 11.6929, margin: 0.3937 };
const PRINT_W = A4.w - A4.margin * 2;
const PRINT_H = A4.h - A4.margin * 2;
const OVERLAP = 0.5;
const TILE_W = PRINT_W - OVERLAP;
const TILE_H = PRINT_H - OVERLAP;

// seam allowances (inches) — from notes
const SA = { waist: 0.25, side: 0.5, cb: 0.75, hem: 1.25 };
const ZIP_DEFAULT = 8;

const INPUTS = [
  ["waist", "Waist", "smallest circ. of upper body", "28"],
  ["hips", "Hips", "biggest circ., 8 4/8\" below waist", "37 4/8"],
  ["bustDist", "Bust Distance", "nipple to nipple (front dart)", "7"],
  ["skirtLen", "Skirt Length", "waist → hem at the side", "22"],
  ["zip", "Zipper Length", "down the CB seam (min 8\")", "8"],
];

export default function SkirtDrafter3Panel() {
  const [v, setV] = useState({});
  const [client, setClient] = useState("");
  const [drafted, setDrafted] = useState(false);
  const [printMode, setPrintMode] = useState(false);
  const [piece, setPiece] = useState("finished"); // which preview shows
  const set = (k) => (e) => { setV({ ...v, [k]: e.target.value }); setDrafted(false); };
  const n = (k) => parseEighths(v[k]);

  const m = useMemo(() => {
    const waist = n("waist"), hips = n("hips"), bustDist = n("bustDist"), skirtLen = n("skirtLen");
    let zip = n("zip"); if (isNaN(zip) || zip < ZIP_DEFAULT) zip = ZIP_DEFAULT;
    const halfHip = (hips + 1) / 2, quarterHip = halfHip / 2;
    const quarterW = (waist + 1) / 2 / 2;
    return {
      waist, hips, bustDist, skirtLen, zip,
      halfHip, quarterHip, quarterW,
      hipLine: 8.5,
      frontHip: quarterHip - 0.25, backHip: quarterHip + 0.25, ncb: 0.5,
      backDartOpen: 1.25, backDartDepth: 5.75,
      frontDartOpen: 0.75, frontDartDepth: 3.5, frontDartLoc: bustDist / 2,
      backWaistRaise: 1.25, frontWaistRaise: 1.5,
      // folded pleat (kick pleat) at CB hem — only if length > 16"
      pleat: skirtLen > 16,
      pleatTop: 16,          // square down 16" from CB waist
      pleatWidth: 2,         // square out 2"
      pleatDiag: 0.75,       // 6/8" diagonal at top corner
    };
  }, [v]);

  // each PIECE has its own net width/height + allowance box
  const pieces = useMemo(() => {
    if (isNaN(m.quarterHip)) return {};
    const height = m.skirtLen;
    // FRONT: net width = quarter hip (CF on fold, side seam at right). Fold edge no SA.
    const front = {
      key: "front", title: "FRONT", cut: "Cut 1 on fold (CF)", color: C.blue,
      net: { w: m.quarterHip, h: height },
      sa: { left: 0, right: SA.side, top: SA.waist, bottom: SA.hem }, // left = CF fold (no SA)
      foldEdge: "left", zipEdge: null,
    };
    // BACK: net width = quarter hip (CB seam at left w/ zipper, side at right). CB gets 6/8.
    // If pleat applies, the CB hem extends pleatWidth beyond CB — add to left allowance.
    const back = {
      key: "back", title: "BACK", cut: "Cut 2 (CB seam + zip)", color: C.red,
      net: { w: m.quarterHip, h: height },
      sa: { left: SA.cb + (m.pleat ? m.pleatWidth : 0), right: SA.side, top: SA.waist, bottom: SA.hem },
      foldEdge: null, zipEdge: "left",
    };
    const withTiles = (p) => {
      const totalW = p.net.w + p.sa.left + p.sa.right;
      const totalH = p.net.h + p.sa.top + p.sa.bottom + m.frontWaistRaise; // headroom for raised side
      return { ...p, totalW, totalH, cols: Math.ceil(totalW / TILE_W), rows: Math.ceil(totalH / TILE_H) };
    };
    return { front: withTiles(front), back: withTiles(back) };
  }, [m]);

  const ready = ["waist", "hips", "bustDist", "skirtLen"].every((k) => !isNaN(n(k)));
  const totalSheets = ready && pieces.front ? pieces.front.cols * pieces.front.rows + pieces.back.cols * pieces.back.rows : 0;

  return (
    <div style={{ background: C.paper, minHeight: "100vh", fontFamily: sans, color: C.ink,
      backgroundImage: `linear-gradient(${C.rule} 1px,transparent 1px),linear-gradient(90deg,${C.rule} 1px,transparent 1px)`,
      backgroundSize: "46px 46px", paddingBottom: "4rem" }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Fraunces:ital,wght@0,400;1,400&family=Space+Grotesk:wght@300;400;500&family=Space+Mono:wght@400;700&display=swap');
        input::placeholder{color:#b3ad9f}
        .ci:focus{outline:none;background:#fff;box-shadow:inset 0 -2px 0 ${C.blue}}
        @media print{ @page{size:A4;margin:0} }
      `}</style>

      {/* SCREEN */}
      <div style={{ display: printMode ? "none" : "block" }}>
        <div style={{ borderBottom: `1.5px solid ${C.ink}`, padding: "2.4rem 1.5rem 1.6rem", maxWidth: 1080, margin: "0 auto" }}>
          <div style={{ fontFamily: mono, fontSize: ".62rem", letterSpacing: ".26em", textTransform: "uppercase", color: C.blue, marginBottom: ".7rem" }}>
            Sukat · Pattern Drafter · 2-Dart Basic Skirt · 3 Panels · A4
          </div>
          <h1 style={{ fontFamily: serif, fontWeight: 400, fontSize: "2.5rem", lineHeight: 1.04, margin: "0 0 .5rem" }}>
            Draft your <em style={{ color: C.blue }}>skirt</em>.
          </h1>
          <p style={{ color: C.soft, fontSize: ".92rem", maxWidth: "62ch", margin: 0 }}>
            Front cut 1 on fold, back cut 2 with a center-back zipper. Pieces print separately on A4 at true 1:1, seam allowance included.
          </p>
        </div>

        <div style={{ maxWidth: 1080, margin: "1.6rem auto 0", padding: "0 1.5rem", display: "grid", gridTemplateColumns: "330px 1fr", gap: "1.8rem", alignItems: "start" }}>
          {/* input */}
          <div>
            <Label>Step 1 · Measurements</Label>
            <div style={{ background: "#fff", border: `1.5px solid ${C.ink}`, padding: "1.2rem 1.3rem" }}>
              {INPUTS.map(([k, label, hint, ph]) => (
                <label key={k} style={{ display: "block", padding: ".55rem 0", borderBottom: `1px solid ${C.rule}` }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: ".6rem" }}>
                    <span style={{ fontSize: ".9rem", fontWeight: 500 }}>{label}</span>
                    <span style={{ display: "flex", alignItems: "center", gap: ".4rem" }}>
                      <input className="ci" value={v[k] || ""} onChange={set(k)} placeholder={ph}
                        style={{ width: 78, fontFamily: mono, fontSize: ".92rem", textAlign: "right", border: "none", borderBottom: `1.5px solid ${C.ink}`, background: "transparent", padding: "5px 4px", color: C.ink }} />
                      <span style={{ fontFamily: mono, fontSize: ".66rem", color: C.blue }}>in</span>
                    </span>
                  </div>
                  <span style={{ fontSize: ".68rem", color: C.soft }}>{hint}</span>
                </label>
              ))}
              <input value={client} onChange={(e) => setClient(e.target.value)} placeholder="Client / pattern name…"
                style={{ marginTop: ".9rem", fontFamily: mono, fontSize: ".74rem", border: `1.5px solid ${C.rule}`, background: "transparent", padding: "8px 10px", width: "100%", color: C.ink, boxSizing: "border-box" }} />
              <button disabled={!ready} onClick={() => setDrafted(true)}
                style={{ marginTop: ".9rem", width: "100%", fontFamily: mono, fontSize: ".74rem", letterSpacing: ".12em", textTransform: "uppercase", fontWeight: 700, padding: "14px", border: "none", cursor: ready ? "pointer" : "not-allowed", background: ready ? C.ink : "#c9c3b4", color: C.paper }}>
                {drafted ? "↻ Redraft" : "Generate Pattern →"}
              </button>
            </div>

            {ready && drafted && (
              <div style={{ marginTop: "1.2rem" }}>
                <Label>Print Plan</Label>
                <div style={{ background: C.ink, color: C.paper, padding: "1rem 1.2rem", fontFamily: mono, fontSize: ".74rem" }}>
                  <Row l="FRONT (cut 1 on fold)" r={`${pieces.front.cols * pieces.front.rows} sheets`} />
                  <Row l="BACK (cut 2)" r={`${pieces.back.cols * pieces.back.rows} sheets`} />
                  <Row l="Total to print" r={`${totalSheets} A4`} hi />
                  <Row l="Zipper (CB seam)" r={`${f8(m.zip)} in`} />
                  <Row l="CB kick pleat" r={m.pleat ? "yes (length > 16\")" : "no"} />
                  <Row l="Scale" r="1 : 1 true size" />
                  <div style={{ fontSize: ".64rem", color: "#9a9b90", marginTop: ".5rem", lineHeight: 1.5 }}>
                    Allowances: waist {f8(SA.waist)} · side {f8(SA.side)} · CB {f8(SA.cb)} · hem {f8(SA.hem)}. Fold edge has none.
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* preview */}
          <div>
            <Label>Step 2 · Pattern{drafted ? "" : " — preview"}</Label>
            {drafted && (
              <div style={{ display: "flex", gap: ".5rem", marginBottom: ".8rem", flexWrap: "wrap" }}>
                {[["finished", "Finished Look"], ["front", "Front · on fold"], ["back", "Back · cut 2 + zip"]].map(([p, lbl]) => (
                  <button key={p} onClick={() => setPiece(p)} style={{
                    fontFamily: mono, fontSize: ".68rem", letterSpacing: ".1em", textTransform: "uppercase",
                    padding: "8px 16px", cursor: "pointer", border: `1.5px solid ${C.ink}`,
                    background: piece === p ? C.ink : "transparent", color: piece === p ? C.paper : C.ink,
                  }}>{lbl}</button>
                ))}
              </div>
            )}
            <div style={{ background: "#fff", border: `1.5px solid ${C.ink}`, boxShadow: `12px 12px 0 -2px ${C.blue}, 12px 12px 0 -1px ${C.ink}`, padding: "1.2rem", minHeight: 480 }}>
              {!drafted ? (
                <div style={{ height: 440, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: ".8rem", color: C.soft, textAlign: "center" }}>
                  <svg width="60" height="60" viewBox="0 0 60 60" fill="none" stroke={C.rule} strokeWidth="2"><rect x="8" y="8" width="44" height="44" /><line x1="8" y1="24" x2="52" y2="24" strokeDasharray="3 3" /></svg>
                  <div style={{ fontFamily: mono, fontSize: ".74rem", maxWidth: "32ch" }}>
                    {ready ? "Press Generate Pattern." : "Enter measurements to begin."}
                  </div>
                </div>
              ) : piece === "finished" ? (
                <FinishedLook m={m} client={client} />
              ) : (
                <PiecePreview piece={pieces[piece]} m={m} client={client} />
              )}
            </div>
            {drafted && (
              <div style={{ display: "flex", gap: ".7rem", marginTop: "1rem", flexWrap: "wrap" }}>
                <button onClick={() => { setPrintMode(true); setTimeout(() => { window.print(); setPrintMode(false); }, 100); }} style={btn(true)}>Print all {totalSheets} A4 sheets</button>
                <button onClick={() => { setV({}); setClient(""); setDrafted(false); }} style={btn(false)}>Clear</button>
              </div>
            )}
          </div>
        </div>

        <div style={{ maxWidth: 1080, margin: "1.6rem auto 0", padding: "0 1.5rem", fontFamily: mono, fontSize: ".6rem", letterSpacing: ".1em", color: C.soft }}>
          SUKAT — A YNA ALBA CREATIONS STUDIO · 3-PANEL SKIRT · FRONT ON FOLD · BACK ×2 + ZIP · A4 1:1
        </div>
      </div>

      {/* PRINT: cover (finished look) → front pages → back pages, continuous numbering */}
      {drafted && printMode && (
        <div>
          {(() => {
            const order = ["front", "back"];
            const total = totalSheets + 1; // +1 cover
            const out = [<FinishedPage key="cover" m={m} client={client} pageNum={1} totalPages={total} pieces={pieces} totalSheets={totalSheets} />];
            let pg = 1;
            order.forEach((pk) => {
              const p = pieces[pk];
              for (let r = 0; r < p.rows; r++)
                for (let c = 0; c < p.cols; c++) {
                  pg += 1;
                  out.push(<PiecePage key={`${pk}-${r}-${c}`} piece={p} m={m} row={r} col={c} client={client} pageNum={pg} totalPages={total} />);
                }
            });
            return out;
          })()}
        </div>
      )}
    </div>
  );
}

// ---------- screen preview of one piece with tile overlay ----------
function PiecePreview({ piece, m, client }) {
  const S = 12;
  const totalW = piece.cols * TILE_W, totalH = piece.rows * TILE_H;
  return (
    <div>
      <svg viewBox={`0 0 ${totalW * S} ${totalH * S}`} width="100%" style={{ display: "block", background: "#fbfaf6" }}>
        <PieceGeometry piece={piece} m={m} S={S} ox={0.3} oy={0.3} showLabels />
        {Array.from({ length: piece.rows }).map((_, r) =>
          Array.from({ length: piece.cols }).map((_, c) => (
            <g key={`${r}-${c}`}>
              <rect x={c * TILE_W * S} y={r * TILE_H * S} width={TILE_W * S} height={TILE_H * S} fill="none" stroke={C.blue} strokeWidth="1" strokeDasharray="4 3" opacity="0.65" />
              <text x={c * TILE_W * S + TILE_W * S / 2} y={r * TILE_H * S + TILE_H * S / 2} textAnchor="middle" dominantBaseline="central" style={{ fontFamily: serif, fontSize: 46, fill: C.blue, opacity: 0.13 }}>{r * piece.cols + c + 1}</text>
            </g>
          ))
        )}
      </svg>
      <p style={{ fontFamily: mono, fontSize: ".66rem", color: C.soft, marginTop: ".7rem", lineHeight: 1.5 }}>
        <b style={{ color: piece.color }}>{piece.title}</b> · {piece.cut} · {piece.cols * piece.rows} sheets.
        Solid line = cut line (with allowance). Inner dashed = stitch line. Small V-marks = connecting notches (match them when joining). {piece.foldEdge ? "Green CF edge = place on fold, do not cut (gives full front)." : "CB edge = seam, cut 2; red line = zipper; notches at zip stop (7\" below NCB) and lining (4/8\" below)."}
      </p>
    </div>
  );
}

// ---------- one A4 print page ----------
function PiecePage({ piece, m, row, col, client, pageNum, totalPages }) {
  const S = 96;
  const pageW = A4.w * S, pageH = A4.h * S;
  const winX = col * TILE_W, winY = row * TILE_H;
  const ox = A4.margin - winX + 0.3; // +0.3 inset of piece within its layout
  const oy = A4.margin - winY + 0.3;
  const isFirst = pageNum === 1;

  return (
    <div style={{ width: `${A4.w}in`, height: `${A4.h}in`, pageBreakAfter: "always", position: "relative", overflow: "hidden", background: "#fff" }}>
      <svg width={`${A4.w}in`} height={`${A4.h}in`} viewBox={`0 0 ${pageW} ${pageH}`}>
        <rect x={A4.margin * S} y={A4.margin * S} width={PRINT_W * S} height={PRINT_H * S} fill="none" stroke="#cccccc" strokeWidth="1" />
        <rect x={A4.margin * S} y={A4.margin * S} width={TILE_W * S} height={TILE_H * S} fill="none" stroke={C.blue} strokeWidth="1.2" strokeDasharray="6 4" />
        {[[A4.margin, A4.margin], [A4.margin + TILE_W, A4.margin], [A4.margin, A4.margin + TILE_H], [A4.margin + TILE_W, A4.margin + TILE_H]].map(([tx, ty], i) => (
          <path key={i} d={`M ${tx * S - 6} ${ty * S} L ${tx * S + 6} ${ty * S} M ${tx * S} ${ty * S - 6} L ${tx * S} ${ty * S + 6}`} stroke={C.blue} strokeWidth="1" />
        ))}

        {/* watermark page number */}
        <text x={A4.margin * S + TILE_W * S / 2} y={A4.margin * S + TILE_H * S / 2} textAnchor="middle" dominantBaseline="central" style={{ fontFamily: serif, fontSize: 320, fill: piece.color, opacity: 0.07 }}>{pageNum}</text>

        <clipPath id={`clip-${pageNum}`}><rect x={A4.margin * S} y={A4.margin * S} width={PRINT_W * S} height={PRINT_H * S} /></clipPath>
        <g clipPath={`url(#clip-${pageNum})`}>
          <PieceGeometry piece={piece} m={m} S={S} ox={ox} oy={oy} showLabels />
        </g>

        {isFirst && (
          <g>
            <rect x={A4.margin * S + 8} y={A4.margin * S + 8} width={2 * S} height={2 * S} fill="none" stroke={C.green} strokeWidth="1.5" />
            <text x={A4.margin * S + 8 + S} y={A4.margin * S + 8 + S} textAnchor="middle" dominantBaseline="central" style={{ fontFamily: mono, fontSize: 11, fill: C.green }}>2&quot;</text>
            <text x={A4.margin * S + 8} y={A4.margin * S + 2 * S + 26} style={{ fontFamily: mono, fontSize: 10, fill: C.green }}>Measure — print at 100%</text>
          </g>
        )}

        <text x={pageW - A4.margin * S} y={A4.margin * S - 8} textAnchor="end" style={{ fontFamily: mono, fontSize: 12, fill: C.ink, fontWeight: 700 }}>
          PAGE {pageNum} / {totalPages} · {piece.title} R{row + 1}C{col + 1}
        </text>
        <text x={A4.margin * S} y={pageH - A4.margin * S + 18} style={{ fontFamily: mono, fontSize: 9, fill: C.soft }}>
          SUKAT · {client || "Basic Skirt"} · {piece.title} · {piece.cut} · tape on dashed line
        </text>
      </svg>
    </div>
  );
}

// ---------- finished garment: front + back technical drawing ----------
function SkirtCroquis({ x, y, w, h, view, m, color }) {
  // Draw a simple A-line/straight skirt silhouette as a technical flat.
  // view: 'front' | 'back'. Coordinates are local px.
  const waistW = w * 0.62;        // waist narrower than hip
  const hipW = w * 0.86;
  const hemW = w;                 // straight-ish, slight flare
  const cx = x + w / 2;
  const yWaist = y;
  const yHip = y + h * 0.34;
  const yHem = y + h;
  const lx = (ww) => cx - ww / 2, rx = (ww) => cx + ww / 2;

  const body = `M ${lx(waistW)} ${yWaist}
    C ${lx(waistW) - 2} ${yHip - (yHip - yWaist) * 0.4} ${lx(hipW)} ${yHip - 6} ${lx(hipW)} ${yHip}
    L ${lx(hemW)} ${yHem}
    L ${rx(hemW)} ${yHem}
    L ${rx(hipW)} ${yHip}
    C ${rx(hipW)} ${yHip - 6} ${rx(waistW) + 2} ${yHip - (yHip - yWaist) * 0.4} ${rx(waistW)} ${yWaist}
    Z`;

  return (
    <g>
      {/* waistband */}
      <rect x={lx(waistW)} y={yWaist - 9} width={waistW} height={9} fill="#fff" stroke={C.ink} strokeWidth="1.4" />
      {/* body */}
      <path d={body} fill="#fff" stroke={C.ink} strokeWidth="1.6" strokeLinejoin="round" />
      {/* hip guide */}
      <line x1={lx(hipW)} y1={yHip} x2={rx(hipW)} y2={yHip} stroke={C.blue} strokeWidth="0.8" strokeDasharray="4 3" opacity="0.55" />

      {view === "front" ? (
        <>
          {/* CF fold line (center, no seam) */}
          <line x1={cx} y1={yWaist - 9} x2={cx} y2={yHem} stroke={C.green} strokeWidth="1" strokeDasharray="2 3" />
          <text x={cx} y={yHem + 14} textAnchor="middle" style={{ fontFamily: mono, fontSize: 8, fill: C.green }}>CF · fold</text>
          {/* two darts each side */}
          {[-1, 1].map((s, i) => [0.18, 0.36].map((off, j) => (
            <line key={`${i}-${j}`} x1={cx + s * waistW * off} y1={yWaist} x2={cx + s * waistW * off} y2={yWaist + h * 0.18} stroke={C.soft} strokeWidth="0.8" />
          )))}
        </>
      ) : (
        <>
          {/* CB seam + zipper */}
          <line x1={cx} y1={yWaist - 9} x2={cx} y2={yHem} stroke={C.ink} strokeWidth="1.2" />
          {/* zipper teeth hint from waist down */}
          <line x1={cx} y1={yWaist - 9} x2={cx} y2={yWaist + (h * 0.34) * (m.zip / m.skirtLen)} stroke={C.red} strokeWidth="2.2" />
          {Array.from({ length: 8 }).map((_, k) => {
            const zy = yWaist + (h * 0.34) * (m.zip / m.skirtLen) * (k / 8);
            return <line key={k} x1={cx - 2.5} y1={zy} x2={cx + 2.5} y2={zy} stroke={C.red} strokeWidth="0.7" />;
          })}
          <text x={cx + 6} y={yWaist + 18} style={{ fontFamily: mono, fontSize: 8, fill: C.red }}>zip {f8(m.zip)}"</text>
          <text x={cx} y={yHem + 14} textAnchor="middle" style={{ fontFamily: mono, fontSize: 8, fill: C.ink }}>CB · seam</text>
          {/* kick pleat at CB hem */}
          {m.pleat && (() => {
            const pY = yWaist + (yHem - yWaist) * (m.pleatTop / m.skirtLen);
            return (
              <g>
                <path d={`M ${cx - 9} ${pY} L ${cx} ${pY} L ${cx} ${yHem} L ${cx - 9} ${yHem} Z`} fill={C.red} fillOpacity="0.1" stroke={C.red} strokeWidth="1" />
                <text x={cx - 13} y={(pY + yHem) / 2} textAnchor="end" style={{ fontFamily: mono, fontSize: 7, fill: C.red }}>pleat</text>
              </g>
            );
          })()}
          {/* one dart each side */}
          {[-1, 1].map((s, i) => (
            <line key={i} x1={cx + s * waistW * 0.26} y1={yWaist} x2={cx + s * waistW * 0.26} y2={yWaist + h * 0.26} stroke={C.soft} strokeWidth="0.8" />
          ))}
        </>
      )}
      {/* side seam labels */}
      <text x={lx(hipW) - 6} y={yHip} textAnchor="end" style={{ fontFamily: mono, fontSize: 7.5, fill: C.soft }}>side</text>
      {/* view caption */}
      <text x={cx} y={yWaist - 18} textAnchor="middle" style={{ fontFamily: serif, fontSize: 14, fill: color }}>{view === "front" ? "FRONT" : "BACK"}</text>
    </g>
  );
}

function FinishedLook({ m, client }) {
  return (
    <div>
      <svg viewBox="0 0 520 360" width="100%" style={{ display: "block", background: "#fbfaf6" }}>
        <SkirtCroquis x={70} y={70} w={140} h={230} view="front" m={m} color={C.blue} />
        <SkirtCroquis x={310} y={70} w={140} h={230} view="back" m={m} color={C.red} />
        <text x={260} y={36} textAnchor="middle" style={{ fontFamily: serif, fontSize: 18, fill: C.ink }}>Finished Skirt</text>
        <text x={260} y={52} textAnchor="middle" style={{ fontFamily: mono, fontSize: 9, fill: C.soft }}>2-dart basic skirt · waist {f8(m.waist)} · hip {f8(m.hips)} · length {f8(m.skirtLen)}</text>
      </svg>
      <p style={{ fontFamily: mono, fontSize: ".66rem", color: C.soft, marginTop: ".7rem", lineHeight: 1.55 }}>
        This is what you're making. <b style={{ color: C.blue }}>Front</b> is one smooth panel (CF on the fold, two darts each side).
        <b style={{ color: C.red }}> Back</b> has a center seam with the <b style={{ color: C.red }}>{f8(m.zip)}" zipper</b> and one dart each side. The two meet at the side seams.
      </p>
    </div>
  );
}

function FinishedPage({ m, client, pageNum, totalPages, pieces, totalSheets }) {
  const S = 96;
  const pageW = A4.w * S, pageH = A4.h * S;
  return (
    <div style={{ width: `${A4.w}in`, height: `${A4.h}in`, pageBreakAfter: "always", position: "relative", overflow: "hidden", background: "#fff" }}>
      <svg width={`${A4.w}in`} height={`${A4.h}in`} viewBox={`0 0 ${pageW} ${pageH}`}>
        <rect x={A4.margin * S} y={A4.margin * S} width={PRINT_W * S} height={PRINT_H * S} fill="none" stroke="#cccccc" strokeWidth="1" />
        {/* title */}
        <text x={pageW / 2} y={A4.margin * S + 50} textAnchor="middle" style={{ fontFamily: serif, fontSize: 40, fill: C.ink }}>Finished Skirt</text>
        <text x={pageW / 2} y={A4.margin * S + 78} textAnchor="middle" style={{ fontFamily: mono, fontSize: 13, fill: C.soft }}>{client || "Basic 2-Dart Skirt"} · waist {f8(m.waist)} · hip {f8(m.hips)} · length {f8(m.skirtLen)}</text>

        {/* two big croquis */}
        <g transform={`translate(${pageW * 0.07}, ${A4.margin * S + 130}) scale(1.7)`}>
          <SkirtCroquis x={20} y={20} w={150} h={250} view="front" m={m} color={C.blue} />
        </g>
        <g transform={`translate(${pageW * 0.5}, ${A4.margin * S + 130}) scale(1.7)`}>
          <SkirtCroquis x={20} y={20} w={150} h={250} view="back" m={m} color={C.red} />
        </g>

        {/* legend */}
        <g transform={`translate(${A4.margin * S}, ${pageH - A4.margin * S - 150})`}>
          <text x="0" y="0" style={{ fontFamily: mono, fontSize: 12, fill: C.ink, fontWeight: 700 }}>HOW THE PIECES BECOME THE SKIRT</text>
          <text x="0" y="24" style={{ fontFamily: sans, fontSize: 12, fill: C.ink }}>• FRONT — cut 1 on the fold (CF). Opens into one full front panel with two darts each side.</text>
          <text x="0" y="46" style={{ fontFamily: sans, fontSize: 12, fill: C.ink }}>• BACK — cut 2 (mirror pair). Seam them at center back, leaving the top {f8(m.zip)}" open for the zipper.</text>
          {m.pleat && <text x="0" y="64" style={{ fontFamily: sans, fontSize: 12, fill: C.red }}>• KICK PLEAT — at the CB hem, a folded pleat (from 16" below waist to hem) lets you walk. Fold and stitch per the diagonal.</text>}
          <text x="0" y={m.pleat ? 86 : 68} style={{ fontFamily: sans, fontSize: 12, fill: C.ink }}>• Join front to backs at the side seams. Attach waistband, hem the bottom.</text>
          <text x="0" y={m.pleat ? 108 : 90} style={{ fontFamily: mono, fontSize: 10, fill: C.soft }}>Seam allowances included on pattern: waist {f8(SA.waist)} · side {f8(SA.side)} · CB {f8(SA.cb)} · hem {f8(SA.hem)}.</text>
          <text x="0" y={m.pleat ? 126 : 108} style={{ fontFamily: mono, fontSize: 10, fill: C.soft }}>Pattern prints on the next {totalSheets} sheets (FRONT then BACK). Tape by page number.</text>
        </g>

        <text x={pageW - A4.margin * S} y={A4.margin * S - 8} textAnchor="end" style={{ fontFamily: mono, fontSize: 12, fill: C.ink, fontWeight: 700 }}>PAGE {pageNum} / {totalPages} · COVER</text>
        <text x={A4.margin * S} y={pageH - A4.margin * S + 18} style={{ fontFamily: mono, fontSize: 9, fill: C.soft }}>SUKAT · finished-garment reference · not to scale</text>
      </svg>
    </div>
  );
}


function PieceGeometry({ piece, m, S, ox, oy, showLabels }) {
  const px = (i) => (ox + i) * S;
  const py = (i) => (oy + i) * S;
  const sa = piece.sa;
  // net box origin (allowance offsets it)
  const nx0 = sa.left;            // net left
  const nx1 = sa.left + piece.net.w; // net right (side seam)
  const topPad = sa.top + m.frontWaistRaise; // leave headroom for raised side waist
  const ny0 = topPad;            // net top (waist at CB/CF)
  const yHip = topPad + m.hipLine;
  const yHem = topPad + m.skirtLen;

  // cut box (allowance perimeter)
  const cx0 = nx0 - sa.left, cx1 = nx1 + sa.right;
  const cyTop = ny0 - sa.top, cyBot = yHem + sa.bottom;

  const isFront = piece.key === "front";
  const foldX = nx0;             // front: left edge = fold ; back: left edge = CB seam
  const sideX = nx1;
  const txt = { fontFamily: mono, fontSize: 9, fill: C.ink };

  // raised side waist
  const sideWaistY = ny0 - (isFront ? m.frontWaistRaise : m.backWaistRaise);

  // ---- notch helper: a V-cut on the cut line, pointing inward ----
  // edge: 'L'|'R'|'T'|'B' ; at = inches position along that edge (y for L/R, x for T/B)
  const notch = (edge, at, key, label) => {
    const d = 0.16; // notch size in inches
    let p1, p2, tip, lx, ly, anchor = "middle";
    if (edge === "R") { const X = cx1, Y = ny0 + at; p1 = [X, Y - d]; p2 = [X, Y + d]; tip = [X - d * 1.3, Y]; lx = X + 5; ly = Y + 3; anchor = "start"; }
    else if (edge === "L") { const X = cx0, Y = ny0 + at; p1 = [X, Y - d]; p2 = [X, Y + d]; tip = [X + d * 1.3, Y]; lx = X - 5; ly = Y + 3; anchor = "end"; }
    else if (edge === "B") { const X = nx0 + at, Y = cyBot; p1 = [X - d, Y]; p2 = [X + d, Y]; tip = [X, Y - d * 1.3]; lx = X; ly = Y + 11; }
    else { const X = nx0 + at, Y = cyTop; p1 = [X - d, Y]; p2 = [X + d, Y]; tip = [X, Y + d * 1.3]; lx = X; ly = Y - 5; }
    return (
      <g key={key}>
        <path d={`M ${px(p1[0])} ${py(p1[1])} L ${px(tip[0])} ${py(tip[1])} L ${px(p2[0])} ${py(p2[1])}`} fill="none" stroke={C.ink} strokeWidth="1.2" />
        {showLabels && label && <text x={px(lx)} y={py(ly)} textAnchor={anchor} style={{ fontFamily: mono, fontSize: 6.5, fill: C.soft }}>{label}</text>}
      </g>
    );
  };

  // dart x-positions (match the dart drawing below)
  const frontD1x = nx1 - m.frontDartLoc, frontD2x = (frontD1x + nx1) / 2 - 0.3;
  const backDx = nx0 + (nx1 - nx0) * 0.5;

  return (
    <g>
      {/* CUT LINE (outer, solid) */}
      <path d={`M ${px(cx0)} ${py(cyTop)} L ${px(cx1)} ${py(cyTop)} L ${px(cx1)} ${py(cyBot)} L ${px(cx0)} ${py(cyBot)} Z`} fill="#fff" stroke={C.ink} strokeWidth="1.5" />
      {showLabels && <text x={px(cx0) + 3} y={py(cyTop) - 4} style={{ ...txt, fontSize: 7.5, fill: C.soft }}>cut line (incl. allowance)</text>}

      {/* per-edge SEAM ALLOWANCE labels */}
      {showLabels && <>
        <text x={px((cx0 + cx1) / 2)} y={py(cyTop) + (sa.top * S * 0.5) / S * 0 + 9} textAnchor="middle" style={{ fontFamily: mono, fontSize: 6.5, fill: C.tape }}>waist SA {f8(sa.top)}</text>
        <text x={px((cx0 + cx1) / 2)} y={py(cyBot) - 5} textAnchor="middle" style={{ fontFamily: mono, fontSize: 6.5, fill: C.tape }}>hem SA {f8(sa.bottom)}</text>
        <text x={px(cx1) - 3} y={py((cyTop + cyBot) / 2)} textAnchor="end" style={{ fontFamily: mono, fontSize: 6.5, fill: C.tape }} transform={`rotate(90 ${px(cx1) - 3} ${py((cyTop + cyBot) / 2)})`}>side SA {f8(sa.right)}</text>
        {!isFront && <text x={px(cx0) + 3} y={py((cyTop + cyBot) / 2)} textAnchor="start" style={{ fontFamily: mono, fontSize: 6.5, fill: C.tape }} transform={`rotate(-90 ${px(cx0) + 3} ${py((cyTop + cyBot) / 2)})`}>CB SA {f8(sa.left)}</text>}
      </>}

      {/* CONNECTING NOTCHES */}
      {/* hip notch — both side edges at hip line */}
      {notch("R", m.hipLine, "hip-r", "hip")}
      {!isFront && notch("L", m.hipLine, "hip-l", "hip")}
      {/* original hem notch — mark true hem line on side edge (above hem allowance) */}
      {notch("R", m.skirtLen, "hem-r", "hem")}
      {!isFront && notch("L", m.skirtLen, "hem-l", "hem")}
      {/* dart-location + opening notches at the waist edge */}
      {isFront ? <>
        {notch("T", frontD1x - m.frontDartOpen / 2, "fd1a")}
        {notch("T", frontD1x + m.frontDartOpen / 2, "fd1b", "dart 1")}
        {notch("T", frontD2x - m.frontDartOpen / 2, "fd2a")}
        {notch("T", frontD2x + m.frontDartOpen / 2, "fd2b", "dart 2")}
      </> : <>
        {notch("T", backDx - m.backDartOpen / 2, "bda")}
        {notch("T", backDx + m.backDartOpen / 2, "bdb", "dart")}
        {/* zipper notch — 7" below NCB on CB edge */}
        {notch("L", 7, "zip-notch", "zip 7\"")}
        {/* lining notch — 4/8 below zipper notch */}
        {notch("L", 7.5, "lin-notch", "lining")}
      </>}

      {/* hip line */}
      <line x1={px(nx0)} y1={py(yHip)} x2={px(nx1)} y2={py(yHip)} stroke={C.blue} strokeWidth="1" strokeDasharray="5 3" />
      {showLabels && <text x={px(nx1) + 3} y={py(yHip) + 3} style={{ fontFamily: mono, fontSize: 8, fill: C.blue, fontWeight: 700 }}>HIP</text>}

      {/* STITCH LINE (net) verticals + hem */}
      <line x1={px(nx0)} y1={py(ny0)} x2={px(nx0)} y2={py(yHem)} stroke={isFront ? C.green : C.ink} strokeWidth={isFront ? 2.4 : 1.4} />
      <line x1={px(nx1)} y1={py(ny0)} x2={px(nx1)} y2={py(yHem)} stroke={C.ink} strokeWidth="1.4" />
      <line x1={px(nx0)} y1={py(yHem)} x2={px(nx1)} y2={py(yHem)} stroke={C.ink} strokeWidth="1.4" />
      {/* waistline + side waist curve */}
      <line x1={px(nx0)} y1={py(ny0)} x2={px(nx1)} y2={py(ny0)} stroke={C.ink} strokeWidth="0.6" strokeDasharray="2 2" opacity="0.45" />
      <path d={`M ${px(nx0)} ${py(ny0)} Q ${px((nx0 + nx1) / 2)} ${py(ny0 - 0.4)} ${px(nx1)} ${py(sideWaistY)} L ${px(nx1)} ${py(yHip)}`} fill="none" stroke={piece.color} strokeWidth="1.6" />

      {/* FOLD callout (front) or CB seam + ZIPPER (back) */}
      {isFront && showLabels && (
        <text x={px(nx0) - 6} y={py((ny0 + yHem) / 2)} transform={`rotate(-90 ${px(nx0) - 6} ${py((ny0 + yHem) / 2)})`} textAnchor="middle" style={{ fontFamily: mono, fontSize: 8.5, fill: C.green, fontWeight: 700 }}>CENTER FRONT — PLACE ON FOLD</text>
      )}
      {!isFront && (
        <>
          {showLabels && <text x={px(nx0) - 6} y={py((ny0 + yHem) / 2)} transform={`rotate(-90 ${px(nx0) - 6} ${py((ny0 + yHem) / 2)})`} textAnchor="middle" style={{ ...txt, fontSize: 8, fill: C.red, fontWeight: 700 }}>CENTER BACK — SEAM (CUT 2)</text>}
          {/* zipper: from waist down the CB by zip length */}
          <line x1={px(nx0) + 3} y1={py(ny0)} x2={px(nx0) + 3} y2={py(ny0 + m.zip)} stroke={C.red} strokeWidth="2.4" />
          {/* zipper stop notch */}
          <line x1={px(nx0) - 4} y1={py(ny0 + m.zip)} x2={px(nx0) + 10} y2={py(ny0 + m.zip)} stroke={C.red} strokeWidth="1.4" />
          {showLabels && <text x={px(nx0) + 8} y={py(ny0 + m.zip / 2)} style={{ fontFamily: mono, fontSize: 8, fill: C.red, fontWeight: 700 }} transform={`rotate(90 ${px(nx0) + 8} ${py(ny0 + m.zip / 2)})`} textAnchor="middle">ZIPPER {f8(m.zip)}"</text>}
          {showLabels && <text x={px(nx0) + 12} y={py(ny0 + m.zip) + 10} style={{ fontFamily: mono, fontSize: 7.5, fill: C.red }}>zip stop</text>}
        </>
      )}

      {/* FOLDED PLEAT (kick pleat) — back only, when length > 16" */}
      {!isFront && m.pleat && (() => {
        const pTop = ny0 + m.pleatTop;          // 16" below waist
        const pLeft = nx0 - m.pleatWidth;       // 2" beyond CB to the left
        const diagTop = pTop + m.pleatDiag;     // 6/8" down for diagonal
        return (
          <g>
            {/* pleat extension rectangle (left of CB, from pleat top to hem) */}
            <path d={`M ${px(nx0)} ${py(pTop)}
                       L ${px(pLeft)} ${py(diagTop)}
                       L ${px(pLeft)} ${py(yHem)}
                       L ${px(nx0)} ${py(yHem)} Z`}
              fill={C.red} fillOpacity="0.06" stroke={C.red} strokeWidth="1.3" />
            {/* diagonal from upper-left corner down 6/8 connecting to 16" mark on CB */}
            <line x1={px(nx0)} y1={py(pTop)} x2={px(pLeft)} y2={py(diagTop)} stroke={C.red} strokeWidth="1.3" />
            {/* fold line (center of pleat) */}
            <line x1={px(nx0 - m.pleatWidth / 2)} y1={py(diagTop)} x2={px(nx0 - m.pleatWidth / 2)} y2={py(yHem)} stroke={C.red} strokeWidth="0.7" strokeDasharray="3 3" />
            {showLabels && <>
              <text x={px(pLeft) + 2} y={py((pTop + yHem) / 2)} transform={`rotate(-90 ${px(pLeft) + 2} ${py((pTop + yHem) / 2)})`} textAnchor="middle" style={{ fontFamily: mono, fontSize: 7.5, fill: C.red, fontWeight: 700 }}>FOLDED PLEAT</text>
              <circle cx={px(nx0)} cy={py(pTop)} r="2" fill={C.red} />
              <text x={px(nx0) + 4} y={py(pTop) - 3} style={{ fontFamily: mono, fontSize: 7, fill: C.red }}>16" mark</text>
            </>}
          </g>
        );
      })()}

      {showLabels && <>
        <text x={px(nx1) + 14} y={py((ny0 + yHem) / 2)} transform={`rotate(90 ${px(nx1) + 14} ${py((ny0 + yHem) / 2)})`} textAnchor="middle" style={{ ...txt, fontSize: 8 }}>SIDE SEAM</text>
        <text x={px((nx0 + nx1) / 2)} y={py(yHem) + 13} style={txt} textAnchor="middle">hem</text>
      </>}

      {/* DARTS */}
      {isFront ? (() => {
        const d1x = nx1 - m.frontDartLoc, d2x = (d1x + nx1) / 2 - 0.3, half = m.frontDartOpen / 2, depth = m.frontDartDepth, topY = ny0 - 0.6;
        return [d1x, d2x].map((dx, i) => (
          <g key={i}>
            <line x1={px(dx - half)} y1={py(topY)} x2={px(dx)} y2={py(topY + depth)} stroke={C.ink} strokeWidth="1" />
            <line x1={px(dx + half)} y1={py(topY)} x2={px(dx)} y2={py(topY + depth)} stroke={C.ink} strokeWidth="1" />
            {showLabels && <text x={px(dx)} y={py(topY + depth) + 10} style={{ ...txt, fontSize: 7 }} textAnchor="middle">{i ? "2nd" : "1st"}</text>}
          </g>
        ));
      })() : (() => {
        const bx = nx0 + (nx1 - nx0) * 0.5, half = m.backDartOpen / 2, depth = m.backDartDepth, topY = ny0 - 0.5;
        return (
          <g>
            <line x1={px(bx - half)} y1={py(topY)} x2={px(bx)} y2={py(topY + depth)} stroke={C.ink} strokeWidth="1" />
            <line x1={px(bx + half)} y1={py(topY)} x2={px(bx)} y2={py(topY + depth)} stroke={C.ink} strokeWidth="1" />
            {showLabels && <text x={px(bx)} y={py(topY + depth) + 10} style={{ ...txt, fontSize: 7 }} textAnchor="middle">back dart</text>}
          </g>
        );
      })()}

      {/* grainline */}
      {(() => {
        const gx = (nx0 + nx1) / 2;
        return (
          <g stroke={C.soft} strokeWidth="1" fill="none">
            <line x1={px(gx)} y1={py(yHip + 0.4)} x2={px(gx)} y2={py(yHem - 0.4)} />
            <path d={`M ${px(gx) - 3} ${py(yHip + 0.9)} L ${px(gx)} ${py(yHip + 0.4)} L ${px(gx) + 3} ${py(yHip + 0.9)}`} />
            <path d={`M ${px(gx) - 3} ${py(yHem - 0.9)} L ${px(gx)} ${py(yHem - 0.4)} L ${px(gx) + 3} ${py(yHem - 0.9)}`} />
          </g>
        );
      })()}

      {/* piece tag */}
      {showLabels && <text x={px((nx0 + nx1) / 2)} y={py(yHip + 1.4)} style={{ fontFamily: serif, fontSize: 15, fill: piece.color }} textAnchor="middle">{piece.title}</text>}
      {showLabels && <text x={px((nx0 + nx1) / 2)} y={py(yHip + 2)} style={{ fontFamily: mono, fontSize: 8, fill: C.soft }} textAnchor="middle">{piece.cut}</text>}
    </g>
  );
}

// ---------- UI bits ----------
function Label({ children }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: ".8rem", margin: "0 0 .8rem" }}>
      <span style={{ fontFamily: mono, fontSize: ".64rem", letterSpacing: ".18em", textTransform: "uppercase", color: C.red }}>{children}</span>
      <span style={{ flex: 1, height: 1, background: C.rule }} />
    </div>
  );
}
function Row({ l, r, hi }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", padding: ".32rem 0", borderBottom: "1px solid rgba(243,240,233,.12)" }}>
      <span style={{ color: "#cdcabd" }}>{l}</span>
      <b style={{ color: hi ? C.tape : C.paper }}>{r}</b>
    </div>
  );
}
function btn(filled) {
  return { fontFamily: mono, fontSize: ".72rem", letterSpacing: ".12em", textTransform: "uppercase", fontWeight: 700, padding: "13px 24px", cursor: "pointer", border: `1.5px solid ${C.ink}`, background: filled ? C.ink : "transparent", color: filled ? C.paper : C.ink };
}
