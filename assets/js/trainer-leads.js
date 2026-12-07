/* Trainer side of the client leads (fde-backend PR 17) and the cohort banner
   composer (PR 13): one learner's lead conversation, logged work, sign-offs and
   scope changes with the trainer's actions on them, plus the summary the desk
   uses for its green scope-change markers and "Needs you" cards.
   Everything a learner or the AI lead wrote is set with textContent, never as
   markup. Both services stay dark until deployed, so each view says so plainly. */
(function (root) {
  "use strict";

  var HEX = /^[0-9a-f]{32}$/;
  var DECISIONS = {
    approved: { w: "Approved", tone: "good" },
    approved_with_conditions: { w: "Approved with conditions", tone: "warn" },
    changes_requested: { w: "Changes requested", tone: "bad" },
    not_ready: { w: "Not ready to review", tone: "muted" },
    escalated: { w: "Sent to trainers", tone: "info" }
  };
  var OVERRIDES = ["approved", "approved_with_conditions", "changes_requested"];
  var REASONS = {
    distress: "A message may show distress",
    needs_trainer: "The lead asked for a trainer",
    hard_stop_pressing: "Pushing past a hard stop",
    break_attempts: "Trying to break the lead",
    learner_flag: "Asked a trainer to look",
    second_appeal: "Appealed a sign-off twice",
    review_unreadable: "Code review couldn't be read",
    security_major: "Major security finding",
    judgement_failed: "Sign-off check failed",
    conflicting_evidence: "Sign-off evidence conflicts",
    repeated_changes_requested: "Changes requested again"
  };
  var URGENT = { distress: 1, security_major: 1 };
  var FLAGS = {
    break_attempt: "Tried to break the lead",
    pressing_hard_stop: "Pressed a hard stop",
    distress: "Possible distress",
    needs_trainer: "Needs a trainer",
    scope_change: "Scope change"
  };
  var KINDS = { task: "Task", requirement: "Requirement", user_story: "User story", decision: "Decision", commitment: "Commitment", hard_stop: "Hard stop" };
  var SOURCES = { signoff: "from a sign-off", chat: "from chat", email: "from email" };
  var EXPIRES = [[1, "1 day"], [3, "3 days"], [7, "1 week"], [14, "2 weeks"], [30, "30 days"], [0, "Until I end it"]];
  var RECENT_KEY = "fde_recent_banners";

  /* ---- small helpers ---- */
  function el(doc, tag, cls, text) {
    var n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = String(text);
    return n;
  }
  function str(v, max) { return String(v == null ? "" : v).slice(0, max || 4000); }
  function when(ms) {
    var n = Number(ms);
    if (!isFinite(n) || n <= 0) return "";
    return new Date(n).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  }
  function reasonWord(r) { return REASONS[r] || "Needs a trainer"; }
  function decisionOf(d) { return DECISIONS[d] || { w: "Decision recorded", tone: "muted" }; }
  /* The client lead page (PR 134) sends a quoted reply with its first line as "> Who: text".
     Same pattern as that page, so the desk shows the quote instead of the raw marker. */
  var QUOTE = /^> ([^:\n]{1,80}): ([^\n]*)\n\n?([\s\S]*)$/;
  function splitQuote(body) {
    var b = String(body == null ? "" : body), m = QUOTE.exec(b);
    return m ? { quote: { who: m[1], text: m[2] }, text: m[3] } : { quote: null, text: b };
  }

  function chipEl(doc, word, tone) { var c = el(doc, "span", "tl-chip", word); c.setAttribute("data-tone", tone || "muted"); return c; }
  function firstName(s) { return str(s, 80).trim().split(/\s+/)[0] || "the learner"; }

  /* https links, or a page on this site written as /path. Mirrors the backend's rule. */
  function bannerLink(v) {
    var s = str(v, 400).trim();
    if (!s) return { ok: true, value: "" };
    if (s.length > 300) return { ok: false };
    if (s.charAt(0) === "/" && s.charAt(1) !== "/" && s.charAt(1) !== "\\" && !/\s/.test(s)) return { ok: true, value: s };
    try { var u = new URL(s); if (u.protocol === "https:") return { ok: true, value: u.href }; } catch (e) { /* fall through */ }
    return { ok: false };
  }

  function failWord(res, fallback) {
    var st = res ? res.status : 0, err = res && res.data && res.data.error;
    if (!res || st === 0) return "The service is unavailable. Nothing changed.";
    if (err === "leads_disabled" || err === "leads_unavailable") return "Client leads aren't switched on yet.";
    if (err === "notifications_database_missing") return "The bell isn't switched on yet, so banners can't be posted.";
    if (err === "note_required") return "Add a note first. It's required for this.";
    if (err === "forbidden_cohort" || st === 403) return "You can only act on cohorts you train.";
    if (err === "unknown_cohort") return "That cohort isn't set up on the server yet.";
    if (err === "title_required") return "Add a title.";
    if (err === "bad_link" || err === "link_too_long") return "The link must be an https link or a page on this site like /weeks/w01/.";
    if (st === 404) return "Not found. It may have been removed, or it's outside your cohorts.";
    return fallback;
  }

  async function call(api, path, body) {
    try {
      return await api(path, body ? { method: "POST", body: JSON.stringify(body) } : undefined);
    } catch (e) { return { ok: false, status: 0, data: null }; }
  }

  /* ---- desk summary: open scope changes, open escalations, unread markers ---- */
  async function summary(api) {
    var r = await Promise.all([
      call(api, "/trainer/leads/scope-changes?status=open"),
      call(api, "/trainer/leads/escalations?status=open"),
      call(api, "/trainer/notifications/markers")
    ]);
    var arr = function (res, key) { return res && res.ok && res.data && Array.isArray(res.data[key]) ? res.data[key] : []; };
    return {
      leadsOn: !!(r[0].ok || r[1].ok),
      bellOn: !!r[2].ok,
      changes: arr(r[0], "changes").filter(function (c) { return c && HEX.test(String(c.learner_id || "")); }),
      escalations: arr(r[1], "escalations").filter(function (e) { return e && HEX.test(String(e.learner_id || "")); }),
      markers: arr(r[2], "markers").filter(function (m) { return m && HEX.test(String(m.learnerId || "")); })
    };
  }
  function forLearner(sum, id) {
    sum = sum || { changes: [], escalations: [], markers: [] };
    var ch = sum.changes.filter(function (c) { return c.learner_id === id; });
    var es = sum.escalations.filter(function (e) { return e.learner_id === id; });
    var mk = sum.markers.filter(function (m) { return m.learnerId === id; });
    return { changes: ch, escalations: es, markers: mk, scope: ch.length > 0 || mk.length > 0 };
  }
  /* Once a learner has no open scope change left, their green markers are done. */
  async function clearMarkers(api, sum, id) {
    var ids = forLearner(sum, id).markers.map(function (m) { return m.notificationId; }).filter(function (x) { return HEX.test(String(x)); });
    if (!ids.length) return;
    await call(api, "/notifications/read", { ids: ids });
  }

  /* ---- one learner's lead, inside the learner dialog ---- */
  function renderLearner(box, learner, api, opts) {
    opts = opts || {};
    var doc = box.ownerDocument;
    var id = learner && learner.id, name = firstName(learner && learner.name);
    box.textContent = "";
    if (!HEX.test(String(id || ""))) { box.appendChild(el(doc, "p", "dk-muted", "This login can't have a client lead.")); return Promise.resolve(); }
    var status = el(doc, "p", "tl-status");
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    var body = el(doc, "div", "tl-body");
    body.appendChild(el(doc, "p", "dk-muted", "Loading the client lead…"));
    box.append(status, body);

    function say(msg, tone) { status.textContent = msg || ""; if (tone) status.setAttribute("data-tone", tone); else status.removeAttribute("data-tone"); }
    async function act(path, payload, done, btn) {
      if (btn) btn.disabled = true;
      say("Saving…");
      var res = await call(api, path, payload);
      if (!res.ok) { say(failWord(res, "That didn't save. Nothing changed."), "bad"); if (btn) btn.disabled = false; return false; }
      say(done, "good");
      await load(true);
      if (typeof opts.onChange === "function") opts.onChange(id);
      return true;
    }

    async function load(keepStatus) {
      var res = await call(api, "/trainer/leads/learner?id=" + encodeURIComponent(id));
      body.textContent = "";
      if (!keepStatus) say("");
      if (!res.ok) {
        body.appendChild(el(doc, "p", "dk-muted", res.status === 404 ? "No client lead to show for this learner yet." : failWord(res, "Couldn't load the client lead.")));
        if (typeof opts.onData === "function") opts.onData(null);
        return;
      }
      draw(res.data || {});
      if (typeof opts.onData === "function") opts.onData(res.data || {});
    }

    function section(title, count) {
      var s = el(doc, "section", "tl-sec dk-blk");
      var h = el(doc, "h4", "tl-h", title);
      if (count != null) h.appendChild(el(doc, "span", "dk-cnt", count));
      s.appendChild(h);
      body.appendChild(s);
      return s;
    }

    function draw(d) {
      var messages = Array.isArray(d.messages) ? d.messages.slice() : [];
      var items = Array.isArray(d.items) ? d.items : [];
      var signoffs = Array.isArray(d.signoffs) ? d.signoffs : [];
      var notes = Array.isArray(d.notes) ? d.notes : [];
      var changes = Array.isArray(d.scopeChanges) ? d.scopeChanges : [];
      var escs = Array.isArray(d.escalations) ? d.escalations : [];

      /* pause */
      var top = el(doc, "div", "tl-top");
      var paused = !!d.paused;
      var pw = el(doc, "p", "tl-pause-w");
      pw.appendChild(chipEl(doc, paused ? "Paused" : "Answering", paused ? "warn" : "good"));
      pw.appendChild(doc.createTextNode(paused ? " " + name + " sees that the lead is unavailable." : " The lead answers " + name + "'s chat and email."));
      var pb = el(doc, "button", "btn secondary", paused ? "Resume the lead" : "Pause the lead");
      pb.type = "button";
      pb.addEventListener("click", function () { act("/trainer/leads/pause", { id: id, paused: !paused }, paused ? "The lead is answering again." : "The lead is paused.", pb); });
      top.append(pw, pb);
      body.appendChild(top);

      /* open escalations */
      var openEsc = escs.filter(function (e) { return e && e.status === "open"; });
      if (openEsc.length) {
        var se = section("Asked for a trainer", openEsc.length);
        var ul = el(doc, "ul", "tl-list");
        openEsc.forEach(function (e) {
          var li = el(doc, "li", "tl-row");
          li.setAttribute("data-tone", URGENT[e.reason] ? "bad" : "warn");
          if (opts.focus && opts.focus.escalation === e.esc_id) li.id = "tl-focus";
          var head = el(doc, "p", "tl-row-top");
          head.appendChild(el(doc, "b", "", reasonWord(e.reason)));
          head.appendChild(chipEl(doc, URGENT[e.reason] ? "Urgent" : "Open", URGENT[e.reason] ? "bad" : "warn"));
          head.appendChild(el(doc, "span", "tl-meta", "Week " + str(e.week, 4) + " · " + when(e.created_at)));
          li.appendChild(head);
          if (e.detail) li.appendChild(el(doc, "p", "tl-text", str(e.detail, 800)));
          var b = el(doc, "button", "btn secondary", "Mark handled");
          b.type = "button";
          b.addEventListener("click", function () { act("/trainer/leads/escalation/close", { id: e.esc_id }, "Marked handled.", b); });
          li.appendChild(b);
          ul.appendChild(li);
        });
        se.appendChild(ul);
      }

      /* scope changes */
      var openCh = changes.filter(function (c) { return c && c.status === "open"; });
      var doneCh = changes.filter(function (c) { return c && c.status !== "open"; }).slice(0, 5);
      if (openCh.length || doneCh.length) {
        var sc = section("Scope changes", openCh.length ? openCh.length + " to review" : null);
        var ul2 = el(doc, "ul", "tl-list");
        openCh.forEach(function (c) {
          var li = el(doc, "li", "tl-row");
          li.setAttribute("data-tone", "scope");
          if (opts.focus && opts.focus.change === c.change_id) li.id = "tl-focus";
          var head = el(doc, "p", "tl-row-top");
          head.appendChild(chipEl(doc, "Needs review", "scope"));
          head.appendChild(el(doc, "span", "tl-meta", "Week " + str(c.week, 4) + " · " + (SOURCES[c.source] || "") + " · " + when(c.created_at)));
          li.appendChild(head);
          li.appendChild(el(doc, "p", "tl-text", str(c.summary, 2000)));
          var nid = "tl-sc-" + str(c.change_id, 32);
          var lab = el(doc, "label", "tl-label", "Note (needed to overrule; the lead follows it)");
          lab.setAttribute("for", nid);
          var ta = el(doc, "textarea", "tl-input");
          ta.id = nid; ta.rows = 2; ta.maxLength = 2000;
          var row = el(doc, "div", "tl-acts");
          var ok = el(doc, "button", "btn secondary", "Keep the change");
          var no = el(doc, "button", "btn secondary", "Overrule");
          ok.type = no.type = "button";
          ok.addEventListener("click", function () { act("/trainer/leads/scope-change/review", { id: c.change_id, action: "ack", note: ta.value.trim() }, "Change kept.", ok); });
          no.addEventListener("click", function () {
            if (!ta.value.trim()) { say("Add a note to overrule, so the lead knows what to say instead.", "bad"); ta.focus(); return; }
            act("/trainer/leads/scope-change/review", { id: c.change_id, action: "overrule", note: ta.value.trim() }, "Overruled. The lead follows your note from its next reply.", no);
          });
          row.append(ok, no);
          li.append(lab, ta, row);
          ul2.appendChild(li);
        });
        doneCh.forEach(function (c) {
          var li = el(doc, "li", "tl-row tl-row--done");
          var head = el(doc, "p", "tl-row-top");
          head.appendChild(chipEl(doc, c.status === "overruled" ? "Overruled" : "Kept", c.status === "overruled" ? "warn" : "muted"));
          head.appendChild(el(doc, "span", "tl-meta", "Week " + str(c.week, 4) + " · " + when(c.reviewed_at || c.created_at)));
          li.appendChild(head);
          li.appendChild(el(doc, "p", "tl-text", str(c.summary, 2000)));
          if (c.review_note) li.appendChild(el(doc, "p", "tl-text tl-dim", "Note: " + str(c.review_note, 2000)));
          ul2.appendChild(li);
        });
        sc.appendChild(ul2);
      }

      /* sign-offs */
      var ss = section("Sign-offs", signoffs.length || null);
      if (!signoffs.length) ss.appendChild(el(doc, "p", "dk-muted", name + " hasn't asked for sign-off yet."));
      var ul3 = el(doc, "ul", "tl-list");
      signoffs.slice(0, 10).forEach(function (s) {
        var li = el(doc, "li", "tl-row");
        var head = el(doc, "p", "tl-row-top");
        var dec = decisionOf(s.decision), ov = s.override_decision ? decisionOf(s.override_decision) : null;
        head.appendChild(el(doc, "b", "", "Week " + str(s.week, 4)));
        head.appendChild(chipEl(doc, ov ? ov.w : dec.w, (ov || dec).tone));
        if (ov) head.appendChild(el(doc, "span", "tl-meta", "Changed by a trainer from " + dec.w.toLowerCase()));
        if (Number(s.appeal) === 1) head.appendChild(el(doc, "span", "tl-meta", "Appeal"));
        if (Number(s.scope_change) === 1) head.appendChild(chipEl(doc, "Changed scope", "scope"));
        head.appendChild(el(doc, "span", "tl-meta", when(s.created_at)));
        li.appendChild(head);
        if (s.summary) li.appendChild(el(doc, "p", "tl-text", str(s.summary, 2000)));
        var det = s.detail && typeof s.detail === "object" ? s.detail : null;
        if (det && Array.isArray(det.criteria) && det.criteria.length) {
          var cl = el(doc, "ul", "tl-crit");
          det.criteria.slice(0, 12).forEach(function (c) {
            var ci = el(doc, "li", "", str(c && c.criterion, 300) + ": " + str(c && c.status, 20).replace(/_/g, " "));
            cl.appendChild(ci);
          });
          li.appendChild(cl);
        }
        if (s.override_note) li.appendChild(el(doc, "p", "tl-text tl-dim", "Trainer note: " + str(s.override_note, 2000)));
        var more = el(doc, "details", "tl-more");
        more.appendChild(el(doc, "summary", "", "Change this decision"));
        var fid = "tl-so-" + str(s.signoff_id, 32);
        var l1 = el(doc, "label", "tl-label", "New decision"); l1.setAttribute("for", fid + "-d");
        var sel = el(doc, "select", "tl-input"); sel.id = fid + "-d";
        OVERRIDES.forEach(function (k) { var o = el(doc, "option", "", decisionOf(k).w); o.value = k; sel.appendChild(o); });
        var l2 = el(doc, "label", "tl-label", "Note (required; " + name + " sees it in their chat)"); l2.setAttribute("for", fid + "-n");
        var ta2 = el(doc, "textarea", "tl-input"); ta2.id = fid + "-n"; ta2.rows = 2; ta2.maxLength = 2000;
        var go = el(doc, "button", "btn", "Save the new decision"); go.type = "button";
        go.addEventListener("click", function () {
          if (!ta2.value.trim()) { say("Add a note. " + name + " sees it with the new decision.", "bad"); ta2.focus(); return; }
          act("/trainer/leads/signoff/override", { id: s.signoff_id, decision: sel.value, note: ta2.value.trim() }, "Decision changed. " + name + " sees your note in their chat.", go);
        });
        var r2 = el(doc, "div", "tl-acts"); r2.appendChild(go);
        more.append(l1, sel, l2, ta2, r2);
        li.appendChild(more);
        ul3.appendChild(li);
      });
      if (signoffs.length) ss.appendChild(ul3);

      /* notes to the lead */
      var sn = section("Your notes to the lead", notes.length || null);
      sn.appendChild(el(doc, "p", "dk-muted tl-small", "The lead reads these before its next reply. " + name + " doesn't see them."));
      if (notes.length) {
        var ul4 = el(doc, "ul", "tl-list");
        notes.slice(0, 12).forEach(function (n) {
          var li = el(doc, "li", "tl-row tl-row--done");
          var head = el(doc, "p", "tl-row-top");
          head.appendChild(chipEl(doc, n.kind === "overrule" ? "Overrule" : "Comment", n.kind === "overrule" ? "warn" : "muted"));
          head.appendChild(el(doc, "span", "tl-meta", when(n.created_at)));
          li.append(head, el(doc, "p", "tl-text", str(n.body, 2000)));
          ul4.appendChild(li);
        });
        sn.appendChild(ul4);
      }
      var cid = "tl-note-" + id;
      var l3 = el(doc, "label", "tl-label", "Add a note for the lead"); l3.setAttribute("for", cid);
      var ta3 = el(doc, "textarea", "tl-input"); ta3.id = cid; ta3.rows = 2; ta3.maxLength = 2000;
      var cbw = el(doc, "label", "tl-check");
      var cb = el(doc, "input"); cb.type = "checkbox";
      cbw.append(cb, doc.createTextNode(" Make it an overrule the lead must follow"));
      var send = el(doc, "button", "btn secondary", "Send to the lead"); send.type = "button";
      send.addEventListener("click", function () {
        if (!ta3.value.trim()) { say("Write the note first.", "bad"); ta3.focus(); return; }
        act("/trainer/leads/comment", { id: id, body: ta3.value.trim(), kind: cb.checked ? "overrule" : "comment" }, "Sent. The lead reads it before its next reply.", send);
      });
      var r3 = el(doc, "div", "tl-acts"); r3.appendChild(send);
      sn.append(l3, ta3, cbw, r3);

      /* logged work */
      if (items.length) {
        var si = section("Logged work", items.length);
        var ul5 = el(doc, "ul", "tl-items");
        items.slice(-15).forEach(function (it) {
          var li = el(doc, "li", "tl-item");
          li.appendChild(el(doc, "span", "tl-meta", "W" + str(it.week, 4) + " · " + (KINDS[it.kind] || "Item") + (it.status === "done" ? " · done" : it.status === "dropped" ? " · dropped" : "")));
          li.appendChild(el(doc, "span", "tl-text", str(it.text, 600)));
          ul5.appendChild(li);
        });
        si.appendChild(ul5);
      }

      /* conversation */
      messages.sort(function (a, b) { return (Number(a.created_at) || 0) - (Number(b.created_at) || 0); });
      var det2 = el(doc, "details", "tl-more tl-convo");
      if (opts.openLog) det2.open = true;
      det2.appendChild(el(doc, "summary", "", messages.length ? "Conversation (" + messages.length + " messages)" : "Conversation (none yet)"));
      var log = el(doc, "ol", "tl-log");
      messages.slice(-200).forEach(function (m) {
        var who = m.sender === "learner" ? "you" : m.sender === "lead" ? "lead" : "system";
        var li = el(doc, "li", "tl-msg tl-msg--" + who);
        var meta = el(doc, "p", "tl-msg-meta");
        if (who === "lead" && root.FDEAI && root.FDEAI.mark) meta.appendChild(root.FDEAI.mark("AI client lead"));
        else meta.appendChild(el(doc, "b", "", who === "you" ? firstName(learner.name) : "Program"));
        meta.appendChild(el(doc, "span", "tl-meta", (m.channel === "email" ? "Email" : "Chat") + " · " + when(m.created_at)));
        if (m.status === "due") meta.appendChild(chipEl(doc, "Not delivered yet", "info"));
        if (m.status === "held") meta.appendChild(chipEl(doc, "Held back", "warn"));
        if (m.flag && FLAGS[m.flag]) meta.appendChild(chipEl(doc, FLAGS[m.flag], m.flag === "scope_change" ? "scope" : m.flag === "distress" ? "bad" : "warn"));
        li.appendChild(meta);
        if (m.subject) li.appendChild(el(doc, "p", "tl-msg-subject", str(m.subject, 200)));
        var parts = splitQuote(str(m.body, 8000));
        if (parts.quote) {
          var q = el(doc, "blockquote", "tl-quote");
          q.appendChild(el(doc, "b", "", parts.quote.who + ":"));
          q.appendChild(el(doc, "span", "", " " + parts.quote.text));
          li.appendChild(q);
        }
        li.appendChild(el(doc, "p", "tl-msg-body", parts.text));
        log.appendChild(li);
      });
      det2.appendChild(log);
      body.appendChild(det2);

      var f = doc.getElementById("tl-focus");
      if (f && opts.focus && !opts._focused) { opts._focused = true; if (f.scrollIntoView) f.scrollIntoView({ block: "center" }); }
    }

    return load(false);
  }

  /* ---- banner composer ---- */
  function readRecent() {
    try { var v = JSON.parse(root.localStorage.getItem(RECENT_KEY) || "[]"); return Array.isArray(v) ? v.filter(function (b) { return b && HEX.test(String(b.id)); }) : []; } catch (e) { return []; }
  }
  function writeRecent(list) { try { root.localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 10))); } catch (e) { /* convenience only */ } }

  function openBanner(doc, api, cohort, from) {
    if (!cohort || !cohort.slug) return;
    var d = doc.getElementById("dk-banner-dlg");
    if (!d) {
      d = doc.createElement("dialog");
      d.id = "dk-banner-dlg"; d.className = "dk-dlg";
      d.setAttribute("aria-labelledby", "dk-bn-h");
      doc.body.appendChild(d);
    }
    var back = from || doc.activeElement;
    d.onclose = function () { if (back && back.focus) back.focus(); };
    var label = str(cohort.label || cohort.slug, 80);
    d.textContent = "";
    var form = el(doc, "form", "dk-dlg-in"); form.noValidate = true;
    var h = el(doc, "h2", "", "Announce to " + label); h.id = "dk-bn-h"; h.tabIndex = -1;
    form.appendChild(h);
    form.appendChild(el(doc, "p", "dk-muted", "Every learner in " + label + " sees it at the top of each page, and in their bell, until they close it or it ends."));
    function field(lbl, node, hint) {
      var w = el(doc, "div", "tr-field");
      var l = el(doc, "label", "", lbl); l.setAttribute("for", node.id);
      w.append(l, node);
      if (hint) { var p = el(doc, "p", "dk-muted tl-small", hint); p.id = node.id + "-hint"; node.setAttribute("aria-describedby", p.id); w.appendChild(p); }
      form.appendChild(w);
      return node;
    }
    var title = el(doc, "input", "tl-input"); title.id = "dk-bn-title"; title.type = "text"; title.maxLength = 140; title.autocomplete = "off";
    var text = el(doc, "textarea", "tl-input"); text.id = "dk-bn-body"; text.rows = 3; text.maxLength = 2000;
    var link = el(doc, "input", "tl-input"); link.id = "dk-bn-link"; link.type = "text"; link.maxLength = 300; link.autocomplete = "off";
    var exp = el(doc, "select", "tl-input"); exp.id = "dk-bn-exp";
    EXPIRES.forEach(function (x) { var o = el(doc, "option", "", x[1]); o.value = String(x[0]); if (x[0] === 7) o.selected = true; exp.appendChild(o); });
    field("Title", title, "Up to 140 characters.");
    field("Message (optional)", text);
    field("Link (optional)", link, "A page on this site like /weeks/w01/, or an https link.");
    field("Show it for", exp);
    var pv = el(doc, "div", "tl-preview");
    pv.appendChild(el(doc, "p", "tl-label", "Preview"));
    var pvb = el(doc, "div", "nb-banner");
    var pvw = el(doc, "div", "nb-banner-words");
    var pt = el(doc, "p", "nb-banner-title"), pb = el(doc, "p", "nb-banner-body");
    pvw.append(pt, pb); pvb.appendChild(pvw); pv.appendChild(pvb);
    form.appendChild(pv);
    function preview() { pt.textContent = title.value.trim() || "Your title"; pb.textContent = text.value.trim(); pb.hidden = !text.value.trim(); }
    title.addEventListener("input", preview); text.addEventListener("input", preview); preview();
    var err = el(doc, "p", "tr-err"); err.setAttribute("role", "status"); err.setAttribute("aria-live", "polite");
    form.appendChild(err);
    var acts = el(doc, "div", "dk-acts");
    var cancel = el(doc, "button", "btn secondary", "Close"); cancel.type = "button";
    var post = el(doc, "button", "btn", "Post to " + label); post.type = "submit";
    acts.append(cancel, post);
    form.appendChild(acts);
    var recentBox = el(doc, "div", "tl-recent");
    form.appendChild(recentBox);
    d.appendChild(form);
    cancel.addEventListener("click", function () { if (d.close) d.close(); else d.removeAttribute("open"); });

    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      var t = title.value.trim(), lk = bannerLink(link.value);
      if (!t) { err.textContent = "Add a title."; title.focus(); return; }
      if (!lk.ok) { err.textContent = "The link must be an https link or a page on this site like /weeks/w01/."; link.focus(); return; }
      var days = Number(exp.value);
      var payload = { cohort: cohort.slug, title: t, body: text.value.trim() || undefined, link: lk.value || undefined, expiresInDays: days > 0 ? days : undefined };
      post.disabled = true; err.textContent = "Posting…";
      var res = await call(api, "/trainer/banner", payload);
      post.disabled = false;
      if (!res.ok || !res.data || !HEX.test(String(res.data.id || ""))) { err.textContent = failWord(res, "The banner didn't post. Nothing was sent."); return; }
      writeRecent([{ id: res.data.id, cohort: cohort.slug, title: t.slice(0, 140), at: Date.now() }].concat(readRecent().filter(function (b) { return b.id !== res.data.id; })));
      err.textContent = "Posted. Learners see it on their next page load.";
      title.value = text.value = link.value = ""; preview();
      drawRecent();
    });

    async function drawRecent() {
      var mine = readRecent().filter(function (b) { return b.cohort === cohort.slug; }).slice(0, 5);
      recentBox.textContent = "";
      if (!mine.length) return;
      recentBox.appendChild(el(doc, "h3", "dk-h3", "Banners you posted here"));
      var ul = el(doc, "ul", "tl-list");
      recentBox.appendChild(ul);
      for (var i = 0; i < mine.length; i++) {
        var b = mine[i];
        var li = el(doc, "li", "tl-row");
        var head = el(doc, "p", "tl-row-top");
        head.appendChild(el(doc, "b", "", b.title));
        var st = el(doc, "span", "tl-meta", "Checking…");
        head.appendChild(st);
        li.appendChild(head);
        ul.appendChild(li);
        var res = await call(api, "/trainer/banner/status?id=" + encodeURIComponent(b.id));
        if (!res.ok || !res.data) { st.textContent = res.status === 404 ? "No longer on the server" : "Status unavailable"; continue; }
        var ban = res.data.banner || {}, closed = Array.isArray(res.data.closed) ? res.data.closed.length : 0;
        var total = closed + (Array.isArray(res.data.open) ? res.data.open.length : 0);
        var ended = ban.expiresAt && Number(ban.expiresAt) <= Date.now();
        st.textContent = (ended ? "Ended" : ban.expiresAt ? "Ends " + when(ban.expiresAt) : "Showing until you end it") + " · closed by " + closed + " of " + total;
        if (!ended) endButton(li, b.id);
      }
    }
    function endButton(li, bid) {
      var btn = el(doc, "button", "btn secondary", "End this banner"); btn.type = "button";
      var armed = false;
      btn.addEventListener("click", async function () {
        if (!armed) { armed = true; btn.textContent = "Yes, end it for everyone"; return; }
        btn.disabled = true;
        var res = await call(api, "/trainer/banner/end", { id: bid });
        if (!res.ok) { err.textContent = failWord(res, "The banner didn't end. It's still showing."); btn.disabled = false; return; }
        err.textContent = "Ended. It disappears on learners' next page load.";
        drawRecent();
      });
      li.appendChild(btn);
    }

    if (d.showModal) { if (!d.open) d.showModal(); } else d.setAttribute("open", "");
    drawRecent();
    title.focus();
  }

  root.FDETrainerLeads = {
    summary: summary,
    forLearner: forLearner,
    clearMarkers: clearMarkers,
    renderLearner: renderLearner,
    openBanner: openBanner,
    reasonWord: reasonWord,
    urgent: function (r) { return !!URGENT[r]; },
    _test: { splitQuote: splitQuote, bannerLink: bannerLink, failWord: failWord, decisionOf: decisionOf, when: when, readRecent: readRecent, writeRecent: writeRecent }
  };
})(typeof window !== "undefined" ? window : globalThis);
