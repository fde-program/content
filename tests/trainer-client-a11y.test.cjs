'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const vm = require('node:vm');
const { loadPage, openPage } = require('./support/page-model.cjs');
const ui = require('../assets/js/trainer-ui.js');

function runInlineScripts(page, globals) {
  const sandbox = { document: page.doc, console, URLSearchParams, setTimeout, clearTimeout, ...globals };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  for (const script of page.doc.querySelectorAll('script')) {
    if (!script.getAttribute('src')) vm.runInContext(script.textContent, sandbox);
  }
  page.doc.readyState = 'complete';
  page.doc.dispatch('DOMContentLoaded');
  return sandbox;
}

function storage(values) {
  const map = new Map(Object.entries(values));
  return { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
}

function mountTrainer() {
  const page = loadPage('next/trainer.html');
  const requests = [];
  runInlineScripts(page, {
    localStorage: storage({ fde_identity: JSON.stringify({ name: 'Synthetic Trainer', role: 'trainer' }), fde_session: 'synthetic' }),
    FDETrainerUI: ui,
    fetch: (url) => { requests.push(url); return new Promise(() => {}); },
    alert() {}, prompt() {},
  });
  return { page, requests, $: (id) => page.doc.getElementById(id) };
}

function element(attrs = {}) {
  const values = new Map(Object.entries(attrs).map(([key, value]) => [key, String(value)]));
  const listeners = {};
  return {
    id: attrs.id || '', hidden: false, tabIndex: 0, textContent: '', focused: false,
    classList: { toggle() {} },
    getAttribute(name) { return values.get(name) ?? null; },
    setAttribute(name, value) { values.set(name, String(value)); },
    removeAttribute(name) { values.delete(name); },
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    dispatch(type, event = {}) { for (const fn of listeners[type] || []) fn(event); },
    focus() { this.focused = true; },
  };
}

function tabsHarness() {
  const reports = element({ id: 'tab-reports', 'data-tab': 'reports', 'aria-selected': 'true' });
  const logins = element({ id: 'tab-logins', 'data-tab': 'logins', 'aria-selected': 'false' });
  const reportsPanel = element({ 'data-panel': 'reports' });
  const loginsPanel = element({ 'data-panel': 'logins' });
  loginsPanel.hidden = true;
  const container = {
    querySelectorAll(selector) {
      if (selector === '.tr-tab') return [reports, logins];
      if (selector === '.tr-tabpanel') return [reportsPanel, loginsPanel];
      return [];
    },
  };
  ui.bindTabs(container);
  return { reports, logins, reportsPanel, loginsPanel };
}

function keyEvent(key) {
  return { key, prevented: false, preventDefault() { this.prevented = true; } };
}

// The roster's own learner picker, Cohort select and Refresh button are gone: the weekly report moved into the
// learner panel's Overview (trainer-additions.html section 5) and the header cohort select drives the roster
// (section 8). The AI use today card moved to the AI tab (desk-ai-tab draft, approved Dec 15).
test('the roster has no report picker, Cohort select or Refresh button; AI use sits on its own AI tab', () => {
  const { $ } = mountTrainer();
  for (const id of ['rep-name', 'rep-go', 'rep-out', 'ov-cohort', 'ov-refresh']) assert.equal($(id), null, id + ' is gone');
  const card = $('ai-card');
  assert.ok(card, 'AI use today card');
  assert.ok(card.closest('#panel-ai'), 'the AI use card sits on the AI tab');
  assert.equal(card.closest('#panel-reports'), null, 'and no longer on the Roster tab');
  const tab = $('tab-ai');
  assert.equal(tab.getAttribute('role'), 'tab');
  assert.equal(tab.getAttribute('aria-controls'), 'panel-ai');
  assert.equal($('panel-ai').getAttribute('aria-labelledby'), 'tab-ai');
  assert.ok($('ai-chart').closest('#panel-ai') && $('mk-root').closest('#panel-ai'), 'chart and Your model key are on the AI tab');
  assert.ok($('ov-count'), 'the roster still says how many learners it shows');
});

// The number is typed in the New cohort pop-up, so this one runs the desk's own scripts too.
test('cohort validation is announced, associated, focused, and cleared after correction', async () => {
  const page = await openPage('next/trainer.html', {
    run: ['trainer-ui.js', 'cohort-days.js', 'trainer-cohort.js', 'trainer-desk.js'],
    identity: { name: 'Synthetic Trainer', role: 'trainer' },
    answer: () => ({ ok: true, cohorts: [], learners: [], logins: [], you: { owner: true } }),
  });
  for (let i = 0; i < 20; i += 1) await page.settle();
  const $ = (id) => page.doc.getElementById(id);
  const save = () => $('dk-s-form').dispatch('submit', { preventDefault() {} });
  $('c-new').click();
  const error = $('dk-num-x');
  const input = $('dk-num');
  assert.equal(error.getAttribute('role'), 'status');
  assert.equal(error.getAttribute('aria-live'), 'polite');
  assert.equal(error.getAttribute('aria-atomic'), 'true');

  input.value = '   ';
  input.dispatch('input');
  page.doc.activeElement = page.doc.body;
  save();
  assert.equal(error.textContent, 'Enter a cohort number.');
  assert.equal(input.getAttribute('aria-invalid'), 'true');
  assert.ok(input.getAttribute('aria-describedby').split(/\s+/).includes('dk-num-x'));
  assert.ok(page.doc.activeElement === input);

  input.value = '2567';
  input.dispatch('input');
  assert.equal(error.textContent, '');
  assert.equal(input.getAttribute('aria-invalid'), null);
  assert.equal(input.getAttribute('aria-describedby'), 'dk-num-h', 'only its own help is left');
});

test('field error helpers preserve existing descriptions', () => {
  const input = element({ 'aria-describedby': 'cohort-hint' });
  const error = element({ id: 'c-err' });
  ui.setFieldError(input, error, 'Enter a cohort number.', true);
  assert.equal(error.textContent, 'Enter a cohort number.');
  assert.equal(input.getAttribute('aria-invalid'), 'true');
  assert.equal(input.getAttribute('aria-describedby'), 'cohort-hint c-err');
  assert.equal(input.focused, true);
  ui.clearFieldError(input, error);
  assert.equal(error.textContent, '');
  assert.equal(input.getAttribute('aria-invalid'), null);
  assert.equal(input.getAttribute('aria-describedby'), 'cohort-hint');
});

test('trainer tabs use roving tabindex and arrow/Home/End selection movement', () => {
  const h = tabsHarness();
  assert.equal(h.reports.tabIndex, 0);
  assert.equal(h.logins.tabIndex, -1);

  const right = keyEvent('ArrowRight');
  h.reports.dispatch('keydown', right);
  assert.equal(right.prevented, true);
  assert.equal(h.reports.getAttribute('aria-selected'), 'false');
  assert.equal(h.reports.tabIndex, -1);
  assert.equal(h.logins.getAttribute('aria-selected'), 'true');
  assert.equal(h.logins.tabIndex, 0);
  assert.equal(h.logins.focused, true);
  assert.equal(h.reportsPanel.hidden, true);
  assert.equal(h.loginsPanel.hidden, false);

  const home = keyEvent('Home');
  h.logins.dispatch('keydown', home);
  assert.equal(h.reports.getAttribute('aria-selected'), 'true');
  assert.equal(h.reports.focused, true);

  const end = keyEvent('End');
  h.reports.dispatch('keydown', end);
  assert.equal(h.logins.getAttribute('aria-selected'), 'true');

  h.reports.dispatch('click');
  assert.equal(h.reports.getAttribute('aria-selected'), 'true');
  assert.equal(h.reportsPanel.hidden, false);
});

test('the trainer desk sits in the shared top bar: the usual links, then Trainer desk as the current page', () => {
  const page = loadPage('next/trainer.html');
  const nav = page.doc.querySelector('nav.topnav');
  assert.ok(nav, 'the D top bar has its primary nav');
  const links = nav.querySelectorAll('a');
  assert.deepEqual(links.map((a) => a.textContent.trim()), ['Curriculum', 'Resources', 'Client', 'News', 'Trainer desk']);
  assert.equal(links[0].getAttribute('href'), 'index.html');
  const desk = links[links.length - 1];
  assert.equal(desk.getAttribute('href'), 'trainer.html');
  assert.equal(desk.getAttribute('aria-current'), 'page');
  assert.ok(desk.classList.contains('trainer-nav'), 'learner.js adds no second desk link');
  assert.equal(links.filter((a) => a.getAttribute('aria-current') === 'page').length, 1, 'only the desk is marked current');
});

// Retired: this checked the old root client-delivery.html, which only forwards to the lead page's Requirements tab now.
