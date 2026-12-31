(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.FDETrainerUI = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
  function tabsFor(container) {
    return Array.from(container.querySelectorAll(".tr-tab"));
  }

  function activateTab(container, tab, moveFocus) {
    const which = tab.getAttribute("data-tab");
    tabsFor(container).forEach(function (candidate) {
      const selected = candidate === tab;
      candidate.classList.toggle("on", selected);
      candidate.setAttribute("aria-selected", selected ? "true" : "false");
      candidate.tabIndex = selected ? 0 : -1;
    });
    container.querySelectorAll(".tr-tabpanel").forEach(function (panel) {
      panel.hidden = panel.getAttribute("data-panel") !== which;
    });
    if (moveFocus) tab.focus();
  }

  function bindTabs(container) {
    const tabs = tabsFor(container);
    tabs.forEach(function (tab) {
      tab.tabIndex = tab.getAttribute("aria-selected") === "true" ? 0 : -1;
      tab.addEventListener("click", function () { activateTab(container, tab, false); });
      tab.addEventListener("keydown", function (event) {
        const shown = tabs.filter(function (t) { return !t.hidden; });
        const at = Math.max(0, shown.indexOf(tab));
        let next = null;
        if (event.key === "ArrowRight") next = shown[(at + 1) % shown.length];
        else if (event.key === "ArrowLeft") next = shown[(at - 1 + shown.length) % shown.length];
        else if (event.key === "Home") next = shown[0];
        else if (event.key === "End") next = shown[shown.length - 1];
        if (!next) return;
        event.preventDefault();
        activateTab(container, next, true);
      });
    });
  }

  function describedBy(input) {
    return (input.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean);
  }

  function clearFieldError(input, error) {
    error.textContent = "";
    input.removeAttribute("aria-invalid");
    const ids = describedBy(input).filter(function (id) { return id !== error.id; });
    if (ids.length) input.setAttribute("aria-describedby", ids.join(" "));
    else input.removeAttribute("aria-describedby");
  }

  function setFieldError(input, error, message, moveFocus) {
    clearFieldError(input, error);
    if (!message) return;
    error.textContent = message;
    input.setAttribute("aria-invalid", "true");
    const ids = describedBy(input);
    if (error.id && !ids.includes(error.id)) ids.push(error.id);
    if (ids.length) input.setAttribute("aria-describedby", ids.join(" "));
    if (moveFocus) input.focus();
  }

  /* Pages for a long list. pageOf says which rows to draw; pagerHTML draws "1 to 5 of 8" with its two buttons, or nothing when
     one page holds everything. A button at its end stays focusable, so the keyboard never loses its place. */
  function pageOf(count, per, page) {
    const last = Math.max(0, Math.ceil(count / per) - 1), at = Math.min(Math.max(0, page), last);
    return { at: at, last: last, from: at * per, to: Math.min(count, (at + 1) * per), count: count };
  }
  function pagerHTML(p, what) {
    if (!p.last) return "";
    const b = function (step, word, off, d) {
      return '<button type="button" class="icon-btn" data-pg="' + step + '" aria-label="' + word + " " + what + '"' + (off ? ' aria-disabled="true"' : "") +
        '><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"/></svg></button>';
    };
    return '<span class="pg"><span class="num" role="status">' + (p.from + 1) + " to " + p.to + " of " + p.count + "</span>" +
      b(-1, "Previous", !p.at, "M15 6l-6 6 6 6") + b(1, "Next", p.at === p.last, "M9 6l6 6-6 6") + "</span>";
  }
  /* One listener on the box that holds the list and its pager. turn(step) draws the new page; the rows then slide in from the
     side they came from, and the focus stays on the button that was pressed. */
  function bindPager(box, rows, turn) {
    box.addEventListener("click", function (event) {
      const b = event.target.closest("[data-pg]");
      if (!b || b.getAttribute("aria-disabled")) return;
      const step = Number(b.getAttribute("data-pg"));
      turn(step);
      const list = box.querySelector(rows), again = box.querySelector('[data-pg="' + step + '"]');
      if (list) { list.removeAttribute("data-slide"); void list.offsetWidth; list.setAttribute("data-slide", step > 0 ? "next" : "back"); }
      if (again) again.focus({ preventScroll: true });
    });
  }

  return { activateTab, bindTabs, clearFieldError, setFieldError, pageOf, pagerHTML, bindPager };
});
