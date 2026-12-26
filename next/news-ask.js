/* Ask on the two news pages: drafted replies from the saved briefs, with the stories cited. No network calls.
   FDE_NEWS_ASK.about(story, page) sets the story a question is about; page is "front" or "story". */
(function () {
  "use strict";
  var N = window.FDE_NEWS, weeks = window.NEWS || [], esc = N.esc;
  var now = N.today(new Date()), subject = null, page = "front";
  var DRAFT = '<p class="ask-mock">Draft reply built from this page\'s brief data.</p>';
  var STOP = "what does this mean that with from have will which about there their them they your into when where does should would could make need".split(" ");
  function terms(s) { return (String(s).toLowerCase().match(/[a-z0-9.]{3,}/g) || []).filter(function (w) { return STOP.indexOf(w) < 0; }); }
  var DOCS = N.all(weeks).filter(function (s) { return !s.superseded; }).map(function (s) {
    return { story: s, terms: terms(s.headline + " " + s.headline + " " + s.summary + " " + s.tags.join(" ") + " " + s.links.map(function (l) { return l.t; }).join(" ")) };
  });
  function search(q, most) {
    var asked = terms(q);
    return DOCS.map(function (d) {
      var score = 0;
      asked.forEach(function (x) { var n = d.terms.filter(function (y) { return y === x; }).length; if (n) score += 1 + Math.log(n); });
      return { story: d.story, score: score };
    }).filter(function (r) { return r.score >= 2; }).sort(function (a, b) { return b.score - a.score || (String(a.story.published) < String(b.story.published) ? 1 : -1); })
      .slice(0, most).map(function (r) { return r.story; });
  }
  function lessonsOf(week) {
    var by = {};
    week.items.forEach(function (s) {
      if (s.superseded) return;
      s.links.forEach(function (l) {
        var x = by[l.id] || (by[l.id] = { id: l.id, w: l.w, name: l.label + " " + l.t, strong: 0 });
        if (l.strength === "strong") x.strong++;
      });
    });
    return Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.strong - a.strong || (a.id < b.id ? -1 : 1); });
  }
  function dateItems(list) {
    return "<ul>" + list.map(function (x) {
      return "<li><strong>" + N.full(x.date) + ":</strong> " + esc(x.label) + (x.story.flags.length ? " <em>(" + esc(x.story.flags[0]) + ")</em>" : "") + "</li>";
    }).join("") + "</ul>";
  }
  function cite(story, i) {
    return "<li><strong>[" + (i + 1) + "] " + esc(story.headline) + '</strong> <span class="nw-ac-m">' + esc(story.sources[0] ? story.sources[0].org : "") + (story.published ? ", " + N.md(story.published) : "") + "</span><br>" +
      esc(N.firstSentence(story.summary)) + (story.flags.length ? " <em>" + esc(story.flags.join("; ")) + ".</em>" : "") +
      (story.links.length ? '<br><span class="nw-ac-m">Touches ' + story.links.map(function (l) { return esc(l.label + " " + l.t); }).join(", ") + "</span>" : "") + "</li>";
  }
  function cited(stories) { return '<ol class="nw-ac">' + stories.map(cite).join("") + "</ol>"; }

  window.FDE_ASK_HOOK = function (q) {
    var lq = q.toLowerCase(), week = weeks[0];
    if (!week) return "";
    if (subject && (page === "story" || /top story/.test(lq))) {
      return "<p>Here’s what the brief has on this story:</p>" + cited([subject]) +
        (N.dates(subject).length ? dateItems(N.dates(subject).map(function (k) { return { date: k.date, label: k.label, story: subject }; })) : "") + DRAFT;
    }
    if (/deadline|date|due|coming/.test(lq)) {
      var legal = /complian|law|legal|regulat/.test(lq);
      var dates = N.upcoming(weeks, now).filter(function (x) { return !legal || x.story.section === "compliance"; });
      if (dates.length) return "<p>From the brief, the next dates" + (legal ? " for compliance" : "") + ":</p>" + dateItems(dates.slice(0, 5)) + DRAFT;
    }
    if (/act on|act now|urgent|right away/.test(lq)) {
      var act = week.items.filter(function (s) { return !s.superseded && s.badge === "act_now"; });
      if (act.length) return "<p>In the " + esc(N.span(week)) + " brief, " + (act.length === 1 ? "one story needs" : act.length + " stories need") + " action now:</p>" + cited(act) + DRAFT;
    }
    var one = /week (\d+)/.exec(lq);
    if (/my lesson|my course|affect|touch|change/.test(lq)) {
      var lessons = lessonsOf(week).filter(function (l) { return !one || l.w === +one[1]; });
      if (lessons.length) return "<p>In the " + esc(N.span(week)) + " brief, these lessons are touched" + (one ? " in Week " + esc(one[1]) : "") + ":</p><ul>" + lessons.map(function (l) {
        return "<li><strong>" + esc(l.name) + ":</strong> " + (l.strong ? l.strong + " stated fact changes" : "related, no stated fact changes") + "</li>";
      }).join("") + "</ul><p>Lessons marked as changing a fact are being updated; until then, trust the brief’s date over the lesson’s.</p>" + DRAFT;
    }
    var found = search(q, 3);
    if (!found.length) return "<p>The brief archive doesn’t cover that yet. It covers " + esc(N.md(weeks[weeks.length - 1].from)) + " to " + esc(N.md(week.to)) + ", " + weeks.length + " weekly issues.</p>" + DRAFT;
    return "<p>Here’s what the brief has, newest and closest first:</p>" + cited(found) +
      "<p>Live, the assistant writes one answer from these stories and cites them as [1], [2]. It never answers past what they say.</p>" + DRAFT;
  };
  window.FDE_NEWS_ASK = { about: function (story, where) { subject = story; page = where; } };
})();
