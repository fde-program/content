/* window.QUIZ = { id, title, questions: [...] }; window.FDE_NEXT = { label, href } is the next link this check
   unlocks.
   scq   { type, stem, options[], answer: index, explain }
   mcq   { type, stem, options[], answer: [index, ...], explain }
   tf    { type, stem, answer: true|false, explain }
   match { type, stem, pairs: [{ l, r }, ...], explain }
   open  { type, stem, hint?, model }, graded by the learner */
(function () {
  const LSID = "fde_trainee_id", LSRES = "fde_results";
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const shuffle = (a) => { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
  function getResults() { try { return JSON.parse(localStorage.getItem(LSRES) || "{}"); } catch (e) { return {}; } }
  function doneBadge() { const s = document.createElement("span"); s.className = "done-check"; s.textContent = "✓ Completed"; return s; }
  function record(rec) {
    // Keyed by page, not Q.id: ids repeat across days, so one day's record would overwrite another's.
    try { const all = getResults(); all[rec.page] = rec; localStorage.setItem(LSRES, JSON.stringify(all)); } catch (e) {}
    const url = window.FDE_TRACK_URL;
    if (url && navigator.sendBeacon) { try { navigator.sendBeacon(url, new Blob([JSON.stringify(rec)], { type: "application/json" })); } catch (e) {} }
    else if (url) { try { fetch(url, { method: "POST", body: JSON.stringify(rec), headers: { "Content-Type": "application/json" }, keepalive: true }); } catch (e) {} }
  }

  function setNextGate(unlocked) {
    const n = window.FDE_NEXT || {};
    const link = document.querySelector(".snav-next");
    if (link) {
      if (unlocked && n.href) {
        link.classList.remove("locked");
        link.setAttribute("href", n.href);
        link.textContent = n.label || "Next ▸";
      } else {
        link.classList.add("locked");
        link.removeAttribute("href");
        link.textContent = "🔒 Finish the check";
      }
    }
    const mn = document.querySelector(".modal-next");
    if (mn && unlocked && n.href) {
      mn.innerHTML = `<span>Concept locked. Continue:</span> <a class="btn" href="${n.href}">${n.label || "Next ▸"}</a>`;
      mn.classList.add("show");
    }
  }

  function markLauncherDone() {
    document.querySelectorAll('.activity-card[data-modal="quiz-modal"]').forEach(function (card) {
      if (card.classList.contains("is-done")) return;
      card.classList.add("is-done");
      const k = card.querySelector(".ac-k");
      if (k && !k.querySelector(".ac-done")) {
        const b = document.createElement("span"); b.className = "ac-done"; b.textContent = "✓ Done";
        k.appendChild(b);
      }
    });
  }

  function explainEl(q) {
    const e = document.createElement("div"); e.className = "explain";
    e.innerHTML = `<span class="ex-k">Why</span> ${q.explain || ""}`;
    return e;
  }

  function render(host, Q) {
    const idt = window.FDE_getIdentity ? window.FDE_getIdentity() : null;
    const trainee = idt ? idt.code : (localStorage.getItem(LSID) || "anon");
    const bypass = idt && (idt.role === "tester" || idt.role === "trainer");
    const already = !!getResults()[location.pathname];
    host.innerHTML = "";

    const h = document.createElement("h2"); h.textContent = Q.title || "Check your understanding";
    if (already) { h.appendChild(doneBadge()); markLauncherDone(); }
    host.appendChild(h);
    const sub = document.createElement("p"); sub.className = "quiz-sub";
    sub.innerHTML = bypass
      ? "Practice check. (You're in tester/trainer view — navigation is unlocked.)"
      : already
        ? "You've already completed this check — it counts toward your day. Answer again any time to retry."
        : "Answer each question to see the correct answer and why, right away. The check completes itself once you've answered them all — no submit button.";
    host.appendChild(sub);

    const state = Q.questions.map(() => ({ done: false, correct: null }));
    let finalized = false;

    // No Submit button: each question grades on answer, and the last answer completes the check.
    const bar = document.createElement("div"); bar.className = "quiz-submitbar";
    const hint = document.createElement("span"); hint.className = "qs-hint";
    bar.appendChild(hint);
    const summary = document.createElement("div"); summary.className = "quiz-summary";

    function finalize() {
      finalized = true;
      const total = Q.questions.length;
      const got = state.filter(s => s.correct === true).length;
      bar.style.display = "none";
      summary.innerHTML = `<b>Check complete.</b> ${got}/${total} on this pass — practice, so retry any time. ` +
        `<button class="btn-link retry">Try again ↻</button>`;
      summary.classList.add("show");
      summary.querySelector(".retry").addEventListener("click", () => render(host, Q));
      const rec = { id: Q.id, trainee, type: "quiz", got, total, items: state.map(s => s.correct), ts: new Date().toISOString(), page: location.pathname };
      const source = window.QUIZ && Array.isArray(window.QUIZ.questions) ? window.QUIZ.questions : Q.questions;
      rec.qidx = Q.questions.map(q => source.indexOf(q));
      if (window.FDECloudPath && window.FDECloudPath.current) rec.cloud = window.FDECloudPath.current();
      record(rec);
      setNextGate(true);
      if (!h.querySelector(".done-check")) h.appendChild(doneBadge());
      markLauncherDone();
      try { window.dispatchEvent(new CustomEvent("fde-quiz-done", { detail: { page: location.pathname } })); } catch (e) {}
    }
    function onAnswered() {
      const n = state.filter(s => s.done).length, total = Q.questions.length;
      hint.textContent = n < total ? `${n}/${total} answered` : "";
      if (n === total && !finalized) finalize();
    }

    Q.questions.forEach((q, qi) => host.appendChild(buildQ(q, qi, state, onAnswered)));
    host.appendChild(bar);
    host.appendChild(summary);
    onAnswered();

    setNextGate(bypass || already);
  }

  function buildQ(q, qi, state, done) {
    const qd = document.createElement("div"); qd.className = "q q-" + (q.type || "scq");
    const stem = document.createElement("div"); stem.className = "stem";
    const kind = { scq: "Choose one", mcq: "Select all that apply", tf: "True or false", match: "Match each pair", open: "Write & self-check" }[q.type] || "";
    stem.innerHTML = `<span class="q-kind">${kind}</span>${qi + 1}. ${q.stem}`;
    qd.appendChild(stem);
    let graded = false;

    if (q.type === "open") {
      const ta = document.createElement("textarea"); ta.className = "q-open"; ta.rows = 2; ta.placeholder = q.hint || "Write your answer, then reveal the model answer.";
      const rev = document.createElement("button"); rev.className = "btn-soft"; rev.type = "button"; rev.textContent = "Reveal model answer";
      const model = document.createElement("div"); model.className = "model-answer"; model.innerHTML = `<div class="ma-k">Model answer</div>${q.model || ""}`;
      const rate = document.createElement("div"); rate.className = "selfrate"; rate.innerHTML = "<span>How did yours compare?</span>";
      [["got", "Nailed it"], ["partly", "Partly"], ["missed", "Missed it"]].forEach(([k, l]) => {
        const b = document.createElement("button"); b.type = "button"; b.className = "sr"; b.textContent = l;
        b.addEventListener("click", () => {
          rate.querySelectorAll(".sr").forEach(x => x.classList.remove("on")); b.classList.add("on");
          state[qi] = { done: true, correct: k === "got" }; graded = true; done();
        });
        rate.appendChild(b);
      });
      rev.addEventListener("click", () => { model.classList.add("show"); rate.classList.add("show"); rev.style.display = "none"; ta.disabled = true; });
      qd.append(ta, rev, model, rate);
      return qd;
    }

    if (q.type === "match") {
      const rights = shuffle(q.pairs.map(p => p.r));
      const wrap = document.createElement("div"); wrap.className = "q-match";
      q.pairs.forEach((p, i) => {
        const row = document.createElement("div"); row.className = "match-row";
        const sel = `<select data-i="${i}"><option value="">— choose —</option>${rights.map(r => `<option>${esc(r)}</option>`).join("")}</select>`;
        row.innerHTML = `<span class="match-l">${esc(p.l)}</span>${sel}`;
        wrap.appendChild(row);
      });
      const ex = explainEl(q);
      wrap.querySelectorAll("select").forEach(s => s.addEventListener("change", () => {
        if (graded) return;
        const sels = Array.from(wrap.querySelectorAll("select"));
        if (!sels.every(x => x.value)) return;
        graded = true; let ok = true;
        sels.forEach(s2 => { const i = +s2.dataset.i; s2.disabled = true; const right = s2.value === q.pairs[i].r; s2.classList.add(right ? "correct" : "wrong"); if (!right) ok = false; });
        ex.classList.add("show"); state[qi] = { done: true, correct: ok }; done();
      }));
      qd.append(wrap, ex);
      return qd;
    }

    if (q.type === "mcq") {
      // Several picks can't grade on one click, so this type has a "Check answer" button.
      const order = shuffle(q.options.map((o, i) => ({ o, i })));
      const opts = [];
      const ans = new Set(q.answer);
      const ex = explainEl(q);
      const check = document.createElement("button"); check.className = "btn-soft q-check"; check.type = "button"; check.textContent = "Check answer"; check.disabled = true;
      order.forEach(({ o, i }) => {
        const b = document.createElement("button"); b.className = "opt opt-multi"; b.type = "button"; b.textContent = o; b.dataset.i = i;
        b.addEventListener("click", () => {
          if (graded) return;
          b.classList.toggle("chosen");
          check.disabled = !opts.some(x => x.classList.contains("chosen"));
        });
        opts.push(b); qd.appendChild(b);
      });
      check.addEventListener("click", () => {
        if (graded) return; graded = true;
        let ok = true;
        opts.forEach(b => {
          b.setAttribute("disabled", "true");
          const i = +b.dataset.i, chosen = b.classList.contains("chosen"), correct = ans.has(i);
          b.classList.remove("chosen");
          if (correct) b.classList.add("correct");
          if (chosen && !correct) { b.classList.add("wrong"); ok = false; }
          if (!chosen && correct) ok = false;
        });
        check.style.display = "none"; ex.classList.add("show");
        state[qi] = { done: true, correct: ok }; done();
      });
      qd.appendChild(check); qd.appendChild(ex);
      return qd;
    }

    let options, answerIdx;
    if (q.type === "tf") { options = ["True", "False"]; answerIdx = q.answer ? 0 : 1; }
    else { options = q.options; answerIdx = q.answer; }
    const order = shuffle(options.map((o, i) => ({ o, i })));
    const ex = explainEl(q);
    const btns = [];
    order.forEach(({ o, i }) => {
      const b = document.createElement("button"); b.className = "opt" + (q.type === "tf" ? " opt-tf" : ""); b.type = "button"; b.textContent = o; b.dataset.i = i;
      b.addEventListener("click", () => {
        if (graded) return; graded = true;
        const selIdx = i;
        btns.forEach(x => {
          x.setAttribute("disabled", "true"); x.classList.remove("chosen");
          if (+x.dataset.i === answerIdx) x.classList.add("correct");
          if (+x.dataset.i === selIdx && selIdx !== answerIdx) x.classList.add("wrong");
        });
        ex.classList.add("show");
        state[qi] = { done: true, correct: selIdx === answerIdx };
        done();
      });
      btns.push(b); qd.appendChild(b);
    });
    qd.appendChild(ex);
    return qd;
  }

  document.addEventListener("DOMContentLoaded", () => {
    const host = document.getElementById("quiz");
    if (host && window.QUIZ) {
      const spec = () => window.FDECloudPath
        ? window.FDECloudPath.filterQuestions(window.QUIZ, window.FDECloudPath.explicit())
        : window.QUIZ;
      let shown = null;
      const show = () => {
        const Q = spec();
        if (shown && shown.length === Q.questions.length && shown.every((q, i) => q === Q.questions[i])) return;
        shown = Q.questions.slice();
        render(host, Q);
        const n = Q.questions.length;
        document.querySelectorAll(".quiz-count").forEach(e => e.textContent = n);
        const card = document.querySelector('.activity-card[data-modal="quiz-modal"] .ac-t');
        if (card && /\d/.test(card.textContent)) card.textContent = card.textContent.replace(/\d+/, n);
      };
      show();
      if (window.QUIZ.questions.some(q => q && q.cloud)) window.addEventListener("fde-cloud-path-change", show);
    }
  });
})();
