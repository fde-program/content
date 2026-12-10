/* In-page code runner: Monaco editor, Python in the browser (Pyodide), real LangChain, sanity checks.
   Monaco, Pyodide and every Python wheel come from our own R2 host, pinned and hash-checked
   (tools/runner-runtime/runtime.json lists each file; tools/runner-runtime/runner-runtime.cjs uploads them).
   Panels are built by next/tools/build-lessons.cjs from next/runner/ex/<day>/exercise.json.
   The learner's gateway key lives in one variable in this file: never stored, never in the URL, sent only to the FDE gateway.
   Nothing here writes to localStorage, sessionStorage, cookies or our backend. */
(() => {
  "use strict";
  const RUNTIME = "https://videos.jestercharles.com/runtime/";
  const MONACO = RUNTIME + "monaco-editor@0.52.2/min";
  const MONACO_SRI = "sha384-pHG02SG8pId94Np3AbPmBEJ1yPqaH0IkJGLSNGXYmuGhkazT8Lr/57WYpbkGjJtu";
  const PYODIDE = RUNTIME + "pyodide@314.0.8/";
  const WHEELS = RUNTIME + "wheels/";
  const PYODIDE_SRI = "sha384-0Tw0jFeRF+UzB1HbzjzDi5ZNMyMclQPHmYkEquv9V+lAj/rZBHxu1c35Uq28kDPo";
  const HERE = (document.currentScript && document.currentScript.src) ? new URL(".", document.currentScript.src).href : "runner/";
  const LANG = { toml: "ini", py: "python", txt: "plaintext", json: "json", yaml: "yaml", yml: "yaml" };
  const LESSON = "/home/pyodide/lesson/", RUNNER = "/home/pyodide/_runner/";

  const $ = (sel, root = document) => root.querySelector(sel);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const getText = (url) => fetch(url).then((r) => { if (!r.ok) throw new Error(url.split("/").pop() + " " + r.status); return r.text(); });

  function loadScript(url, sri) {
    return new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = url;
      if (sri) { s.integrity = sri; s.crossOrigin = "anonymous"; }
      s.onload = res; s.onerror = () => rej(new Error("couldn't load " + url.split("/").slice(2, 3)[0]));
      document.head.appendChild(s);
    });
  }

  /* ---------- One exercise per page: its manifest and files ---------- */
  const exCache = {};
  function exercise(day) {
    return exCache[day] || (exCache[day] = (async () => {
      const base = HERE + "ex/" + day + "/";
      const ex = JSON.parse(await getText(base + "exercise.json"));
      const names = new Set(["checks.py"]);
      Object.values(ex.parts).forEach((p) => p.files.forEach((f) => names.add(f)));
      ex.src = {};
      await Promise.all([...names].map(async (f) => { ex.src[f] = await getText(base + f); }));
      ex.day = day;
      return ex;
    })());
  }

  /* ---------- Theme: Monaco colors from the D tokens ---------- */
  const tok = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const hex = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? c : undefined);
  const isDark = () => {
    const t = document.documentElement.getAttribute("data-theme");
    return t === "dark" || (t !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
  };
  function applyTheme(monaco) {
    const bg = hex(tok("--surface-2")), fg = hex(tok("--text")), muted = hex(tok("--text-muted")), ink = hex(tok("--accent-ink"));
    const colors = {};
    if (bg) { colors["editor.background"] = bg; colors["editorGutter.background"] = bg; }
    if (fg) colors["editor.foreground"] = fg;
    if (muted) colors["editorLineNumber.foreground"] = muted;
    const rules = [];
    if (muted) rules.push({ token: "comment", foreground: muted.slice(1), fontStyle: "italic" });
    if (ink) rules.push({ token: "keyword", foreground: ink.slice(1) });
    monaco.editor.defineTheme("fde", { base: isDark() ? "vs-dark" : "vs", inherit: true, rules, colors });
    monaco.editor.setTheme("fde");
  }

  /* ---------- Monaco, loaded when a runner comes near the screen; a textarea until then or if it can't ---------- */
  let monacoP = null;
  function getMonaco() {
    return monacoP || (monacoP = (async () => {
      window.MonacoEnvironment = {
        getWorkerUrl() {
          const code = `self.MonacoEnvironment={baseUrl:"${MONACO}/"};importScripts("${MONACO}/vs/base/worker/workerMain.js");`;
          return URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
        },
      };
      await loadScript(MONACO + "/vs/loader.js", MONACO_SRI);
      const monaco = await new Promise((res, rej) => {
        const timer = setTimeout(() => rej(new Error("editor timed out")), 20000);
        window.require.config({ paths: { vs: MONACO + "/vs" } });
        window.require(["vs/editor/editor.main"], () => { clearTimeout(timer); res(window.monaco); }, rej);
      });
      applyTheme(monaco);
      new MutationObserver(() => applyTheme(monaco)).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
      matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => applyTheme(monaco));
      return monaco;
    })());
  }

  function makeEditor(runner, ex) {
    const host = $(".editor-host", runner);
    const tabs = [...runner.querySelectorAll(".runner-tabs [data-file]")];
    const names = tabs.map((t) => t.dataset.file);
    const readOnly = new Set(ex.readOnly || []);
    let active = names[0];
    const areas = {};
    names.forEach((n) => {
      const ta = el("textarea");
      ta.value = ex.src[n]; ta.spellcheck = false; ta.readOnly = readOnly.has(n);
      ta.setAttribute("aria-label", n); ta.hidden = n !== active;
      areas[n] = ta; host.appendChild(ta);
    });
    let api = {
      get: (n) => areas[n].value,
      set: (n, t) => { areas[n].value = t; },
      show: (n) => names.forEach((m) => { areas[m].hidden = m !== n; }),
    };
    function select(n, focus) {
      active = n;
      tabs.forEach((t) => {
        const on = t.dataset.file === n;
        t.setAttribute("aria-pressed", on);
        if (on && focus) t.focus();
      });
      api.show(n);
    }
    tabs.forEach((t, i) => {
      t.addEventListener("click", () => select(t.dataset.file));
      t.addEventListener("keydown", (e) => {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        e.preventDefault();
        select(tabs[(i + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length].dataset.file, true);
      });
    });

    const upgrade = () => getMonaco().then((monaco) => {
      const models = {};
      names.forEach((n) => {
        models[n] = monaco.editor.createModel(areas[n].value, LANG[n.split(".").pop()] || "plaintext", monaco.Uri.parse(`inmemory://${runner.id}/${n}`));
      });
      host.textContent = "";
      const ed = monaco.editor.create(host, {
        model: models[active], readOnly: readOnly.has(active), minimap: { enabled: false }, fontSize: 13,
        fontFamily: tok("--font-mono") || "monospace", scrollBeyondLastLine: false, automaticLayout: true,
        padding: { top: 10, bottom: 10 }, tabSize: 4, insertSpaces: true, overviewRulerLanes: 0,
        wordWrap: active.endsWith(".txt") ? "on" : "off", scrollbar: { alwaysConsumeMouseWheel: false },
      });
      const marks = {};
      const markTodos = (n) => {
        const found = models[n].findMatches("TODO \\d", false, true, true, null, false).map((f) => ({ range: f.range, options: { inlineClassName: "todo-mark" } }));
        marks[n] = models[n].deltaDecorations(marks[n] || [], found);
      };
      names.forEach((n) => { markTodos(n); models[n].onDidChangeContent(() => markTodos(n)); });
      api = {
        get: (n) => models[n].getValue(),
        set: (n, t) => models[n].setValue(t),
        show: (n) => { ed.setModel(models[n]); ed.updateOptions({ readOnly: readOnly.has(n), wordWrap: n.endsWith(".txt") ? "on" : "off" }); },
      };
      runner.dataset.editor = "monaco";
    }).catch(() => { runner.dataset.editor = "plain"; });
    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); upgrade(); } }, { rootMargin: "600px 0px" });
      io.observe(runner);
    } else upgrade();

    return { get: (n) => api.get(n), set: (n, t) => api.set(n, t), active: () => active, names };
  }

  /* ---------- The learner's key: page memory only ---------- */
  let lessonKey = "";
  addEventListener("pagehide", () => { lessonKey = ""; });

  /* ---------- Pyodide, loaded on the first run ---------- */
  let pyP = null, loadSecs = null, told = false;
  function getPy(ex) {
    return pyP || (pyP = (async () => {
      const t0 = performance.now();
      const amd = window.define; window.define = undefined; // keep Monaco's AMD loader from capturing pyodide.js
      try { await loadScript(PYODIDE + "pyodide.js", PYODIDE_SRI); } finally { window.define = amd; }
      const py = await window.loadPyodide({ indexURL: PYODIDE, packageBaseUrl: PYODIDE }); // packages from our host too, checked against pyodide-lock.json
      py.registerJsModule("lesson_key", { get: () => lessonKey });
      await py.loadPackage("micropip");
      const [env, standin, gateway] = await Promise.all(["env.py", "standin_splitter.py", "browser_gateway.py"].map((f) => getText(HERE + "py/" + f)));
      py.FS.mkdirTree(RUNNER); py.FS.mkdirTree(LESSON);
      py.FS.writeFile(RUNNER + "env.py", env);
      py.FS.writeFile(RUNNER + "standin_splitter.py", standin);
      py.FS.writeFile(RUNNER + "browser_gateway.py", gateway);
      py.FS.writeFile(RUNNER + "checks.py", ex.src["checks.py"]);
      py.runPython('import sys; sys.path.insert(0, "' + RUNNER + '"); import env');
      py.real = await py.runPythonAsync("await env.install(" + JSON.stringify(WHEELS) + ")");
      py.runPython("import checks");
      loadSecs = (performance.now() - t0) / 1000;
      return py;
    })().catch((e) => { pyP = null; throw e; }));
  }

  function writeFiles(py, ex, eds) {
    Object.keys(ex.src).forEach((f) => { if (f !== "checks.py") py.FS.writeFile(LESSON + f, ex.src[f]); });
    eds.forEach((ed) => ed.names.forEach((f) => py.FS.writeFile(LESSON + f, ed.get(f))));
  }

  function withPython(statusEl, btn, ex, work) {
    return async () => {
      btn.disabled = true;
      statusEl.textContent = loadSecs != null ? "Running…" : "Setting up Python and LangChain, first run only…";
      try {
        const py = await getPy(ex);
        const t0 = performance.now();
        let line = (await work(py)) || "";
        line += line ? " " : "";
        line += `Ran in ${Math.round(performance.now() - t0)} ms.`;
        if (!told) {
          line += ` Setup took ${loadSecs.toFixed(1)} s, first run only.`;
          if (!py.real) line += " LangChain couldn't install here, so a built-in copy of its splitter is running.";
          told = true;
        }
        statusEl.textContent = line;
      } catch (e) {
        statusEl.textContent = "Python couldn't start here (" + (e && e.message ? e.message : e) + "). Try again.";
      } finally {
        btn.disabled = false;
      }
    };
  }

  // Marks the exercise's key sentence, or its two halves, in chunk text.
  function marked(text, marks) {
    const frag = document.createDocumentFragment();
    if (!marks || !marks.length) { frag.append(text); return frag; }
    const re = new RegExp("(" + marks.map((m) => m.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")", "g");
    let last = 0, m;
    while ((m = re.exec(text))) { frag.append(text.slice(last, m.index), el("mark", null, m[0])); last = m.index + m[0].length; }
    frag.append(text.slice(last));
    return frag;
  }

  const ICON_OK = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M6.2 10.3l2.5 2.5 5.1-5.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const ICON_NO = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M7 7l6 6M13 7l-6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';

  /* ---------- A run-and-check panel ---------- */
  function setupChecks(runner, ex, ed, allEds) {
    const status = $(".runner-status", runner), btn = $('[data-act="run"]', runner);
    const result = $(".runner-result", runner), list = $(".check-list", result), err = $(".run-error", result);
    const out = $(".run-output", result), pre = $(".out-pre", result), count = $(".out-count", result);
    const reset = $('[data-act="reset"]', runner);
    if (reset) reset.addEventListener("click", () => {
      const n = ed.active();
      if ((ex.readOnly || []).includes(n)) { status.textContent = n + " is read only."; return; }
      ed.set(n, ex.src[n]);
      status.textContent = n + " is back to how it started.";
    });
    btn.addEventListener("click", withPython(status, btn, ex, (py) => {
      writeFiles(py, ex, allEds);
      const r = JSON.parse(py.runPython("checks.run()"));
      result.hidden = false;
      list.textContent = "";
      result.querySelectorAll(".all-pass").forEach((n) => n.remove());
      err.hidden = !r.error;
      if (r.error) {
        err.textContent = "";
        err.append(el("b", null, "Python stopped" + (r.error.where ? " in " + r.error.where : "") + ". "), el("code", null, r.error.msg));
      }
      r.checks.forEach((c) => {
        const li = el("li"); li.dataset.ok = c.ok;
        li.innerHTML = c.ok ? ICON_OK : ICON_NO;
        const body = el("span");
        body.append(el("span", "state", c.ok ? "Passed. " : "Not yet. "), c.name, el("span", "detail", c.detail));
        li.appendChild(body); list.appendChild(li);
      });
      if (r.passed) list.after(el("p", "all-pass", ex.passLine || "All checks pass."));
      pre.textContent = "";
      (r.chunks || []).forEach((c, i) => {
        if (i) pre.append("\n\n");
        pre.append(el("span", "chunk-h", `Chunk ${i + 1}, ${c.length} characters`), "\n", marked(c, ex.marks));
      });
      count.textContent = r.error ? "none" : `${(r.chunks || []).length} chunks`;
      out.hidden = !!r.error;
      return r.error ? "Fix the error, then run again." : r.passed ? "All checks pass." : `${r.checks.filter((c) => c.ok).length} of ${r.checks.length} checks pass.`;
    }));
  }

  /* ---------- An ask-the-model panel ---------- */
  function setupAsk(runner, ex, allEds) {
    const status = $(".runner-status", runner), btn = $('[data-act="run"]', runner);
    const input = $("#runner-key", runner), use = $('[data-act="use-key"]', runner), forget = $('[data-act="forget-key"]', runner), held = $(".key-held", runner);
    const showHeld = (on) => { input.hidden = on; use.hidden = on; held.hidden = !on; forget.hidden = !on; };
    use.addEventListener("click", () => {
      const v = input.value.trim();
      if (!v) { status.textContent = "Paste the key first."; input.focus(); return; }
      lessonKey = v; input.value = ""; showHeld(true); forget.focus(); status.textContent = "";
    });
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); use.click(); } });
    forget.addEventListener("click", () => { lessonKey = ""; showHeld(false); input.focus(); status.textContent = "Key forgotten."; });

    const result = $(".ask-result", runner), q = $('[data-role="question"]', runner);
    const meta = $(".sent-meta", result), pre = $(".sent-pre", result), label = $(".answer-label", result), answer = $(".answer", result);
    btn.addEventListener("click", withPython(status, btn, ex, async (py) => {
      writeFiles(py, ex, allEds);
      py.globals.set("question_in", q.value);
      const p = JSON.parse(py.runPython("checks.ask_preview(question_in)"));
      result.hidden = false; pre.textContent = "";
      if (p.error) {
        meta.textContent = "Your code stopped with an error, so nothing was sent. Fix it in the step above.";
        label.textContent = ""; answer.textContent = "";
        return "Nothing sent.";
      }
      meta.textContent = `Chunks ${p.picked.join(" and ")}, picked by matching words in your question. Vector search replaces this later today.`;
      p.sent.forEach((c, i) => { if (i) pre.append("\n---\n"); pre.append(marked(c, ex.marks)); });
      const saved = (why) => { label.textContent = why + " This is a saved answer, chosen by whether the rule arrived whole. Not a live reply."; answer.textContent = p.whole ? ex.saved.whole : ex.saved.cut; };
      if (!lessonKey) { saved("No key yet."); return "Paste today's key for a live answer."; }
      if (!py.real) { saved("LangChain couldn't install on this page, so the live call can't run."); return ""; }
      const r = JSON.parse(await py.runPythonAsync("await checks.ask_live(question_in)"));
      if (r.error) { saved("The live call failed: " + r.error); return "Live call failed."; }
      label.textContent = "Live reply from Claude through the FDE gateway.";
      answer.textContent = r.answer;
      return "";
    }));
  }

  function init() {
    const runners = [...document.querySelectorAll(".runner[data-ex]")];
    const byDay = {};
    runners.forEach((r) => (byDay[r.dataset.ex] = byDay[r.dataset.ex] || []).push(r));
    Object.entries(byDay).forEach(([day, rs]) => {
      exercise(day).then((ex) => {
        const eds = rs.map((r) => makeEditor(r, ex));
        rs.forEach((r, i) => (ex.parts[r.dataset.part].key ? setupAsk(r, ex, eds) : setupChecks(r, ex, eds[i], eds)));
      }).catch((e) => {
        rs.forEach((r) => { $(".runner-status", r).textContent = "The exercise files didn't load (" + e.message + ")."; });
      });
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
