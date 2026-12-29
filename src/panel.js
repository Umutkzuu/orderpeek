"use strict";
const { timeLabel } = require("./calls");
("use strict");
const escape = (s) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
function advice(r, tr) {
  const t = (en, tu) => (tr ? tu : en);
  if (r.hint === "memo")
    return t(
      "Cache each subproblem once. For Fibonacci, two running values give O(n) time and O(1) extra space.",
      "Her alt problemi bir kez çöz. Fibonacci için iki değişkenle O(n) zaman ve O(1) ek belleğe inebilirsin.",
    );
  if (r.time === "?") return "";
  if (r.hint === "lookup")
    return t(
      "If only membership matters, build a hash set once outside the loop. Two scans can become O(n) expected time with O(n) extra space. Check equality and duplicates.",
      "Sadece üyelik önemliyse döngüden önce bir hash kümesi oluştur. İç içe iki tarama ortalama O(n) zamana inebilir. Ek bellek O(n) olur. Eşitlik ve tekrarları kontrol et.",
    );
  if (r.time === "O(n^2)" && r.space === "O(n^2)")
    return t(
      "Keeping every pair already needs quadratic space. If only a count is needed, accumulate it without storing pairs.",
      "Tüm çiftleri tutmak karesel bellek gerektirir. Sadece sayı gerekiyorsa çiftleri saklamadan say.",
    );
  if (
    r.time === "O(n^2)" &&
    r.notes?.filter((n) => /Loop body|Döngü gövdesi/.test(n.reason)).length >= 2
  )
    return t(
      "Looking for matching pairs? Index the second input by key in a hash map. For a single match this can reduce O(n²) to expected O(n) with O(n) extra space.",
      "Eşleşen çift mi arıyorsun? İkinci diziyi anahtara göre bir hash tablosuna al. Tek eşleşme için O(n²), O(n) ek bellekle ortalama O(n) olabilir.",
    );
  return "";
}
function growth(label, n) {
  if (label === "O(2^n)") return 2 ** n;
  if (label === "O(1)") return 1;
  const m = /^O\((?:n(?:\^(\d+))?)? ?(?:log(?:\^(\d+))? n)?\)$/.exec(label);
  if (!m) return null;
  return (
    n ** (label.startsWith("O(n") ? Number(m[1] || 1) : 0) *
    Math.log2(n) ** (label.includes("log") ? Number(m[2] || 1) : 0)
  );
}
function client(growth) {
  const el = (id) => document.getElementById(id);
  const slider = el("size");
  const labels = [el("time").textContent, el("space").textContent];
  const tr = document.documentElement.lang === "tr";
  const draw = () => {
    const n = Number(slider.value);
    el("n").textContent = "n = " + n;
    const data = labels.map((l) =>
      Array.from({ length: n - 1 }, (_, i) => growth(l, i + 2)),
    );
    const peak = Math.max(1, ...data.flat().filter(Number.isFinite));
    data.forEach((values, j) => {
      const points = values
        .map((y, i) =>
          Number.isFinite(y)
            ? 8 + (i * 304) / (n - 2) + "," + (106 - (y / peak) * 96)
            : "",
        )
        .join(" ");
      el("curve" + j).setAttribute("points", points);
      const v = values.at(-1);
      el("v" + j).textContent = Number.isFinite(v)
        ? v.toLocaleString(tr ? "tr" : "en", {
            maximumSignificantDigits: 4,
            notation: v > 99999 ? "scientific" : "standard",
          })
        : "—";
    });
  };
  slider.oninput = draw;
  draw();
  if (el("check"))
    el("check").onclick = () => {
      el("answer").hidden = false;
      el("score").textContent =
        labels
          .map((cost, i) => {
            const guess = el("guess" + i);
            const name = i ? (tr ? "Bellek" : "Space") : tr ? "Zaman" : "Time";
            return (
              name +
              " · " +
              (guess.selectedOptions?.[0]?.textContent || guess.value) +
              " → " +
              (cost === "?" ? (tr ? "belirsiz" : "unresolved") : cost)
            );
          })
          .join("   |   ") +
        (tr
          ? "  ·  Senin tahminin → araç tahmini. Puan verilmez."
          : "  ·  Your guess → tool estimate. No grading.");
      el("check").disabled = true;
      for (const j of [0, 1]) el("guess" + j).disabled = true;
    };
}
function render(r, message, tr, practice, nonce) {
  const t = (en, tu) => (tr ? tu : en);
  const labels = [t("Time", "Zaman"), t("Space", "Bellek")];
  const tip = r ? advice(r, tr) : "";
  const options = [
    "O(1)",
    "O(log n)",
    "O(n)",
    "O(n log n)",
    "O(n^2)",
    "O(n^3)",
    "O(2^n)",
    "?",
  ];
  const select = (j) =>
    `<label>${labels[j]} <select id="guess${j}">${options.map((v) => `<option>${v}</option>`).join("")}<option value="other">${t("Other", "Diğer")}</option></select></label>`;
  return `<!doctype html><html lang="${tr ? "tr" : "en"}"><head>
 <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'">
 <style>
 :root{--a:var(--vscode-charts-blue);--b:var(--vscode-charts-orange);--muted:var(--vscode-descriptionForeground)}
 body{max-width:540px;margin:0 auto;padding:22px 16px;line-height:1.55}
 header{display:flex;justify-content:space-between;font-weight:bold;color:var(--vscode-textLink-foreground);letter-spacing:1.5px;font-size:11px}
 h2,li{overflow-wrap:anywhere}h2{font-family:var(--vscode-editor-font-family);margin:16px 0}
 section{display:grid;grid-template-columns:repeat(auto-fit,minmax(108px,1fr));gap:8px}
 article,aside{padding:12px;border-radius:8px;background:var(--vscode-textCodeBlock-background)}
 strong{overflow-wrap:anywhere;display:block;font:600 18px var(--vscode-editor-font-family);margin:6px 0}
 article:first-child{border-top:3px solid var(--a)}article+article{border-top:3px dashed var(--b)}
 ul{padding:0;list-style:none}li{padding:6px 0;border-bottom:1px solid var(--vscode-panel-border)}
 span{margin-right:12px;font-family:monospace}span,p,small{color:var(--muted)}
 aside{margin-top:12px;overflow-wrap:anywhere;border-left:3px solid var(--a)}
 button,select{font:inherit;padding:5px 8px;border:0;border-radius:3px;background:var(--vscode-dropdown-background);color:var(--vscode-dropdown-foreground)}
 button{display:block;background:var(--vscode-button-background);color:var(--vscode-button-foreground);cursor:pointer;margin:10px 0}
 input{width:100%;accent-color:var(--a)}svg{display:block;margin:12px 0;width:100%}
 </style></head><body><header>ORDERPEEK <small>${practice ? t("PRACTICE", "ALIŞTIRMA") : t("ESTIMATE", "TAHMİN")}</small></header>
 ${
   r
     ? `<h2>${escape(r.name)}</h2>
 ${practice ? `<p>${t("Predict both costs, including output storage.", "Çıktı belleği dahil iki maliyeti de tahmin et.")}</p><section>${select(0)}${select(1)}</section><button id="check">${t("Check estimate", "Tahmini kontrol et")}</button><p aria-live="polite" id="score"></p>` : ""}
 <main id="answer" ${practice ? "hidden" : ""}>
 <section>${[timeLabel(r, tr), r.space].map((v, j) => `<article>${labels[j]}<strong id="${j ? "space" : "time"}">${escape(v)}</strong><output id="v${j}"></output></article>`).join("")}</section>
 ${r.partialTime ? `<aside><b>${t("Partial estimate", "Kısmi tahmin")}</b><br>${t("Total time and space are unknown. Excluded calls", "Toplam süre ve bellek belirsiz. Hesap dışı çağrılar")} · ${escape(r.excluded.map((name) => name + "()").join(", "))}</aside>` : ""}
 <div ${r.time === "?" && r.space === "?" ? "hidden" : ""}>
 <svg role="img" aria-label="${t("Growth from 2 to n", "2 ile n arası büyüme")}" viewBox="0 0 320 116" fill="none" stroke-width="2.5">
 <path d="M8 10V106H312 M8 58H312 M8 10H312" stroke="currentColor" opacity=".18" stroke-width="1"/>
 <polyline id="curve0" stroke="var(--a)"/><polyline id="curve1" stroke="var(--b)" stroke-dasharray="5 4"/></svg>
 <label for="size"><b id="n"></b> · ${t("Theoretical growth from 2 to n", "2 ile n arası teorik büyüme")}</label>
 <input type="range" min="4" max="128" value="32" id="size">
 <small>${t("Illustrative units, shared linear scale. No timings.", "Ortak doğrusal ölçek ve örnek birimler. Süre ölçümü yapılmaz.")}</small></div>
 <ul>${r.notes.map((n) => `<li><span>L${n.line + 1}</span>${escape(n.reason)}</li>`).join("")}</ul>
 ${tip ? `<aside>${tip}</aside>` : ""}
 <p>${t("One size n. Space includes output. ? means unresolved.", "Tek boyut n. Belleğe çıktı dahil. ? belirsiz maliyet.")}</p></main>
 <script nonce="${nonce}">(${client.toString()})(${growth.toString()})</script>`
     : `<p>${escape(message)}</p>`
 }</body></html>`;
}
module.exports = { render, advice, growth };
