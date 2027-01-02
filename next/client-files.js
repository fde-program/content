/* client-files.js (next/): a file a client shares in chat or by email. client-lead.js calls mount() once, then card()
   for each message; a message with no usable file gets null and is drawn as before.

   A message carries at most one file, as words only. The bytes are read when the card is drawn or opened:
     message.file = {
       id, kind, title,          kind: "diagram" | "photo" | "pdf" | "text"
       alt,                      what a picture shows, in words
       w, h,                     a picture's size, so the card keeps its room while it loads
       pages, excerpt,           a PDF's page count; a text file's first lines
       preview,                  true when a PDF has a picture of its first page
       sub, note,                a diagram's line under the title, and its closing line
       legend: { in, out },      what a shaded and a cut-corner step mean
       steps: [{ name, who, time, tools, text, wait, due, inside }]
     }
     GET /leads/file?id=<id>             the file's bytes
     GET /leads/file?id=<id>&preview=1   a PDF's first page as a picture
   All of it is untrusted: words go in with textContent, and bytes are only ever given the types listed in TYPES. */
(function (root) {
  "use strict";
  var KINDS = { diagram: "Diagram", photo: "Photo", pdf: "PDF", text: "Text file" };
  var IMG = ["image/png", "image/jpeg", "image/webp", "image/gif", "image/svg+xml"];
  var TYPES = { diagram: IMG, photo: IMG.slice(0, 4), pdf: ["application/pdf"], text: ["text/plain"] };
  var DOC = '<path d="M6 3h6l3 3v11H6z" /><path d="M12 3v3h3M8.5 10h4M8.5 13h4" />';
  var DOWN = '<path d="M10 3.5v13M5.5 12l4.5 4.5 4.5-4.5" />';
  var K = null, urls = {}, view = null, shown = "";

  function str(v, max) { return typeof v === "string" ? v.trim().slice(0, max) : ""; }
  function num(v) { v = Math.round(Number(v)); return v > 0 && v < 20000 ? v : 0; }
  function plural(n, one) { return n + " " + one + (n === 1 ? "" : "s"); }
  function stepOf(s) {
    if (!s || !str(s.name, 120)) return null;
    return { name: str(s.name, 120), who: str(s.who, 80), time: str(s.time, 40), tools: str(s.tools, 120), text: str(s.text, 1200), wait: str(s.wait, 80), due: str(s.due, 80), inside: s.inside === true };
  }
  /* The file on a client's message, tidied, or null when there is none this page can show. */
  function of(m) {
    var f = m && m.sender !== "learner" ? m.file : null;
    if (!f || typeof f !== "object" || !Object.prototype.hasOwnProperty.call(KINDS, f.kind)) return null;
    var id = typeof f.id === "number" ? String(f.id) : str(f.id, 200), title = str(f.title, 200), l = f.legend || {};
    if (!id || !title) return null;
    return {
      id: id, kind: f.kind, title: title, alt: str(f.alt, 600), w: num(f.w), h: num(f.h), pages: num(f.pages), excerpt: str(f.excerpt, 600), preview: f.preview === true,
      sub: str(f.sub, 300), note: str(f.note, 400), legend: { in: str(l.in, 80), out: str(l.out, 80) },
      steps: f.kind === "diagram" && Array.isArray(f.steps) ? f.steps.slice(0, 60).map(stepOf).filter(Boolean) : []
    };
  }
  function line(f) {
    if (f.steps.length) return plural(f.steps.length, "step");
    return KINDS[f.kind] + (f.kind === "pdf" && f.pages ? ", " + plural(f.pages, "page") : "");
  }
  /* A client signs an email after the file: a short last paragraph with no full stop is the sign-off. */
  function splitSign(body) {
    var t = String(body || ""), m = /^([\s\S]*\S)\s*\n[ \t]*\n\s*(\S[\s\S]{0,79})$/.exec(t);
    if (!m || /\n[ \t]*\n/.test(m[2]) || /[.?!:]\s*$/.test(m[2])) return { text: t, sign: "" };
    return { text: m[1], sign: m[2].trim() };
  }
  function asText(f) {
    var out = [f.title];
    if (f.sub) out.push(f.sub);
    f.steps.forEach(function (s, i) {
      out.push("", (i + 1) + ". " + s.name + ([s.who, s.time].some(Boolean) ? " (" + [s.who, s.time].filter(Boolean).join(", ") + ")" : ""));
      if (s.text) out.push(s.text);
      if (s.tools) out.push("Uses: " + s.tools);
      if (s.wait) out.push("Wait before: " + s.wait);
      if (s.due) out.push("Due: " + s.due);
    });
    if (f.note) out.push("", f.note);
    return out.join("\n") + "\n";
  }
  function fileName(f) { return (f.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "file") + ".txt"; }

  /* The bytes, read once a visit. A type off the list is refused; a failed read is asked again next time. */
  function bytes(f, small) {
    var key = f.id + (small ? "|small" : "");
    if (!urls[key]) {
      urls[key] = K.read("/leads/file?id=" + encodeURIComponent(f.id) + (small ? "&preview=1" : "")).then(function (b) {
        var type = b ? String(b.type).split(";")[0].trim().toLowerCase() : "", ok = small ? TYPES.photo : TYPES[f.kind];
        if (!b || !b.size || ok.indexOf(type) < 0) throw new Error("no file");
        return f.kind === "text" && !small ? b.text().then(function (t) { return { text: t }; }) : { url: root.URL.createObjectURL(new root.Blob([b], { type: type })) };
      }).then(function (got) { urls[key].got = got; return got; });
      urls[key].catch(function () { delete urls[key]; });
    }
    return urls[key];
  }
  function picture(f, cls, small, failed) {
    var img = K.h("img", { class: cls, alt: f.alt || f.title, width: f.w || null, height: f.w && f.h ? f.h : null, decoding: "async" });
    var p = bytes(f, small);
    if (p.got) img.src = p.got.url;
    else p.then(function (got) { img.src = got.url; }, failed);
    img.addEventListener("error", failed);
    return img;
  }

  /* ---------- the card in a message ---------- */
  function tile(f, words) { return K.h("span", { class: "cf-tile" }, [K.ico(DOC, "cf-ico"), K.h("span", { text: words || KINDS[f.kind] })]); }
  function face(f) {
    if (f.kind === "text") return f.excerpt ? K.h("span", { class: "cf-lines", text: f.excerpt }) : tile(f);
    if (f.kind === "pdf" && !f.preview) return tile(f);
    var img = picture(f, "cf-pic", f.kind === "pdf", function () { if (img.parentNode) img.replaceWith(tile(f, "The preview didn’t load")); });
    img.alt = "";
    return img;
  }
  function card(m, from) {
    var f = K && of(m); if (!f) return null;
    var id = "cf-" + f.id.replace(/[^\w-]/g, "_") + "-" + String(m.id).replace(/[^\w-]/g, "_");
    var el = K.h("div", { class: "cf-card", role: "group", "aria-labelledby": id, "data-kind": f.kind }, [
      K.h("span", { class: "cf-face", "aria-hidden": "true" }, face(f)),
      K.h("span", { class: "cf-foot" }, [
        K.h("span", { class: "cf-words" }, [K.h("b", { id: id, text: f.title }), K.h("span", { text: line(f) })]),
        K.h("button", { type: "button", class: "btn btn-outline cf-open", "data-file": f.id, "aria-haspopup": "dialog", "aria-label": "Open " + f.title, text: "Open" })
      ])
    ]);
    el.addEventListener("click", function (e) { if (e.target.closest(".cf-open, .cf-face")) open(f, from); });
    return el;
  }

  /* ---------- the opened file ---------- */
  function stepEl(s, i, all) {
    var facts = [s.wait ? "Wait before: " + s.wait : "", s.due ? "Due: " + s.due : ""].filter(Boolean);
    return K.h("li", { class: "cf-step", "data-in": s.inside ? true : null }, [
      K.h("span", { class: "cf-n num", text: i + 1 }),
      K.h("div", null, [
        K.h("p", { class: "cf-step-h" }, [K.h("b", { text: s.name }), " ", s.who ? K.h("span", { text: s.who }) : null, s.who && s.time ? K.h("span", { class: "cf-c", text: ", " }) : null, s.time ? K.h("span", { class: "cf-time", text: s.time }) : null, s.tools ? K.h("span", { class: "cf-tools", text: (s.who ? ". " : "") + s.tools }) : null]),
        s.text ? K.h("p", { text: s.text }) : null,
        facts.length ? K.h("p", { class: "cf-facts" }, facts.map(function (t) { return K.h("b", { text: t }); })) : null
      ]),
      i < all.length - 1 ? K.ico(DOWN, "cf-arrow") : null
    ]);
  }
  function broken(f, box) {
    box.replaceChildren(K.h("div", { class: "cf-wait", role: "alert" }, [K.h("p", { text: "The file didn’t load. Check your connection and try again." }), K.h("button", { type: "button", class: "btn btn-outline", "data-again": true, text: "Try again" })]));
  }
  function show(f, box) {
    var mine = f.id;
    function late() { return shown !== mine || !box.isConnected; }
    function fail() { if (!late()) broken(f, box); }
    box.replaceChildren(K.h("p", { class: "cf-wait", role: "status", text: "Loading the file" }));
    bytes(f).then(function (got) {
      if (late()) return;
      if (f.kind === "text") { box.replaceChildren(K.h("pre", { class: "cf-text", tabindex: "0", "aria-label": f.title, text: got.text })); return; }
      if (f.kind === "pdf") {
        var out = K.h("a", { class: "btn btn-outline", href: got.url, target: "_blank", rel: "noopener", text: "Open the PDF in a new tab" });
        // Phones show at most a PDF's first page inside a page, so they get the link.
        if (root.navigator.pdfViewerEnabled && root.matchMedia("(min-width: 768px)").matches) box.replaceChildren(K.h("iframe", { class: "cf-pdf", src: got.url, title: f.title }));
        else box.replaceChildren(K.h("div", { class: "cf-wait" }, [f.preview ? picture(f, "cf-full", true, function () { /* the link still opens it */ }) : null, out]));
        return;
      }
      box.replaceChildren(f.kind === "diagram" ? K.h("div", { class: "cf-scroll", tabindex: "0", role: "region", "aria-label": "The drawing" }, picture(f, "cf-full", false, fail)) : picture(f, "cf-full", false, fail));
    }, fail);
  }
  function save(f, get) {
    get.then(function (text) {
      var url = root.URL.createObjectURL(new root.Blob([text], { type: "text/plain;charset=utf-8" })), a = K.h("a", { href: url, download: fileName(f) });
      a.click(); root.setTimeout(function () { root.URL.revokeObjectURL(url); }, 4000);
      K.say("Saved as text.");
    }, function () { K.say("The file didn’t load, so nothing was saved."); });
  }
  function open(f, from) {
    var D = K.doc, box = K.h("div", { class: "cf-file" }), words = f.kind === "text" || f.steps.length > 0;
    if (view) view.remove();
    shown = f.id;
    view = K.h("dialog", { class: "bf cf-view", "aria-labelledby": "cf-view-h", "data-kind": f.kind, "data-steps": f.steps.length ? true : null }, [
      K.h("header", { class: "cf-bar" }, [
        K.h("button", { type: "button", class: "btn btn-outline", "data-close": true, text: "Close" }),
        K.h("p", { text: "Shared by " + (from || "your client") }),
        words ? K.h("button", { type: "button", class: "btn btn-outline", "data-save": true, text: "Save as text" }) : null
      ]),
      K.h("div", { class: "cf-in" }, [
        K.h("div", { class: "cf-top" }, [
          K.h("h2", { id: "cf-view-h", text: f.title }),
          f.sub ? K.h("p", { text: f.sub }) : null,
          f.legend.in || f.legend.out ? K.h("p", { class: "cf-legend" }, [f.legend.in ? K.h("span", { "data-in": true, text: f.legend.in }) : null, f.legend.out ? K.h("span", { text: f.legend.out }) : null]) : null
        ]),
        box,
        f.steps.length ? K.h("section", { class: "cf-steps", "aria-labelledby": "cf-steps-h" }, [K.h("h3", { id: "cf-steps-h", text: "The steps" }), K.h("ol", { role: "list" }, f.steps.map(stepEl)), f.note ? K.h("p", { class: "cf-note", text: f.note }) : null]) : null
      ])
    ]);
    var me = view;
    me.addEventListener("click", function (e) {
      if (e.target.closest("[data-close]")) me.close();
      else if (e.target.closest("[data-again]")) { show(f, box); $close(me).focus(); }
      else if (e.target.closest("[data-save]")) save(f, f.kind === "text" ? bytes(f).then(function (g) { return g.text; }) : Promise.resolve(asText(f)));
    });
    me.addEventListener("close", function () {
      me.remove(); if (view === me) { view = null; shown = ""; }
      // The page may have been redrawn behind the file, so find the button again.
      var b = Array.prototype.filter.call(D.querySelectorAll("[data-file]"), function (n) { return n.getAttribute("data-file") === f.id; })[0];
      if (b) b.focus();
    });
    D.body.appendChild(me); me.showModal(); $close(me).focus();
    show(f, box);
  }
  function $close(v) { return v.querySelector("[data-close]"); }

  function mount(kit) {
    K = kit;
    root.addEventListener("hashchange", function () { if (view) view.close(); });
  }
  root.FDE_CLIENT_FILES = { mount: mount, card: card, of: of, splitSign: splitSign, _test: { line: line, asText: asText, fileName: fileName } };
})(typeof window !== "undefined" ? window : globalThis);
