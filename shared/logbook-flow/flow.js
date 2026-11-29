/* MENTORO Flow: shared mobile layer. Source of truth: shared/logbook-flow/flow.js. Generated copies: do not edit by hand.
   Adds a bottom navigation, quick-log and menu sheets, and chips on top of the existing logbook UI. It only clicks existing controls. */
(function () {
  "use strict";
  var mq = window.matchMedia("(max-width:760px)");
  var ICON = {
    home: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    list: '<path d="M4 6h16M4 12h16M4 18h10"/>',
    road: '<path d="M9 11l3 3 8-8M4 12v7h14"/>',
    more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>'
  };
  function svg(name, w) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (w || 2) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON[name] + "</svg>"; }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  var nav, scrim, sheet;
  function viewButtons() { return $$("[data-view]").filter(function (b) { return !b.closest(".mf-nav") && !b.closest(".mf-sheet"); }); }
  function viewBtn(v) { return viewButtons().filter(function (b) { return b.getAttribute("data-view") === v; })[0]; }
  function label(b) { var l = $(".nav-label", b); var t = (l ? l.textContent : b.textContent) || ""; return t.replace(/\s+/g, " ").trim() || b.getAttribute("title") || b.getAttribute("data-view"); }
  function goView(v) { var b = viewBtn(v); if (b) b.click(); closeSheet(); window.scrollTo(0, 0); }
  function currentView() { var b = viewButtons().filter(function (x) { return x.classList.contains("active") || x.getAttribute("aria-current") === "page"; })[0]; return b ? b.getAttribute("data-view") : "dashboard"; }
  function primaryLog() {
    var c = $("#quickAddHero") || $$(".hero button, .hero-panel button").filter(function (b) { return /exposure|log/i.test(b.textContent); })[0] || $("#quickAddButton") || $$(".quick-add > button")[0];
    return c;
  }
  function closeSheet() { if (sheet) sheet.classList.remove("on"); if (scrim) scrim.classList.remove("on"); }
  function openSheet(title, items) {
    sheet.innerHTML = '<div class="mf-grab"></div><h2></h2>';
    sheet.querySelector("h2").textContent = title;
    items.forEach(function (it) {
      var b = document.createElement("button"); b.type = "button"; b.className = "mf-item";
      var s = document.createElement("span"); s.textContent = it.text; b.appendChild(s);
      if (it.hint) { var h = document.createElement("small"); h.textContent = it.hint; b.appendChild(h); }
      b.addEventListener("click", function () { closeSheet(); it.run(); });
      sheet.appendChild(b);
    });
    sheet.classList.add("on"); scrim.classList.add("on");
  }
  function clickIf(sel) { var b = $(sel); if (b) b.click(); }
  function entriesItems() {
    var skip = { dashboard: 1, roadmap: 1, progress: 1 };
    return viewButtons().filter(function (b) { return !skip[b.getAttribute("data-view")]; }).map(function (b) { var v = b.getAttribute("data-view"); return { text: label(b), run: function () { goView(v); } }; });
  }
  function moreItems() {
    var items = [];
    if (viewBtn("progress")) items.push({ text: label(viewBtn("progress")), run: function () { goView("progress"); } });
    var map = [["#exportButton", "Export backup"], ["#importBackupButton", "Import backup"], ["#printButton", "Print / Save PDF"]];
    map.forEach(function (m) { if ($(m[0])) items.push({ text: m[1], run: function () { clickIf(m[0]); } }); });
    $$("button").forEach(function (b) {
      var oc = b.getAttribute("onclick") || "";
      if (/exportLogbook/.test(oc)) items.push({ text: "Export backup", run: function () { b.click(); } });
      if (/window\.print/.test(oc)) items.push({ text: "Print / Save PDF", run: function () { b.click(); } });
    });
    var th = $("#themeButton") || $("#themeToggle");
    if (th) items.push({ text: "Light / dark mode", run: function () { th.click(); } });
    var st = $("#syncStatus"); var lic = $("#mentoroLicenseStatus,[data-license-status]");
    if (lic) items.push({ text: "License", hint: lic.textContent.trim().slice(0, 60), run: function () {} });
    return items;
  }
  function logItems() {
    var q = $$(".quick-menu button");
    if (q.length) return q.map(function (b) { return { text: b.textContent.trim(), run: function () { b.click(); } }; });
    return null;
  }
  function build() {
    if (nav) return;
    scrim = document.createElement("div"); scrim.className = "mf-scrim"; scrim.addEventListener("click", closeSheet);
    sheet = document.createElement("div"); sheet.className = "mf-sheet"; sheet.setAttribute("role", "dialog"); sheet.setAttribute("aria-modal", "true");
    nav = document.createElement("nav"); nav.className = "mf-nav"; nav.setAttribute("aria-label", "Logbook");
    function item(id, ico, text, fn) { var b = document.createElement("button"); b.type = "button"; b.dataset.mf = id; b.innerHTML = svg(ico) + "<span>" + text + "</span>"; b.addEventListener("click", fn); return b; }
    nav.appendChild(item("home", "home", "Home", function () { goView("dashboard"); }));
    nav.appendChild(item("entries", "list", "Entries", function () { openSheet("Entries", entriesItems()); }));
    var log = document.createElement("button"); log.type = "button"; log.className = "mf-log"; log.dataset.mf = "log"; log.setAttribute("aria-label", "Log today's exposure");
    log.innerHTML = '<span class="mf-fab">' + svg("plus", 2.6) + '</span><span class="mf-lbl">Log</span>';
    log.addEventListener("click", function () { var p = primaryLog(); if (p) p.click(); });
    nav.appendChild(log);
    nav.appendChild(item("roadmap", "road", "Roadmap", function () { goView("roadmap"); }));
    nav.appendChild(item("more", "more", "More", function () { openSheet("More", moreItems()); }));
    document.body.appendChild(scrim); document.body.appendChild(sheet); document.body.appendChild(nav);
    syncNav();
  }
  function syncNav() {
    if (!nav) return;
    var v = currentView();
    var inEntries = ["dashboard", "roadmap"].indexOf(v) < 0 && v !== "progress";
    var cur = v === "dashboard" ? "home" : v === "roadmap" ? "roadmap" : inEntries ? "entries" : "more";
    $$("button", nav).forEach(function (b) { if (b.dataset.mf === cur) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
  }
  /* chips */
  function iso(d) { var z = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return z.toISOString().slice(0, 10); }
  function fire(el) { el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); }
  function chipSelect(sel) {
    if (sel.dataset.mfChips || sel.multiple || sel.options.length < 2 || sel.options.length > 6) return;
    sel.dataset.mfChips = "1";
    var wrap = document.createElement("div"); wrap.className = "mf-chips"; wrap.setAttribute("role", "group");
    function paint() { $$(".mf-chip", wrap).forEach(function (c) { c.setAttribute("aria-pressed", c.dataset.v === sel.value ? "true" : "false"); }); }
    Array.prototype.forEach.call(sel.options, function (o) {
      var c = document.createElement("button"); c.type = "button"; c.className = "mf-chip"; c.dataset.v = o.value; c.textContent = o.textContent.trim() || o.value;
      c.addEventListener("click", function () { sel.value = o.value; fire(sel); paint(); }); wrap.appendChild(c);
    });
    sel.classList.add("mf-hidden-select"); sel.setAttribute("tabindex", "-1"); sel.parentNode.insertBefore(wrap, sel.nextSibling); paint();
    sel.addEventListener("change", paint);
  }
  function chipDate(inp) {
    if (inp.dataset.mfChips) return; inp.dataset.mfChips = "1";
    var wrap = document.createElement("div"); wrap.className = "mf-chips";
    [["Today", 0], ["Yesterday", 1]].forEach(function (p) {
      var c = document.createElement("button"); c.type = "button"; c.className = "mf-chip"; c.textContent = p[0];
      c.addEventListener("click", function () { var d = new Date(); d.setDate(d.getDate() - p[1]); inp.value = iso(d); fire(inp); paint(); }); wrap.appendChild(c);
    });
    function paint() { var t = iso(new Date()), y = new Date(); y.setDate(y.getDate() - 1); var yy = iso(y); $$(".mf-chip", wrap).forEach(function (c, i) { c.setAttribute("aria-pressed", inp.value === (i ? yy : t) ? "true" : "false"); }); }
    inp.parentNode.insertBefore(wrap, inp.nextSibling); inp.addEventListener("change", paint); inp.addEventListener("input", paint); paint();
  }
  function enhance() {
    if (!mq.matches) return;
    $$("dialog select, .modal select").forEach(chipSelect);
    $$("dialog input[type=date], .modal input[type=date]").forEach(chipDate);
  }
  function apply() {
    var on = mq.matches;
    document.documentElement.classList.toggle("mf", on);
    if (on) { build(); enhance(); syncNav(); window.scrollTo(0, 0); }
  }
  var t;
  var mo = new MutationObserver(function () { clearTimeout(t); t = setTimeout(function () { if (mq.matches) { enhance(); syncNav(); } }, 60); });
  function start() {
    apply(); mo.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
    if (mq.addEventListener) mq.addEventListener("change", apply);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeSheet(); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
