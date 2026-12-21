/* snahmd.com — language switching, nav state, scroll reveal */
(function () {
  "use strict";

  var I18N = window.I18N;

  var root = document.documentElement;
  var motionQuery = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  function motionOK() { return !motionQuery.matches; }

  var langLinks = document.querySelectorAll(".lang [data-lang]");
  var heroAnim = document.querySelector(".display-anim");
  var aboutTitle = document.getElementById("about-title");

  /* ---------- hero headline: words rise in, the object keeps changing ---------- */
  var rotTimer = null;

  function addWords(parent, text, j) {
    var tokens = String(text).split(/(\s+)/);
    for (var i = 0; i < tokens.length; i++) {
      var t = tokens[i];
      if (!t) continue;
      if (/^\s+$/.test(t)) { parent.appendChild(document.createTextNode(" ")); continue; }
      var w = document.createElement("span");
      w.className = "w";
      w.style.setProperty("--j", j++);
      w.textContent = t;
      parent.appendChild(w);
    }
    return j;
  }

  function stopRotation() { if (rotTimer) { clearInterval(rotTimer); rotTimer = null; } }

  function startRotation(rot) {
    stopRotation();
    var items = rot.children, n = items.length, idx = 0;
    if (n < 2) return;
    rotTimer = setInterval(function () {
      if (document.hidden) return;
      var cur = items[idx];
      idx = (idx + 1) % n;
      var next = items[idx];
      cur.classList.remove("is-on"); cur.classList.add("is-out");
      next.classList.remove("is-out"); next.classList.add("is-on");
      setTimeout(function () { cur.classList.remove("is-out"); }, 800);
    }, 2800);
  }

  function renderHero(dict) {
    if (!heroAnim) return;
    stopRotation();
    heroAnim.textContent = "";
    if (!motionOK()) { heroAnim.textContent = dict["hero.title.full"]; return; }
    var parts = String(dict["hero.title"]).split("{x}");
    var words = dict["hero.words"] || [];
    var j = addWords(heroAnim, parts[0], 0);
    if (parts.length > 1 && words.length) {
      var rot = document.createElement("span");
      rot.className = "w rot";
      rot.style.setProperty("--j", j++);
      for (var k = 0; k < words.length; k++) {
        var item = document.createElement("span");
        item.className = k === 0 ? "rot-w is-on" : "rot-w";
        item.textContent = words[k];
        rot.appendChild(item);
      }
      heroAnim.appendChild(rot);
      addWords(heroAnim, parts[1], j);
      startRotation(rot);
    }
  }

  /* ---------- about headline: words turn on as it scrolls into view ---------- */
  var hlWords = [], hlCount = -1;

  function splitHighlight() {
    hlWords = []; hlCount = -1;
    if (!aboutTitle || !motionOK()) return;
    var text = aboutTitle.textContent.replace(/\s+/g, " ").trim();
    aboutTitle.textContent = "";
    var sr = document.createElement("span");
    sr.className = "sr-only";
    sr.textContent = text;
    var anim = document.createElement("span");
    anim.className = "hl";
    anim.setAttribute("aria-hidden", "true");
    var tokens = text.split(" ");
    for (var i = 0; i < tokens.length; i++) {
      var w = document.createElement("span");
      w.className = "hw";
      w.textContent = tokens[i];
      anim.appendChild(w);
      hlWords.push(w);
      if (i < tokens.length - 1) anim.appendChild(document.createTextNode(" "));
    }
    aboutTitle.appendChild(sr);
    aboutTitle.appendChild(anim);
  }

  function updateHighlight(vh) {
    if (!hlWords.length) return;
    var r = aboutTitle.getBoundingClientRect();
    var p = (vh * 0.85 - r.top) / (vh * 0.4 + r.height);
    p = p < 0 ? 0 : p > 1 ? 1 : p;
    var n = Math.round(p * hlWords.length);
    if (n === hlCount) return;
    hlCount = n;
    for (var i = 0; i < hlWords.length; i++) hlWords[i].classList.toggle("is-on", i < n);
  }

  /* ---------- language ---------- */
  function render(lang) {
    var dict = I18N[lang] || I18N.en;
    root.lang = lang;
    document.title = dict._title;
    var meta = document.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute("content", dict._description);
    var nodes = document.querySelectorAll("[data-i18n]");
    for (var i = 0; i < nodes.length; i++) {
      var key = nodes[i].getAttribute("data-i18n");
      if (dict[key] != null) nodes[i].textContent = dict[key];
    }
    root.style.setProperty("--cta", JSON.stringify(dict["frame.cta"] || "Open"));
    renderHero(dict);
    splitHighlight();
    renderActivity();
    for (var j = 0; j < langLinks.length; j++) {
      if (langLinks[j].getAttribute("data-lang") === lang) langLinks[j].setAttribute("aria-current", "page");
      else langLinks[j].removeAttribute("aria-current");
    }
    requestFrame();
  }

  /* each language lives at its own URL (/, /tr/, /de/); the page's lang attribute says which one this is */
  function initialLang() {
    var code = String(root.getAttribute("lang") || "en").slice(0, 2).toLowerCase();
    return I18N[code] ? code : "en";
  }

  /* ---------- github: contribution calendar, fetched live ---------- */
  var activity = document.querySelector(".activity");
  var calSvg = activity ? activity.querySelector(".cal") : null;
  var calText = activity ? activity.querySelector(".cal-text") : null;
  var GH_USER = "snahmd", GH_KEY = "gh-contrib", GH_TTL = 3 * 60 * 60 * 1000;
  var ghData = null;

  function fill(tpl, map) {
    return String(tpl).replace(/\{(\w+)\}/g, function (m, k) { return map[k] != null ? map[k] : m; });
  }

  function renderActivity() {
    if (!ghData || !calSvg || !calText) return;
    var lang = root.lang || "en", dict = I18N[lang] || I18N.en;
    var days = ghData.contributions;
    var STEP = 14, SIZE = 11, TOP = 18, ns = "http://www.w3.org/2000/svg";
    var offset = new Date(days[0].date + "T00:00:00Z").getUTCDay();
    var cols = Math.ceil((days.length + offset) / 7);
    var w = cols * STEP - (STEP - SIZE), h = TOP + 7 * STEP - (STEP - SIZE);
    var monthFmt = new Intl.DateTimeFormat(lang, { month: "short", timeZone: "UTC" });
    var dayFmt = new Intl.DateTimeFormat(lang, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

    calSvg.setAttribute("viewBox", "0 0 " + w + " " + h);
    calSvg.setAttribute("width", w);
    calSvg.setAttribute("height", h);
    calSvg.textContent = "";

    /* month labels: where the month changes from one week column to the next */
    var labels = document.createElementNS(ns, "g"), marks = [], prevMonth = -1;
    for (var c = 0; c < cols; c++) {
      var di = Math.max(0, c * 7 - offset);
      if (di >= days.length) break;
      var dt = new Date(days[di].date + "T00:00:00Z");
      if (dt.getUTCMonth() !== prevMonth) { marks.push({ col: c, date: dt }); prevMonth = dt.getUTCMonth(); }
    }
    if (marks.length > 1 && marks[1].col - marks[0].col < 3) marks.shift();
    for (var l = 0; l < marks.length; l++) {
      if (marks[l].col > cols - 3) break;
      var t = document.createElementNS(ns, "text");
      t.setAttribute("x", marks[l].col * STEP);
      t.setAttribute("y", 10);
      t.textContent = monthFmt.format(marks[l].date).replace(/\.$/, "");
      labels.appendChild(t);
    }

    var cells = document.createElementNS(ns, "g"), run = 0, longest = 0, total = 0;
    for (var i = 0; i < days.length; i++) {
      var d = days[i], idx = i + offset, col = Math.floor(idx / 7), row = idx % 7;
      var r = document.createElementNS(ns, "rect");
      r.setAttribute("x", col * STEP);
      r.setAttribute("y", TOP + row * STEP);
      r.setAttribute("width", SIZE);
      r.setAttribute("height", SIZE);
      r.setAttribute("rx", 2.5);
      r.setAttribute("class", "l" + (d.level || 0));
      r.style.setProperty("--c", col);
      var title = document.createElementNS(ns, "title");
      title.textContent = fill(dict["github.day"], { n: Number(d.count).toLocaleString(lang), date: dayFmt.format(new Date(d.date + "T00:00:00Z")) });
      r.appendChild(title);
      cells.appendChild(r);
      total += d.count;
      if (d.count > 0) { run++; if (run > longest) longest = run; } else run = 0;
    }
    calSvg.appendChild(labels);
    calSvg.appendChild(cells);

    if (ghData.total && ghData.total.lastYear != null) total = ghData.total.lastYear;
    calText.textContent = fill(dict["github.note"], { n: Number(total).toLocaleString(lang), d: longest.toLocaleString(lang) });
    activity.hidden = false;
    var scroller = activity.querySelector(".cal-scroll");
    if (scroller) scroller.scrollLeft = scroller.scrollWidth;
  }

  function loadActivity() {
    if (!activity || !window.fetch || !window.Intl) return;
    var cached = null;
    try { cached = JSON.parse(localStorage.getItem(GH_KEY) || "null"); } catch (e) {}
    if (cached && cached.t && cached.data && Date.now() - cached.t < GH_TTL) { ghData = cached.data; renderActivity(); return; }
    fetch("https://github-contributions-api.jogruber.de/v4/" + GH_USER + "?y=last")
      .then(function (res) { if (!res.ok) throw new Error(String(res.status)); return res.json(); })
      .then(function (data) {
        if (!data || !data.contributions || !data.contributions.length) return;
        ghData = data;
        try { localStorage.setItem(GH_KEY, JSON.stringify({ t: Date.now(), data: data })); } catch (e) {}
        renderActivity();
      })
      .catch(function () { /* stays hidden when GitHub data is unavailable */ });
  }

  /* ---------- scroll: nav state, reading progress, parallax, highlight ---------- */
  var nav = document.querySelector(".nav");
  var progress = document.querySelector(".progress");
  var plx = document.querySelectorAll("[data-parallax]");
  var ticking = false;

  function updateParallax(vh) {
    for (var i = 0; i < plx.length; i++) {
      var img = plx[i], box = img.parentNode.getBoundingClientRect();
      if (box.bottom < -40 || box.top > vh + 40) continue;
      var p = (box.top + box.height / 2 - vh / 2) / (vh / 2 + box.height / 2);
      var strength = parseFloat(img.getAttribute("data-parallax")) || 4;
      img.style.translate = "0 " + (-p * strength).toFixed(2) + "%";
    }
  }

  function frame() {
    ticking = false;
    var y = window.scrollY || window.pageYOffset || 0;
    var vh = window.innerHeight;
    if (nav) nav.classList.toggle("is-scrolled", y > 8);
    document.body.classList.toggle("is-scrolled", y > 40);
    if (progress) {
      var max = root.scrollHeight - vh;
      progress.style.transform = "scaleX(" + (max > 0 ? Math.min(1, y / max) : 0).toFixed(4) + ")";
    }
    if (motionOK()) { updateParallax(vh); updateHighlight(vh); }
  }

  function requestFrame() {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(frame);
  }

  window.addEventListener("scroll", requestFrame, { passive: true });
  window.addEventListener("resize", requestFrame);
  window.addEventListener("load", requestFrame);

  render(initialLang());
  loadActivity();

  /* ---------- scroll reveal ---------- */
  var revealed = document.querySelectorAll("[data-reveal]");
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        if (entries[i].isIntersecting) { entries[i].target.classList.add("is-in"); io.unobserve(entries[i].target); }
      }
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.1 });
    for (var r = 0; r < revealed.length; r++) io.observe(revealed[r]);
  } else {
    for (var k = 0; k < revealed.length; k++) revealed[k].classList.add("is-in");
  }

  /* ---------- nav: underline the section on screen ---------- */
  var navLinks = document.querySelectorAll(".nav-links a[href^='#']");
  var spied = [];
  for (var s = 0; s < navLinks.length; s++) {
    var target = document.getElementById(navLinks[s].getAttribute("href").slice(1));
    if (target) spied.push({ el: target, link: navLinks[s] });
  }
  function setCurrent(el) {
    for (var i = 0; i < spied.length; i++) {
      if (spied[i].el === el) spied[i].link.setAttribute("aria-current", "true");
      else spied[i].link.removeAttribute("aria-current");
    }
  }
  if ("IntersectionObserver" in window && spied.length) {
    var spy = new IntersectionObserver(function (entries) {
      var entering = null;
      for (var i = 0; i < entries.length; i++) {
        if (entries[i].isIntersecting) entering = entries[i].target;
        else {
          for (var q = 0; q < spied.length; q++) {
            if (spied[q].el === entries[i].target && spied[q].link.hasAttribute("aria-current")) setCurrent(null);
          }
        }
      }
      if (entering) setCurrent(entering);
    }, { rootMargin: "-40% 0px -55% 0px", threshold: 0 });
    for (var t = 0; t < spied.length; t++) spy.observe(spied[t].el);
  }

  /* ---------- ticker: second copy makes the loop seamless ---------- */
  var track = document.querySelector(".ticker-track");
  if (track && track.children.length === 1) {
    var copy = track.children[0].cloneNode(true);
    copy.setAttribute("aria-hidden", "true");
    var copyLinks = copy.querySelectorAll("a");
    for (var c = 0; c < copyLinks.length; c++) copyLinks[c].setAttribute("tabindex", "-1");
    track.appendChild(copy);
  }

  /* ---------- buttons lean towards the pointer ---------- */
  if (motionOK() && window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    var buttons = document.querySelectorAll(".btn");
    for (var m = 0; m < buttons.length; m++) {
      (function (el) {
        el.addEventListener("mousemove", function (e) {
          var rect = el.getBoundingClientRect();
          var dx = e.clientX - (rect.left + rect.width / 2);
          var dy = e.clientY - (rect.top + rect.height / 2);
          el.style.translate = (dx * 0.18).toFixed(1) + "px " + (dy * 0.3).toFixed(1) + "px";
        });
        el.addEventListener("mouseleave", function () { el.style.translate = "0px 0px"; });
      })(buttons[m]);
    }
  }

  /* ---------- shelf: sideways cue only while the row overflows, gone once it has been scrolled ---------- */
  var shelves = Array.prototype.slice.call(document.querySelectorAll(".shelf"));
  function shelfHost(sh) { return sh.closest(".group") || sh; }
  function checkShelves() {
    shelves.forEach(function (sh) { shelfHost(sh).classList.toggle("has-overflow", sh.scrollWidth > sh.clientWidth + 4); });
  }
  shelves.forEach(function (sh) {
    sh.addEventListener("scroll", function () { shelfHost(sh).classList.toggle("is-scrolled", sh.scrollLeft > 24); }, { passive: true });
  });
  checkShelves();
  window.addEventListener("resize", checkShelves);

  var year = document.getElementById("year");
  if (year) year.textContent = String(new Date().getFullYear());
})();
