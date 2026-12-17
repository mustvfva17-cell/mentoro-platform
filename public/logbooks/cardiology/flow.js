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
  // Deep link: ?view=<section> opens the logbook on that section. It clicks the nav button
  // the app already has, so it needs no knowledge of the app internals and no per-logbook
  // change. No parameter (or an unknown one) leaves the logbook exactly as it boots today.
  function requestedView() {
    var raw = "";
    try { raw = (new URLSearchParams(window.location.search).get("view") || "").trim(); } catch (e) { raw = ""; }
    return raw && viewBtn(raw) ? raw : "";
  }
  function openRequestedView() {
    var view = requestedView();
    if (!view || !viewBtn(view)) return;
    if (currentView() === view) return;
    goView(view);
  }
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
    var seen = {};
    return viewButtons().filter(function (b) { var v = b.getAttribute("data-view"); if (skip[v] || seen[v]) return false; seen[v] = 1; return true; }).map(function (b) { var v = b.getAttribute("data-view"); return { text: label(b), run: function () { goView(v); } }; });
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
    if (window.MentoroSafety) items.push({ text: "Clear data on this device", hint: "Removes this logbook's entries from this phone", run: function () { window.MentoroSafety.openClear(); } });
    if (window.MentoroPhotos) items.push({ text: "Photos", hint: "On this device", run: function () { window.MentoroPhotos.openGallery(); } });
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
    // The app binds its own navigation and boots on its overview at a point this layer
    // cannot see, so the deep link is retried a few times until the requested section is
    // the active one. With no ?view= every attempt is a no-op and nothing changes.
    [0, 120, 350, 800, 1500].forEach(function (delay) { window.setTimeout(openRequestedView, delay); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
/* MENTORO Photos: device-only photo attachments for logbook entries. Source of truth: shared/logbook-flow/flow.js.
   Photos are compressed, re-encoded (EXIF and location data removed) and stored in this browser's IndexedDB only.
   Entries keep just the photo ids (field photoIds). A form opts in by containing <input type="hidden" name="photoIds">. */
(function () {
  "use strict";
  var MAX_PER_ENTRY = 6, MAX_SIDE = 1600, TARGET_BYTES = 400 * 1024;
  var inst = (new URLSearchParams(location.search).get("instance") || "").replace(/[^0-9a-f-]/gi, "");
  var DB_NAME = "mentoro_photos:" + location.pathname.replace(/[^\w]+/g, "_") + ":" + (inst || "device");
  var dbp = null, urls = [];
  function $(s, r) { return (r || document).querySelector(s); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function btn(text, cls, fn) { var b = el("button", cls, text); b.type = "button"; if (fn) b.addEventListener("click", fn); return b; }
  function openDb() {
    if (dbp) return dbp;
    dbp = new Promise(function (resolve, reject) {
      if (!window.indexedDB) return reject(new Error("This browser cannot store photos."));
      var r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore("photos", { keyPath: "id" }); };
      r.onsuccess = function () { resolve(r.result); };
      r.onerror = function () { reject(new Error("Photo storage is not available in this browser mode.")); };
    });
    return dbp;
  }
  function tx(mode, fn) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var t = db.transaction("photos", mode), s = t.objectStore("photos"), out = fn(s);
        t.oncomplete = function () { resolve(out && out.result !== undefined ? out.result : undefined); };
        t.onerror = t.onabort = function () { reject(t.error || new Error("Photo storage failed.")); };
      });
    });
  }
  function dbGet(id) { return tx("readonly", function (s) { return s.get(id); }); }
  function dbPut(rec) { return tx("readwrite", function (s) { return s.put(rec); }); }
  function dbDel(id) { return tx("readwrite", function (s) { return s.delete(id); }); }
  function dbAll() { return tx("readonly", function (s) { return s.getAll(); }).then(function (r) { return r || []; }); }
  function newId() { return "ph-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10); }
  function url(blob) { var u = URL.createObjectURL(blob); urls.push(u); return u; }
  function fmt(n) { return n > 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB"; }
  function purgeStale() {
    return dbAll().then(function (all) {
      var cutoff = Date.now() - 3600 * 1000;
      return Promise.all(all.filter(function (p) { return !p.committed && p.createdAt < cutoff; }).map(function (p) { return dbDel(p.id); }));
    }).catch(function () {});
  }

  /* warning + editor */
  function overlay() { var o = el("div", "mp-ov"); o.setAttribute("role", "dialog"); o.setAttribute("aria-modal", "true"); (document.querySelector("dialog[open]") || document.body).appendChild(o); return o; }
  function sensitive() { return !!(document.body && document.body.getAttribute("data-photo-sensitivity") === "intimate"); }
  function warnGate(then) {
    var o = overlay(), card = el("div", "mp-card");
    card.appendChild(el("h3", "", "Before you add a photo"));
    var p = el("p", "mp-warn");
    p.textContent = sensitive()
      ? "Never photograph a patient's body, especially intimate areas, breasts, genitalia or a pregnant abdomen, and never an identifiable patient. Only photograph ultrasound screens, CTG traces, charts, specimens or equipment, and only with the patient's clear consent. Cover names, ID or file numbers, phone numbers, faces, wristbands and hospital labels with the black box tool on the next screen."
      : "Never include patient names, ID or file numbers, phone numbers, faces, wristbands or hospital labels. Cover anything that identifies a patient with the black box tool on the next screen.";
    card.appendChild(p);
    card.appendChild(el("p", "mp-note", "Photos stay on this device only. They are not sent to MENTORO, your mentor or the cloud."));
    var lab = el("label", "mp-check"), cb = document.createElement("input"); cb.type = "checkbox"; lab.appendChild(cb);
    lab.appendChild(document.createTextNode(sensitive() ? " I have the patient's consent, this is not an intimate area, and I will cover anything that identifies her." : " I will cover or crop out anything that identifies a patient."));
    card.appendChild(lab);
    var row = el("div", "mp-row"), go = btn("Choose photo", "mp-primary", function () { o.remove(); then(); });
    go.disabled = true; cb.addEventListener("change", function () { go.disabled = !cb.checked; });
    row.appendChild(btn("Cancel", "mp-ghost", function () { o.remove(); })); row.appendChild(go);
    card.appendChild(row); o.appendChild(card);
  }
  function decode(file) {
    if (window.createImageBitmap) {
      return createImageBitmap(file, { imageOrientation: "from-image" }).catch(function () { return viaImg(file); });
    }
    return viaImg(file);
  }
  function viaImg(file) {
    return new Promise(function (resolve, reject) {
      var u = URL.createObjectURL(file), i = new Image();
      i.onload = function () { URL.revokeObjectURL(u); resolve(i); };
      i.onerror = function () { URL.revokeObjectURL(u); reject(new Error("This image format is not supported. Use a JPEG or PNG photo.")); };
      i.src = u;
    });
  }
  function toBlob(canvas, q) { return new Promise(function (res) { canvas.toBlob(res, "image/jpeg", q); }); }
  function compress(canvas) {
    var q = 0.72;
    function attempt(c) {
      return toBlob(c, q).then(function (b) {
        if (b && b.size > TARGET_BYTES && q > 0.5) { q -= 0.1; return attempt(c); }
        if (b && b.size > TARGET_BYTES && c.width > 900) {
          var s = document.createElement("canvas"); s.width = Math.round(c.width * 0.8); s.height = Math.round(c.height * 0.8);
          s.getContext("2d").drawImage(c, 0, 0, s.width, s.height); return attempt(s);
        }
        return { blob: b, w: c.width, h: c.height };
      });
    }
    return attempt(canvas);
  }
  function editor(file, done) {
    decode(file).then(function (src) {
      var sw = src.width || src.naturalWidth, sh = src.height || src.naturalHeight, k = Math.min(1, MAX_SIDE / Math.max(sw, sh));
      var cv = document.createElement("canvas"); cv.width = Math.max(1, Math.round(sw * k)); cv.height = Math.max(1, Math.round(sh * k));
      var ctx = cv.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, cv.width, cv.height); ctx.drawImage(src, 0, 0, cv.width, cv.height);
      if (src.close) src.close();
      var base = document.createElement("canvas"); base.width = cv.width; base.height = cv.height; base.getContext("2d").drawImage(cv, 0, 0);
      var rects = [], drag = null, o = overlay(), card = el("div", "mp-card mp-edit");
      card.appendChild(el("h3", "", "Cover patient details"));
      card.appendChild(el("p", "mp-note", "Drag over names, numbers, faces or labels to hide them with a black box. This cannot be undone after you add the photo."));
      var view = el("div", "mp-canvas"); cv.className = "mp-cv"; view.appendChild(cv); card.appendChild(view);
      function paint() {
        ctx.drawImage(base, 0, 0); ctx.fillStyle = "#000";
        rects.concat(drag ? [drag] : []).forEach(function (r) { ctx.fillRect(Math.min(r.x, r.x + r.w), Math.min(r.y, r.y + r.h), Math.abs(r.w), Math.abs(r.h)); });
        count.textContent = rects.length ? rects.length + " covered" : "Nothing covered yet";
      }
      function pt(e) { var b = cv.getBoundingClientRect(); return { x: (e.clientX - b.left) * cv.width / b.width, y: (e.clientY - b.top) * cv.height / b.height }; }
      cv.addEventListener("pointerdown", function (e) { var p = pt(e); drag = { x: p.x, y: p.y, w: 0, h: 0 }; cv.setPointerCapture(e.pointerId); e.preventDefault(); });
      cv.addEventListener("pointermove", function (e) { if (!drag) return; var p = pt(e); drag.w = p.x - drag.x; drag.h = p.y - drag.y; paint(); });
      function end() { if (drag && Math.abs(drag.w) > 6 && Math.abs(drag.h) > 6) rects.push(drag); drag = null; paint(); }
      cv.addEventListener("pointerup", end); cv.addEventListener("pointercancel", end);
      var count = el("div", "mp-count"); card.appendChild(count);
      var msg = el("div", "mp-err"); card.appendChild(msg);
      var row = el("div", "mp-row"), add = btn("Add photo", "mp-primary", function () {
        add.disabled = true; add.textContent = "Saving...";
        compress(cv).then(function (r) { o.remove(); done(r); }).catch(function (err) { add.disabled = false; add.textContent = "Add photo"; msg.textContent = err.message || "Could not process this photo."; });
      });
      row.appendChild(btn("Cancel", "mp-ghost", function () { o.remove(); }));
      row.appendChild(btn("Undo", "mp-ghost", function () { rects.pop(); paint(); }));
      row.appendChild(add); card.appendChild(row); o.appendChild(card); paint();
    }).catch(function (err) { alert(err.message || "Could not read this photo."); });
  }

  /* entry form section */
  function mount(hidden) {
    if (hidden.dataset.mp) return; hidden.dataset.mp = "1";
    var form = hidden.form || hidden.closest("form"); if (!form) return;
    var ids = (hidden.value || "").split(",").filter(Boolean), removed = [], fresh = [];
    var box = el("section", "mp-box"); box.setAttribute("aria-label", "Photos");
    var head = el("div", "mp-head"); head.appendChild(el("strong", "", "Photos (optional)")); var cnt = el("span", "mp-small"); head.appendChild(cnt); box.appendChild(head);
    box.appendChild(el("p", "mp-warn", sensitive() ? "No patient names, IDs or faces, and no photos of intimate areas. Patient consent first. Photos stay on this device only." : "No patient names, IDs or faces. Photos stay on this device only."));
    var grid = el("div", "mp-grid"); box.appendChild(grid);
    var err = el("div", "mp-err"); box.appendChild(err);
    var file = document.createElement("input"); file.type = "file"; file.accept = "image/*"; file.multiple = true; file.className = "mp-file"; file.tabIndex = -1;
    var cam = document.createElement("input"); cam.type = "file"; cam.accept = "image/*"; cam.setAttribute("capture", "environment"); cam.className = "mp-file"; cam.tabIndex = -1;
    var row = el("div", "mp-row"), addCam = btn("Take photo", "mp-ghost mp-addcam"), addPick = btn("Add from gallery", "mp-ghost mp-addpick");
    row.appendChild(addCam); row.appendChild(addPick); box.appendChild(row); box.appendChild(file); box.appendChild(cam);
    var queue = Promise.resolve();
    function sync() { hidden.value = ids.join(","); hidden.dispatchEvent(new Event("input", { bubbles: true })); cnt.textContent = ids.length + " of " + MAX_PER_ENTRY; addCam.disabled = addPick.disabled = ids.length >= MAX_PER_ENTRY; }
    function drawGrid() {
      grid.innerHTML = "";
      ids.forEach(function (id) {
        var cell = el("div", "mp-cell"), img = el("img"); img.alt = "Attached photo"; cell.appendChild(img);
        dbGet(id).then(function (r) { if (r) img.src = url(r.blob); else { ids = ids.filter(function (x) { return x !== id; }); cell.remove(); sync(); } });
        img.addEventListener("click", function () { dbGet(id).then(function (r) { if (r) view(r.blob); }); });
        var rm = btn("Remove", "mp-rm", function () { ids = ids.filter(function (x) { return x !== id; }); if (fresh.indexOf(id) < 0) removed.push(id); else dbDel(id); sync(); drawGrid(); });
        rm.setAttribute("aria-label", "Remove photo"); rm.textContent = "\u00d7"; cell.appendChild(rm); grid.appendChild(cell);
      });
      sync();
    }
    function ingest(files) {
      Array.prototype.slice.call(files).forEach(function (f) {
        queue = queue.then(function () {
          if (ids.length >= MAX_PER_ENTRY) { err.textContent = "Up to " + MAX_PER_ENTRY + " photos per entry."; return; }
          return new Promise(function (resolve) {
            editor(f, function (r) {
              var rec = { id: newId(), blob: r.blob, w: r.w, h: r.h, bytes: r.blob.size, createdAt: Date.now(), committed: false };
              dbPut(rec).then(function () { ids.push(rec.id); fresh.push(rec.id); err.textContent = ""; drawGrid(); resolve(); })
                .catch(function (e) { err.textContent = e.message || "Could not save the photo."; resolve(); });
            });
            var t = setInterval(function () { if (!document.querySelector(".mp-ov")) { clearInterval(t); resolve(); } }, 200);
          });
        });
      });
    }
    var gate = false;
    function pick(input) { return function () { err.textContent = ""; var go = function () { input.value = ""; input.click(); }; if (gate) go(); else warnGate(function () { gate = true; if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {}); go(); }); }; }
    addPick.addEventListener("click", pick(file)); addCam.addEventListener("click", pick(cam));
    file.addEventListener("change", function () { ingest(file.files); }); cam.addEventListener("change", function () { ingest(cam.files); });
    form.addEventListener("submit", function () {
      var label = ["focus", "presentation", "procedure", "topic", "complaint", "template"].map(function (n) { var f = form.elements[n]; return f && f.value; }).filter(Boolean)[0] || "Logbook entry";
      var d = form.elements.date && form.elements.date.value || "";
      ids.forEach(function (id) { dbGet(id).then(function (r) { if (r) { r.committed = true; r.label = label; r.date = d; dbPut(r); } }); });
      removed.forEach(function (id) { dbDel(id); });
    }, true);
    var host = hidden.parentNode, anchor = host === form ? form.querySelector(".modal-actions,.dialog-actions,.form-actions") : null;
    if (anchor) host.insertBefore(box, anchor); else host.appendChild(box);
    drawGrid();
  }
  function scan() { Array.prototype.forEach.call(document.querySelectorAll("input[name=photoIds]:not([data-mp])"), mount); }

  /* full-size viewer and gallery */
  function view(blob) {
    var o = overlay(), card = el("div", "mp-card mp-viewer"), img = el("img"); img.alt = "Photo"; img.src = url(blob);
    card.appendChild(img); card.appendChild(btn("Close", "mp-primary", function () { o.remove(); })); o.appendChild(card);
  }
  function backup() {
    dbAll().then(function (all) {
      return Promise.all(all.filter(function (p) { return p.committed; }).map(function (p) {
        return new Promise(function (res) { var fr = new FileReader(); fr.onload = function () { res({ id: p.id, label: p.label || "", date: p.date || "", w: p.w, h: p.h, createdAt: p.createdAt, data: fr.result }); }; fr.readAsDataURL(p.blob); });
      }));
    }).then(function (list) {
      var b = new Blob([JSON.stringify({ type: "mentoro-photos", version: 1, exportedAt: new Date().toISOString(), photos: list })], { type: "application/json" });
      var a = document.createElement("a"); a.href = url(b); a.download = "mentoro-photos-" + new Date().toISOString().slice(0, 10) + ".json"; document.body.appendChild(a); a.click(); a.remove();
    });
  }
  function restore(file, done) {
    var fr = new FileReader();
    fr.onload = function () {
      var n = 0;
      try {
        var obj = JSON.parse(fr.result); if (!obj || obj.type !== "mentoro-photos" || !Array.isArray(obj.photos)) throw new Error("bad");
        Promise.all(obj.photos.map(function (p) {
          if (!p || typeof p.id !== "string" || typeof p.data !== "string" || p.data.indexOf("data:image/jpeg;base64,") !== 0) return null;
          return fetch(p.data).then(function (r) { return r.blob(); }).then(function (blob) { n++; return dbPut({ id: p.id, blob: blob, w: p.w, h: p.h, bytes: blob.size, createdAt: p.createdAt || Date.now(), committed: true, label: p.label || "", date: p.date || "" }); });
        })).then(function () { done(n); }).catch(function () { done(-1); });
      } catch (_) { done(-1); }
    };
    fr.readAsText(file);
  }
  function gallery() {
    var o = overlay(), card = el("div", "mp-card mp-gal");
    card.appendChild(el("h3", "", "Photos on this device"));
    card.appendChild(el("p", "mp-note", "Stored in this browser only. Back them up to keep a copy: clearing browser data or changing phone removes them."));
    var list = el("div", "mp-list"), info = el("div", "mp-small"); card.appendChild(info); card.appendChild(list);
    var msg = el("div", "mp-err"); card.appendChild(msg);
    var imp = document.createElement("input"); imp.type = "file"; imp.accept = "application/json,.json"; imp.className = "mp-file"; imp.tabIndex = -1;
    imp.addEventListener("change", function () { if (imp.files[0]) restore(imp.files[0], function (n) { msg.textContent = n < 0 ? "That file is not a MENTORO photo backup." : "Restored " + n + " photo" + (n === 1 ? "" : "s") + "."; msg.className = n < 0 ? "mp-err" : "mp-ok"; load(); }); });
    function load() {
      dbAll().then(function (all) {
        all = all.filter(function (p) { return p.committed; }).sort(function (a, b) { return b.createdAt - a.createdAt; });
        var total = all.reduce(function (s, p) { return s + p.bytes; }, 0); info.textContent = all.length + " photo" + (all.length === 1 ? "" : "s") + ", " + fmt(total);
        list.innerHTML = "";
        if (!all.length) list.appendChild(el("div", "mp-empty", "No photos yet. Add them from an entry form."));
        all.forEach(function (p) {
          var r = el("div", "mp-item"), img = el("img"); img.alt = "Photo"; img.src = url(p.blob); img.addEventListener("click", function () { view(p.blob); });
          var t = el("div", "mp-meta"); t.appendChild(el("strong", "", p.label || "Logbook entry")); t.appendChild(el("small", "", [p.date, fmt(p.bytes)].filter(Boolean).join(" \u00b7 ")));
          var del = btn("Delete", "mp-del", function () { if (confirm("Delete this photo from this device? The entry keeps its text.")) dbDel(p.id).then(load); });
          r.appendChild(img); r.appendChild(t); r.appendChild(del); list.appendChild(r);
        });
      }).catch(function (e) { info.textContent = e.message || "Photos are not available."; });
    }
    var row = el("div", "mp-row");
    row.appendChild(btn("Back up photos", "mp-ghost", backup)); row.appendChild(btn("Restore photos", "mp-ghost", function () { imp.value = ""; imp.click(); }));
    card.appendChild(row); card.appendChild(imp);
    card.appendChild(btn("Close", "mp-primary", function () { o.remove(); })); o.appendChild(card); load();
  }
  window.MentoroPhotos = { openGallery: gallery, maxPerEntry: MAX_PER_ENTRY };
  function start() {
    purgeStale(); scan();
    new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
    if (!document.querySelector(".mf-nav")) {
      var pill = btn("Photos", "mp-pill", gallery); pill.setAttribute("aria-label", "Photos on this device");
      /* Desktop: a floating pill over the content covers card buttons and the sidebar foot,
         so the shortcut belongs in the top bar beside the theme and language buttons.
         The phone layout keeps the floating pill; there the tab bar is the primary nav. */
      var actions = document.querySelector(".top-actions");
      if (actions && window.matchMedia("(min-width: 761px)").matches) {
        pill.classList.add("mp-pill--inline");
        var add = actions.querySelector("#quickAddButton");
        if (add) actions.insertBefore(pill, add); else actions.appendChild(pill);
      } else {
        document.body.appendChild(pill);
      }
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();

/* MENTORO Safety: first-open patient-data notice and "Clear data on this device". Source of truth: shared/logbook-flow/flow.js.
   Clearing removes this logbook's entries, drafts and photos from this browser. It keeps the license activation, so the
   device slot is not used up. Data already saved to the MENTORO cloud (central workspace) is not touched. */
(function () {
  "use strict";
  var ACK_KEY = "mentoro_safety_notice_ack_v1";
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
  function modal(id, title, paragraphs, buttons, labelledBy) {
    var wrap = el("div", "mfs-wrap"); wrap.id = id;
    var box = el("div", "mfs-box"); box.setAttribute("role", id === "mfs-clear" ? "alertdialog" : "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-labelledby", id + "-title");
    var h = el("h2", "", title); h.id = id + "-title"; box.appendChild(h);
    paragraphs.forEach(function (p) { box.appendChild(el("p", "", p)); });
    var row = el("div", "mfs-row"); buttons.forEach(function (b) { row.appendChild(b); }); box.appendChild(row);
    wrap.appendChild(box); document.body.appendChild(wrap);
    var first = box.querySelector("button"); if (first) first.focus();
    wrap.addEventListener("keydown", function (e) {
      if (e.key !== "Tab") return;
      var f = box.querySelectorAll("button"); if (!f.length) return;
      var a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    });
    return wrap;
  }
  function btn(text, cls, fn) { var b = el("button", "mfs-btn " + (cls || ""), text); b.type = "button"; b.addEventListener("click", fn); return b; }
  function acked() { try { return localStorage.getItem(ACK_KEY) === "1"; } catch (e) { return true; } }
  function showNotice() {
    if (document.getElementById("mfs-notice") || acked()) return;
    var w;
    w = modal("mfs-notice", "Before you start", [
      "Never type a patient's name, ID number, phone number or hospital number into this logbook. Describe the case without anything that could identify the person.",
      "Your entries stay on this device. You can wipe them any time from the menu: Clear data on this device."
    ], [btn("I understand", "primary", function () { try { localStorage.setItem(ACK_KEY, "1"); } catch (e) {} w.remove(); })]);
  }
  function waitThenNotice() {
    if (acked()) return;
    var tries = 0;
    var iv = setInterval(function () {
      tries++;
      if (acked() || tries > 1500) return clearInterval(iv);
      if (document.getElementById("mentoroLicenseGate")) return;
      clearInterval(iv); showNotice();
    }, 400);
  }
  function wipe() {
    var jobs = [];
    try {
      Object.keys(localStorage).forEach(function (k) { if (k.indexOf("mentoro_") === 0 && k !== "mentoro_theme" && k !== ACK_KEY) localStorage.removeItem(k); });
    } catch (e) {}
    try { sessionStorage.clear(); } catch (e) {}
    if (window.indexedDB) {
      jobs.push(new Promise(function (resolve) {
        var r = indexedDB.open("mentoro-local-logbooks");
        r.onerror = function () { resolve(); };
        r.onupgradeneeded = function () { try { r.transaction.abort(); } catch (e) {} };
        r.onsuccess = function () {
          var db = r.result;
          if (!db.objectStoreNames.contains("records")) { db.close(); return resolve(); }
          var tx = db.transaction("records", "readwrite"), st = tx.objectStore("records");
          var cur = st.openCursor();
          cur.onsuccess = function () {
            var c = cur.result; if (!c) return;
            var key = String(c.key);
            if (key.indexOf("license:") !== 0 && key.indexOf("installation:") !== 0) c.delete();
            c.continue();
          };
          tx.oncomplete = function () { db.close(); resolve(); };
          tx.onerror = tx.onabort = function () { db.close(); resolve(); };
        };
      }));
      var names = [];
      var listed = indexedDB.databases ? indexedDB.databases().then(function (l) { (l || []).forEach(function (d) { if (d.name && d.name.indexOf("mentoro_photos:") === 0) names.push(d.name); }); }).catch(function () {}) : Promise.resolve();
      jobs.push(listed.then(function () {
        if (!names.length) names.push("mentoro_photos:" + location.pathname.replace(/[^\w]+/g, "_") + ":device");
        return Promise.all(names.map(function (n) { return new Promise(function (resolve) { var d = indexedDB.deleteDatabase(n); d.onsuccess = d.onerror = d.onblocked = function () { resolve(); }; }); }));
      }));
    }
    return Promise.all(jobs);
  }
  function openClear() {
    if (document.getElementById("mfs-clear")) return;
    var w;
    var go = btn("Yes, clear this device", "danger", function () {
      go.disabled = true; go.textContent = "Clearing\u2026";
      wipe().then(function () { location.reload(); }, function () { location.reload(); });
    });
    w = modal("mfs-clear", "Clear data on this device?", [
      "This removes this logbook's entries, drafts and photos from this phone or browser. It cannot be undone.",
      "Your license stays active. Anything already saved to the MENTORO cloud is not removed. Export a backup first if you need a copy."
    ], [btn("Cancel", "", function () { w.remove(); }), go]);
    w.addEventListener("keydown", function (e) { if (e.key === "Escape") w.remove(); });
  }
  function addDesktopButton() {
    if (document.getElementById("mfsClearButton")) return;
    var host = document.querySelector(".sidebar-foot") || document.querySelector(".side-bottom");
    var b = el("button", "mfs-link", "Clear data on this device"); b.type = "button"; b.id = "mfsClearButton";
    b.addEventListener("click", openClear);
    if (host) { b.className += " mfs-in-side"; host.insertBefore(b, host.firstChild); } else { b.className += " mfs-floating"; document.body.appendChild(b); }
  }
  window.MentoroSafety = { openClear: openClear, showNotice: showNotice };
  function start() { addDesktopButton(); waitThenNotice(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();

/* MENTORO Progress: roadmap linkage, minimum counts, mentor sign-off and the rotation summary.
   Source of truth: shared/logbook-flow/flow.js. Works with logbooks that expose window.MentoroLogbook (see app.js); does nothing elsewhere.
   Server rules: the saved state may only use sessions, cases, procedures, roadmap, emergency and reflection. So links live on the entries
   (entry.roadmapIds) and a small marker per linked item lives in roadmap["~<id>"] = { date, n }. Sign-off reuses the existing per-entry mentor review:
   a roadmap item is signed off when enough of its linked entries are VERIFIED by the mentor. */
(function () {
  "use strict";
  var FINAL_TOPIC = "End-of-rotation evaluation";
  function L() { return window.MentoroLogbook || null; }
  function h(s) { var l = L(); return l ? l.esc(s) : String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function trackable() { var l = L(); return l ? l.items().filter(function (i) { return i.tier !== "\u2014" && i.tier !== "-"; }) : []; }
  function minOf(item) { var l = L(); var m = l && l.content && l.content.minimums; var n = m && m[item.item]; return typeof n === "number" && n > 1 ? n : 0; }
  function entries() { return L().allEntries(); }
  function typeKey(row) { return row.type + "::" + row.item.id; }
  function isFinalEval(row) { return row.item && row.item.finalEvaluation === true; }
  function links() {
    var map = {};
    entries().forEach(function (row) {
      (Array.isArray(row.item.roadmapIds) ? row.item.roadmapIds : []).forEach(function (id) { (map[id] = map[id] || []).push(row); });
    });
    return map;
  }
  function latestReviews() {
    var m = {}; (L().reviews || []).forEach(function (r) { m[String(r.item_type) + "::" + String(r.item_id)] = r; }); return m;
  }
  function verified(row, rev) { var r = rev[typeKey(row)]; return !!(r && r.is_current === true && r.decision === "VERIFIED"); }
  function progress(item, lk, rev) {
    var rows = lk[item.id] || [], need = minOf(item);
    var ver = rows.filter(function (r) { return verified(r, rev); }).length;
    var dates = rows.map(function (r) { return r.item.date || ""; }).filter(Boolean).sort();
    return { n: rows.length, min: need, verified: ver, last: dates.length ? dates[dates.length - 1] : "",
      met: rows.length > 0 && (!need || rows.length >= need), signed: rows.length > 0 && ver >= (need || 1) };
  }
  /* Keeps the roadmap in step with the entries. Items ticked by hand are never un-ticked. */
  function sync() {
    var l = L(); if (!l || l.readOnly) return;
    var lk = links(), road = l.data.roadmap;
    trackable().forEach(function (item) {
      var p = progress(item, lk, {}), marker = "~" + item.id, old = road[marker];
      var manual = road[item.id] === "done" && !(old && old.auto);
      if (p.n > 0) {
        road[marker] = { date: p.last, n: p.n, auto: !manual && p.met };
        if (p.met) road[item.id] = "done"; else if (old && old.auto) delete road[item.id];
      } else if (old) {
        if (old.auto) delete road[item.id];
        delete road[marker];
      }
    });
  }
  function pickerHtml(selected, text) {
    var chips = selected.map(function (id) { var it = L().items().filter(function (i) { return i.id === id; })[0]; return it ? chip(it) : ""; }).join("");
    return '<div class="mx-picker" data-mx-picker><label>Roadmap items this covers<input type="search" data-mx-search placeholder="Type to search the roadmap\u2026" autocomplete="off" aria-label="Search roadmap items to link"></label>' +
      '<div class="mx-chips" data-mx-chips>' + chips + '</div><div class="mx-results" data-mx-results role="listbox" aria-label="Matching roadmap items"></div>' +
      '<small class="mx-hint">Linking ticks the roadmap item, records the date and counts toward its minimum.</small></div>';
  }
  function chip(it) {
    return '<span class="mx-chip" data-id="' + h(it.id) + '">' + h(it.item) + '<input type="hidden" name="roadmapIds" value="' + h(it.id) + '"><button type="button" class="mx-x" aria-label="Remove ' + h(it.item) + '">\u00d7</button></span>';
  }
  function decorateDialog(type, existing, container) {
    var l = L(); if (!l || !container || container.querySelector("[data-mx-picker]")) return;
    var ids = existing && Array.isArray(existing.roadmapIds) ? existing.roadmapIds : [];
    var wrap = document.createElement("div"); wrap.innerHTML = pickerHtml(ids, "");
    var form = container; var anchor = form.querySelector('input[name="photoIds"]');
    if (anchor && anchor.parentNode === form) form.insertBefore(wrap.firstChild, anchor.nextSibling); else form.appendChild(wrap.firstChild);
    var picker = form.querySelector("[data-mx-picker]"), search = picker.querySelector("[data-mx-search]"), res = picker.querySelector("[data-mx-results]"), chips = picker.querySelector("[data-mx-chips]");
    function selectedIds() { return [].map.call(chips.querySelectorAll(".mx-chip"), function (c) { return c.dataset.id; }); }
    function show() {
      var q = search.value.toLowerCase().trim(); res.innerHTML = "";
      if (q.length < 2) return;
      var have = selectedIds(), words = q.split(/\s+/);
      var hits = trackable().filter(function (i) { var t = i.item.toLowerCase(); return have.indexOf(i.id) < 0 && words.every(function (w) { return t.indexOf(w) >= 0; }); }).slice(0, 8);
      hits.forEach(function (it) { var b = document.createElement("button"); b.type = "button"; b.className = "mx-hit"; b.setAttribute("role", "option"); b.textContent = it.item + " (" + it.tier + ")"; b.addEventListener("click", function () { var d = document.createElement("div"); d.innerHTML = chip(it); chips.appendChild(d.firstChild); search.value = ""; res.innerHTML = ""; search.focus(); }); res.appendChild(b); });
      if (!hits.length) res.innerHTML = '<small class="mx-hint">No matching roadmap item.</small>';
    }
    search.addEventListener("input", show);
    search.addEventListener("keydown", function (e) { if (e.key === "Enter") e.preventDefault(); });
    chips.addEventListener("click", function (e) { var x = e.target.closest(".mx-x"); if (x) x.parentNode.remove(); });
  }
  /* Roadmap rows: x of y, last date, sign-off. */
  function decorateRoadmap() {
    var l = L(); var body = document.getElementById("roadRows"); if (!l || !body) return;
    var lk = links(), rev = latestReviews(), items = {}; trackable().forEach(function (i) { items[i.id] = i; });
    [].forEach.call(body.querySelectorAll("[data-road-toggle]"), function (btn) {
      var it = items[btn.dataset.roadToggle], row = btn.closest("tr"); if (!it || !row) return;
      var cell = row.cells[0]; if (!cell || cell.querySelector(".mx-prog")) return;
      var p = progress(it, lk, rev); if (!p.n && !p.min) return;
      var s = document.createElement("div"); s.className = "mx-prog";
      var txt = p.min ? (Math.min(p.n, p.min) + " of " + p.min + " done (provisional target)") : (p.n + " linked");
      if (p.last) txt += " \u00b7 last " + p.last;
      s.innerHTML = '<span class="mx-badge ' + (p.met ? "ok" : "warn") + '">' + h(txt) + "</span>" +
        (p.n && Array.isArray(l.reviews) ? '<span class="mx-badge ' + (p.signed ? "ok" : "") + '">' + (p.signed ? "Mentor signed off" : "Awaiting mentor sign-off") + "</span>" : "");
      cell.appendChild(s);
    });
    // Items with a minimum but nothing logged yet still show the target.
    [].forEach.call(body.querySelectorAll("[data-road-toggle]"), function (btn) {
      var it = items[btn.dataset.roadToggle], row = btn.closest("tr"); if (!it || !row || row.cells[0].querySelector(".mx-prog")) return;
      var need = minOf(it); if (!need) return;
      var s = document.createElement("div"); s.className = "mx-prog"; s.innerHTML = '<span class="mx-badge warn">0 of ' + need + ' done (provisional target)</span>'; row.cells[0].appendChild(s);
    });
  }
  /* Mentor panel: show which roadmap items each entry covers, so a verification also signs those items off. */
  function decorateReview() {
    var l = L(); var panel = document.getElementById("mentorReviewPanel"); if (!l || !panel || panel.hidden) return;
    var items = {}; trackable().forEach(function (i) { items[i.id] = i; });
    var byId = {}; entries().forEach(function (r) { byId[r.item.id] = r; });
    [].forEach.call(panel.querySelectorAll("[data-review-submit]"), function (btn) {
      var card = btn.closest("[data-review-card]"); if (!card || card.querySelector(".mx-covers")) return;
      var row = byId[btn.dataset.reviewId]; if (!row) return;
      var names = (row.item.roadmapIds || []).map(function (id) { return items[id] ? items[id].item : ""; }).filter(Boolean);
      var p = document.createElement("p"); p.className = "mx-covers";
      p.innerHTML = isFinalEval(row) ? "<strong>End-of-rotation evaluation.</strong> Your decision and note are shown on the trainee's summary page." : (names.length ? "<strong>Covers roadmap:</strong> " + names.map(h).join("; ") + ". Verifying counts toward sign-off." : "Not linked to a roadmap item.");
      card.insertBefore(p, card.querySelector(".review-prior, .muted") || card.lastChild);
    });
  }
  function pct(a, b) { return b ? Math.round(100 * a / b) : 0; }
  function renderSummary() {
    var l = L(); var host = (document.getElementById("view-summary") || document.getElementById("summary")); if (!l || !host) return;
    var lk = links(), rev = latestReviews(), all = trackable();
    var rows = entries().filter(function (r) { return !isFinalEval(r); });
    var cnt = { session: 0, case: 0, procedure: 0, discussion: 0, emergency: 0 }, ver = 0, dates = [];
    rows.forEach(function (r) { cnt[r.type] = (cnt[r.type] || 0) + 1; if (verified(r, rev)) ver++; if (r.item.date) dates.push(r.item.date); });
    dates.sort();
    var done = all.filter(function (i) { return l.data.roadmap[i.id] === "done"; });
    var core = all.filter(function (i) { return i.tier === "Core"; }), coreDone = core.filter(function (i) { return l.data.roadmap[i.id] === "done"; });
    var groups = {}; all.forEach(function (i) { var g = groups[i.group] = groups[i.group] || { label: i.groupLabel, total: 0, done: 0 }; g.total++; if (l.data.roadmap[i.id] === "done") g.done++; });
    var mins = all.filter(function (i) { return minOf(i); }), minsOpen = mins.filter(function (i) { return !progress(i, lk, rev).met; });
    var signed = all.filter(function (i) { return progress(i, lk, rev).signed; });
    var missing = core.filter(function (i) { return l.data.roadmap[i.id] !== "done"; });
    var fin = l.allEntries().filter(isFinalEval)[0], finRev = fin ? rev[typeKey(fin)] : null;
    var html = '<div class="eyebrow">End of rotation</div><h1>Rotation summary</h1><p class="intro">Totals, what is still missing, and the mentor\'s final evaluation. Print or save this page as PDF for your portfolio.</p>';
    html += '<div class="stat-grid mx-stats">' + [["Sessions", cnt.session], ["Clinical cases", cnt.case], ["Procedures", cnt.procedure], ["Discussions", cnt.discussion], ["Emergencies", cnt.emergency], ["Entries verified by mentor", ver + " of " + rows.length]].map(function (s) { return '<article class="stat-card"><span>' + h(s[0]) + "</span><strong>" + h(s[1]) + "</strong></article>"; }).join("") + "</div>";
    html += '<article class="panel"><div class="panel-heading"><div><h2>Roadmap coverage</h2><p>' + done.length + " of " + all.length + " items done (" + pct(done.length, all.length) + "%). Core: " + coreDone.length + " of " + core.length + " (" + pct(coreDone.length, core.length) + "%). Signed off by mentor: " + signed.length + ".</p></div></div>" +
      (dates.length ? "<p class=\"muted\">First entry " + h(dates[0]) + " \u00b7 latest entry " + h(dates[dates.length - 1]) + "</p>" : "") +
      '<div class="mx-bars">' + Object.keys(groups).map(function (k) { var g = groups[k]; return '<div class="mx-bar"><span>' + h(g.label) + '</span><div class="mx-track" role="img" aria-label="' + h(g.label + ": " + g.done + " of " + g.total) + '"><i style="width:' + pct(g.done, g.total) + '%"></i></div><b>' + g.done + "/" + g.total + "</b></div>"; }).join("") + "</div></article>";
    html += '<article class="panel"><div class="panel-heading"><div><h2>Still missing</h2><p>' + missing.length + " Core items not done" + (minsOpen.length ? " \u00b7 " + minsOpen.length + " minimum counts not reached" : "") + ".</p></div></div>" +
      (missing.length ? '<ul class="mx-list">' + missing.slice(0, 30).map(function (i) { return "<li>" + h(i.item) + " <small>" + h(i.groupLabel) + "</small></li>"; }).join("") + (missing.length > 30 ? "<li><small>and " + (missing.length - 30) + " more in the roadmap</small></li>" : "") + "</ul>" : '<p class="muted">All Core items are done.</p>') +
      (minsOpen.length ? "<h3>Minimum counts not reached</h3><ul class=\"mx-list\">" + minsOpen.slice(0, 30).map(function (i) { var p = progress(i, lk, rev); return "<li>" + h(i.item) + " <b>" + p.n + " of " + minOf(i) + "</b></li>"; }).join("") + "</ul>" : "") + "</article>";
    var finBody;
    if (fin) {
      finBody = finRev && finRev.is_current ? '<p><strong>Mentor decision: ' + h(finRev.decision.replace("_", " ").toLowerCase()) + "</strong></p>" + (finRev.feedback ? "<blockquote>" + h(finRev.feedback) + "</blockquote>" : "") : "<p class=\"muted\">Requested " + h(fin.item.date || "") + ". Waiting for your mentor to review it in the mentor view.</p>";
    } else if (!Array.isArray(l.reviews)) finBody = '<p class="muted">Mentor sign-off is not available in this logbook yet. Print or save this page as PDF and ask your mentor to sign it.</p>';
    else finBody = '<p class="muted">Ask your mentor for a final evaluation when the rotation ends. This saves a request your mentor can review, with a note.</p>' + (l.readOnly ? "" : '<button class="button primary" type="button" data-mx-final>Request final evaluation</button>');
    html += '<article class="panel mx-final"><div class="panel-heading"><div><h2>Mentor final evaluation</h2><p>Completed by your mentor.</p></div></div>' + finBody +
      '<div class="mx-sign"><span>Mentor signature: ____________________</span><span>Date: ____________</span></div></article>';
    html += '<p class="mx-actions"><button class="button secondary" type="button" data-mx-print>Print / Save PDF</button></p>';
    host.innerHTML = html;
  }
  function requestFinal() {
    var l = L(); if (!l || l.readOnly) return;
    if (l.allEntries().some(isFinalEval)) return;
    var today = new Date().toISOString().slice(0, 10);
    l.data.procedures.push({ id: l.newId(), kind: "discussion", finalEvaluation: true, date: today, topic: FINAL_TOPIC, why: "Final evaluation requested at the end of the rotation.", takeaways: "See the rotation summary page.", reflection: "", mentor: "" });
    l.save(); l.render();
  }
  var busy = false;
  function render() { if (busy) return; busy = true; try { if (L()) { decorateRoadmap(); decorateReview(); if ((document.getElementById("view-summary") || document.getElementById("summary")) && (document.getElementById("view-summary") || document.getElementById("summary")).classList.contains("active")) renderSummary(); } } finally { busy = false; } }
  document.addEventListener("click", function (e) {
    if (e.target.closest("[data-mx-final]")) requestFinal();
    if (e.target.closest("[data-mx-print]")) window.print();
  });
  function watch() {
    ["roadRows", "mentorReviewPanel"].forEach(function (id) { var n = document.getElementById(id); if (!n || n.dataset.mxWatch) return; n.dataset.mxWatch = "1"; new MutationObserver(function () { render(); }).observe(n, { childList: true, subtree: true }); });
    var s = (document.getElementById("view-summary") || document.getElementById("summary")); if (s && !s.dataset.mxWatch) { s.dataset.mxWatch = "1"; new MutationObserver(function () { if (s.classList.contains("active") && !s.children.length) renderSummary(); }).observe(s, { attributes: true, attributeFilter: ["class"] }); }
    render();
  }
  window.MentoroExtras = { sync: sync, decorateDialog: decorateDialog, render: function () { watch(); render(); } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { setTimeout(watch, 300); }); else setTimeout(watch, 300);
})();
