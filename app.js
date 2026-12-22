/* ══════════════════════════════════════════════════════════════════
   SIDBI Compass: SIDBI Officer Grade A (General stream), 27 December 2026
   (and Enforcement Officer / Accounts Officer: same syllabus).
   Vanilla SPA, no build step. The study data is one sealed file (p/data.bin,
   AES-GCM, gzip inside); its key arrives once in the private link (#key=…)
   and stays in this browser. Progress lives in this browser only.
   Look and engine forked from CGL Compass.
   ══════════════════════════════════════════════════════════════════ */
(function () {
"use strict";

var EXAM = new Date(2026, 11, 27, 9, 0, 0);      // Phase I and Phase II, Sunday 27 December 2026 (SIDBI Advt. 8/2026-27)
var MAINS = EXAM;
var VER = "c00e2388b6";
var BRAND = "SIDBI Compass";

/* ── helpers ── */
function h(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
function el(s, r) { return (r || document).querySelector(s); }
function els(s, r) { return [].slice.call((r || document).querySelectorAll(s)); }
function pc(a, b) { return b ? Math.round(a / b * 100) : 0; }
function arr() { return '<i>&#8250;</i>'; }
function reduceMotion() { return matchMedia("(prefers-reduced-motion: reduce)").matches; }
function dayOnly(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
function daysTo(d) { var n = Math.round((dayOnly(d) - dayOnly(new Date())) / 864e5); return n > 0 ? n : 0; }
function ymd(d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

/* ── state, this browser only ── */
var SKEYS = ["prac", "log", "att", "learn", "plan", "seen", "wr"];
function fresh() { var o = {}; SKEYS.forEach(function (k) { o[k] = {}; }); return o; }
var ST = (function () { try { var s = JSON.parse(localStorage.getItem("sb-state") || "null"); if (s) { SKEYS.forEach(function (k) { s[k] = s[k] || {}; }); return s; } } catch (e) {} return fresh(); })();
var saveT = null;
function save() { clearTimeout(saveT); saveT = setTimeout(function () { lsSet("sb-state", JSON.stringify(ST)); }, 120); }
window.addEventListener("pagehide", function () { lsSet("sb-state", JSON.stringify(ST)); });

/* ── data ── */
var D = null, QIDX = null, PIDX = null;
function b64u(s) { s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
function takeKey() {
  var m = /[#&?]key=([A-Za-z0-9_-]{40,})/.exec(location.hash);
  if (m) { lsSet("sb-key", m[1]); history.replaceState(null, "", location.pathname + location.search + "#/"); }
  return lsGet("sb-key", "");
}
function loadData() {
  var k = takeKey();
  if (!k) return Promise.reject(new Error("nokey"));
  var key;
  return crypto.subtle.importKey("raw", b64u(k), "AES-GCM", false, ["decrypt"]).then(function (x) { key = x; return fetch("p/data.bin?v=" + VER); })
    .then(function (r) { if (!r.ok) throw new Error("The study data did not download (" + r.status + ")."); return r.arrayBuffer(); })
    .then(function (buf) { return crypto.subtle.decrypt({ name: "AES-GCM", iv: buf.slice(0, 12) }, key, buf.slice(12)).catch(function () { throw new Error("badkey"); }); })
    .then(function (pt) { return new Response(new Blob([pt]).stream().pipeThrough(new DecompressionStream("gzip"))).json(); })
    .then(function (j) { D = j; QIDX = null; PIDX = null; });
}
function qById(id) { if (!QIDX) { QIDX = {}; D.qs.forEach(function (q) { QIDX[q.id] = q; }); } return QIDX[id]; }
function paper(id) { return D.papers.filter(function (p) { return p.id === id; })[0]; }
function paperQs(p) { return p.qids.map(qById).filter(Boolean); }
function paperOf(q) {
  if (!PIDX) { PIDX = {}; D.papers.forEach(function (p) { p.qids.forEach(function (id) { PIDX[id] = p; }); }); }
  return PIDX[q.id];
}

/* ── sections and marks ── */
function SECS() { return D.secs; }
function secOf(k) { return D.secs.filter(function (s) { return s.k === k; })[0] || { k: k, name: k, short: k, tone: "q", topics: [] }; }
function secsOf(pp) { return D.secs.filter(function (s) { return pp === "pre" ? !!s.pre : pp === "mainsonly" ? !s.pre : !!(s.mains || s.desc); }); }
/* SIDBI: Phase I questions carry 1 mark, Paper III objective questions 1 or 2; a quarter of the marks off for a wrong answer. */
function plusOf(q, kind) { return q.m || 1; }
function minusOf(q, kind) { return plusOf(q, kind) / 4; }
function fmtM(x) { return (Math.round(x * 100) / 100).toString(); }

/* ── answers and stats ── */
function logAnswer(q, v) {
  if (v == null) return;
  var e = ST.log[q.id] || { n: 0, w: 0, ok: 0 };
  e.n++; if (v !== q.a) { e.w++; e.ok = 0; } else if (e.w) e.ok++;
  e.t = Date.now(); ST.log[q.id] = e;
}
function errList() {
  var out = [];
  Object.keys(ST.log).forEach(function (id) { var e = ST.log[id], q = qById(id); if (q && e.w && e.ok < 2) out.push({ q: q, e: e }); });
  return out.sort(function (a, b) { return b.e.t - a.e.t; });
}
function topicQs(sk, t) { return D.qs.filter(function (q) { return q.s === sk && q.t === t; }); }
function secQs(sk) { return D.qs.filter(function (q) { return q.s === sk; }); }
function statOf(qs) {
  var done = 0, right = 0;
  qs.forEach(function (q) { var v = ST.prac[q.id]; if (v != null) { done++; if (v === q.a) right++; } });
  return { n: qs.length, done: done, right: right, acc: done ? Math.round(right / done * 100) : null };
}
function totals() { return statOf(D.qs); }
function tkey(sk, t) { return sk + "|" + t; }
function learned(sk, t) { return !!ST.learn[tkey(sk, t)]; }
function nTopics() { return D.secs.reduce(function (a, s) { return a + s.topics.length; }, 0); }
function nLearned() { var n = 0; D.secs.forEach(function (s) { s.topics.forEach(function (t) { if (learned(s.k, t.n)) n++; }); }); return n; }
function learnHref(sk, t) { return "#/learn/" + sk + "/" + encodeURIComponent(t); }
function pracHref(sk, t) { return "#/practice/" + sk + (t ? "/" + encodeURIComponent(t) : ""); }
function score(qs, ans, kind) {
  var s = { lost: 0, right: 0, wrong: 0, done: 0, total: qs.length, marks: 0, max: 0, bySec: {} };
  qs.forEach(function (q) {
    var b = s.bySec[q.s] = s.bySec[q.s] || { right: 0, wrong: 0, done: 0, total: 0, marks: 0, max: 0 };
    var v = ans[q.id], p = plusOf(q, kind), m = minusOf(q, kind);
    b.total++; s.max += p; b.max += p;
    if (v == null) return;
    s.done++; b.done++;
    if (v === q.a) { s.right++; b.right++; s.marks += p; b.marks += p; } else { s.wrong++; b.wrong++; s.lost += m; s.marks -= m; b.marks -= m; }
  });
  return s;
}
function att(pid) { return ST.att[pid] || null; }
function paperScore(pid) { var p = paper(pid), a = att(pid); return p && a ? score(paperQs(p), a.ans || {}, p.kind) : null; }
function mockHistory() {
  return D.papers.map(function (p) { var a = att(p.id); return a && a.done ? { p: p, a: a, s: paperScore(p.id) } : null; })
    .filter(Boolean).sort(function (x, y) { return x.a.ts - y.a.ts; });
}

/* ── rings ── */
function rings(items, size) {
  var R = [86, 63.5, 41], W = 17;
  var body = items.slice(0, 3).map(function (it, i) {
    var r = R[i], c = (2 * Math.PI * r).toFixed(2), p = Math.max(0, Math.min(1, it.p));
    return '<circle class="trk r' + (i + 1) + '" cx="100" cy="100" r="' + r + '"/>' +
      '<circle class="arc r' + (i + 1) + '" cx="100" cy="100" r="' + r + '" style="--c:' + c + ';--p:' + p.toFixed(4) + '"/>';
  }).join("");
  return '<svg class="rings" viewBox="0 0 200 200" width="' + (size || 200) + '" height="' + (size || 200) + '" role="img" aria-label="' + h(items.map(function (i) { return i.k + " " + i.v; }).join(", ")) + '">' +
    '<g transform="rotate(-90 100 100)" stroke-width="' + W + '" fill="none" stroke-linecap="round">' + body + '</g></svg>';
}
function ringLegend(items) {
  return '<ul class="legend">' + items.slice(0, 3).map(function (it, i) {
    return '<li class="r' + (i + 1) + '"><i></i><span class="k">' + h(it.k) + '</span><b data-count="' + it.n + '"' + (it.suffix ? ' data-suffix="' + h(it.suffix) + '"' : '') + '>' + h(it.v) + '</b></li>';
  }).join("") + '</ul>';
}
function miniRing(p, size, cls) {
  var r = 42, c = (2 * Math.PI * r).toFixed(1);
  return '<svg class="mring ' + (cls || '') + '" viewBox="0 0 100 100" width="' + size + '" height="' + size + '" aria-hidden="true">' +
    '<circle cx="50" cy="50" r="' + r + '" class="mr-t"/><circle cx="50" cy="50" r="' + r + '" class="mr-a" style="stroke-dasharray:' + c + ';stroke-dashoffset:' + (c * (1 - Math.max(0, Math.min(1, p)))).toFixed(1) + '"/></svg>';
}
function countUp(scope) {
  els("[data-count]", scope || document).forEach(function (x) {
    var to = parseFloat(x.dataset.count);
    if (!isFinite(to) || to <= 0 || reduceMotion()) return;
    var suffix = x.dataset.suffix || "", t0 = 0, dur = 900;
    function step(t) { if (!t0) t0 = t; var k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 4); x.textContent = Math.round(to * e) + suffix; if (k < 1) requestAnimationFrame(step); }
    x.textContent = "0" + suffix; requestAnimationFrame(step);
  });
}

/* ── question text ── */
function stemHTML(q) { return '<p>' + h(q.q).replace(/\n/g, "<br>") + '</p>'; }
function optHTML(o) { return h(o); }
function srcLabel(q) { return q.src || ""; }
function srcChip(q) {
  if (q.kind === "pyq") return ' <span class="pyq' + (/SIDBI/.test(q.src || "") ? ' y26' : '') + '" title="Recalled from a SIDBI paper">' + h(q.src) + '</span>';
  return '';
}

/* ── quiz engine (practice) ── */
function quiz(cfg) {
  var i = cfg.startAt ? cfg.startAt() : 0;
  var host = document.createElement("div");
  host.className = "quiz";
  function draw(refocus) {
    var q = cfg.qs[i], picked = cfg.get(i), shown = (picked != null || cfg.locked) && !cfg.hide;
    var brief = q.dir ? '<div class="brief"><span class="t">Directions</span>' + dirHTML(q.dir) + '</div>' : '';
    var sm = { r: 0, w: 0, d: 0 };
    if (!cfg.hide) cfg.qs.forEach(function (x, k) { var v = cfg.get(k); if (v != null) { sm.d++; if (v === x.a) sm.r++; else sm.w++; } });
    host.classList.toggle("pq", !cfg.hide);
    host.innerHTML =
      '<a class="kicker" href="' + cfg.back + '">&#8592; ' + h(cfg.backLabel) + '</a>' + (cfg.head || '') +
      (!cfg.hide ? '<div class="pq-prog" aria-hidden="true"><i class="r" style="--w:' + (sm.r / cfg.qs.length) + '"></i><i class="w" style="--w:' + (sm.w / cfg.qs.length) + '"></i></div>' +
        '<div class="pq-sum"><span><b>' + sm.d + '</b> of ' + cfg.qs.length + ' done</span><span class="ok"><b>' + sm.r + '</b> right</span><span class="no"><b>' + sm.w + '</b> wrong</span>' +
        (sm.d ? '<span><b>' + Math.round(sm.r / sm.d * 100) + '%</b> accuracy</span>' : '') + '<span class="pq-keys"><kbd>1</kbd>–<kbd>5</kbd> answer · <kbd>→</kbd> next · <kbd>N</kbd> next unanswered</span></div>' : '') +
      '<div class="qbar" style="margin-top:16px"><span class="c">Question ' + (i + 1) + ' of ' + cfg.qs.length +
        (!cfg.hide && q.t ? ' · ' + h(q.t) : '') + (!cfg.hide ? srcChip(q) : '') + '</span></div>' +
      brief + '<div class="qstem">' + stemHTML(q) + '</div>' +
      '<div class="opts">' + q.o.map(function (o, k) {
        var c = "opt";
        if (shown) { if (k === q.a) c += " ok"; else if (k === picked) c += " no"; }
        else if (picked === k) c += " picked";
        return '<button class="' + c + '" data-p="' + k + '"' + (shown || cfg.locked ? " disabled" : "") + '><em>' + "ABCDE"[k] + '</em><span>' + optHTML(o) + '</span>' +
          (shown && k === q.a ? '<b class="mk ok" aria-label="Correct">✓</b>' : shown && k === picked ? '<b class="mk no" aria-label="Your answer">✕</b>' : '') + '</button>';
      }).join("") + '</div>' +
      (shown ? '<div class="why ' + (picked === q.a ? "ok" : "no") + '"><span class="t">' + (picked === q.a ? "Correct" : (picked == null ? "Not attempted. Answer is " : "Answer is ") + "ABCDE"[q.a]) + '</span><p>' +
        (q.e ? h(q.e).replace(/\n/g, "<br>") : optHTML(q.o[q.a])) + '</p>' + (q.t && q.s && D.notes[tkey(q.s, q.t)] ? '<a class="why-n" href="' + learnHref(q.s, q.t) + '">Notes: ' + h(q.t) + arr() + '</a>' : '') + '</div>' : '') +
      '<div class="qnav"><button class="btn quiet sm" data-n="-1"' + (i === 0 ? " disabled" : "") + '>&#8592; Prev</button>' +
        '<button class="btn sm" data-n="1"' + (i === cfg.qs.length - 1 ? " disabled" : "") + '>Next' + arr() + '</button><span style="flex:1"></span>' +
        '<button class="btn quiet sm" data-fin="1">' + (cfg.finLabel || 'Finish') + arr() + '</button></div>';
    els("[data-p]", host).forEach(function (b) { b.addEventListener("click", function () { cfg.set(i, +b.dataset.p); draw(b.dataset.p); }); });
    els("[data-n]", host).forEach(function (b) { b.addEventListener("click", function () { go(i + +b.dataset.n); }); });
    el("[data-fin]", host).addEventListener("click", function () { cfg.done(false); });
    drawPads();
    if (refocus != null) { var onward = el('[data-n="1"]:not([disabled])', host) || el('[data-fin]', host); if (onward) onward.focus({ preventScroll: true }); }
  }
  function go(k) { if (k < 0 || k >= cfg.qs.length) return; i = k; if (cfg.onMove) cfg.onMove(k); draw(); window.scrollTo({ top: 0, behavior: reduceMotion() ? "auto" : "smooth" }); }
  function drawPads() {
    var a = el("#pads"); if (!a) return;
    a.innerHTML = cfg.qs.map(function (q, k) {
      var v = cfg.get(k), c = "pad";
      if (v != null) c += cfg.hide ? " picked" : (v === q.a ? " ok" : " no");
      if (k === i) c += " here";
      return '<button class="' + c + '" data-j="' + k + '">' + (k + 1) + '</button>';
    }).join("");
    els("[data-j]", a).forEach(function (b) { b.addEventListener("click", function () { go(+b.dataset.j); }); });
    els("[data-jump]").forEach(function (b) { if (b.__w) return; b.__w = 1; b.addEventListener("click", function () {
      if (b.dataset.jump === "open") { var j = nextOpen(); if (j >= 0) go(j); return; }
      for (var k = 1; k <= cfg.qs.length; k++) { var x = (i + k) % cfg.qs.length, v = cfg.get(x); if (v != null && v !== cfg.qs[x].a) return go(x); }
    }); });
  }
  function nextOpen() { for (var k = 1; k <= cfg.qs.length; k++) { var j = (i + k) % cfg.qs.length; if (cfg.get(j) == null) return j; } return -1; }
  if (!cfg.hide) document.addEventListener("keydown", function qk(e) {
    if (!document.body.contains(host)) return document.removeEventListener("keydown", qk);
    if (e.metaKey || e.ctrlKey || e.altKey || /input|textarea|select/i.test(e.target.tagName || "")) return;
    var q = cfg.qs[i], k = e.key, pick = /^[1-5]$/.test(k) ? +k - 1 : -1;
    if (pick >= 0 && pick < q.o.length && cfg.get(i) == null && !cfg.locked) { cfg.set(i, pick); draw(pick); e.preventDefault(); }
    else if (k === "ArrowRight" || (k === "Enter" && cfg.get(i) != null && e.target.tagName !== "BUTTON")) { e.preventDefault(); go(i + 1); }
    else if (k === "ArrowLeft") { e.preventDefault(); go(i - 1); }
    else if (k === "n" || k === "N") { var j = nextOpen(); if (j >= 0) go(j); }
  });
  host.__pads = function () {
    if (cfg.hide) return '<h4>Questions</h4><div class="pads" id="pads"></div>';
    var side = '<div class="pq-side"><button class="btn quiet sm" data-jump="open">Next unanswered</button><button class="btn quiet sm" data-jump="wrong">Review a wrong one</button></div>' +
      '<p class="pq-legend"><i class="ok"></i>Right <i class="no"></i>Wrong <i></i>Not tried</p>';
    if (innerWidth <= 900) return side + '<details class="pads-fold"><summary><h4>All ' + cfg.qs.length + ' questions</h4></summary><div class="pads" id="pads"></div></details>';
    return '<h4>Questions</h4><div class="pads" id="pads"></div>' + side;
  };
  host.__drawPads = drawPads;
  draw();
  return host;
}

/* ══════════ the exam hall ══════════
   The exam screen: one clock for the paper (the clock comes from the caller), a palette with the five
   exam states, and answers that count only after Save & Next. */
var EXFS = +lsGet("sb-exfs", 1);
function examHall(cfg) {
  var qs = cfg.qs, n = qs.length, i = Math.min(cfg.startAt ? cfg.startAt() : 0, n - 1), pend = null, timer = null, shownAt = Date.now();
  var host = document.createElement("div");
  host.className = "exam";
  document.body.classList.add("examining");
  var ST_ = { a: "Answered", na: "Not answered", nv: "Not visited", m: "Marked for review", am: "Answered and marked (will be evaluated)" };
  function state(k) { var v = cfg.get(k), m = cfg.getMark(k), vis = cfg.visited(k) || k === i; if (v != null && m) return "am"; if (v != null) return "a"; if (m) return "m"; return vis ? "na" : "nv"; }
  function counts() { var c = { a: 0, na: 0, nv: 0, m: 0, am: 0 }; for (var k = 0; k < n; k++) c[state(k)]++; return c; }
  function fmt(s) { s = Math.max(0, s); var m = Math.floor(s / 60), x = s % 60; return (m < 10 ? "0" : "") + m + ":" + (x < 10 ? "0" : "") + x; }
  function spent() { return Math.round(((cfg.timeOn(i) || 0) + (Date.now() - shownAt)) / 1000); }
  function keep() { cfg.addTime(i, Date.now() - shownAt); shownAt = Date.now(); }
  var secStart = {}; qs.forEach(function (q, k) { if (secStart[q.s] == null) secStart[q.s] = k; });
  var secList = Object.keys(secStart).sort(function (a, b) { return secStart[a] - secStart[b]; });
  function paint() {
    var q = qs[i], c = counts(), saved = cfg.get(i);
    if (pend === undefined) pend = saved;
    var dirty = pend !== saved;
    host.style.setProperty("--exfs", EXFS);
    host.innerHTML =
      '<div class="ex-top"><div class="ex-id"><b>' + h(cfg.title) + '</b><span>' + h(cfg.sub) + '</span></div>' +
        '<div class="ex-secs" role="tablist" aria-label="Sections">' + (cfg.secTabs ? cfg.secTabs.map(function (x) { return '<span class="' + x.st + '">' + (x.st === "gone" ? '&#128274; ' : '') + h(x.short) + '</span>'; }).join("") : secList.length > 1 ? secList.map(function (s) {
          return '<span class="' + (s === q.s ? "on" : "next") + '" data-sec="' + s + '" role="tab" tabindex="0">' + h(secOf(s).short) + '</span>'; }).join("") : '') + '</div>' +
        '<div class="ex-tools"><div class="ex-clock" id="exclk" role="timer" aria-live="off"><small>Time left</small><b>--:--</b></div>' +
          '<button class="ex-ib" data-x="fs-" aria-label="Smaller text">A−</button><button class="ex-ib" data-x="fs+" aria-label="Larger text">A+</button>' +
          '<button class="ex-ib" data-x="full" aria-label="Full screen">' + (document.fullscreenElement ? '⤡' : '⤢') + '</button>' +
          '<button class="ex-ib" data-x="help" aria-label="Instructions">?</button>' +
          '<button class="ex-ib ex-pal-b" data-x="pal" aria-label="Question palette">' + (c.a + c.am) + '/' + n + '</button></div></div>' +
      '<div class="ex-body"><div class="ex-main">' +
          '<div class="ex-qh"><b>Question ' + (i + 1) + '</b><span class="ex-mk">Marks <em class="p">+' + fmtM(plusOf(q, cfg.kind)) + '</em> <em class="m">−' + fmtM(minusOf(q, cfg.kind)) + '</em></span>' +
            '<span class="ex-tq">Time on this question <b id="extq">' + fmt(spent()) + '</b></span></div>' +
          '<div class="ex-q">' + (q.dir ? '<div class="brief"><span class="t">Directions</span>' + dirHTML(q.dir) + '</div>' : '') +
            '<div class="qstem">' + stemHTML(q) + '</div>' +
            '<div class="ex-opts" role="radiogroup" aria-label="Options">' + q.o.map(function (o, k) {
              return '<label class="ex-opt' + (pend === k ? ' on' : '') + '"><input type="radio" name="exo" value="' + k + '"' + (pend === k ? ' checked' : '') + '><i>' + "ABCDE"[k] + '</i><span>' + optHTML(o) + '</span></label>'; }).join("") + '</div>' +
            (dirty ? '<p class="ex-warn">' + (pend == null ? 'Response cleared but not saved.' : 'Not saved yet.') + ' Press <b>Save &amp; Next</b> to keep it.</p>' : '') + '</div>' +
          '<div class="ex-act"><button class="ex-b mark" data-x="mark">Mark for Review &amp; Next</button><button class="ex-b" data-x="clear">Clear Response</button><span class="ex-sp"></span>' +
            '<button class="ex-b" data-x="prev"' + (i ? '' : ' disabled') + '>Previous</button><button class="ex-b save" data-x="save">Save &amp; Next</button></div></div>' +
        '<div class="ex-side" id="exside"><div class="ex-who"><span>C</span><div><b>Candidate</b><small>' + h(secOf(q.s).name) + '</small></div></div>' +
          '<ul class="ex-leg">' + ["a", "na", "nv", "m", "am"].map(function (s) { return '<li><i class="st ' + s + '">' + c[s] + '</i>' + ST_[s] + '</li>'; }).join("") + '</ul>' +
          '<div class="ex-grid">' + qs.map(function (x, k) { return x.s === q.s ? '<button class="st ' + state(k) + (k === i ? ' here' : '') + '" data-j="' + k + '" aria-label="Question ' + (k + 1) + ', ' + ST_[state(k)] + '">' + (k + 1) + '</button>' : ''; }).join("") + '</div>' +
          '<button class="ex-b save ex-sub" data-x="submit">' + h(cfg.finLabel || 'Submit paper') + '</button><a class="ex-exit" href="' + cfg.exit + '">Leave for now · the clock keeps running</a></div></div>';
    tick();
  }
  function go(k, save) { if (k < 0 || k >= n) return; keep(); if (save) cfg.set(i, pend); cfg.markVisited(i); i = k; pend = undefined; cfg.onMove(i); cfg.markVisited(i); paint(); var m = el(".ex-main", host); if (m) m.scrollTop = 0; }
  function saveNext() { cfg.set(i, pend); keep(); if (i < n - 1) go(i + 1); else { pend = undefined; paint(); summary(); } }
  function markNext() { cfg.set(i, pend); cfg.setMark(i, true); keep(); if (i < n - 1) go(i + 1); else { pend = undefined; paint(); } }
  function modal(html, wire) { var m = document.createElement("div"); m.className = "ex-modal"; m.innerHTML = '<div class="ex-mb" role="dialog" aria-modal="true">' + html + '</div>'; host.appendChild(m); wire(m, function () { m.remove(); }); var f = el("button", m); if (f) f.focus(); }
  function summary(timedOut) {
    var c = counts();
    if (timedOut) { finish(true); return; }
    var rows = [["Total questions", n], ["Answered", c.a], ["Not answered", c.na], ["Marked for review", c.m], ["Answered and marked", c.am], ["Not visited", c.nv]];
    modal('<h3>' + h(cfg.finLabel || 'Submit the paper') + '?</h3><p>' + h(cfg.lockNote || 'This ends the paper and scores it, with a third of the marks taken off for each wrong answer.') + '</p><table class="ex-sum"><tbody>' +
      rows.map(function (r) { return '<tr><th>' + r[0] + '</th><td>' + r[1] + '</td></tr>'; }).join("") + '</tbody></table>' +
      '<div class="ex-mact"><button class="ex-b" data-m="no">No, go back</button><button class="ex-b save" data-m="yes">Yes, submit</button></div>', function (m, close) {
      el('[data-m="no"]', m).addEventListener("click", close);
      el('[data-m="yes"]', m).addEventListener("click", function () { close(); finish(false); });
    });
  }
  function finish(timedOut) { keep(); clearInterval(timer); document.removeEventListener("keydown", onKey); cfg.submit(timedOut); }
  function help() {
    modal('<h3>Instructions</h3><ul class="ex-help"><li>Pick an option, then press <b>Save &amp; Next</b>. A pick you do not save is not counted, as in the exam.</li>' +
      '<li><b>Mark for Review &amp; Next</b> saves your pick and flags the question. Answered and marked questions are evaluated.</li>' +
      '<li>' + (cfg.secTabs ? 'Each section has its own clock. When you submit a section or its time runs out, it locks and the next one starts.' : 'One clock for the paper. Move between sections with the tabs at the top.') + '</li>' +
      '<li>Wrong answers lose a third of the question\'s marks (0.83 of 2.5); blanks lose nothing.</li></ul>' +
      '<h4>Keyboard</h4><table class="ex-keys"><tbody>' + [["1 – 5 or A – E", "Pick an option"], ["Enter", "Save & Next"], ["M", "Mark for Review & Next"], ["C", "Clear Response"], ["← →", "Previous / next question"], ["F", "Full screen"], ["+ / −", "Text size"]].map(function (r) {
        return '<tr><th><kbd>' + h(r[0]) + '</kbd></th><td>' + h(r[1]) + '</td></tr>'; }).join("") + '</tbody></table>' +
      '<div class="ex-mact"><button class="ex-b save" data-m="ok">Back to the paper</button></div>', function (m, close) { el('[data-m="ok"]', m).addEventListener("click", close); });
  }
  function full() { if (document.fullscreenElement) document.exitFullscreen && document.exitFullscreen(); else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(function () {}); }
  function size(d) { EXFS = Math.max(0.85, Math.min(1.4, +(EXFS + d).toFixed(2))); lsSet("sb-exfs", EXFS); host.style.setProperty("--exfs", EXFS); }
  host.addEventListener("click", function (e) {
    var t = e.target.closest("[data-x],[data-j],[data-sec],input[name=exo]");
    if (!t) return;
    if (t.name === "exo") { pend = +t.value; paint(); return; }
    if (t.dataset.j != null) { go(+t.dataset.j, false); host.classList.remove("pal-open"); return; }
    if (t.dataset.sec) { go(secStart[t.dataset.sec], false); return; }
    var x = t.dataset.x;
    if (x === "save") saveNext(); else if (x === "mark") markNext();
    else if (x === "clear") { pend = null; cfg.set(i, null); cfg.setMark(i, false); paint(); }
    else if (x === "prev") go(i - 1, false); else if (x === "submit") summary(false);
    else if (x === "full") full(); else if (x === "help") help();
    else if (x === "fs+") size(.05); else if (x === "fs-") size(-.05);
    else if (x === "pal") host.classList.toggle("pal-open");
  });
  function onKey(e) {
    if (!document.body.contains(host)) { document.removeEventListener("keydown", onKey); return; }
    if (el(".ex-modal", host)) { if (e.key === "Escape") { var mm = el(".ex-modal", host); if (mm) mm.remove(); } return; }
    if (e.metaKey || e.ctrlKey || e.altKey || /input|textarea|select/i.test((e.target.tagName || "")) && e.target.name !== "exo") return;
    var k = e.key, q = qs[i];
    var pick = /^[1-5]$/.test(k) ? +k - 1 : /^[a-eA-E]$/.test(k) ? "abcde".indexOf(k.toLowerCase()) : -1;
    if (pick >= 0 && pick < q.o.length) { pend = pick; paint(); e.preventDefault(); return; }
    if (k === "Enter") { e.preventDefault(); saveNext(); }
    else if (k === "m" || k === "M") markNext();
    else if (k === "c" || k === "C") { pend = null; cfg.set(i, null); cfg.setMark(i, false); paint(); }
    else if (k === "ArrowRight") { e.preventDefault(); go(i + 1, false); }
    else if (k === "ArrowLeft") { e.preventDefault(); go(i - 1, false); }
    else if (k === "f" || k === "F") full(); else if (k === "?") help();
    else if (k === "+" || k === "=") size(.05); else if (k === "-") size(-.05);
  }
  document.addEventListener("keydown", onKey);
  function tick() {
    var c = el("#exclk", host), s = Math.round((cfg.deadline() - Date.now()) / 1000);
    if (c) { el("b", c).textContent = fmt(s); c.classList.toggle("low", s < 300); c.classList.toggle("crit", s < 60); }
    var tq = el("#extq", host); if (tq) tq.textContent = fmt(spent());
    if (s <= 0) finish(true);
  }
  timer = setInterval(function () { if (!document.body.contains(host)) { clearInterval(timer); document.removeEventListener("keydown", onKey); return; } tick(); }, 500);
  cfg.markVisited(i);
  pend = undefined; paint();
  return host;
}

/* ══════════ notes ══════════ */
var PYQ_RE = /\s*((?:\{(?:PYQ|SIDBI)(?: [\d, ]+)?\}\s*)+)$/;
function hx(s) {
  s = s == null ? "" : String(s);
  var m = s.match(PYQ_RE);
  if (!m) return { t: hb(s), hot: false };
  var tags = "", re = /\{(PYQ|SIDBI)(?: ([\d, ]+))?\}/g, x, uiic = false;
  while ((x = re.exec(m[1]))) {
    var ys = x[2] ? x[2].split(/,\s*/).filter(Boolean) : [];
    if (x[1] === "SIDBI") { uiic = true; tags += ' <span class="pyq y26" title="Asked in SIDBI Grade A' + (ys.length ? ": " + ys.join(", ") : "") + '">SIDBI' + (ys.length ? " " + ys.map(function (y) { return "’" + y.slice(2); }).join(" ") : "") + '</span>'; continue; }
    tags += ' <span class="pyq" title="Asked in another exam' + (ys.length ? ": " + ys.join(", ") : "") + '">' + (ys.length ? "Asked " + ys.map(function (y) { return "’" + y.slice(2); }).join(" ") : "Asked") + '</span>';
  }
  return { t: hb(s.replace(PYQ_RE, "")) + tags, hot: true, uiic: uiic };
}
function nb(b) {
  var t = b.title || b.imp ? '<h4 class="nb-t">' + (b.imp ? '<span class="mr">Must read</span>' : '') + hb(b.title || "") + '</h4>' : '';
  var any = false;
  function li(x) { var r = hx(x); any = any || r.hot; return '<li' + (r.hot ? ' class="hot"' : '') + '>' + r.t + '</li>'; }
  var out = "";
  switch (b.type) {
    case "points": out = '<ul class="pts">' + (b.items || []).map(li).join("") + '</ul>'; break;
    case "table": out = '<div class="nt-scroll"><table><thead><tr>' + (b.cols || []).map(function (c) { return '<th>' + h(c) + '</th>'; }).join("") + '</tr></thead><tbody>' +
      (b.rows || []).map(function (r) {
        var hot = false, cells = r.map(function (c, i) { var x = hx(c); hot = hot || x.hot; return i ? '<td>' + x.t + '</td>' : '<th scope="row">' + x.t + '</th>'; }).join("");
        any = any || hot; return '<tr' + (hot ? ' class="hot"' : '') + '>' + cells + '</tr>'; }).join("") + '</tbody></table></div>'; break;
    case "timeline": out = '<ol>' + (b.items || []).map(function (x) { var r = hx(x.what); any = any || r.hot;
      return '<li' + (r.hot ? ' class="hot"' : '') + '><b>' + h(x.when) + '</b><span>' + r.t + '</span></li>'; }).join("") + '</ol>'; break;
    case "pairs": out = '<div class="np">' + (b.items || []).map(function (x) { var r = hx(x.b); any = any || r.hot;
      return '<div' + (r.hot ? ' class="hot"' : '') + '><b>' + h(x.a) + '</b><i aria-hidden="true"></i><span>' + r.t + '</span></div>'; }).join("") + '</div>'; break;
    case "compare": out = '<div class="nc" style="--n:' + (b.items || []).length + '">' + (b.items || []).map(function (x) { return '<div><h5>' + h(x.title) + '</h5><ul class="pts">' + (x.points || []).map(li).join("") + '</ul></div>'; }).join("") + '</div>'; break;
    case "chain": out = '<div class="chn">' + (b.items || []).map(function (x) {
      var r = hx(x.note || ""), nodes = (x.nodes || []).slice(), last = hx(nodes.pop()); any = any || r.hot || last.hot;
      return '<div class="chn-r' + (r.hot || last.hot ? ' hot' : '') + '"><div class="chn-n">' + nodes.map(function (n) { return '<span>' + h(n) + '</span>'; }).join('<i aria-hidden="true"></i>') +
        (nodes.length ? '<i aria-hidden="true"></i>' : '') + '<span>' + last.t + '</span></div>' + (x.note ? '<p>' + r.t + '</p>' : '') + '</div>'; }).join("") + '</div>'; break;
    case "flow": out = '<ol>' + (b.steps || []).map(function (x) { var r = hx(x); any = any || r.hot; return '<li><span>' + r.t + '</span></li>'; }).join("") + '</ol>'; break;
    case "mnemonic": return '<div class="nb nb-mn' + (b.imp ? ' imp' : '') + '"><h4 class="nb-t">' + h(b.title || "Mnemonic") + '</h4><div class="mn-k">' + h(b.key) + '</div><div class="mn-l' + ((b.lines || []).some(function (x) { return String(x.l).length > 2; }) ? ' mn-w' : '') + '">' +
      (b.lines || []).map(function (x) { return '<div><b>' + h(x.l) + '</b><span>' + h(x.t) + '</span></div>'; }).join("") + '</div>' + (b.note ? '<p class="mn-n">' + h(b.note) + '</p>' : '') + '</div>';
    case "callout": var tone = { remember: "Remember", tip: "Tip", trap: "Trap", story: "The story" }[b.tone] || "Note", cb = hx(b.body);
      return '<div class="nb nb-co co-' + h(b.tone || "remember") + (cb.hot ? ' has-hot' : '') + '"><span class="co-k">' + hb(b.title || tone) + '</span><p>' + cb.t + '</p></div>';
    case "formula": out = '<div class="fxg">' + (b.items || []).map(function (f) { return '<div class="fxc"><code class="fxm">' + mx(f.f) + '</code>' + (f.note ? '<span>' + mx(f.note) + '</span>' : '') + '</div>'; }).join("") + '</div>'; break;
    case "fig": return '<figure class="nb nb-fig">' + (b.title ? '<h4 class="nb-t">' + hb(b.title) + '</h4>' : '') + '<div class="fig-s">' + svgSafe(b.svg) + '</div>' + (b.cap ? '<figcaption>' + hx(b.cap).t + '</figcaption>' : '') + '</figure>';
    case "solve": return solveHTML(b);
    case "work": return workHTML(b);
    case "method": return '<div class="nb nb-method' + (b.imp ? ' imp' : '') + '">' + (b.title ? '<h4 class="nb-t">' + hb(b.title) + '</h4>' : '<h4 class="nb-t">Method</h4>') +
      '<ol class="mth">' + (b.steps || []).map(function (x, i) { return '<li><span class="mth-n">' + (i + 1) + '</span><span class="mth-t">' + mx(x) + '</span></li>'; }).join("") + '</ol>' + (b.note ? '<p class="mth-note">' + mx(b.note) + '</p>' : '') + '</div>';
    case "text": return '<div class="nb nb-text' + (b.imp ? ' imp' : '') + '">' + t + (b.paras || []).map(function (x) { var r = hx(x); return '<p' + (r.hot ? ' class="hot"' : '') + '>' + r.t + '</p>'; }).join("") + '</div>';
    default: return "";
  }
  var cls = { points: "nb-pts", table: "nb-tab", timeline: "nb-tl", pairs: "nb-pairs", compare: "nb-cmp", chain: "nb-chain", flow: "nb-flow", formula: "nb-fx" }[b.type];
  return '<div class="nb ' + cls + (b.imp ? ' imp' : '') + (any ? ' has-hot' : '') + '">' + t + out + '</div>';
}
/* maths, written the way it is on a whiteboard: [[a/b]] is a stacked fraction, ==x== is highlighted, `x` is a maths run */
function mx(s) {
  var r = hx(s), t = r.t;
  t = t.replace(/\[\[([^\]\/]+)\/([^\]]+)\]\]/g, '<span class="fr"><i>$1</i><i>$2</i></span>')
       .replace(/==([^=]+)==/g, '<mark>$1</mark>')
       .replace(/`([^`]+)`/g, '<span class="mm">$1</span>');
  return t;
}
/* a worked example as a whiteboard: the question, one line per step (big maths, a few words on what was done), the answer boxed.
   rows with "hide" stay covered until tapped, for "Your turn" examples */
function workHTML(b) {
  var turn = (b.rows || []).some(function (x) { return x.hide; });
  return (b.title ? '<h4 class="nb-t sol-g">' + hb(b.title) + '</h4>' : '') + '<div class="nb nb-work' + (turn ? ' turn' : '') + (/SIDBI/i.test(b.src || "") ? ' has-hot' : '') + '">' +
    (b.src || turn ? '<div class="wk-h">' + (turn ? '<span class="wk-k">Your turn</span>' : '<span class="wk-k">Worked example</span>') + (b.src ? '<span class="pyq' + (/SIDBI/i.test(b.src) ? ' y26' : '') + '">' + h(b.src) + '</span>' : '') + '</div>' : '') +
    (b.q ? '<p class="wk-q">' + mx(b.q) + '</p>' : '') +
    (b.fig ? '<div class="fig-s wk-fig">' + svgSafe(b.fig) + '</div>' : '') +
    '<ol class="wk">' + (b.rows || []).map(function (x, i) {
      var inner = '<span class="wk-m">' + mx(x.m) + '</span>' + (x.n ? '<span class="wk-n">' + mx(x.n) + '</span>' : '');
      return '<li class="' + (x.ans ? 'ans' : '') + (x.hide ? ' hide' : '') + '"' + (x.hide ? ' tabindex="0" role="button" aria-label="Tap to reveal this step"' : '') + '>' +
        '<span class="wk-i">' + (x.ans ? '✓' : i + 1) + '</span><div class="wk-b">' + inner + '</div></li>';
    }).join("") + '</ol>' +
    (b.tip ? '<p class="wk-tip"><span>Shortcut</span>' + mx(b.tip) + '</p>' : '') + '</div>';
}
document.addEventListener("click", function (e) { var li = e.target.closest && e.target.closest(".nb-work li.hide"); if (li) li.classList.remove("hide"); });
var SVG_EL = /^(svg|g|line|path|circle|ellipse|rect|polygon|polyline|text|tspan|title)$/,
  SVG_AT = /^(viewBox|class|d|x|y|x1|y1|x2|y2|cx|cy|r|rx|ry|width|height|points|transform|text-anchor|dominant-baseline|dx|dy|stroke-dasharray|role|aria-label)$/;
function svgSafe(src) {
  if (!src || typeof DOMParser === "undefined") return "";
  try {
    var doc = new DOMParser().parseFromString(String(src), "image/svg+xml"), root = doc.documentElement;
    if (!root || root.nodeName !== "svg" || doc.getElementsByTagName("parsererror").length) return "";
    (function clean(n) {
      Array.prototype.slice.call(n.children).forEach(function (c) { if (!SVG_EL.test(c.nodeName)) n.removeChild(c); else clean(c); });
      Array.prototype.slice.call(n.attributes).forEach(function (a) { if (!SVG_AT.test(a.name)) n.removeAttribute(a.name); });
      var c = n.getAttribute && n.getAttribute("class"); if (c) n.setAttribute("class", c.replace(/\bbar(2?)\b/g, "cbar$1"));
    })(root);
    root.setAttribute("xmlns", "http://www.w3.org/2000/svg"); root.setAttribute("role", "img");
    root.removeAttribute("width"); root.removeAttribute("height");
    return new XMLSerializer().serializeToString(root);
  } catch (e) { return ""; }
}
document.addEventListener("click", function (e) {
  var s = e.target.closest ? e.target.closest(".fig-s") : null;
  if (!s || s.closest(".figzoom") || e.target.closest("a,button")) return;
  var svg = s.querySelector("svg"); if (!svg) return;
  var z = document.createElement("div"); z.className = "figzoom"; z.setAttribute("role", "dialog"); z.setAttribute("aria-label", "Diagram, enlarged");
  var wrap = s.closest("figure, .nb-sol"), cap = wrap && (wrap.querySelector("figcaption") || wrap.querySelector(".nb-t") || wrap.querySelector(".sol-q"));
  z.innerHTML = '<button class="fz-x" type="button">Close</button><div class="fz-in fig-s"></div><p class="fz-c"></p>';
  z.querySelector(".fz-in").appendChild(svg.cloneNode(true));
  if (cap) z.querySelector(".fz-c").textContent = cap.textContent;
  function close() { z.remove(); document.removeEventListener("keydown", onk); }
  function onk(ev) { if (ev.key === "Escape") close(); }
  z.addEventListener("click", function (ev) { if (ev.target === z || ev.target.classList.contains("fz-x") || ev.target.classList.contains("fz-c")) close(); });
  document.addEventListener("keydown", onk);
  document.body.appendChild(z); z.querySelector(".fz-x").focus();
});
document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("[data-print]")) window.print(); });
function solveHTML(b) {
  var L = "ABCDE", a = String(b.a || "").trim(), o = b.o || [];
  var ok = o.findIndex ? o.findIndex(function (x) { return String(x).trim() === a; }) : -1;
  var pyq = b.src && !/^practice/i.test(b.src);
  return (b.title ? '<h4 class="nb-t sol-g">' + hb(b.title) + '</h4>' : '') + '<div class="nb nb-sol has-hot">' +
    '<div class="sol-h"><span class="sol-k">' + (pyq ? "Solved PYQ" : "Worked example") + '</span>' + (pyq ? '<span class="pyq' + (/SIDBI/i.test(b.src) ? ' y26' : '') + '">' + h(b.src) + '</span>' : '') + '</div>' +
    '<p class="sol-q">' + mx(b.q) + '</p>' + (b.svg ? '<div class="fig-s sol-fig">' + svgSafe(b.svg) + '</div>' : '') +
    (o.length ? '<ol class="sol-o">' + o.map(function (x, i) { return '<li' + (i === ok ? ' class="ok"' : '') + '><b>' + L[i] + '</b><span>' + h(x) + '</span></li>'; }).join("") + '</ol>' : '') +
    '<details class="sol-d"><summary><span>Show the full solution</span></summary><ol class="sol-st">' + (b.steps || []).map(function (x) { return '<li>' + mx(x) + '</li>'; }).join("") + '</ol>' +
      '<p class="sol-a"><span>Answer</span><b>' + h(a) + '</b></p>' + (b.trick ? '<p class="sol-tr"><span>Shortcut</span>' + h(b.trick) + '</p>' : '') + '</details></div>';
}
var YLD = { high: "Asked often", med: "Asked sometimes", medium: "Asked sometimes" };
var noteMode = lsGet("sb-note-mode", "recap"), noteLens = "", tocOff = lsGet("sb-toc", "on") === "off";
function notesV4(N) {
  var R = N.recap || {}, C = N.chapters || [];
  var SH = (N.short || {}).blocks || [];
  var recap = SH.length ? '<div class="nv-recap nv-short">' + SH.map(nb).join("") + '</div>' : '<div class="nv-recap"><ol class="rc-lines">' + (R.lines || []).map(function (x) { var r = hx(x); return '<li' + (r.hot ? ' class="hot"' : '') + '>' + r.t + '</li>'; }).join("") + '</ol></div>';
  var full = '<div class="nv-full">' +
    '<div class="nv-pick"><button class="nv-prev" aria-label="Previous chapter">&#8249;</button>' +
      '<button class="nv-pk" aria-haspopup="dialog"><span class="nv-pn">Chapter 1 of ' + C.length + '</span><b class="nv-pt">' + h((C[0] || {}).h || "") + '</b><i aria-hidden="true">&#9662;</i></button>' +
      '<button class="nv-next" aria-label="Next chapter">&#8250;</button></div>' +
    '<div class="nv-sheet" hidden><div class="nv-sh-bg"></div><div class="nv-sh-in" role="dialog" aria-label="Chapters"><div class="nv-sh-h"><b>Chapters</b><button class="nv-sh-x" aria-label="Close">&#215;</button></div>' +
      C.map(function (c, i) { return '<button data-go="' + i + '"><span>' + (i + 1) + '</span>' + h(c.h) + '</button>'; }).join("") + '</div></div>' +
    '<button class="nv-tocb" data-toct aria-label="Show chapters"><span aria-hidden="true">&#9776;</span> Chapters</button>' +
    '<nav class="nv-toc" aria-label="Chapters"><div class="nv-toch"><b>Chapters</b><button data-toct aria-label="Hide chapters">&#8249;</button></div>' + C.map(function (c, i) { return '<a href="#nch-' + i + '" data-nch="' + i + '"' + (c.yield === "high" ? ' class="hy" title="Asked often"' : '') + '><span>' + (i + 1) + '</span>' + h(c.h) + '</a>'; }).join("") + '</nav>' +
    '<div class="nv-chs">' + C.map(function (c, i) {
      return '<article class="nch' + (/\{PYQ|\{SIDBI|"type":"solve"/.test(JSON.stringify(c.blocks || [])) ? ' has-hot' : '') + '" id="nch-' + i + '"><header><span class="nch-n">Chapter ' + (i + 1) + (YLD[c.yield] ? '<em class="yl yl-' + (c.yield === "med" ? "medium" : c.yield) + '">' + YLD[c.yield] + '</em>' : '') + '</span><h3>' + h(c.h) + '</h3></header>' +
        (c.intro ? '<p class="nch-in">' + h(c.intro) + '</p>' : '') + (c.blocks || []).map(nb).join("") + '</article>'; }).join("") + '</div></div>';
  var CS = JSON.stringify(C), hot1 = (CS.match(/\{(PYQ|SIDBI)/g) || []).length, nu = (CS.match(/\{SIDBI/g) || []).length + (CS.match(/"src":"[^"]*SIDBI/g) || []).length, hot = hot1 + (CS.match(/"type":"solve"/g) || []).length, nimp = (CS.match(/"imp":true/g) || []).length;
  var mode = noteMode === "recap" ? "recap" : "full";
  var L = [["", "All notes"]].concat(nu ? [["y26", "Asked by SIDBI · " + nu]] : [], hot ? [["asked", "Asked in exams"]] : [], nimp ? [["imp", "Must read · " + nimp]] : []);
  var lens = L.some(function (x) { return x[0] === noteLens; }) ? noteLens : "";
  return '<div class="nv" data-mode="' + mode + '" data-lens="' + lens + '" data-toc="' + (tocOff ? "off" : "on") + '">' +
    (L.length > 1 ? '<div class="nv-lens"><span class="nv-lk">' + (hot1 ? '<span class="pyq">Asked</span> ' + hot1 + ' lines asked in SIDBI and other papers' : 'Solved questions in the chapters') + '</span>' +
      '<div class="nv-lseg" role="radiogroup" aria-label="Show">' + L.map(function (x) { return '<button role="radio" data-lens="' + x[0] + '" aria-checked="' + (x[0] === lens) + '"' + (x[0] === "imp" ? ' class="limp"' : x[0] === "y26" ? ' class="l26"' : '') + '>' + h(x[1]) + '</button>'; }).join("") + '</div></div>' : '') +
    '<div class="nv-seg" role="tablist" aria-label="Notes view" style="--n:2"><button role="tab" data-nm="recap" aria-selected="' + (mode === "recap") + '">Short notes <small>' + (SH.length ? 'one sheet' : (R.lines || []).length + ' lines') + '</small></button>' +
      '<button role="tab" data-nm="full" aria-selected="' + (mode === "full") + '">Full notes <small>' + C.length + ' chapters</small></button><i aria-hidden="true"></i></div>' +
    '<div class="nv-body">' + recap + full + '</div></div>';
}
/* easy words: the first time a hard word appears in a view it gets a dotted line; tapping it opens a plain meaning */
var GL = null;
function glIndex() {
  if (GL) return GL;
  var T = (D.easy || {}).terms || [], map = {}, alts = [];
  T.forEach(function (t, i) { t.a.forEach(function (w) { map[w.toLowerCase()] = i; alts.push(w); }); });
  alts.sort(function (a, b) { return b.length - a.length; });
  GL = { T: T, map: map, re: alts.length ? new RegExp("(^|[^A-Za-z-])(" + alts.map(function (w) { return w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }).join("|") + ")(s?)(?![A-Za-z-])", "i") : null };
  return GL;
}
function glMark(root) {
  var G = glIndex(); if (!G.re || !root) return;
  var seen = {}, W = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: function (n) {
    return n.parentElement.closest("h1,h2,h3,h4,button,a,summary,svg,code,.pyq,.nch-n,.mm,.fr,.nv-pick,.nv-toc,.nv-sheet,thead") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT; } }), L = [], n;
  while ((n = W.nextNode())) L.push(n);
  L.forEach(function (n) {
    var from = 0, m;
    while ((m = n.data.slice(from).match(G.re))) {
      var at = from + m.index + m[1].length, len = m[2].length + m[3].length, i = G.map[m[2].toLowerCase()];
      if (seen[i]) { from = at + len; continue; }
      seen[i] = 1;
      var w = n.splitText(at), rest = w.splitText(len), b = document.createElement("button");
      b.type = "button"; b.className = "gl"; b.dataset.gl = i; b.setAttribute("aria-label", w.data + ", show the easy meaning"); b.textContent = w.data;
      w.parentNode.replaceChild(b, w); n = rest; from = 0;
    }
  });
}
function glClose() { var p = el(".glp"); if (p) p.remove(); els(".gl.on").forEach(function (x) { x.classList.remove("on"); }); }
document.addEventListener("click", function (e) {
  var b = e.target.closest && e.target.closest(".gl"), was = b && b.classList.contains("on");
  if (e.target.closest && e.target.closest(".glp") && !e.target.closest(".glp-x")) return;
  glClose(); if (!b || was) return;
  var t = glIndex().T[+b.dataset.gl], p = document.createElement("div");
  p.className = "glp"; p.setAttribute("role", "status");
  p.innerHTML = '<button class="glp-x" aria-label="Close">&#215;</button><b>' + h(t.w) + '</b><p>' + h(t.m) + '</p>' + (t.e ? '<p class="glp-e"><i>Example</i> ' + h(t.e) + '</p>' : '');
  document.body.appendChild(p); b.classList.add("on");
  if (innerWidth > 720) { var r = b.getBoundingClientRect(); p.style.left = Math.max(12, Math.min(innerWidth - 352, r.left)) + "px"; p.style.top = (r.bottom + p.offsetHeight + 16 < innerHeight ? r.bottom + 8 : Math.max(8, r.top - p.offsetHeight - 8)) + "px"; }
});
document.addEventListener("keydown", function (e) { if (e.key === "Escape") glClose(); });
window.addEventListener("hashchange", glClose);
function wireNotes() {
  var nv = el(".nv"); if (!nv) return;
  els("[data-toct]", nv).forEach(function (b) { b.addEventListener("click", function () { tocOff = !tocOff; nv.dataset.toc = tocOff ? "off" : "on"; lsSet("sb-toc", tocOff ? "off" : "on"); }); });
  els(".nv-chs .nb.imp", nv).forEach(function (b) { var c = b.closest(".nch"); if (c) c.classList.add("hasimp"); });
  // what SIDBI itself asked: the "Asked by SIDBI" view keeps just those lines, blocks and chapters
  els(".nv-chs .pyq.y26", nv).forEach(function (p) {
    var line = p.closest(".pts li, tr, .np > div, .nb-tl li, .chn-r, .nb-co, .nb-sol, .nb-text p"); if (line) line.classList.add("y26");
    var b = p.closest(".nb"); if (b) b.classList.add("has26");
    var c = p.closest(".nch"); if (c) c.classList.add("has26");
  });
  els("[data-lens]", el(".nv-lens", nv) || nv).forEach(function (b) { if (b === nv) return; b.addEventListener("click", function () {
    noteLens = b.dataset.lens; nv.dataset.lens = noteLens;
    els(".nv-lseg [data-lens]", nv).forEach(function (x) { x.setAttribute("aria-checked", String(x === b)); });
    if (noteLens && noteMode !== "full") { var fb = el('[data-nm="full"]', nv); if (fb) fb.click(); }
    refreshPicker();
  }); });
  els("[data-nm]", nv).forEach(function (b) { b.addEventListener("click", function () {
    noteMode = b.dataset.nm; nv.dataset.mode = noteMode; lsSet("sb-note-mode", noteMode);
    els("[data-nm]", nv).forEach(function (x) { x.setAttribute("aria-selected", String(x === b)); });
    var M = window.Motion, body = el(noteMode === "recap" ? ".nv-recap" : ".nv-full", nv);
    if (M && !reduceMotion()) M.animate(body, { opacity: [0, 1], transform: ["translateY(8px)", "translateY(0)"] }, { duration: 0.3, ease: [0.23, 1, 0.32, 1] });
  }); });
  var links = els("[data-nch]", nv);
  links.forEach(function (a) { a.addEventListener("click", function (e) { e.preventDefault(); var t = document.getElementById("nch-" + a.dataset.nch); if (t) t.scrollIntoView({ behavior: "smooth", block: "start" }); }); });
  var chs = els(".nch", nv), cur = 0, pn = el(".nv-pn", nv), pt = el(".nv-pt", nv), sheet = el(".nv-sheet", nv);
  function shown() { return chs.filter(function (c) { return getComputedStyle(c).display !== "none"; }); }
  function go(i) { var t = chs[Math.max(0, Math.min(chs.length - 1, i))]; if (t) t.scrollIntoView({ behavior: "smooth", block: "start" }); }
  function step(d) {
    var v = shown(), k = v.indexOf(chs[cur]);
    if (k < 0) { k = v.findIndex(function (c) { return chs.indexOf(c) > cur; }); k = k < 0 ? v.length - 1 : d > 0 ? k - 1 : k; }
    var t = v[Math.max(0, Math.min(v.length - 1, k + d))]; if (t) t.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function mark(i) {
    cur = i; var v = shown(), k = v.indexOf(chs[i]);
    links.forEach(function (a) { a.classList.toggle("on", +a.dataset.nch === i); });
    if (pn) { pn.textContent = "Chapter " + (i + 1) + (v.length < chs.length && k >= 0 ? " · " + (k + 1) + " of " + v.length + " shown" : " of " + chs.length); pt.textContent = (el("h3", chs[i]) || {}).textContent || ""; }
    els("[data-go]", nv).forEach(function (b) { b.classList.toggle("on", +b.dataset.go === i); });
    var pv = el(".nv-prev", nv), nx = el(".nv-next", nv); if (pv) pv.disabled = k <= 0; if (nx) nx.disabled = k < 0 || k >= v.length - 1;
  }
  function refreshPicker() {
    var v = shown();
    links.forEach(function (a) { a.hidden = v.indexOf(chs[+a.dataset.nch]) < 0; });
    els("[data-go]", nv).forEach(function (b) { b.hidden = v.indexOf(chs[+b.dataset.go]) < 0; });
    mark(v.indexOf(chs[cur]) >= 0 || !v.length ? cur : chs.indexOf(v[0]));
  }
  function openSheet(on) {
    if (!sheet) return;
    var M = window.Motion, box = el(".nv-sh-in", sheet);
    if (on) { sheet.hidden = false; document.body.style.overflow = "hidden"; var cb = el('[data-go="' + cur + '"]', sheet); if (cb) cb.scrollIntoView({ block: "center" });
      if (M && !reduceMotion()) { M.animate(box, { transform: ["translateY(100%)", "translateY(0)"] }, { type: "spring", bounce: 0, duration: 0.4 }); M.animate(el(".nv-sh-bg", sheet), { opacity: [0, 1] }, { duration: 0.2 }); } }
    else { document.body.style.overflow = ""; if (M && !reduceMotion()) M.animate(box, { transform: "translateY(100%)" }, { duration: 0.22, ease: [0.23, 1, 0.32, 1] }).then(function () { sheet.hidden = true; }); else sheet.hidden = true; }
  }
  var pk = el(".nv-pk", nv);
  if (pk) {
    pk.addEventListener("click", function () { openSheet(true); });
    el(".nv-prev", nv).addEventListener("click", function () { step(-1); });
    el(".nv-next", nv).addEventListener("click", function () { step(1); });
    el(".nv-sh-bg", nv).addEventListener("click", function () { openSheet(false); });
    el(".nv-sh-x", nv).addEventListener("click", function () { openSheet(false); });
    els("[data-go]", nv).forEach(function (b) { b.addEventListener("click", function () { openSheet(false); go(+b.dataset.go); }); });
    document.addEventListener("keydown", function esc(e) { if (!document.body.contains(nv)) return document.removeEventListener("keydown", esc); if (e.key === "Escape" && !sheet.hidden) openSheet(false); });
  }
  var io = new IntersectionObserver(function (es) { es.forEach(function (x) { if (x.isIntersecting) mark(chs.indexOf(x.target)); }); }, { rootMargin: "-30% 0px -60% 0px" });
  chs.forEach(function (c) { io.observe(c); });
  refreshPicker();
}

/* ══════════ views ══════════ */
var V = {};
function blank(msg) { return '<div class="blank"><b>Not found</b><p>' + h(msg || "That page does not exist.") + '</p><a class="btn key" href="#/" style="margin-top:20px">Home' + arr() + '</a></div>'; }
function foot() {
  return '<footer class="foot">SIDBI Officer Grade A (Assistant Manager), General stream, 2026-27 (Advertisement No. 8). Online exam on Sunday 27 December 2026.<br>' +
    'Notes written for this site from the official syllabus and public sources. Past questions are candidates\' recollections; check dates and rules against your call letter and sidbi.in. Not affiliated with SIDBI.</footer>';
}
function secTone(k) { return secOf(k).tone || "q"; }

/* ── home ── */
function todayPlan() {
  var t = ymd(new Date()), P = D.plan || [];
  // the latest entry on or before today
  var k = -1; for (var i = 0; i < P.length; i++) if (P[i].date <= t) k = i;
  if (k < 0) k = 0;
  return P.length ? { d: P[k], i: k } : null;
}
V[""] = function () {
  var t = totals(), d = daysTo(EXAM), hist = mockHistory(), last = hist[hist.length - 1];
  var P3 = D.secs.filter(function (s) { return s.grp === "p3"; }), nt = 0, nl = 0, nErr = errList().length, nw = writtenCount();
  P3.forEach(function (s) { s.topics.forEach(function (x) { nt++; if (learned(s.k, x.n)) nl++; }); });
  var ring = [
    { k: "Paper III topics", p: nt ? nl / nt : 0, n: nl, v: String(nl), suffix: " of " + nt },
    { k: "Answers typed", p: Math.min(1, nw / 30), n: nw, v: String(nw), suffix: "" },
    { k: "Accuracy", p: (t.acc || 0) / 100, n: t.acc || 0, v: (t.acc || 0) + "%", suffix: "%" }
  ];
  var tp = todayPlan(), next = [];
  if (tp) tp.d.tasks.forEach(function (x, k) { var id = tp.d.date + "t" + k; if (!ST.plan[id] && next.length < 4) next.push([x.href || "#/plan", x.t, x.d || "", id]); });
  if (nErr && next.length < 5) next.push(["#/errors", nErr + " question" + (nErr === 1 ? "" : "s") + " in your error log", "Each leaves the log after two right answers in a row."]);
  var nextHTML = next.length ? '<section class="band next-up"><div class="band-h"><h2 class="sec-h reveal">' + (tp ? 'Today · ' + h(tp.d.t) : 'Do this next') + '</h2><a class="muted reveal" href="#/plan">The plan' + arr() + '</a></div>' +
    '<div class="list" style="margin-top:22px">' + next.map(function (x, i) {
      return '<a class="item reveal" href="' + x[0] + '"><span class="num">' + (i + 1) + '</span><span><span class="t">' + h(x[1]) + '</span>' + (x[2] ? '<span class="d">' + h(x[2]) + '</span>' : '') + '</span></a>';
    }).join("") + '</div></section>' : '';
  function card(href, k, b, dd) { return '<a class="ld-band reveal ex-band" href="' + href + '"><span class="ld-k">' + k + '</span><b>' + b + '</b><span class="d">' + dd + '</span></a>'; }
  return '<section class="head hero"><div class="hero-t">' +
      '<span class="kicker reveal">SIDBI Officer Grade A · Sunday 27 December 2026</span>' +
      '<h1 class="page-h reveal">' + (d ? d + ' day' + (d === 1 ? '' : 's') + ' left.' : 'Exam day.') + '</h1>' +
      '<p class="lede reveal">Everything is in one sitting. Phase I (60 marks) is only a gate. The 200 marks that select you are typed English (75) and Paper III on MSME and finance (75 objective, 50 typed).</p>' +
    '</div><figure class="hero-g reveal">' + rings(ring) + ringLegend(ring) + '</figure></section>' +
    card("#/short", d <= 1 ? "Read tonight" : "Start here", "Short notes", "Every Paper III topic on one sheet each, in the order SIDBI pays marks.") +
    nextHTML +
    '<div class="two" style="margin-top:6px">' + card("#/write", "125 of 200 marks are typed", "Typed answers", "Essays, letters, precis and Paper III answers with the real clock, a word count and a model to compare with.") +
      card("#/mocks", "Real sequence", "Full exam-day mocks", "Phase I, typed English, Paper III objective, Paper III typed: one after the other, as on the day.") +
      card("#/target", "SC category", "Cut-off and target marks", "SC needed 96.00 and 102.25 of 200 in the last two exams. What to expect now, and what to score in each paper.") +
      card("#/asked", "2022 to 2025", "What SIDBI asked", "Every question candidates recalled, by year and paper, with a link to its notes.") +
      card("#/exam", "The exam", "Pattern and syllabus", "Papers, marks, clocks, rules for the hall and what to carry.") + '</div>' +
    '<div class="stats reveal">' +
      '<div class="stat"><div class="k">Last mock</div><div class="v">' + (last ? fmtM(last.s.marks) + '<small> / ' + fmtM(last.s.max) + '</small>' : '—') + '</div><div class="s">' + (last ? h(last.p.label) : 'none yet') + '</div></div>' +
      '<div class="stat"><div class="k">Accuracy</div><div class="v">' + (t.acc == null ? '—' : t.acc + '%') + '</div><div class="s">' + (t.done ? t.right + ' right of ' + t.done : 'nothing answered yet') + '</div></div>' +
      '<div class="stat"><div class="k">Error log</div><div class="v">' + nErr + '</div><div class="s">questions still to clear</div></div>' +
      '<div class="stat"><div class="k">Typing speed</div><div class="v">' + (ST.wr._wpm ? ST.wr._wpm + '<small> wpm</small>' : '—') + '</div><div class="s">' + (ST.wr._wpm ? 'while composing, last answer' : 'type one answer to see it') + '</div></div>' +
    '</div>' + foot();
};

V["target"] = function () {
  var T = D.target; if (!T) return blank("Being written.");
  return '<section class="head"><span class="kicker reveal">SC category · General stream · ' + T.posts + '</span><h1 class="page-h reveal">Aim for ' + T.aim + ' of 200.</h1><p class="lede reveal">' + h(T.lede) + '</p></section>' +
    '<div class="stats reveal"><div class="stat"><div class="k">SC cut-off, Jan 2025</div><div class="v">96.00</div><div class="s">Phase II, out of 200</div></div><div class="stat"><div class="k">SC cut-off, Oct 2025</div><div class="v">102.25</div><div class="s">Phase II, out of 200</div></div><div class="stat"><div class="k">Expected 2026</div><div class="v">' + h(T.expect) + '</div><div class="s">our estimate, not official</div></div><div class="stat"><div class="k">Safe score</div><div class="v">' + T.aim + '</div><div class="s">leaves room for an average interview</div></div></div>' +
    T.blocks.map(function (b) { return '<section class="band"><h2 class="sec-h reveal">' + h(b.h) + '</h2>' + (b.p ? '<p class="muted reveal" style="margin-top:8px">' + h(b.p) + '</p>' : '') + (b.rows ? tbl(b.cols.map(h), b.rows.map(function (r) { return r.map(h); })) : '') + (b.pts ? '<div class="note reveal" style="margin-top:14px"><ul class="pts">' + b.pts.map(function (x) { return '<li>' + h(x) + '</li>'; }).join("") + '</ul></div>' : '') + '</section>'; }).join("") +
    '<div class="reveal" style="margin-top:24px;display:flex;gap:10px;flex-wrap:wrap"><a class="btn key" href="#/plan">The plan to get there' + arr() + '</a><a class="btn quiet" href="#/mocks">Test yourself' + arr() + '</a></div>' + foot();
};

/* ── plan ── */
V["plan"] = function () {
  var P = D.plan || [], ids = [];
  P.forEach(function (s) { s.tasks.forEach(function (t, k) { ids.push(s.date + "t" + k); }); });
  var done = ids.filter(function (k) { return ST.plan[k]; }).length, tday = ymd(new Date());
  return '<section class="head"><span class="kicker reveal">' + done + ' of ' + ids.length + ' done</span>' +
      '<h1 class="page-h reveal">' + daysTo(EXAM) + ' days to go.</h1>' +
      '<p class="lede reveal">Built from the SC cut-offs of the last two years and what SIDBI asked. Paper III gets the most hours, every day has typed answers, and Phase I gets one short slot a day because it is only a gate.</p>' +
      '<div class="track reveal" style="max-width:320px;margin-top:22px"><i style="--p:' + (pc(done, ids.length) / 100) + '"></i></div></section>' +
    (D.planmeta ? '<section class="band"><h2 class="sec-h reveal">The marks plan: ' + h(D.planmeta.target) + '</h2><p class="muted reveal" style="margin-top:8px">' + h(D.planmeta.why) + '</p>' +
      tbl(["Paper", "Marks", "Your target", "How to get there"], D.planmeta.heads.map(function (r) { return [h(r[0]), h(r[1]), '<b>' + h(r[2]) + '</b>', h(r[3])]; })) +
      '<div class="two" style="margin-top:18px"><div class="note reveal"><h3>A study day</h3><ul class="pts">' + D.planmeta.day.map(function (r) { return '<li><b>' + h(r[0]) + '</b> ' + h(r[1]) + '</li>'; }).join("") + '</ul></div>' +
      '<div class="note reveal"><h3>In the hall on 27 December</h3><ul class="pts">' + D.planmeta.hall.map(function (x) { return '<li>' + h(x) + '</li>'; }).join("") + '</ul></div></div></section>' : '') +
    '<div class="plan">' + P.map(function (s, i) {
      var today = todayPlan() && todayPlan().i === i;
      return '<details class="sess reveal"' + (today || (!P.some(function (x) { return x.date === tday; }) && i === 0) ? " open" : "") + '>' +
        '<summary><span class="sd">' + (today ? "Today" : h(s.label)) + '</span><span class="st">' + h(s.t) + '</span><span class="tag' + (today ? " key" : "") + '">Day ' + (i + 1) + '</span></summary>' +
        '<div class="body"><p class="goal">' + h(s.goal) + '</p><div class="blk">' + s.tasks.map(function (t, k) {
          var id = s.date + "t" + k;
          return '<label class="task"><input type="checkbox" data-plan="' + id + '"' + (ST.plan[id] ? " checked" : "") + '><span>' + (t.when ? '<b>' + h(t.when) + '</b> ' : '') + (t.href ? '<a href="' + t.href + '">' + h(t.t) + '</a>' : h(t.t)) + (t.d ? ' <small class="muted">' + h(t.d) + '</small>' : '') + '</span></label>';
        }).join("") + '</div></div></details>';
    }).join("") + '</div>' + foot();
};

/* ── learn ── */
var learnSec = "", GRPN = { p3: "Paper III", p2: "Typed papers", p1: "Phase I" };
V["learn"] = function (sk, topic) {
  if (sk && topic) return topicPage(sk, decodeURIComponent(topic));
  if (sk) { learnSec = sk; }
  var nl = nLearned(), nt = nTopics();
  function paperBand(pp, title) {
    return secsOf(pp).map(function (x) {
      var done = x.topics.filter(function (t) { return learned(x.k, t.n); }).length;
      return '<section class="band lsec t-' + x.tone + '" id="sec-' + x.k + '"><div class="band-h"><h2 class="sec-h reveal"><i class="sdot"></i>' + h(x.name) + '</h2>' +
        '<span class="muted reveal">' + GRPN[x.grp] + ' · ' + done + ' of ' + x.topics.length + ' read</span></div>' +
        (x.official ? '<details class="offic reveal"><summary>Official syllabus wording</summary><p>' + h(x.official) + '</p></details>' : '') +
        '<div class="tgrid">' + x.topics.map(function (t) {
          var N = D.notes[tkey(x.k, t.n)], qs = topicQs(x.k, t.n), st = statOf(qs), NS = N ? JSON.stringify(N) : "", asked = (NS.match(/\{(PYQ|SIDBI)/g) || []).length, uq = (NS.match(/\{SIDBI/g) || []).length + qs.filter(function (q) { return /SIDBI/.test(q.src || ""); }).length;
          return '<a class="tcard reveal' + (learned(x.k, t.n) ? " done" : "") + '" href="' + learnHref(x.k, t.n) + '" data-tn="' + h((t.n + " " + x.name).toLowerCase()) + '" data-ts="' + x.k + '"' + (learned(x.k, t.n) ? ' data-tl="1"' : '') + '>' +
            '<span class="tc-top"><span class="tc-w">' + (N ? '<b>' + (N.chapters || []).length + '</b> chapters' : 'Notes coming') + '</span>' +
              (learned(x.k, t.n) ? '<span class="tag key">Read</span>' : asked ? '<span class="tag">Asked ×' + asked + '</span>' : '') + '</span>' +
            '<span class="tc-t">' + h(t.n) + (uq ? ' <span class="pyq y26" title="Asked in SIDBI Grade A papers">SIDBI · ' + uq + '</span>' : '') + '</span>' +
            '<span class="tc-bar"><i style="--p:' + (st.n ? Math.max(0.04, st.done / st.n) : 0) + '"></i></span>' +
            '<span class="tc-d">' + st.n + ' question' + (st.n === 1 ? '' : 's') + (st.done ? ' · ' + st.done + ' done' : '') + '</span></a>';
        }).join("") + '</div></section>';
    }).join("");
  }
  return '<section class="lhero reveal"><div class="lh-t"><span class="kicker">' + nl + ' of ' + nt + ' topics read</span>' +
      '<h1 class="page-h">Learn.</h1><p class="lede">Topics in the order they pay marks, built from the best SIDBI sources. Every Paper III topic opens on its short notes; switch to the full notes when you want the reasoning.</p></div>' +
      '<div class="lh-ring">' + miniRing(nt ? nl / nt : 0, 168, "big") + '<div class="lh-n"><b>' + pc(nl, nt) + '%</b><span>read</span></div></div></section>' +
    '<div class="stiles">' + D.secs.map(function (x) {
      var done = x.topics.filter(function (t) { return learned(x.k, t.n); }).length;
      return '<button class="stile t-' + x.tone + (learnSec === x.k ? ' on' : '') + ' reveal" data-fsec="' + x.k + '"><span class="st-k">' + h(x.short) + '</span><b>' + done + '<small> / ' + x.topics.length + '</small></b>' +
        '<span class="st-d">' + GRPN[x.grp] + ' · ' + secQs(x.k).length + ' questions</span><span class="st-bar"><i style="--p:' + (x.topics.length ? done / x.topics.length : 0) + '"></i></span></button>';
    }).join("") + '</div>' +
    '<div class="finder reveal" id="finder"><label class="fsearch"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg>' +
      '<input id="tq" type="search" placeholder="Find a topic: DSCR, TReDS, AIF…" autocomplete="off" aria-label="Find a topic"></label>' +
      '<div class="chips" role="tablist">' + [["", "All"], ["p3", "Paper III"], ["p2", "Typed papers"], ["p1", "Phase I"]].map(function (c) { return '<button class="chip' + (c[0] === learnSec ? ' on' : '') + '" data-fsec="' + c[0] + '">' + c[1] + '</button>'; }).join("") + '</div></div>' +
    '<p class="muted fempty" id="fempty" hidden>No topic matches. Try a shorter word.</p>' +
    paperBand("pre", "") + foot();
};
function applyFinder() {
  var q = ((el("#tq") || {}).value || "").trim().toLowerCase(), any = false;
  els(".band[id^='sec-']").forEach(function (b) {
    var vis = 0, bk = b.id.slice(4), pp = secOf(bk).grp;
    var secOk = !learnSec || learnSec === bk || learnSec === pp;
    els("[data-tn]", b).forEach(function (it) {
      var ok = secOk && (!q || q.split(/\s+/).every(function (w) { return it.dataset.tn.indexOf(w) >= 0; }));
      it.hidden = !ok; if (ok) vis++;
    });
    b.hidden = !vis; if (vis) any = true;
  });
  var e = el("#fempty"); if (e) e.hidden = any;
}
function topicPage(sk, t) {
  var sec = secOf(sk), list = sec.topics, idx = list.map(function (x) { return x.n; }).indexOf(t);
  if (idx < 0) return blank();
  var N = D.notes[tkey(sk, t)] || null, qs = topicQs(sk, t), st = statOf(qs);
  lsSet("sb-last", JSON.stringify({ s: sk, t: t }));
  var prev = list[idx - 1], next = list[idx + 1], steps = [];
  function step(id, title, body) { steps.push([id, title]); return '<section class="band tstep" id="' + id + '"><h2 class="sec-h reveal"><span class="sn">' + steps.length + '</span>' + title + '</h2>' + body + '</section>'; }
  function ul(a) { return '<ul class="pts">' + a.map(function (x) { var r = hx(x); return '<li' + (r.hot ? ' class="hot"' : '') + '>' + r.t + '</li>'; }).join("") + '</ul>'; }
  var body = "";
  if (N) {
    var ez = ((D.easy || {}).simple || {})[tkey(sk, t)];
    body += step("notes", "Learn", (ez ? '<div class="ezb reveal"><h3>In simple words</h3><p>' + h(ez) + '</p></div>' : '') + notesV4(N));
    if ((N.formulas || []).length) body += step("formulas", "Formulas, rules and numbers", '<div class="fxg">' + N.formulas.map(function (f) { return '<div class="fxc reveal"><code class="fxm">' + mx(f.f) + '</code>' + (f.note ? '<span>' + mx(f.note) + '</span>' : '') + '</div>'; }).join("") + '</div>');
    if ((N.traps || []).length || (N.method || []).length) body += step("traps", "Traps", '<div class="two">' +
      ((N.method || []).length ? '<div class="note reveal"><h3>How to answer</h3><ol class="pts">' + N.method.map(function (x) { return '<li>' + h(x) + '</li>'; }).join("") + '</ol></div>' : '') +
      ((N.traps || []).length ? '<div class="note trap reveal"><h3>Where marks are lost</h3>' + ul(N.traps) + '</div>' : '') + '</div>');
    if ((N.examples || []).length) body += step("examples", "Worked examples", '<p class="muted reveal" style="margin-top:10px">Try each one first. The answer stays hidden until you ask.</p><div class="exs">' + N.examples.map(function (e, k) {
      return '<details class="ex reveal"><summary><span class="exn">' + (k + 1) + '</span><span class="exq">' + h(e.q) + '</span></summary><div class="exa"><b>' + h(e.a) + '</b><p>' + mx(e.how) + '</p></div></details>'; }).join("") + '</div>');
  } else body += step("notes", "Learn", '<p class="muted reveal" style="margin-top:12px">The notes for this topic are being written and will appear here on the next update. Its questions below are ready.</p>');
  var vids = (D.videos || {})[tkey(sk, t)] || [];
  if (vids.length) body += step("watch", "Watch", '<p class="muted reveal" style="margin-top:10px">The best classes we found for this topic, best first. Tap to play here.</p><div class="vgrid">' + vids.map(vidCard).join("") + '</div>');
  body += step("practise", "Practise", '<div class="cta reveal"><div><b>' + qs.length + ' question' + (qs.length === 1 ? '' : 's') + '</b><span>' + srcSplit(qs) + '. ' + (st.done ? st.done + ' done, ' + st.acc + '% right.' : 'None attempted yet.') + '</span></div>' +
      '<div class="cta-b">' + (qs.length ? '<a class="btn key" href="' + pracHref(sk, t) + '">' + (st.done ? 'Continue practice' : 'Start practice') + arr() + '</a>' : '') +
      '<label class="lchk"><input type="checkbox" data-learn="' + h(tkey(sk, t)) + '"' + (learned(sk, t) ? ' checked' : '') + '><span>I have read this topic</span></label></div></div>' +
    (N && (N.revise || []).length ? '<div class="note reveal" style="margin-top:16px"><h3>Before the exam, read only this</h3>' + ul(N.revise) + '</div>' : ''));
  var tbar = '<div class="tbar" id="tbar"><a class="tb-back" href="#/learn" aria-label="All topics">&#8592;</a><span class="tb-tt">' + h(sec.short) + ' · ' + h(t) + '</span>' +
    '<div class="tb-r"><button class="tb-b" data-rs="-1" aria-label="Smaller text">A−</button><button class="tb-b" data-rs="1" aria-label="Larger text">A+</button><button class="tb-b tb-aa" data-rs="cycle" aria-label="Text size">Aa</button></div><i class="tb-prog" id="tprog"></i></div>';
  return tbar + '<article class="study t-' + sec.tone + '"><section class="thero reveal"><div class="th-t"><a class="kicker" href="#/learn">&#8592; ' + h(sec.short) + ' · topic ' + (idx + 1) + ' of ' + list.length + '</a>' +
      '<h1 class="page-h">' + h(t) + '</h1><p class="lede">' + hb(N ? N.why : "") + '</p>' +
      '<div class="pills">' + (learned(sk, t) ? '<span class="tag key">Read</span>' : '') + '</div></div>' +
      '<div class="th-stats"><div class="th-s"><b>' + (N ? (N.chapters || []).length : 0) + '</b><span>chapters</span></div><div class="th-s"><b>' + qs.length + '</b><span>questions</span></div>' +
        '<div class="th-s ring">' + miniRing(st.acc == null ? 0 : st.acc / 100, 62) + '<div><b>' + (st.acc == null ? '—' : st.acc + '%') + '</b><span>' + (st.acc == null ? 'not practised' : 'your accuracy') + '</span></div></div></div>' +
      '<nav class="steps" aria-label="On this page">' + steps.map(function (x, k) { return '<a href="#' + x[0] + '" data-jump="' + x[0] + '"><span class="sn">' + (k + 1) + '</span>' + x[1] + '</a>'; }).join("") + '</nav></section>' + body +
    '<nav class="tnav reveal">' + (prev ? '<a class="btn quiet" href="' + learnHref(sk, prev.n) + '">&#8592; ' + h(prev.n) + '</a>' : '<span></span>') +
      (next ? '<a class="btn quiet" href="' + learnHref(sk, next.n) + '">' + h(next.n) + arr() + '</a>' : '') + '</nav></article>' + foot();
}
/* a YouTube class: thumbnail first, the player only loads when tapped */
function vidCard(v) {
  var mins = v.mins ? (v.mins >= 60 ? Math.floor(v.mins / 60) + " h " + (v.mins % 60) + " min" : v.mins + " min") : "";
  return '<div class="vcard reveal"><button class="vthumb" data-yt="' + h(v.id) + '" aria-label="Play ' + h(v.t) + '"><img src="https://i.ytimg.com/vi/' + h(v.id) + '/hqdefault.jpg" alt="" loading="lazy"><i aria-hidden="true"></i>' + (mins ? '<em>' + mins + '</em>' : '') + '</button>' +
    '<div class="vmeta"><b>' + h(v.t) + '</b><span>' + h(v.ch || "") + (v.lang ? ' · ' + h({ en: "English", hi: "Hindi", hinglish: "Hinglish" }[v.lang] || v.lang) : '') + '</span>' + (v.why ? '<p>' + h(v.why) + '</p>' : '') +
    '<a href="https://www.youtube.com/watch?v=' + h(v.id) + '" target="_blank" rel="noopener">Open in YouTube' + arr() + '</a></div></div>';
}
document.addEventListener("click", function (e) {
  var b = e.target.closest && e.target.closest("[data-yt]"); if (!b) return;
  var f = document.createElement("iframe");
  f.src = "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(b.dataset.yt) + "?autoplay=1&rel=0";
  f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen"; f.allowFullscreen = true; f.className = "vframe"; f.title = "Video";
  b.replaceWith(f);
});
function srcSplit(qs) {
  var by = {}; qs.forEach(function (q) { var k = q.kind === "pyq" ? "recalled from SIDBI papers" : q.kind === "pq" ? "from practice quizzes" : "written for this site"; by[k] = (by[k] || 0) + 1; });
  return Object.keys(by).map(function (k) { return by[k] + " " + k; }).join(", ") || "No questions yet";
}

/* ── practice ── */
function orderQs(qs) {
  var rank = { pyq: 0, own: 1, pq: 2 };
  return qs.map(function (q, i) { return [q, i]; }).sort(function (a, b) { return (rank[a[0].kind] || 3) - (rank[b[0].kind] || 3) || (b[0].y || 0) - (a[0].y || 0) || a[1] - b[1]; }).map(function (x) { return x[0]; });
}
V["practice"] = function (sk, topic) {
  if (sk && topic) {
    var t = decodeURIComponent(topic), qs, label, grp = sk === "p3" || sk === "p1";
    if (grp && t === "*") { qs = D.qs.filter(function (q) { return secOf(q.s).grp === sk; }); label = sk === "p3" ? "All Paper III questions" : "All Phase I questions"; }
    else if (sk === "num") { qs = D.qs.filter(isNum); label = "Numericals"; }
    else if (t === "*") { qs = secQs(sk); label = secOf(sk).short + ", all topics"; }
    else { qs = topicQs(sk, t); label = t; }
    qs = orderQs(qs);
    if (!qs.length) return blank("No questions here yet.");
    var back = "#/practice" + (grp || sk === "num" ? "" : "/" + sk);
    var host = quiz({
      qs: qs, back: back, backLabel: grp || sk === "num" ? "Practice" : secOf(sk).short,
      head: !grp && sk !== "num" && t !== "*" && D.notes[tkey(sk, t)] ? '<a class="notes-link" href="' + learnHref(sk, t) + '">' + (learned(sk, t) ? "Notes for " : "Read ") + h(t) + ' first' + arr() + '</a>' : '<h1 class="page-h" style="font-size:clamp(24px,3vw,32px);margin:8px 0 0">' + h(label) + '</h1>',
      get: function (k) { var v = ST.prac[qs[k].id]; return v == null ? null : v; },
      set: function (k, v) { ST.prac[qs[k].id] = v; logAnswer(qs[k], v); save(); },
      startAt: function () { for (var k = 0; k < qs.length; k++) if (ST.prac[qs[k].id] == null) return k; return 0; },
      done: function () { location.hash = back; }
    });
    setAside(host.__pads());
    return host;
  }
  if (sk) {
    var x = secOf(sk), all = statOf(secQs(sk));
    return '<section class="head"><a class="kicker" href="#/practice">&#8592; Practice</a><h1 class="page-h reveal">' + h(x.name) + '.</h1>' +
      '<p class="lede reveal">' + all.n + ' questions, ' + all.done + ' done' + (all.acc != null ? ', ' + all.acc + '% right' : '') + '.</p>' +
      '<div class="reveal" style="margin-top:22px"><a class="btn key" href="' + pracHref(sk, "*") + '">All ' + all.n + ' in one run' + arr() + '</a></div></section>' +
      '<div class="list" style="margin-top:8px">' + x.topics.map(function (t) {
        var s = statOf(topicQs(sk, t.n));
        return s.n ? '<a class="item reveal" href="' + pracHref(sk, t.n) + '"><span class="num">' + s.n + '</span><span><span class="t">' + h(t.n) + '</span><span class="d">' + s.done + ' of ' + s.n + ' attempted</span></span><span class="end">' + (s.acc != null ? '<b>' + s.acc + '%</b>' : '') + '</span></a>' : '';
      }).join("") + '</div>' + foot();
  }
  var nn = D.qs.filter(isNum).length;
  return '<section class="head"><span class="kicker reveal">' + D.qs.length.toLocaleString("en-IN") + ' questions</span>' +
      '<h1 class="page-h reveal">Practice.</h1><p class="lede reveal">Untimed, with the answer and its reason shown as soon as you pick. Wrong answers go to the error log. Do Paper III first.</p>' +
      '<div class="reveal" style="margin-top:22px;display:flex;gap:10px;flex-wrap:wrap"><a class="btn key" href="#/practice/p3/*">All Paper III' + arr() + '</a>' + (nn ? '<a class="btn quiet" href="#/practice/num/*">Numericals · ' + nn + '</a>' : '') + '<a class="btn quiet" href="#/write">Typed answers' + arr() + '</a><a class="btn quiet" href="#/errors">Error log' + arr() + '</a></div></section>' +
    [["p3", "Paper III: MSME and finance"], ["p1", "Phase I: the gate"]].map(function (pp) {
      return '<section class="band"><h2 class="sec-h reveal">' + pp[1] + '</h2><div class="tgrid" style="margin-top:18px">' + D.secs.filter(function (x) { return x.grp === pp[0]; }).map(function (x) {
        var s = statOf(secQs(x.k));
        return '<a class="tcard t-' + x.tone + ' reveal" href="#/practice/' + x.k + '"><span class="tc-top"><span class="tc-w"><b>' + s.n + '</b> questions</span>' + (s.acc != null ? '<span class="tag">' + s.acc + '%</span>' : '') + '</span>' +
          '<span class="tc-t">' + h(x.name) + '</span><span class="tc-bar"><i style="--p:' + (s.n ? Math.max(0.04, s.done / s.n) : 0) + '"></i></span><span class="tc-d">' + s.done + ' done</span></a>';
      }).join("") + '</div></section>';
    }).join("") + foot();
};
function isNum(q) { return secOf(q.s).grp === "p3" && !!q.num; }

/* ── the short-notes book: every Paper III sheet, section by section ── */
V["short"] = function (sk) {
  var P3 = D.secs.filter(function (s) { return s.grp === "p3"; }), S = sk ? P3.filter(function (s) { return s.k === sk; }) : [];
  var head = '<section class="head">' + (sk ? '<a class="kicker" href="#/short">&#8592; Short notes</a>' : '<span class="kicker reveal">One sheet a topic</span>') +
    '<h1 class="page-h reveal">' + (sk ? h(S[0].name) + '.' : 'Short notes.') + '</h1><p class="lede reveal">' + (sk ? h(S[0].official || "") : 'If you read nothing else before the 27th, read these. Each sheet has the definition, the numbers, the process, the formula and the trap. The full notes sit behind every title.') + '</p>' +
    '<div class="ld-nav reveal">' + P3.map(function (s) { return '<a href="#/short/' + s.k + '"' + (s.k === sk ? ' style="border-color:var(--accent);color:var(--accent)"' : '') + '>' + h(s.short) + '</a>'; }).join("") + (sk ? '<button class="btn quiet sm" data-print>Print</button>' : '') + '</div></section>';
  if (!sk) return head + P3.map(function (s, i) {
    return '<section class="band"><div class="band-h"><h2 class="sec-h reveal">' + (i + 1) + '. ' + h(s.name) + '</h2><a class="muted reveal" href="#/short/' + s.k + '">Read as one page' + arr() + '</a></div><div class="list" style="margin-top:16px">' + s.topics.map(function (t, j) {
      var N = D.notes[tkey(s.k, t.n)];
      return '<a class="item reveal' + (learned(s.k, t.n) ? ' done' : '') + '" href="' + learnHref(s.k, t.n) + '"><span class="num">' + (j + 1) + '</span><span><span class="t">' + h(t.n) + '</span><span class="d">' + (N ? hb(N.why || "") : 'Being written') + '</span></span><span class="end">' + (learned(s.k, t.n) ? 'Read' : '') + '</span></a>'; }).join("") + '</div></section>';
  }).join("") + foot();
  return head + S[0].topics.map(function (t) {
    var N = D.notes[tkey(sk, t.n)], B = N && (N.short || {}).blocks || [];
    return '<section class="band sheet"><h2 class="sec-h"><a href="' + learnHref(sk, t.n) + '">' + h(t.n) + '</a></h2>' + (B.length ? B.map(nb).join("") : '<p class="muted">Being written.</p>') + '</section>';
  }).join("") + foot();
};

/* ── typed answers ──
   Single tasks (#/write/<id>) with a running clock, and timed sets (#/wset/<id>) that run like
   Paper II (3 answers, 60 minutes) or Paper III descriptive (4 of 10, 60 minutes). Text is saved as you type. */
function wc(t) { return (String(t || "").match(/\S+/g) || []).length; }
function mmss(s) { s = Math.max(0, Math.round(s)); var m = Math.floor(s / 60), x = s % 60; return (m < 10 ? "0" : "") + m + ":" + (x < 10 ? "0" : "") + x; }
function desc(id) { return (D.desc || []).filter(function (q) { return q.id === id; })[0]; }
function writtenCount() { var n = 0; Object.keys(ST.wr).forEach(function (k) { var x = ST.wr[k]; if (!x || typeof x !== "object") return; if (x.ans) Object.keys(x.ans).forEach(function (i) { if (wc(x.ans[i]) > 40) n++; }); else if (x.done && wc(x.t) > 40) n++; }); return n; }
var WK = { essay: "Essays", letter: "Letters and office notes", precis: "Precis", comprehension: "Comprehension" };
function wTarget(q) { return q.words || (q.m === 15 ? 280 : q.m === 10 ? 190 : 250); }
function wMins(q) { return q.mins || (q.m === 15 ? 16 : q.m === 10 ? 12 : 20); }
// directions: lines with " | " become a table, the rest stay as text
function dirHTML(d) {
  var out = "", txt = [], rows = [];
  function ft() { if (txt.length) { out += "<p>" + txt.join("<br>") + "</p>"; txt = []; } }
  function fr() {
    if (rows.length > 1) { ft(); out += '<div class="dt-w"><table class="dt"><thead><tr>' + rows[0].map(function (c) { return "<th>" + h(c).replace(/pplications/g, "ppli&shy;cations").replace(/pproved/g, "p&shy;proved").replace(/nvestment/g, "nvest&shy;ment").replace(/egistrations/g, "egis&shy;trations") + "</th>"; }).join("") + "</tr></thead><tbody>" +
      rows.slice(1).map(function (r) { return "<tr>" + r.map(function (c) { return "<td>" + h(c) + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table></div>"; }
    else if (rows.length) txt.push(h(rows[0].join(" | ")));
    rows = [];
  }
  String(d).split("\n").forEach(function (l) {
    if (l.indexOf(" | ") > 0) { var c = l.split(" | ").map(function (x) { return x.trim(); }); if (rows.length && rows[0].length !== c.length) fr(); rows.push(c); }
    else { fr(); txt.push(h(l)); }
  });
  fr(); ft(); return out;
}
function hb(x) { return h(x).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\[\[([^\]\/]+)\/([^\]]+)\]\]/g, '<span class="fr"><i>$1</i><i>$2</i></span>').replace(/\s*\{(PYQ|SIDBI)(?: ([\d, ]+))?\}/g, function (_, k, y) { return ' <span class="pyq' + (k === "SIDBI" ? ' y26' : '') + '">' + (k === "SIDBI" ? "SIDBI" : "Asked") + (y ? " " + y.split(/,\s*/).filter(Boolean).map(function (v) { return "’" + v.slice(2); }).join(" ") : "") + '</span>'; }); }
function modelHTML(q, long) { var L = long ? q.modelLong : q.model; return '<div class="wm">' + (L || []).map(function (x) { return /^[•\-]\s/.test(x) ? '<p class="wm-b">' + hb(x.replace(/^[•\-]\s/, "")) + '</p>' : '<p>' + hb(x).replace(/\n/g, "<br>") + '</p>'; }).join("") + '</div>'; }
function skelHTML(q) { return '<ol class="pts">' + (q.skeleton || []).map(function (x) { return '<li>' + h(x) + '</li>'; }).join("") + '</ol>'; }
function wSrc(q) { return q.src ? ' <span class="pyq y26">' + h(q.src) + '</span>' : ''; }
function compareHTML(q, text, sc, key) {
  return '<div class="wcmp"><div class="note"><h3>Your answer <small class="muted">' + wc(text) + ' words</small></h3><div class="wm">' + (text ? h(text).split(/\n+/).map(function (x) { return '<p>' + x + '</p>'; }).join("") : '<p class="muted">Not attempted.</p>') + '</div></div>' +
    '<div class="note"><h3>Model answer <small class="muted">' + wc((q.model || []).join(" ")) + ' words</small></h3>' + modelHTML(q) + (q.modelLong ? '<details style="margin-top:10px"><summary>The longer version, ' + wc(q.modelLong.join(" ")) + ' words</summary>' + modelHTML(q, true) + '</details>' : '') + '</div></div>' +
    '<div class="note"><h3>Mark yourself out of ' + q.m + '</h3>' + ((q.marks || []).length ? '<ul class="pts">' + q.marks.map(function (x) { return '<li>' + h(x) + '</li>'; }).join("") + '</ul>' : '') +
    '<div class="wsc" data-wsc="' + h(key) + '" data-qid="' + h(q.id) + '">' + scoreSteps(q.m).map(function (n) { return '<button class="chip' + (sc === n ? ' on' : '') + '" data-v="' + n + '">' + n + '</button>'; }).join("") + '</div><p class="muted" style="font-size:13.5px;margin-top:8px">Be strict: half marks for a point without its number or section.</p></div>';
}
function scoreSteps(m) { var a = [], st = m > 20 ? 5 : m > 10 ? 2.5 : 2; for (var x = 0; x < m; x += st) a.push(x); a.push(m); return a; }
document.addEventListener("click", function (e) {
  var b = e.target.closest && e.target.closest("[data-wsc] [data-v]"); if (!b) return;
  var box = b.closest("[data-wsc]"), k = box.dataset.wsc, v = +b.dataset.v, x = ST.wr[k];
  if (!x) return;
  if (x.ans) { x.sc = x.sc || {}; x.sc[box.dataset.qid] = v; } else x.sc = v;
  save(); els("[data-v]", box).forEach(function (y) { y.classList.toggle("on", y === b); });
  var tot = el("[data-wtot]"); if (tot && x.ans) tot.textContent = fmtM(setScore(x));
});
function setScore(x) { var n = 0; Object.keys(x.sc || {}).forEach(function (k) { n += x.sc[k]; }); return n; }
V["write"] = function (id) {
  if (id) return writeTask(decodeURIComponent(id));
  var L = D.desc || [], P2 = L.filter(function (q) { return q.kind !== "p3"; }), P3 = L.filter(function (q) { return q.kind === "p3"; });
  function row(q) { var x = ST.wr[q.id], dn = x && x.done;
    return '<a class="item reveal' + (dn ? ' done' : '') + '" href="#/write/' + encodeURIComponent(q.id) + '"><span class="num">' + q.m + '</span><span><span class="t">' + h(q.q.split("\n")[0].slice(0, 170)) + wSrc(q) + '</span><span class="d">' + (q.kind === "p3" ? h(q.t) + ' · ' : '') + 'about ' + wTarget(q) + ' words · ' + wMins(q) + ' min</span></span><span class="end">' + (dn ? (x.sc != null ? '<b>' + x.sc + '</b>of ' + q.m : 'Done') : '') + '</span></a>'; }
  function byYear(a, b) { return (b.src ? 1 : 0) - (a.src ? 1 : 0); }
  return '<section class="head"><span class="kicker reveal">' + L.length + ' questions with model answers · ' + writtenCount() + ' typed so far</span><h1 class="page-h reveal">Typed answers.</h1>' +
      '<p class="lede reveal">Paper II is 75 marks for three answers in 60 minutes. Paper III has 50 marks for four answers out of ten, also in 60 minutes. Type here, not on paper: the exam is on a keyboard. Real past questions come first.</p>' +
      '<div class="ld-nav reveal">' + [["w-set", "Timed sets"], ["w-p3", "Paper III answers"], ["w-p2", "English paper"]].map(function (x) { return '<a href="#' + x[0] + '" data-jump="' + x[0] + '">' + x[1] + '</a>'; }).join("") + '<a href="' + learnHref("W", "Writing Paper III Answers") + '">How to write them</a></div></section>' +
    '<section class="band" id="w-set"><h2 class="sec-h reveal">Timed sets</h2><div class="list" style="margin-top:16px">' + (D.wsets || []).map(setRow).join("") + '</div></section>' +
    '<section class="band" id="w-p3"><h2 class="sec-h reveal">Paper III answers</h2>' + D.secs.filter(function (s) { return s.grp === "p3"; }).map(function (s) {
      var A = P3.filter(function (q) { return q.s === s.k; }).sort(byYear); return A.length ? '<h3 class="reveal" style="margin:22px 0 10px">' + h(s.name) + '</h3><div class="list">' + A.map(row).join("") + '</div>' : ''; }).join("") + '</section>' +
    '<section class="band" id="w-p2"><h2 class="sec-h reveal">English paper</h2>' + ["essay", "letter", "precis", "comprehension"].map(function (k) {
      var A = P2.filter(function (q) { return q.kind === k; }).sort(byYear); return A.length ? '<h3 class="reveal" style="margin:22px 0 10px">' + WK[k] + '</h3><div class="list">' + A.map(row).join("") + '</div>' : ''; }).join("") + '</section>' + foot();
};
function setRow(s) { var x = ST.wr["set:" + s.id], n = x ? Object.keys(x.ans || {}).filter(function (k) { return wc(x.ans[k]) > 5; }).length : 0;
  return '<a class="item reveal' + (x && x.done ? ' done' : '') + '" href="#/wset/' + s.id + '"><span class="num">' + s.mins + '</span><span><span class="t">' + h(s.label) + '</span><span class="d">' + h(s.note) + '</span></span><span class="end">' + (x ? x.done ? '<b>' + fmtM(setScore(x)) + '</b>of ' + s.max : n + ' typed' : '') + '</span></a>'; }
function writeTask(id) {
  var q = desc(id); if (!q) return blank("This question is not here.");
  var x = ST.wr[id] = ST.wr[id] || { t: "", ms: 0 }, last = 0, host = document.createElement("div"); host.className = "wtask";
  var L = (D.desc || []).filter(function (y) { return y.kind === q.kind && (q.kind !== "p3" || y.s === q.s); }), i = L.indexOf(q), nx = L[i + 1];
  function draw() {
    host.innerHTML = '<a class="kicker" href="#/write">&#8592; Typed answers</a>' +
      '<div class="qbar" style="margin-top:12px"><span class="c">' + (q.kind === "p3" ? h(secOf(q.s).short) + ' · ' + h(q.t) : h(WK[q.kind] || q.t)) + ' · ' + q.m + ' marks' + wSrc(q) + '</span></div>' +
      '<div class="qstem wq">' + h(q.q).split(/\n+/).map(function (p) { return '<p>' + p + '</p>'; }).join("") + '</div>' +
      '<details class="note wsk"><summary>Show the skeleton</summary>' + skelHTML(q) + '</details>' +
      (x.done ? compareHTML(q, x.t, x.sc, id) + '<div class="qnav"><button class="btn quiet sm" data-again>Write it again</button><span style="flex:1"></span>' + (nx ? '<a class="btn sm" href="#/write/' + encodeURIComponent(nx.id) + '">Next question' + arr() + '</a>' : '') + '</div>'
        : '<div class="wbar"><span><b data-w>0</b> of about ' + wTarget(q) + ' words</span><span><b data-t>00:00</b> of ' + wMins(q) + ':00</span><span><b data-s>0</b> wpm</span></div>' +
          '<textarea class="wta" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off" placeholder="Type your answer here. The clock starts with your first key."></textarea>' +
          '<div class="qnav"><span class="muted" style="font-size:13.5px">Saved as you type. No spell check, as in the hall.</span><span style="flex:1"></span><button class="btn key sm" data-fin>Done, compare with the model' + arr() + '</button></div>');
    var ta = el(".wta", host);
    if (ta) {
      ta.value = x.t || ""; stats();
      ta.addEventListener("input", function () { var n = Date.now(); if (last) x.ms += Math.min(n - last, 60000); last = n; x.t = ta.value; save(); stats(); });
      el("[data-fin]", host).addEventListener("click", function () { x.done = 1; if (x.ms > 30000) ST.wr._wpm = Math.round(wc(x.t) / (x.ms / 60000)); save(); draw(); window.scrollTo(0, 0); });
    }
    var ag = el("[data-again]", host); if (ag) ag.addEventListener("click", function () { x = ST.wr[id] = { t: "", ms: 0 }; last = 0; save(); draw(); window.scrollTo(0, 0); });
  }
  function stats() { var w = wc(x.t), m = x.ms / 60000, W = el("[data-w]", host); W.textContent = w; W.parentNode.classList.toggle("ok", w >= wTarget(q) * .85); el("[data-t]", host).textContent = mmss(x.ms / 1000); el("[data-t]", host).parentNode.classList.toggle("low", m > wMins(q)); el("[data-s]", host).textContent = m > .2 ? Math.round(w / m) : 0; }
  draw(); return host;
}
V["wset"] = function (id) {
  var s = (D.wsets || []).filter(function (y) { return y.id === id; })[0]; if (!s) return blank();
  var key = "set:" + id, x = ST.wr[key], Q = s.ids.map(desc).filter(Boolean);
  var picks = function () { return Q.filter(function (q) { return wc((x.ans || {})[q.id]) > 5; }); };
  function result() {
    var P = s.choose ? picks() : Q, day = dayOf("w", id);
    return '<section class="head"><a class="kicker" href="#/write">&#8592; Typed answers</a><h1 class="page-h">' + h(s.label) + '</h1><p class="lede">Your marks: <b data-wtot>' + fmtM(setScore(x)) + '</b> of ' + s.max + '. Compare each answer with the model and mark it strictly.</p>' +
      (s.choose && P.length > s.choose ? '<p class="memo-note">You typed ' + P.length + ' answers. Only ' + s.choose + ' are needed: two of 15 marks and two of 10. Extra answers cost you time and earn nothing.</p>' : '') + (day ? '<a class="btn key" href="#/day/' + day.id + '" style="margin-top:16px">Back to ' + h(day.label) + arr() + '</a>' : '') + '</section>' +
      P.map(function (q, k) { return '<section class="band"><h2 class="sec-h">' + (k + 1) + '. ' + h(q.q.split("\n")[0].slice(0, 160)) + '</h2>' + compareHTML(q, (x.ans || {})[q.id] || "", (x.sc || {})[q.id], key) + '</section>'; }).join("") +
      '<div class="qnav"><button class="btn quiet sm" data-wreset="' + h(key) + '">Clear this set and start again</button></div>' + foot();
  }
  if (x && x.end && x.end <= Date.now() && !x.done) { x.done = 1; save(); }
  if (x && x.done) return result();
  if (!x || !x.end) return '<section class="head"><a class="kicker" href="#/write">&#8592; Typed answers</a><h1 class="page-h reveal">' + h(s.label) + '</h1><p class="lede reveal">' + h(s.note) + '</p>' +
      '<div class="note reveal" style="margin-top:18px"><ul class="pts">' + s.rules.map(function (r) { return '<li>' + h(r) + '</li>'; }).join("") + '</ul></div><button class="btn key reveal" style="margin-top:22px" data-wstart="' + h(key) + '" data-mins="' + s.mins + '">Start, ' + s.mins + ' minutes' + arr() + '</button></section>' + foot();
  document.body.classList.add("examining");
  var i = Math.min(x.i || 0, Q.length - 1), host = document.createElement("div"); host.className = "exam wex";
  host.innerHTML = '<div class="ex-top"><div class="ex-id"><b>' + h(s.label) + '</b><span>' + h(s.choose ? 'Attempt 4 of 10: two of 15 marks and two of 10' : 'Three answers, 75 marks') + '</span></div><div class="ex-tools"><div class="ex-clock" id="wclk" role="timer"><small>Time left</small><b>--:--</b></div></div></div>' +
    '<div class="wtabs"></div><div class="wbody"></div>';
  function tabs() { el(".wtabs", host).innerHTML = Q.map(function (q, k) { var n = wc((x.ans || {})[q.id]); return '<button data-i="' + k + '" class="' + (k === i ? 'on ' : '') + (n > 5 ? 'has' : '') + '">Q' + (k + 1) + ' <small>' + q.m + ' marks' + (n ? ' · ' + n + 'w' : '') + '</small></button>'; }).join("") + '<span class="wt-c">' + picks().length + (s.choose ? ' of ' + s.choose : ' of ' + Q.length) + ' typed</span>'; }
  function body() {
    var q = Q[i];
    el(".wbody", host).innerHTML = '<div class="wq qstem">' + h(q.q).split(/\n+/).map(function (p) { return '<p>' + p + '</p>'; }).join("") + '</div><div class="wbar"><span><b data-w>0</b> words</span><span class="muted">' + q.m + ' marks, about ' + wTarget(q) + ' words in ' + wMins(q) + ' min</span></div><textarea class="wta" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off"></textarea>' +
      '<div class="ex-act"><button class="ex-b" data-go="-1"' + (i ? '' : ' disabled') + '>Previous</button><button class="ex-b" data-go="1"' + (i < Q.length - 1 ? '' : ' disabled') + '>Next</button><span class="ex-sp"></span><button class="ex-b save" data-sub>Submit</button></div>';
    var ta = el(".wta", host); ta.value = (x.ans || {})[q.id] || ""; el("[data-w]", host).textContent = wc(ta.value);
    ta.addEventListener("input", function () { x.ans = x.ans || {}; x.ans[q.id] = ta.value; save(); el("[data-w]", host).textContent = wc(ta.value); tabs(); });
  }
  function goTo(k) { i = Math.max(0, Math.min(Q.length - 1, k)); x.i = i; save(); tabs(); body(); }
  function finish() { clearInterval(T); x.done = 1; lsSet("sb-state", JSON.stringify(ST)); route(); window.scrollTo(0, 0); }
  host.addEventListener("click", function (e) { var b = e.target.closest("button"); if (!b) return; if (b.dataset.i != null) goTo(+b.dataset.i); else if (b.dataset.go) goTo(i + (+b.dataset.go)); else if (b.dataset.sub != null) { if (confirm("Submit your answers? You typed " + picks().length + ".")) finish(); } });
  var T = setInterval(tick, 1000);
  function tick() { if (!document.body.contains(host) && T2) { clearInterval(T); return; } var r = (x.end - Date.now()) / 1000, c = el("#wclk", host); el("b", c).textContent = mmss(r); c.classList.toggle("low", r < 600); if (r <= 0) finish(); }
  var T2 = false; setTimeout(function () { T2 = true; }, 1500);
  tabs(); body(); tick(); return host;
};
document.addEventListener("click", function (e) {
  var b = e.target.closest && e.target.closest("[data-wstart],[data-wreset]"); if (!b) return;
  if (b.dataset.wstart) { ST.wr[b.dataset.wstart] = { ans: {}, i: 0, end: Date.now() + (+b.dataset.mins) * 60000 }; }
  else { if (!confirm("Clear these answers?")) return; delete ST.wr[b.dataset.wreset]; }
  save(); route(); window.scrollTo(0, 0);
});

/* ── the whole exam day: four papers in the real order ── */
function dayOf(k, id) { return (D.days || []).filter(function (d) { return d.parts.some(function (p) { return p.k === k && p.id === id; }); })[0]; }
function partState(p) {
  if (p.k === "w") { var x = ST.wr["set:" + p.id], s = (D.wsets || []).filter(function (y) { return y.id === p.id; })[0]; return x ? x.done ? { st: 2, m: setScore(x), max: s.max } : { st: 1 } : { st: 0 }; }
  var a = att(p.id), sc = a && a.done ? paperScore(p.id) : null; return sc ? { st: 2, m: sc.marks, max: sc.max } : a ? { st: 1 } : { st: 0 };
}
V["day"] = function (id) {
  var d = (D.days || []).filter(function (y) { return y.id === id; })[0]; if (!d) return blank();
  var S = d.parts.map(partState), nx = -1; S.forEach(function (s, k) { if (nx < 0 && s.st < 2) nx = k; });
  var tot = 0; [1, 2, 3].forEach(function (k) { if (S[k].st === 2) tot += S[k].m; });
  return '<section class="head"><a class="kicker" href="#/mocks">&#8592; Mocks</a><h1 class="page-h reveal">' + h(d.label) + '</h1><p class="lede reveal">Four hours, in the order SIDBI runs them: Phase I, then the three Phase II papers. Take a real two-minute gap between papers and nothing more. ' + (d.note ? h(d.note) + ' ' : '') + (nx < 0 ? 'Finished: <b>' + fmtM(tot) + ' of 200</b> in Phase II.' : '') + '</p></section>' +
    '<div class="list">' + d.parts.map(function (p, k) { var s = S[k], href = p.k === "w" ? "#/wset/" + p.id : "#/mock/" + p.id;
      return '<a class="item reveal' + (s.st === 2 ? ' done' : '') + '" href="' + href + '"><span class="num">' + (k + 1) + '</span><span><span class="t">' + h(p.t) + '</span><span class="d">' + h(p.d) + '</span></span><span class="end">' + (s.st === 2 ? '<b>' + fmtM(s.m) + '</b>of ' + fmtM(s.max) : s.st === 1 ? 'In progress' : k === nx ? 'Start ' + arr() : '') + '</span></a>'; }).join("") + '</div>' + foot();
};

V["asked"] = function () {
  var A = D.asked || []; if (!A.length) return blank("Being written.");
  return '<section class="head"><span class="kicker reveal">Recalled by candidates · SIDBI publishes no papers</span><h1 class="page-h reveal">What SIDBI asked.</h1><p class="lede reveal">Phase II had the same shape in January 2025 and October 2025 as it has now, so those two papers are the best guide. Wording is from memory.</p></section>' +
    A.map(function (y) { return '<section class="band"><h2 class="sec-h reveal">' + h(y.t) + '</h2>' + (y.note ? '<p class="muted reveal" style="margin-top:8px">' + h(y.note) + '</p>' : '') + y.groups.map(function (g) {
      return '<h3 class="reveal" style="margin:20px 0 10px">' + h(g.t) + '</h3><div class="list">' + g.items.map(function (x) { return '<' + (x.href ? 'a href="' + h(x.href) + '"' : 'div') + ' class="item reveal" style="grid-template-columns:minmax(0,1fr) auto"><span><span class="t">' + h(x.q) + '</span>' + (x.a ? '<span class="d">' + h(x.a) + '</span>' : '') + '</span><span class="end">' + (x.m ? x.m + ' marks' : x.href ? arr() : '') + '</span></' + (x.href ? 'a' : 'div') + '>'; }).join("") + '</div>'; }).join("") + '</section>'; }).join("") + foot();
};

/* ── error log ── */
V["errors"] = function (run) {
  var list = errList();
  if (run) {
    if (!list.length) { location.hash = "#/errors"; return blank(); }
    var qs = list.map(function (x) { return x.q; }), local = {};
    var host = quiz({ qs: qs, back: "#/errors", backLabel: "Error log",
      get: function (k) { var v = local[qs[k].id]; return v == null ? null : v; },
      set: function (k, v) { local[qs[k].id] = v; ST.prac[qs[k].id] = v; logAnswer(qs[k], v); save(); },
      done: function () { location.hash = "#/errors"; } });
    setAside(host.__pads());
    return host;
  }
  var by = {}; list.forEach(function (x) { (by[x.q.s] = by[x.q.s] || []).push(x); });
  return '<section class="head"><span class="kicker reveal">Clears after two right in a row</span><h1 class="page-h reveal">Error log.</h1>' +
      '<p class="lede reveal">' + (list.length ? list.length + ' question' + (list.length === 1 ? '' : 's') + ' you have got wrong and not yet got right twice.' : 'Empty. Every miss from a mock or practice lands here automatically.') + '</p>' +
      (list.length ? '<div class="reveal" style="margin-top:24px"><a class="btn key" href="#/errors/run">Work through all ' + list.length + arr() + '</a></div>' : '') + '</section>' +
    D.secs.filter(function (x) { return by[x.k]; }).map(function (x) {
      return '<section class="band"><h2 class="sec-h reveal">' + h(x.short) + ' · ' + by[x.k].length + '</h2><div class="list" style="margin-top:18px">' + by[x.k].slice(0, 40).map(function (e) {
        return '<div class="item reveal" style="grid-template-columns:38px minmax(0,1fr) auto"><span class="num">' + e.e.w + '×</span><span><span class="t">' + h(e.q.q.length > 150 ? e.q.q.slice(0, 150) + '…' : e.q.q) + '</span>' +
          '<span class="d">' + h(e.q.t || "") + (e.q.src ? ' · ' + h(e.q.src) : '') + ' · answer ' + "ABCDE"[e.q.a] + ': ' + h(e.q.o[e.q.a]) + '</span></span><span class="end">' + (e.e.ok ? e.e.ok + ' of 2' : '') + '</span></div>';
      }).join("") + '</div></section>';
    }).join("") + foot();
};

/* ── mocks ── */
V["mocks"] = function () {
  var groups = {}, order = [];
  D.papers.forEach(function (p) { var g = p.group || "Papers"; if (!groups[g]) { groups[g] = []; order.push(g); } groups[g].push(p); });
  var hist = mockHistory();
  return '<section class="head"><span class="kicker reveal">' + (D.days || []).length + ' full exam days · ' + D.papers.length + ' objective papers · ' + (D.wsets || []).length + ' typed papers</span><h1 class="page-h reveal">Mocks.</h1>' +
      '<p class="lede reveal">Sit at least two full exam days before the 27th. Phase I has four locked 15-minute sections. Paper III objective has one 60-minute clock. A wrong answer loses a quarter of its marks.</p></section>' +
    ((D.days || []).length ? '<section class="band"><h2 class="sec-h reveal">Full exam day, 240 minutes</h2><div class="list" style="margin-top:18px">' + D.days.map(function (d, k) { var n = d.parts.map(partState).filter(function (s) { return s.st === 2; }).length;
      return '<a class="item reveal' + (n === 4 ? ' done' : '') + '" href="#/day/' + d.id + '"><span class="num">' + (k + 1) + '</span><span><span class="t">' + h(d.label) + '</span><span class="d">Phase I 60 · English 75 · Paper III objective 75 · Paper III typed 50</span></span><span class="end">' + n + ' of 4</span></a>'; }).join("") + '</div></section>' : '') +
    order.map(function (g) {
      return '<section class="band"><h2 class="sec-h reveal">' + h(g) + '</h2><div class="list" style="margin-top:18px">' + groups[g].map(function (p) {
        var a = att(p.id), s = a && a.done ? paperScore(p.id) : null;
        return '<div class="item mrow reveal' + (s ? " done" : "") + '"><a class="mr-main" href="#/mock/' + encodeURIComponent(p.id) + '"><span class="num">' + (p.kind === "P1" ? "I" : p.kind === "P3" ? "III" : "S") + '</span>' +
          '<span><span class="t">' + h(p.label) + '</span><span class="d">' + p.qids.length + ' questions · ' + p.mins + ' min' + (a && !a.done ? ' · in progress' : '') + '</span></span>' +
          '<span class="end">' + (s ? '<b>' + fmtM(s.marks) + '</b>of ' + fmtM(s.max) : '') + '</span></a><a class="mr-key" href="#/mock/' + encodeURIComponent(p.id) + '/paper">With answers' + arr() + '</a></div>';
      }).join("") + '</div></section>';
    }).join("") +
    ((D.wsets || []).length ? '<section class="band"><h2 class="sec-h reveal">Typed papers</h2><div class="list" style="margin-top:18px">' + D.wsets.map(setRow).join("") + '</div></section>' : '') +
    ((D.outside || []).length ? '<section class="band"><h2 class="sec-h reveal">Tests on other sites</h2><p class="muted reveal" style="margin-top:8px">The real 2023 and 2016 papers, and the test series worth one free try.</p><div class="list" style="margin-top:18px">' + D.outside.map(function (x) {
      return '<a class="item reveal" href="' + h(x.url) + '" target="_blank" rel="noopener" style="grid-template-columns:minmax(0,1fr) auto"><span><span class="t">' + h(x.t) + '</span><span class="d">' + h(x.d) + '</span></span><span class="end">' + arr() + '</span></a>'; }).join("") + '</div></section>' : '') + foot();
};

V["mock"] = function (pid) {
  var p = paper(pid); if (!p) return blank();
  if (p.desc) { location.hash = "#/mock/" + encodeURIComponent(pid) + "/paper"; return ""; }
  var a = att(pid), s = a && a.done ? paperScore(pid) : null;
  return '<section class="head"><a class="kicker" href="#/mocks">&#8592; All mocks</a><h1 class="page-h reveal">' + h(p.label) + '</h1>' +
    '<p class="lede reveal">' + p.qids.length + ' questions in ' + p.mins + ' minutes. ' + h(p.note || "") + '</p>' +
    (p.memo ? '<p class="memo-note reveal">Memory-based: candidates recalled these questions after the exam, so wording can differ slightly. Answers follow the published key; every question has a worked reason.</p>' : '') +
    (s ? '<p class="muted reveal" style="margin-top:14px">Last attempt: ' + fmtM(s.marks) + ' of ' + fmtM(s.max) + ', ' + s.right + ' right, ' + s.wrong + ' wrong.</p>' : '') +
    '<div class="reveal" style="display:flex;gap:10px;margin-top:26px;flex-wrap:wrap">' +
      '<a class="btn key" href="#/mock/' + encodeURIComponent(pid) + '/run">' + (a && !a.done ? "Resume mock" : "Start mock, " + p.mins + " min") + arr() + '</a>' +
      (s ? '<a class="btn quiet" href="#/mock/' + encodeURIComponent(pid) + '/review">Review answers' + arr() + '</a>' : '') +
      '<a class="btn quiet" href="#/mock/' + encodeURIComponent(pid) + '/practice">Practice, untimed' + arr() + '</a>' +
      '<a class="btn quiet" href="#/mock/' + encodeURIComponent(pid) + '/paper">Question paper with answers' + arr() + '</a></div>' +
    (a ? '<button class="btn quiet sm reveal" style="margin-top:22px" data-clear-paper="' + h(pid) + '">Clear this paper</button>' : '') + '</section>' + foot();
};
V["mockpaper"] = function (pid) {
  var p = paper(pid); if (!p) return blank();
  if (p.desc) return '<section class="head"><a class="kicker" href="#/mocks">&#8592; All mocks</a><h1 class="page-h reveal">' + h(p.label) + '</h1><p class="lede reveal">Descriptive English, 60 minutes, three questions. Write by hand or type, against the clock; then compare with the model answer points.</p></section>' +
    '<section class="band">' + p.desc.map(function (d, k) { return '<div class="note reveal" style="margin-top:16px"><h3>Question ' + (k + 1) + '</h3><p style="white-space:pre-wrap">' + h(d.q) + '</p>' + (d.tips ? '<h4 style="margin-top:12px">What a good answer covers</h4><ul class="pts">' + d.tips.map(function (x) { return '<li>' + h(x) + '</li>'; }).join("") + '</ul>' : '') + '</div>'; }).join("") + '</section>' + foot();
  var qs = paperQs(p), by = {}, ord = [], n = 0;
  qs.forEach(function (q) { if (!by[q.s]) { by[q.s] = []; ord.push(q.s); } by[q.s].push(q); });
  return '<section class="head"><a class="kicker" href="#/mock/' + encodeURIComponent(pid) + '">&#8592; ' + h(p.label) + '</a><h1 class="page-h reveal">Question paper with answers.</h1>' +
      '<p class="lede reveal">' + qs.length + ' questions, the right option marked and the reason under each.</p>' +
      '<div class="kp-act reveal"><a class="btn key" href="#/mock/' + encodeURIComponent(pid) + '/run">Take it as a mock' + arr() + '</a><a class="btn quiet" href="#/mock/' + encodeURIComponent(pid) + '/practice">Practise, answers hidden' + arr() + '</a></div>' +
      (ord.length > 1 ? '<nav class="kp-nav reveal" aria-label="Sections">' + ord.map(function (k) { return '<a href="#kp-' + k + '" data-kp="' + k + '">' + h(secOf(k).short) + ' <small>' + by[k].length + '</small></a>'; }).join("") + '</nav>' : '') + '</section>' +
    ord.map(function (k) {
      return '<section class="band kp-sec" id="kp-' + k + '"><h2 class="sec-h">' + h(secOf(k).name) + '</h2>' + by[k].map(function (q) {
        n++;
        return '<article class="kp-q"><div class="qbar"><span class="c">Q' + n + (q.t ? ' · ' + h(q.t) : '') + '</span></div>' + (q.dir ? '<div class="brief"><span class="t">Directions</span>' + dirHTML(q.dir) + '</div>' : '') +
          '<div class="qstem">' + stemHTML(q) + '</div><div class="opts kp-o">' + q.o.map(function (o, j) {
            return '<div class="opt' + (j === q.a ? ' ok' : '') + '"><em>' + "ABCDE"[j] + '</em><span>' + optHTML(o) + '</span>' + (j === q.a ? '<b class="mk ok" aria-label="Correct answer">✓</b>' : '') + '</div>'; }).join("") + '</div>' +
          '<div class="why ok"><span class="t">Answer ' + "ABCDE"[q.a] + '</span><p>' + (q.e ? h(q.e).replace(/\n/g, "<br>") : optHTML(q.o[q.a])) + '</p></div></article>';
      }).join("") + '</section>';
    }).join("") + foot();
};
document.addEventListener("click", function (e) {
  var a = e.target.closest && e.target.closest("[data-kp]"); if (!a) return;
  e.preventDefault(); var t = document.getElementById("kp-" + a.dataset.kp); if (t) t.scrollIntoView({ behavior: "smooth", block: "start" });
});
/* Phase I has separately timed sections, as the SIDBI handout says: each section has its own clock and
   locks once submitted or out of time. Time runs on while the page is closed; a mock left
   for over two hours is treated as abandoned. */
function secMins(p, k) { return p.kind === "P1" ? paperQs(p).filter(function (q) { return q.s === k; }).length : p.mins; }
V["mockrun"] = function (pid) {
  var p = paper(pid); if (!p) return blank();
  var all = paperQs(p), S = p.kind === "P1" ? p.secs : ["*"], a = ST.att[pid];
  if (!a || a.done || a.sec == null) { a = ST.att[pid] = { ans: {}, done: false, ts: Date.now(), sec: 0, end: 0 }; save(); }
  if (a.end && Date.now() - a.end > 2 * 36e5) a.end = 0;
  while (a.end && a.end <= Date.now() && a.sec < S.length) { var ended = a.end; a.sec++; a.i = 0; a.end = a.sec < S.length ? ended + secMins(p, S[a.sec]) * 60000 : 0; }
  function finish() { a.done = true; a.ts = Date.now(); all.forEach(function (q) { logAnswer(q, a.ans[q.id]); }); lsSet("sb-state", JSON.stringify(ST)); location.hash = "#/mock/" + encodeURIComponent(pid) + "/result"; }
  if (a.sec >= S.length) { setTimeout(finish, 0); return '<div class="blank"><b>Time is up</b><p>Scoring your paper.</p></div>'; }
  var k = S[a.sec], qs = k === "*" ? all : all.filter(function (q) { return q.s === k; });
  if (!a.end) a.end = Date.now() + secMins(p, k) * 60000;
  a.mk = a.mk || {}; a.vis = a.vis || {}; a.tq = a.tq || {}; save();
  var last = a.sec >= S.length - 1;
  return examHall({
    qs: qs, kind: p.kind, title: p.label, sub: "SIDBI Grade A · " + (k === "*" ? "Paper III objective, " + p.mins + " min" : "Phase I · " + secOf(k).name + ", " + secMins(p, k) + " min"), exit: "#/mock/" + encodeURIComponent(pid),
    secTabs: S.length > 1 ? S.map(function (x, j) { return { short: secOf(x).short, st: j < a.sec ? "gone" : j === a.sec ? "on" : "next" }; }) : null,
    finLabel: last ? "Submit paper" : "Submit " + secOf(k).short,
    lockNote: last ? "This ends the paper and scores it, with a quarter of the marks taken off for each wrong answer." : "Once submitted you cannot come back to " + secOf(k).short + ". The next section starts its own clock.",
    get: function (j) { var v = a.ans[qs[j].id]; return v == null ? null : v; },
    set: function (j, v) { if (v == null) delete a.ans[qs[j].id]; else a.ans[qs[j].id] = v; save(); },
    getMark: function (j) { return !!a.mk[qs[j].id]; }, setMark: function (j, b) { if (b) a.mk[qs[j].id] = 1; else delete a.mk[qs[j].id]; save(); },
    visited: function (j) { return !!a.vis[qs[j].id]; }, markVisited: function (j) { if (!a.vis[qs[j].id]) { a.vis[qs[j].id] = 1; save(); } },
    timeOn: function (j) { return a.tq[qs[j].id] || 0; }, addTime: function (j, ms) { a.tq[qs[j].id] = (a.tq[qs[j].id] || 0) + ms; },
    startAt: function () { return a.i || 0; }, onMove: function (j) { a.i = j; save(); },
    deadline: function () { return a.end; },
    submit: function () { if (last) return finish(); a.sec++; a.end = 0; a.i = 0; lsSet("sb-state", JSON.stringify(ST)); setTimeout(route, 0); }
  });
};
V["mockresult"] = function (pid) {
  var p = paper(pid), s = paperScore(pid); if (!p || !s) return blank();
  var ord = []; paperQs(p).forEach(function (q) { if (ord.indexOf(q.s) < 0) ord.push(q.s); });
  return '<section class="head"><a class="kicker" href="#/mocks">&#8592; All mocks</a><h1 class="page-h reveal">' + fmtM(s.marks) + ' of ' + fmtM(s.max) + '</h1>' +
    '<p class="lede reveal">' + s.right + ' right, ' + s.wrong + ' wrong, ' + (s.total - s.done) + ' left blank. Wrong answers cost ' +
      (s.lost ? fmtM(s.lost) + ' marks.' : 'nothing.') + '</p></section>' +
    '<div class="stats reveal">' + ord.map(function (k) { var b = s.bySec[k];
      return '<div class="stat"><div class="k">' + h(secOf(k).short) + '</div><div class="v">' + fmtM(b.marks) + '<small> / ' + fmtM(b.max) + '</small></div><div class="s">' + b.right + ' right · ' + b.wrong + ' wrong · ' + (b.total - b.done) + ' blank</div></div>'; }).join("") + '</div>' +
    '<div class="reveal" style="display:flex;gap:10px;margin-top:28px;flex-wrap:wrap"><a class="btn key" href="#/mock/' + encodeURIComponent(pid) + '/review">Review every answer' + arr() + '</a><a class="btn quiet" href="#/errors">Error log' + arr() + '</a><a class="btn quiet" href="#/progress">Progress' + arr() + '</a>' + (dayOf("o", pid) ? '<a class="btn quiet" href="#/day/' + dayOf("o", pid).id + '">Back to the exam day' + arr() + '</a>' : '') + '</div>' + foot();
};
V["mockreview"] = function (pid, practice) {
  var p = paper(pid); if (!p) return blank();
  var qs = paperQs(p), host;
  if (practice) host = quiz({ qs: qs, back: "#/mock/" + encodeURIComponent(pid), backLabel: p.label,
    get: function (k) { var v = ST.prac[qs[k].id]; return v == null ? null : v; },
    set: function (k, v) { ST.prac[qs[k].id] = v; logAnswer(qs[k], v); save(); },
    done: function () { location.hash = "#/mock/" + encodeURIComponent(pid); } });
  else { var a = att(pid) || { ans: {} }; host = quiz({ qs: qs, back: "#/mock/" + encodeURIComponent(pid) + "/result", backLabel: "Result",
    get: function (k) { var v = a.ans[qs[k].id]; return v == null ? null : v; }, set: function () {}, locked: true,
    done: function () { location.hash = "#/mock/" + encodeURIComponent(pid) + "/result"; } }); }
  setAside(host.__pads());
  return host;
};

/* ── exam pattern and syllabus: everything from the official notice on one page ── */
function tbl(cols, rows, cls) {
  return '<div class="nb nb-tab' + (cls ? ' ' + cls : '') + '"><div class="nt-scroll"><table><thead><tr>' + cols.map(function (c) { return '<th>' + c + '</th>'; }).join("") + '</tr></thead><tbody>' +
    rows.map(function (r) { return '<tr>' + r.map(function (c, i) { return i ? '<td>' + c + '</td>' : '<th scope="row">' + c + '</th>'; }).join("") + '</tr>'; }).join("") + '</tbody></table></div></div>';
}
V["exam"] = function () {
  function chips(x) { return '<div class="ex-chips">' + x.topics.map(function (t) { return '<a href="' + learnHref(x.k, t.n) + '">' + h(t.n) + '</a>'; }).join("") + '</div>'; }
  return '<section class="head"><span class="kicker reveal">SIDBI Advertisement No. 8, Grade A and B, 2026-27 · General stream</span>' +
      '<h1 class="page-h reveal">Exam pattern and syllabus.</h1>' +
      '<p class="lede reveal">From the official advertisement and the Information Handout: the papers, the clocks, the marking, the rules of the hall and the syllabus with a link to the notes for each topic.</p>' +
      '<div class="ld-nav reveal">' + [["ex-dates", "Dates"], ["ex-paper", "Papers"], ["ex-sel", "Selection"], ["ex-hall", "What to carry"], ["ex-rules", "Marking"], ["ex-syl", "Syllabus"], ["ex-post", "Post"]].map(function (x) { return '<a href="#' + x[0] + '" data-jump="' + x[0] + '">' + x[1] + '</a>'; }).join("") + '<button class="btn quiet sm" data-print>Print</button></div></section>' +
    '<section class="band" id="ex-dates"><h2 class="sec-h reveal">Dates</h2>' + tbl(["Stage", "Date"], [["Online application", "21 November to 11 December 2026 (closed)"], ["Pre-recruitment training, online", "15 to 24 December 2026, for SC, ST, OBC and PwBD candidates who asked for it; the link comes by e-mail"], ["Call letter", "On sidbi.in since 19 December 2026"],
      ["<b>Phase I and Phase II</b>", "<b>Sunday 27 December 2026</b>, both in one sitting"], ["Phase III: interview", "February 2027, with a psychometric test"]]) + '</section>' +
    '<section class="band" id="ex-paper"><h2 class="sec-h reveal">The papers, in order</h2>' +
      tbl(["Paper", "Section", "Questions", "Marks", "Time"], [["Phase I, Paper I", "Reasoning Aptitude", "15", "15", "15 min"], ["", "English Language", "15", "15", "15 min"], ["", "Quantitative Aptitude", "15", "15", "15 min"], ["", "General Awareness: banking and financial sector, economic and social issues, computer knowledge", "15", "15", "15 min"],
        ["Phase II, Paper II", "English, typed: essay, precis, comprehension, business or office correspondence", "3", "<b>75</b>", "60 min"], ["Phase II, Paper III", "MSME and finance, objective: some questions 2 marks, some 1", "50", "<b>75</b>", "60 min"], ["", "MSME and finance, typed: attempt 4 of 10, two of 15 marks and two of 10", "4 of 10", "<b>50</b>", "60 min"]]) +
      '<p class="muted reveal" style="margin-top:10px">240 minutes of testing, about 6 hours at the venue. Phase I sections are separately timed: you cannot carry time over or go back. In Paper III objective you can move freely within the hour. Everything is bilingual except English; Paper III answers may be typed in English or Hindi.</p></section>' +
    '<section class="band" id="ex-sel"><h2 class="sec-h reveal">How you are selected</h2><div class="stats reveal" style="margin-top:18px"><div class="stat"><div class="k">Phase I</div><div class="v">60</div><div class="s">A gate. Phase II is marked only if you clear it, for at most 25 candidates a vacancy.</div></div><div class="stat"><div class="k">Phase II</div><div class="v">200</div><div class="s">Counts in full. Cut-offs apply in each test and in the total.</div></div>' +
      '<div class="stat"><div class="k">Interview</div><div class="v">100</div><div class="s">English or Hindi. Includes marks for proven extracurricular achievement.</div></div><div class="stat"><div class="k">General posts</div><div class="v">53</div><div class="s">UR 26, OBC 10, SC 7, ST 5, EWS 5</div></div></div></section>' +
    '<section class="band" id="ex-hall"><h2 class="sec-h reveal">What to carry, and the hall</h2><div class="two" style="margin-top:16px"><div class="note reveal"><h3>Carry</h3><ul class="pts"><li>The call letter with your recent photograph pasted on it, the same one you uploaded if possible.</li><li>An original photo identity card that is valid now, and a photocopy of it stapled to the call letter. Both go to the invigilator at the end. The name must match the call letter exactly.</li><li>A ball-point pen, and your own blue or black stamp pad if you like. One sheet for rough work is given and must be returned.</li></ul></div>' +
      '<div class="note reveal"><h3>In the hall</h3><ul class="pts"><li>Be there by the reporting time on the call letter. Latecomers are not allowed in.</li><li>No calculator, watch with a calculator, phone, notes or books.</li><li>Your photo and iris are captured, so look like your uploaded photo. Keep fingers clean: no mehndi or ink.</li><li>Before Paper II starts, test the keyboard: Enter, Backspace, Shift, full stop, comma and brackets.</li><li>An objective answer counts only after Save and Next, or Mark for Review and Next.</li></ul></div></div></section>' +
    '<section class="band" id="ex-rules"><h2 class="sec-h reveal">Marking</h2><div class="note reveal" style="margin-top:16px"><ul class="pts">' + ["Five options, one right. A wrong answer loses a quarter of that question's marks: 0.25 in Phase I, 0.25 or 0.5 in Paper III. A blank costs nothing.", "A blind guess between five options is worth nothing on average. Rule out one option and it starts to pay; rule out two and always answer.", "In Paper III, do the 1-mark facts first, then the passages. A passage with four 2-mark questions is worth 8 marks for about 6 minutes.", "Tie-break: higher Phase II marks first, then the older candidate, then higher qualification."].map(function (x) { return '<li>' + x + '</li>'; }).join("") + '</ul></div></section>' +
    '<section class="band" id="ex-syl"><h2 class="sec-h reveal">Syllabus</h2><p class="muted reveal" style="margin-top:10px">Official wording for Paper III, then our topics, built from the best SIDBI sources and past questions.</p><div class="note reveal"><p class="ex-off">MSMEs: Policy, Regulatory and Legal Framework; Finance and Management (with focus on MSME); MSME financing (Due Diligence/KYC, Financial ratios, Assessment of Term Loan / Working Capital, Documentary credit etc.), NPA and recovery including IRAC norms, NBFC Financing, Credit risk assessment etc. Questions related to Investment Banking, Merchant Banking, Equity, Alternative Investment Funds (AIFs), Asset Reconstruction Companies (ARCs), Promotion and development of MSMEs in India.</p></div>' +
      D.secs.map(function (x) { return '<div class="note ex-syl reveal t-' + x.tone + '"><div class="ex-sh"><h3>' + h(x.name) + '</h3><span class="tag' + (x.grp === "p3" ? ' key' : '') + '">' + h(x.tagline || "") + '</span></div>' + (x.official ? '<p class="ex-off">' + h(x.official) + '</p>' : '') + chips(x) + '<a class="ex-go" href="' + (x.k === "W" ? '#/write' : '#/practice/' + x.k) + '">' + (x.k === "W" ? 'Type an answer' : 'Practise ' + secQs(x.k).length + ' questions') + arr() + '</a></div>'; }).join("") + '</section>' +
    '<section class="band" id="ex-post"><h2 class="sec-h reveal">The post</h2>' + tbl(["", "Assistant Manager, Grade A, General stream"], [["Pay", "Scale from Rs 62,500; about Rs 1,20,000 a month gross at the start"], ["Work", "MSME loans from appraisal to recovery, venture and equity finance, treasury, risk, SMA and NPA follow-up, audit, schemes and development programmes"], ["Official page", "sidbi.in, Careers"]]) + '</section>' + foot();
};

/* ── videos: strategy, insurance, current affairs, and every topic's classes ── */
V["videos"] = function () {
  var VD = D.videos || {}, n = Object.keys(VD).reduce(function (a, k) { return a + VD[k].length; }, 0);
  function band(id, title, sub, list) { return list && list.length ? '<section class="band" id="' + id + '"><h2 class="sec-h reveal">' + h(title) + '</h2>' + (sub ? '<p class="muted reveal" style="margin-top:8px">' + h(sub) + '</p>' : '') + '<div class="vgrid">' + list.map(vidCard).join("") + '</div></section>' : ''; }
  return '<section class="head"><span class="kicker reveal">' + n + ' classes, each checked to be live</span><h1 class="page-h reveal">Videos.</h1>' +
      '<p class="lede reveal">The best free classes we found for every topic, best first. Tap one to play it here. Each topic page also has its own classes under Watch.</p>' +
      '<div class="ld-nav reveal">' + [["v-strat", "Strategy"], ["v-ins", "Descriptive English"], ["v-ca", "Current affairs"]].concat(D.secs.map(function (x) { return ["v-" + x.k, x.short]; })).map(function (x) { return '<a href="#' + x[0] + '" data-jump="' + x[0] + '">' + h(x[1]) + '</a>'; }).join("") + '</div></section>' +
    band("v-strat", "Strategy and paper analysis", "What changed in 2026 and how selected candidates prepared.", VD._strategy) +
    band("v-ins", "Descriptive English", "Essay, precis and letters for the typed paper.", VD._insurance) +
    band("v-ca", "Current affairs", "Banking and economy compilations.", VD._ca) +
    D.secs.map(function (x) {
      var rows = x.topics.map(function (t) { var L = VD[tkey(x.k, t.n)] || []; return L.length ? '<h3 class="reveal" style="margin:22px 0 0"><a href="' + learnHref(x.k, t.n) + '" style="color:inherit;text-decoration:none">' + h(t.n) + ' ' + arr() + '</a></h3><div class="vgrid">' + L.slice(0, 2).map(vidCard).join("") + '</div>' : ''; }).join("");
      return rows ? '<section class="band" id="v-' + x.k + '"><h2 class="sec-h reveal">' + h(x.name) + '</h2><p class="muted reveal" style="margin-top:8px">The top two classes per topic; the topic page has the rest.</p>' + rows + '</section>' : '';
    }).join("") + foot();
};

/* ── last-day sheet ── */
V["lastday"] = function () {
  var L = D.lastday; if (!L) return blank("The last-day sheet is being written.");
  return '<section class="head"><span class="kicker reveal">' + h(L.kicker || "Final revision") + '</span><h1 class="page-h reveal">The last-day sheet.</h1><p class="lede reveal">' + h(L.lede || "") + '</p>' +
      '<div class="ld-nav reveal">' + L.parts.map(function (x, i) { return '<a href="#ld-' + i + '" data-jump="ld-' + i + '">' + h(x.t) + '</a>'; }).join("") + '<button class="btn quiet sm" data-print>Print</button></div></section>' +
    L.parts.map(function (x, i) {
      return '<section class="band" id="ld-' + i + '"><h2 class="sec-h reveal">' + h(x.t) + '</h2>' + (x.blocks || []).map(nb).join("") + '</section>';
    }).join("") + foot();
};

/* ── progress ── */
V["progress"] = function () {
  var hist = mockHistory();
  return '<section class="head"><h1 class="page-h reveal">Progress.</h1><p class="lede reveal">Mock scores in the order you sat them, and accuracy by subject.</p></section>' +
    '<section class="band"><h2 class="sec-h reveal">Mocks</h2><div class="list" style="margin-top:18px">' + (hist.length ? hist.map(function (x, i) {
      return '<a class="item reveal" href="#/mock/' + encodeURIComponent(x.p.id) + '/result"><span class="num">' + (i + 1) + '</span><span><span class="t">' + h(x.p.label) + '</span><span class="d">' + new Date(x.a.ts).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) + ' · ' + x.s.right + ' right, ' + x.s.wrong + ' wrong</span></span><span class="end"><b>' + fmtM(x.s.marks) + '</b>of ' + fmtM(x.s.max) + '</span></a>';
    }).join("") : '<p class="muted">No mock taken yet.</p>') + '</div></section>' +
    '<section class="band"><h2 class="sec-h reveal">By subject</h2><div class="list" style="margin-top:18px">' + D.secs.map(function (x) {
      var s = statOf(secQs(x.k));
      return '<a class="item reveal" href="#/practice/' + x.k + '"><span class="num">' + (s.acc == null ? '·' : s.acc) + '</span><span><span class="t">' + h(x.name) + '</span><span class="d">' + s.done + ' of ' + s.n + ' answered</span></span><span class="end">' + (s.acc != null ? s.acc + '%' : '') + '</span></a>';
    }).join("") + '</div></section>' +
    '<section class="band"><h2 class="sec-h reveal">This browser</h2><p class="muted reveal" style="margin-top:12px">Your progress is saved on this device only.</p><button class="btn quiet sm reveal" id="wipe" style="margin-top:14px">Erase my progress</button></section>' + foot();
};

/* ── easy meanings ── */
V["easy"] = function () {
  var T = ((D.easy || {}).terms || []).slice().sort(function (a, b) { return a.w.toLowerCase() < b.w.toLowerCase() ? -1 : 1; });
  return '<section class="head"><h1 class="page-h reveal">Easy meanings.</h1><p class="lede reveal">' + T.length + ' hard words from Paper III in plain words. In the notes, tap any word with a dotted line to see the same meaning.</p>' +
    '<input id="glq" class="glq" type="search" placeholder="Find a word" aria-label="Find a word" autocomplete="off"></section>' +
    '<div class="gll">' + T.map(function (t) { return '<div class="gli" data-w="' + h((t.a.join(" ") + " " + t.m).toLowerCase()) + '"><b>' + h(t.a.join(" / ")) + '</b><p>' + h(t.m) + '</p>' + (t.e ? '<p class="glp-e"><i>Example</i> ' + h(t.e) + '</p>' : '') + '</div>'; }).join("") + '</div><p class="muted" id="glnone" hidden>No word like that here.</p>' + foot();
};

/* ── more ── */
V["more"] = function () {
  var L = [["#/exam", "Exam pattern and syllabus", "Every paper, the marking, selection and the full syllabus"], ["#/practice", "Practice", "Objective questions by topic, with reasons"], ["#/target", "Cut-off and target marks", "SC cut-offs of two years, what to expect and what to score"], ["#/plan", "The plan", "Hour by hour to 27 December"], ["#/short", "Short notes", "Every Paper III topic on one sheet"], ["#/write", "Typed answers", "Essays, letters and Paper III answers with models"], ["#/easy", "Easy meanings", "Hard finance words in plain words"], ["#/asked", "What SIDBI asked", "2022 to 2025, as recalled"], ["#/videos", "Videos", "The best free classes by topic"], ["#/lastday", "Last-day sheet", "Every topic on one page"], ["#/errors", "Error log", (errList().length || "No") + " questions to clear"],
    ["#/progress", "Progress", "Mock scores and accuracy by subject"], ["#/sources", "Sources", "Where the notes and facts come from"]];
  return '<section class="head"><h1 class="page-h reveal">More.</h1></section><div class="list reveal">' + L.map(function (x) {
    return '<a class="item" href="' + x[0] + '" style="grid-template-columns:minmax(0,1fr) auto;align-items:center"><span><span class="t">' + h(x[1]) + '</span><span class="d">' + h(x[2]) + '</span></span><span class="end">' + arr() + '</span></a>';
  }).join("") + '</div>' + foot();
};
V["sources"] = function () {
  var S = D.sources || [];
  return '<section class="head"><h1 class="page-h reveal">Sources.</h1><p class="lede reveal">The notes are written for this site in plain English from the official syllabus and the sources below. Figures carry their "as on" date; check sidbi.in, msme.gov.in and rbi.org.in for anything that changes after it.</p></section>' +
    '<div class="list reveal">' + S.map(function (x) { return '<a class="item" href="' + h(x.url) + '" target="_blank" rel="noopener" style="grid-template-columns:minmax(0,1fr) auto"><span><span class="t">' + h(x.t) + '</span><span class="d">' + h(x.d || x.url) + '</span></span><span class="end">' + arr() + '</span></a>'; }).join("") + '</div>' + foot();
};

/* ── gate: no key in this browser ── */
function gate(msg) {
  return '<div class="blank" style="max-width:520px;margin:12vh auto 0;text-align:left"><b>' + BRAND + '</b><p>' + (msg === "badkey" ? 'This link\'s key does not open the current data. Open the latest private link again.' :
    msg === "nokey" ? 'This study copy opens from its private link. Open the link you were sent once on this device and it will be remembered.' : h(msg)) + '</p></div>';
}

/* ── router ── */
var main = document.getElementById("main"), asideEl = document.getElementById("aside"), shell = document.getElementById("shell");
var asideHTML = "";
function setAside(x) { asideHTML = x || ""; }
function readScale() { return Math.max(0.9, Math.min(1.5, parseFloat(lsGet("sb-rs", 1)) || 1)); }
function setReadScale(v) { v = Math.round(Math.max(0.9, Math.min(1.5, v)) * 10) / 10; document.documentElement.style.setProperty("--rs", v); lsSet("sb-rs", v); }
document.documentElement.style.setProperty("--rs", readScale());
window.addEventListener("scroll", function () { var p = el("#tprog"); if (!p) return; var d = document.documentElement, max = d.scrollHeight - innerHeight; p.style.transform = "scaleX(" + (max > 0 ? Math.min(1, scrollY / max) : 0) + ")"; }, { passive: true });

function route() {
  if (!D) return;
  setAside(""); document.body.classList.remove("examining");
  var p = (location.hash || "#/").replace(/^#\/?/, "").split(/[?#]/)[0].split("/").filter(Boolean);
  var key = "", args = [];
  if (!p.length) key = "";
  else if (p[0] === "mock" && p[1]) {
    var id = decodeURIComponent(p[1]);
    key = { run: "mockrun", result: "mockresult", review: "mockreview", practice: "mockreview", paper: "mockpaper" }[p[2]] || "mock";
    args = [id, p[2] === "practice"];
  }
  else if (p[0] === "practice") { key = "practice"; args = [p[1], p[2]]; }
  else if (p[0] === "learn") { key = "learn"; args = [p[1], p[2]]; }
  else if (p[0] === "errors") { key = "errors"; args = [p[1] === "run"]; }
  else if (/^(short|write|wset|day)$/.test(p[0])) { key = p[0]; args = [p[1]]; }
  else if (V[p[0]]) key = p[0];
  else key = "404";
  var TITLES = { "": "Home", plan: "The plan", easy: "Easy meanings", learn: "Learn", practice: "Practice", errors: "Error log", mocks: "Mocks", mock: "Mock", mockrun: "Mock in progress", mockresult: "Mock result", mockreview: "Mock review", mockpaper: "Question paper with answers", exam: "Exam pattern and syllabus", short: "Short notes", write: "Typed answers", wset: "Typed paper", day: "Full exam day", asked: "What SIDBI asked", target: "Cut-off and target", lastday: "Last-day sheet", videos: "Videos", progress: "Progress", more: "More", sources: "Sources" };
  document.title = (TITLES[key] ? TITLES[key] + " · " : "") + BRAND;
  var out;
  try { out = V[key] ? V[key].apply(null, args) : blank(); } catch (err) { console.error(err); out = blank("Something went wrong drawing this page."); }
  var top = el(".top"), boot = document.getElementById("boot");
  if (boot) boot.remove();
  main.innerHTML = ""; if (top) main.appendChild(top);
  if (typeof out === "string") { var d = document.createElement("div"); d.innerHTML = out; while (d.firstChild) main.appendChild(d.firstChild); } else main.appendChild(out);
  asideEl.innerHTML = asideHTML; shell.classList.toggle("has-aside", !!asideHTML);
  if (typeof out !== "string" && out.__drawPads) out.__drawPads();
  var r = p[0] === "mock" || p[0] === "day" ? "mocks" : p[0] === "wset" ? "write" : (p[0] || "");
  els("[data-r]").forEach(function (a) { a.classList.toggle("on", a.dataset.r === r); });
  if (key !== "learn") learnSec = "";
  var studying = key === "learn" && args[1];
  document.body.classList.toggle("studying", !!studying);
  el("#railDays").textContent = daysTo(EXAM);
  var ne = el("#nErr"); if (ne) ne.textContent = errList().length || "";
  countUp(main); wire();
  if (!/run|practice\/|errors\/run|review|wset/.test(location.hash)) window.scrollTo(0, 0);
}
function wire() {
  wireNotes();
  if (el(".nv")) { glMark(el(".nv-recap")); els(".nch").forEach(glMark); els("#traps,#formulas").forEach(glMark); }
  var gq = el("#glq"); if (gq) gq.addEventListener("input", function () { var v = gq.value.trim().toLowerCase(), any = false; els(".gli").forEach(function (x) { var on = x.dataset.w.indexOf(v) >= 0; x.hidden = !on; any = any || on; }); el("#glnone").hidden = any; });
  els("[data-plan]").forEach(function (b) { b.addEventListener("change", function () {
    ST.plan[b.dataset.plan] = b.checked; save();
    var ids = []; (D.plan || []).forEach(function (s) { s.tasks.forEach(function (t, k) { ids.push(s.date + "t" + k); }); });
    var done = ids.filter(function (k) { return ST.plan[k]; }).length, k = el(".head .kicker"), t = el(".head .track i");
    if (k) k.textContent = done + " of " + ids.length + " done"; if (t) t.style.setProperty("--p", pc(done, ids.length) / 100);
  }); });
  els("[data-clear-paper]").forEach(function (b) { b.addEventListener("click", function () { if (!confirm("Clear your answers for this paper?")) return; delete ST.att[b.dataset.clearPaper]; save(); route(); }); });
  els("[data-learn]").forEach(function (b) { b.addEventListener("change", function () { if (b.checked) ST.learn[b.dataset.learn] = Date.now(); else delete ST.learn[b.dataset.learn]; save(); }); });
  els("[data-jump]").forEach(function (a) { if (a.tagName !== "A") return; a.addEventListener("click", function (e) { e.preventDefault(); var t = document.getElementById(a.dataset.jump); if (t) t.scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth", block: "start" }); }); });
  var tq = el("#tq");
  if (tq) {
    tq.addEventListener("input", applyFinder);
    els("[data-fsec]").forEach(function (b) { b.addEventListener("click", function () {
      learnSec = (b.classList.contains("stile") && learnSec === b.dataset.fsec) ? "" : b.dataset.fsec;
      els("[data-fsec]").forEach(function (c) { c.classList.toggle("on", c.dataset.fsec === learnSec && !(c.classList.contains("stile") && !learnSec)); });
      applyFinder();
      if (b.classList.contains("stile")) { var f = el("#finder"); if (f) f.scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth", block: "start" }); }
    }); });
    applyFinder();
  }
  els("[data-rs]").forEach(function (b) { b.addEventListener("click", function () {
    if (b.dataset.rs === "cycle") { var r = readScale(); setReadScale(r >= 1.3 ? 0.9 : r < 1 ? 1 : r < 1.15 ? 1.15 : 1.3); } else setReadScale(readScale() + (+b.dataset.rs) * 0.1);
  }); });
  var w = el("#wipe"); if (w) w.addEventListener("click", function () { if (!confirm("Erase every answer, mock and ticked task in this browser? This cannot be undone.")) return; ST = fresh(); lsSet("sb-state", JSON.stringify(ST)); route(); });
}

/* ── rail and theme ── */
(function () {
  var b = document.getElementById("railToggle");
  function set(mini) { document.body.classList.toggle("rail-mini", mini); if (b) { b.setAttribute("aria-expanded", String(!mini)); b.setAttribute("aria-label", mini ? "Expand sidebar" : "Collapse sidebar"); } lsSet("sb-rail", mini ? "mini" : ""); }
  set(lsGet("sb-rail", "") === "mini");
  if (b) b.addEventListener("click", function () { set(!document.body.classList.contains("rail-mini")); });
  var t = lsGet("sb-theme", ""); if (t) document.documentElement.setAttribute("data-theme", t);
  function toggle() {
    var cur = document.documentElement.getAttribute("data-theme"), dark = cur ? cur === "dark" : matchMedia("(prefers-color-scheme:dark)").matches, next = dark ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next); lsSet("sb-theme", next);
  }
  ["theme", "theme2"].forEach(function (id) { var x = document.getElementById(id); if (x) x.addEventListener("click", toggle); });
})();

window.addEventListener("hashchange", function () { if (/key=/.test(location.hash)) { start(); return; } route(); });
function start() {
  loadData().then(route).catch(function (e) {
    var boot = document.getElementById("boot"); if (boot) boot.remove();
    if (e.message === "badkey") { try { localStorage.removeItem("sb-key"); } catch (x) {} }
    main.innerHTML = gate(e.message);
  });
}
start();
})();
