/* Numbers and rules match assets/js/interactive.js, so both sites teach the same thing. Without JavaScript the
   boxes stay empty and the prose still reads whole. */
(function () {
  "use strict";
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };

  // the lesson's own questions and answers may use these plain tags; anything else in them shows as text
  var rich = function (s) {
    return String(s || "").replace(/&(?!#?\w+;)/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/&lt;(\/?(?:b|strong|i|em|code|br))&gt;/g, "<$1>");
  };

  function temp(el, n) {
    var logits = [3.2, 2.4, 1.9, 1.2, 0.6];
    var labels = ["approve", "review", "deny", "escalate", "defer"];
    var id = "demo-temp-" + n;
    el.classList.add("demo");
    el.innerHTML =
      '<p class="demo-k">Try it <span>Temperature, and how the next token is picked</span></p>' +
      '<div class="demo-row"><label for="' + id + '">Temperature</label>' +
      '<input id="' + id + '" class="demo-range" type="range" min="0" max="100" value="20" aria-describedby="' + id + '-v">' +
      '<output class="demo-val num" id="' + id + '-v" for="' + id + '"></output></div>' +
      '<p class="demo-desc" aria-live="polite"></p>' +
      '<ul class="demo-bars" aria-label="Chance of each next token"></ul>';
    var range = el.querySelector("input"), out = el.querySelector("output"), desc = el.querySelector(".demo-desc"), bars = el.querySelector(".demo-bars");
    function upd() {
      var t = range.value / 100, T = Math.max(0.05, t);
      var ex = logits.map(function (z) { return Math.exp(z / T); });
      var sum = ex.reduce(function (a, b) { return a + b; }, 0);
      out.textContent = t.toFixed(2);
      desc.textContent = t < 0.3 ? "Near-deterministic: it almost always picks the top token. Right for extraction, code and classification."
        : t < 0.8 ? "Balanced: the top token still leads, but others get picked." : "Varied: less likely tokens get picked often, so answers repeat less.";
      bars.innerHTML = ex.map(function (e, i) {
        var p = e / sum * 100;
        return '<li><span class="demo-l">' + labels[i] + '</span><span class="demo-bar"><i style="width:' + p.toFixed(1) + '%"></i></span><span class="demo-p num">' + p.toFixed(0) + "%</span></li>";
      }).join("");
    }
    range.addEventListener("input", upd);
    upd();
  }

  function spot(el, n) {
    var id = "demo-spot-" + n;
    el.classList.add("demo");
    el.innerHTML =
      '<p class="demo-k">Spot the problem</p>' +
      '<pre class="demo-snip">' + esc(el.getAttribute("data-snippet") || "") + "</pre>" +
      '<p class="demo-q">' + rich(el.getAttribute("data-q") || "What's the problem here?") + "</p>" +
      '<button type="button" class="btn btn-outline" aria-expanded="false" aria-controls="' + id + '">Reveal the problem</button>' +
      '<div class="demo-a" id="' + id + '" hidden>' + rich(el.getAttribute("data-a")) + "</div>";
    var btn = el.querySelector("button"), ans = el.querySelector(".demo-a");
    btn.addEventListener("click", function () {
      var open = ans.hidden;
      ans.hidden = !open;
      btn.setAttribute("aria-expanded", String(open));
      btn.textContent = open ? "Hide the answer" : "Reveal the problem";
    });
  }

  function predict(el, n) {
    var id = "demo-predict-" + n;
    el.classList.add("demo");
    el.innerHTML =
      '<p class="demo-k">Predict <span>Make your call before you read on</span></p>' +
      '<p class="demo-q">' + rich(el.getAttribute("data-q")) + "</p>" +
      '<label class="demo-lbl" for="' + id + '-in">Your call, in a sentence</label>' +
      '<textarea class="field demo-field" id="' + id + '-in" rows="2" autocomplete="off"></textarea>' +
      '<button type="button" class="btn btn-outline" aria-expanded="false" aria-controls="' + id + '">Compare with the answer</button>' +
      '<div class="demo-a" id="' + id + '" hidden>' + rich(el.getAttribute("data-a")) + "</div>";
    var btn = el.querySelector("button"), ans = el.querySelector(".demo-a");
    btn.addEventListener("click", function () {
      var open = ans.hidden;
      ans.hidden = !open;
      btn.setAttribute("aria-expanded", String(open));
      btn.textContent = open ? "Hide the answer" : "Compare with the answer";
    });
  }

  function cost(el, n) {
    var id = "demo-cost-" + n;
    var fields = [["in", "Input tokens per call", 4800, 1], ["out", "Output tokens per call", 400, 1], ["pin", "$ per million input", 2, 0.1], ["pout", "$ per million output", 10, 0.1], ["n", "Calls per day", 50000, 1]];
    el.classList.add("demo");
    el.innerHTML =
      '<p class="demo-k">Try it <span>Cost per call, per day and per month</span></p>' +
      '<div class="demo-grid">' + fields.map(function (f) {
        return '<label class="demo-field-l" for="' + id + "-" + f[0] + '">' + esc(f[1]) + '<input class="field num" id="' + id + "-" + f[0] + '" type="number" min="0" step="' + f[3] + '" value="' + f[2] + '" inputmode="decimal"></label>';
      }).join("") + "</div>" +
      '<dl class="demo-sums" aria-live="polite"><div><dt>Per call</dt><dd class="num" data-sum="call"></dd></div><div><dt>Per day</dt><dd class="num" data-sum="day"></dd></div><div><dt>Per month, 30 days</dt><dd class="num" data-sum="mo"></dd></div></dl>' +
      '<p class="demo-desc">Prices here are placeholders. Price a real workload from the provider&rsquo;s dated rate sheet.</p>';
    function v(k) { return parseFloat(el.querySelector("#" + id + "-" + k).value) || 0; }
    function money(x, d) { return new Intl.NumberFormat(undefined, { style: "currency", currency: "USD", minimumFractionDigits: d, maximumFractionDigits: d }).format(x); }
    function upd() {
      var per = v("in") / 1e6 * v("pin") + v("out") / 1e6 * v("pout"), day = per * v("n");
      el.querySelector('[data-sum="call"]').textContent = money(per, 4);
      el.querySelector('[data-sum="day"]').textContent = money(day, 0);
      el.querySelector('[data-sum="mo"]').textContent = money(day * 30, 0);
    }
    el.addEventListener("input", upd);
    upd();
  }

  function retry(el) {
    el.classList.add("demo");
    el.innerHTML =
      '<p class="demo-k">Try it <span>Retry with backoff and jitter</span></p>' +
      '<p class="demo-desc">Base wait 1 s, doubled each attempt, capped at 30 s, full jitter, at most 4 tries.</p>' +
      '<button type="button" class="btn btn-outline">Simulate a flaky call</button>' +
      '<ol class="demo-log" aria-live="polite"></ol><p class="demo-tot" aria-live="polite"></p>';
    var btn = el.querySelector("button"), log = el.querySelector(".demo-log"), tot = el.querySelector(".demo-tot");
    btn.addEventListener("click", function () {
      var max = 4, okAt = 1 + Math.floor(Math.random() * max), t = 0, h = "";
      for (var k = 0; k < max; k++) {
        var cap = Math.min(30, Math.pow(2, k - 1)), wait = k === 0 ? 0 : +(Math.random() * cap).toFixed(2), ok = k === okAt, last = k === max - 1;
        t += wait;
        h += '<li data-ok="' + ok + '"><span class="num">Try ' + (k + 1) + "</span> " + (k === 0 ? "at once" : "after " + wait + " s (up to " + cap + " s)") + ": " +
          (ok ? "200, ship it" : last ? "429 or 5xx, out of tries, use the fallback" : "429 or 5xx, back off") + "</li>";
        if (ok) break;
      }
      log.innerHTML = h;
      tot.textContent = "Added wait about " + t.toFixed(2) + " s. Bounded, never an endless hammer.";
      btn.textContent = "Simulate another call";
    });
  }

  function cloud(el, n) {
    var q = el.querySelector(".ix-cloud-q"), list = el.querySelector(".ix-cloud-options");
    if (!q || !list) return;
    var name = "demo-cloud-" + n;
    el.classList.add("demo");
    var k = document.createElement("p");
    k.className = "demo-k";
    k.innerHTML = "Practice <span>Read the provider&rsquo;s answer</span>";
    // A practice can name its own kind in p.ix-cloud-k, shown as text.
    var own = el.querySelector(".ix-cloud-k");
    if (own) { k.querySelector("span").textContent = own.textContent.trim(); own.remove(); }
    el.insertBefore(k, el.firstChild);
    var items = Array.prototype.slice.call(list.children);
    var fs = document.createElement("fieldset");
    fs.className = "demo-opts";
    fs.innerHTML = '<legend class="sr-only">' + esc(q.textContent.trim()) + "</legend>" + items.map(function (li, j) {
      return '<label class="opt"><input type="radio" name="' + name + '" value="' + j + '"><span>' + li.innerHTML + '</span><span class="why"></span></label>';
    }).join("");
    list.replaceWith(fs);
    var fb = document.createElement("p");
    fb.className = "fb";
    fb.setAttribute("aria-live", "polite");
    fs.after(fb);
    fs.addEventListener("change", function () {
      var sel = +fs.querySelector("input:checked").value;
      fs.querySelectorAll(".opt").forEach(function (o, j) {
        var right = items[j].hasAttribute("data-correct");
        o.removeAttribute("data-mark");
        o.querySelector(".why").textContent = "";
        if (right) { o.setAttribute("data-mark", "right"); o.querySelector(".why").textContent = j === sel ? "Correct" : "Correct answer"; }
        else if (j === sel) { o.setAttribute("data-mark", "wrong"); o.querySelector(".why").textContent = "Your pick"; }
      });
      var ok = items[sel].hasAttribute("data-correct");
      fb.className = "fb " + (ok ? "ok" : "no");
      fb.innerHTML = "<b>" + (ok ? "Right." : "Not quite.") + "</b> " + esc(items[sel].getAttribute("data-why") || "");
    });
  }

  Array.prototype.forEach.call(document.querySelectorAll(".ix-predict"), predict);
  Array.prototype.forEach.call(document.querySelectorAll(".ix-cost"), cost);
  Array.prototype.forEach.call(document.querySelectorAll(".ix-retry"), retry);
  Array.prototype.forEach.call(document.querySelectorAll(".ix-cloud"), cloud);
  Array.prototype.forEach.call(document.querySelectorAll(".ix-temp"), temp);
  Array.prototype.forEach.call(document.querySelectorAll(".ix-spot"), spot);
})();
