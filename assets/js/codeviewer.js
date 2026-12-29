(function () {
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  // Order matters: earlier patterns win.
  const SPECS = {
    python: [
      ["com", /#[^\n]*/y],
      ["str", /(?:[rbfRBF]{0,2})(?:"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')/y],
      ["dec", /@[A-Za-z_][\w.]*/y],
      ["num", /\b\d[\d_]*\.?\d*(?:e[+-]?\d+)?\b/iy],
      ["kw", /\b(?:def|class|return|import|from|as|if|elif|else|for|while|in|not|and|or|is|None|True|False|with|try|except|finally|raise|yield|lambda|async|await|pass|break|continue|global|nonlocal|assert|del)\b/y],
      ["bif", /\b(?:print|len|range|list|dict|set|tuple|str|int|float|bool|enumerate|zip|open|sorted|sum|min|max|map|filter|isinstance|super|self)\b/y],
      ["fn", /[A-Za-z_]\w*(?=\s*\()/y],
      ["id", /[A-Za-z_]\w*/y],
      ["ws", /\s+/y],
      ["any", /[^]/y],
    ],
    sql: [
      ["com", /--[^\n]*/y],
      ["str", /'(?:''|[^'])*'/y],
      ["num", /\b\d+\b/y],
      ["kw", /\b(?:CYPHER|MATCH|SEARCH|SCORE|RETURN|FOR|IN|DISTINCT|COLLECT|CREATE|TABLE|INDEX|ON|USING|WITH|SELECT|FROM|WHERE|ORDER\s+BY|LIMIT|INSERT|INTO|VALUES|AND|OR|NOT|AS|VECTOR|EXTENSION|IF|EXISTS|PRIMARY|KEY)\b/iy],
      ["fn", /[A-Za-z_]\w*(?=\s*\()/y],
      ["id", /[A-Za-z_]\w*/y],
      ["ws", /\s+/y],
      ["any", /[^]/y],
    ],
    bash: [
      ["com", /#[^\n]*/y],
      ["str", /"(?:\\.|[^"\\])*"|'[^']*'/y],
      ["kw", /\b(?:export|cd|pip|python|npx|curl|echo|source)\b/y],
      ["any", /[^]/y],
    ],
  };

  function highlight(code, lang) {
    const spec = SPECS[lang] || SPECS.python;
    let out = "", i = 0;
    while (i < code.length) {
      let matched = false;
      for (const [type, re] of spec) {
        re.lastIndex = i;
        const m = re.exec(code);
        if (m && m.index === i) {
          const text = esc(m[0]);
          out += (type === "ws" || type === "any" || type === "id") ? text : `<span class="t-${type}">${text}</span>`;
          i += m[0].length; matched = true; break;
        }
      }
      if (!matched) { out += esc(code[i]); i++; }
    }
    return out;
  }

  function paint(code, lang) {
    const lines = highlight(code, lang).split("\n");
    const gutter = lines.map((_, i) => `<span>${i + 1}</span>`).join("");
    const body = lines.map(l => `<span class="cv-line">${l || " "}</span>`).join("");
    return `<div class="cv-gutter">${gutter}</div><pre class="cv-pre"><code>${body}</code></pre>`;
  }

  function render(el) {
    const raws = Array.from(el.querySelectorAll(".cv-raw"));
    if (!raws.length) return;
    const files = raws.map((raw, i) => ({
      file: raw.dataset.file || el.dataset.file || ("file" + (i + 1)),
      lang: raw.dataset.lang || el.dataset.lang || "python",
      code: raw.textContent.replace(/^\n/, "").replace(/\s+$/, ""),
      cloud: raw.dataset.cloud || "",
    }));
    const tabs = files.length === 1
      ? `<span class="cv-tab on cv-file-label" style="cursor:default">${esc(files[0].file)}</span>`
      : files.map((f, i) =>
        `<button type="button" class="cv-tab${i === 0 ? " on" : ""}" data-i="${i}"${f.cloud ? ` data-cloud="${esc(f.cloud)}"` : ""}>${esc(f.file)}</button>`).join("");
    el.innerHTML =
      `<div class="cv-bar"><span class="cv-dots"><i class="d-r"></i><i class="d-y"></i><i class="d-g"></i></span>` +
      `<span class="cv-tabs">${tabs}</span></div>` +
      `<div class="cv-body">${paint(files[0].code, files[0].lang)}</div>`;
    if (files.length > 1) {
      const bodyEl = el.querySelector(".cv-body");
      const tabEls = Array.from(el.querySelectorAll(".cv-tab"));
      const show = t => {
        const f = files[+t.dataset.i];
        tabEls.forEach(x => x.classList.toggle("on", x === t));
        bodyEl.innerHTML = paint(f.code, f.lang);
      };
      tabEls.forEach(t => t.addEventListener("click", () => show(t)));
      if (files.some(f => f.cloud)) {
        const follow = () => {
          const view = window.FDECloudPath ? window.FDECloudPath.current() : "both";
          tabEls.forEach(t => { t.hidden = view !== "both" && !!t.dataset.cloud && t.dataset.cloud !== view; });
          const active = tabEls.find(t => t.classList.contains("on"));
          if (active && active.hidden) show(tabEls.find(t => !t.hidden) || tabEls[0]);
        };
        follow();
        window.addEventListener("fde-cloud-path-change", follow);
      }
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll(".cv").forEach(render);
  });
})();
