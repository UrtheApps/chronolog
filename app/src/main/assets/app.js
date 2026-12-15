(function () {
  "use strict";
  var KEY = "watched", native = window.ChronologStore, catalog = window.CATALOG;
  var percent = window.Chronolog.percent;

  function load() {
    try {
      var raw = native ? native.load() : localStorage.getItem(KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) { return []; }
  }
  function save() {
    var raw = JSON.stringify(model.serialize());
    try { if (native) native.save(raw); else localStorage.setItem(KEY, raw); } catch (e) { /* private mode */ }
  }

  var model = window.Chronolog.createModel(catalog, load());
  var view = document.getElementById("view"), toast = document.getElementById("toast");
  var open = {}, scrolls = {}, route = null, toastTimer = 0, undo = null;

  // ---------- small helpers ----------
  function el(tag, attrs) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === "class") node.className = v;
      else if (k === "text") node.textContent = v;
      else if (k.slice(0, 2) === "on") node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v === true ? "" : v);
    });
    for (var i = 2; i < arguments.length; i++) if (arguments[i]) node.append(arguments[i]);
    return node;
  }
  function count(s) { return s.done + " of " + s.total; }
  // One cell per list of ids, each as wide as the others and filled by its own progress.
  function gauge(cells) {
    var node = el("span", { class: "bar", "aria-hidden": "true" });
    cells.forEach(function (ids) {
      var fill = el("b");
      fill.style.width = model.stats(ids).ratio * 100 + "%";
      node.append(el("i", {}, fill));
    });
    return node;
  }
  function seasonsOf(g) {
    var series = catalog.series.find(function (s) { return s.id === g.id; });
    return series ? series.seasons.map(function (season) {
      return season.episodes.map(function (ep) { return ep.id; });
    }) : [g.ids];
  }
  function groupOf(id) { return model.groups.find(function (g) { return g.id === id; }); }
  function stopTitle(stop) {
    return stop.kind === "movie" ? model.items[stop.items[0]].title : groupOf(stop.series).name;
  }

  // ---------- changes ----------
  function change(ids, value, message) {
    var changed = model.set(ids, value);
    if (!changed.length) return;
    save();
    refresh();
    if (message) showToast(message, function () { model.set(changed, !value); save(); refresh(); });
    else hideToast();
  }
  function showToast(message, onUndo) {
    toast.firstElementChild.textContent = message;
    undo = onUndo;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, 7000);
  }
  function hideToast() { toast.hidden = true; undo = null; }
  toast.lastElementChild.addEventListener("click", function () { var u = undo; hideToast(); if (u) u(); });

  // ---------- shared pieces ----------
  // Each live part registers an updater, so a tap changes the numbers without rebuilding the list.
  var updaters = [];
  function live(fn) { updaters.push(fn); fn(); }
  function refresh() { updaters.forEach(function (fn) { fn(); }); }

  var rowCount = 0;
  function itemRow(id) {
    var item = model.items[id];
    var code = item.seriesId === "MOV" ? catalog.timeline[model.stopOf[id]].year : item.code;
    var key = "s-" + (++rowCount);
    var about = el("p", { class: "about", id: key, hidden: true, text: catalog.synopses[id] });
    var more = el("button", {
      type: "button", class: "more", "aria-expanded": "false", "aria-controls": key, "aria-label": "Synopsis of " + item.title,
      onclick: function () {
        about.hidden = !about.hidden;
        more.setAttribute("aria-expanded", !about.hidden);
      }
    }, el("span", { class: "chev", "aria-hidden": "true" }));
    var row = el("button", {
      type: "button", class: "item", role: "checkbox",
      onclick: function () { change([id], !model.isWatched(id)); }
    },
      el("span", { class: "tick", "aria-hidden": "true" }),
      el("span", { class: "item-title", text: item.title }),
      el("span", { class: "code", text: code }));
    live(function () { row.setAttribute("aria-checked", model.isWatched(id)); });
    return el("div", { class: "entry" }, row, more, about);
  }

  function fold(key, ids, head, note, startOpen) {
    if (!(key in open)) open[key] = !!startOpen;
    var body = el("div", { class: "fold-body", id: "b-" + key });
    var pct = el("span", { class: "pct" }), meter = el("span", { class: "meter" });
    var toggle = el("button", {
      type: "button", class: "fold-head", "aria-controls": "b-" + key,
      onclick: function () { open[key] = !open[key]; draw(); }
    }, head, pct, meter, el("span", { class: "chev", "aria-hidden": "true" }));
    var built = false;
    function draw() {
      toggle.setAttribute("aria-expanded", open[key]);
      body.hidden = !open[key];
      if (open[key] && !built) {
        built = true;
        if (note) body.append(el("p", { class: "note", text: note }));
        if (ids.length > 1) {
          var all = el("button", {
            type: "button", class: "all",
            onclick: function () {
              var s = model.stats(ids), value = s.done < s.total;
              change(ids, value, value ? "Marked all as watched" : "Marked all as not watched");
            }
          });
          live(function () {
            var s = model.stats(ids);
            all.textContent = s.done < s.total ? "Mark all watched" : "Clear all";
          });
          body.append(all);
        }
        ids.forEach(function (id) { body.append(itemRow(id)); });
      }
    }
    var section = el("section", { class: "fold", id: "f-" + key }, toggle, body);
    live(function () {
      var s = model.stats(ids);
      pct.textContent = percent(s);
      if (ids.length > 1) meter.replaceChildren(gauge([ids]), el("span", { class: "count", text: count(s) }));
      section.classList.toggle("done", s.done === s.total);
    });
    draw();
    return section;
  }

  // ---------- course chart ----------
  function svg(tag, attrs) {
    var node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    Object.keys(attrs).forEach(function (k) { node.setAttribute(k, attrs[k]); });
    return node;
  }
  function courseChart() {
    // Walk a spiral in tiny steps and drop a star each time another equal length is covered.
    var C = 180, R0 = 74, R1 = 168, TURNS = 2.75, STEPS = 4000, total = catalog.timeline.length;
    function at(t) {
      var r = R0 + (R1 - R0) * t, angle = -Math.PI / 2 + t * TURNS * 2 * Math.PI;
      return [C + r * Math.cos(angle), C + r * Math.sin(angle)];
    }
    var path = [at(0)], lengths = [0];
    for (var i = 1; i <= STEPS; i++) {
      var p = at(i / STEPS), q = path[i - 1];
      path.push(p);
      lengths.push(lengths[i - 1] + Math.hypot(p[0] - q[0], p[1] - q[1]));
    }
    var end = lengths[STEPS], points = [], step = 0;
    for (var n = 0; n < total; n++) {
      while (step < STEPS && lengths[step] < end * n / (total - 1)) step++;
      points.push(path[step]);
    }
    function line(list) { return "M" + list.map(function (p) { return p[0].toFixed(1) + "," + p[1].toFixed(1); }).join("L"); }

    var node = svg("svg", { "class": "chart", viewBox: "0 0 360 360", "aria-hidden": "true" });
    var travelled = svg("path", { "class": "travelled" });
    node.append(svg("path", { "class": "course", d: line(path.filter(function (_, k) { return k % 20 === 0; })) }), travelled);
    var stars = catalog.timeline.map(function (stop, k) {
      var star = svg("circle", { cx: points[k][0], cy: points[k][1], r: stop.kind === "movie" ? 5 : 3.2 });
      node.append(star);
      return star;
    });
    var here = svg("circle", { "class": "here", r: 9 });
    node.append(here);
    return {
      node: node,
      update: function () {
        var next = model.next(), now = next ? model.stopOf[next] : -1;
        stars.forEach(function (star, k) {
          var r = model.stats(catalog.timeline[k].items).ratio;
          star.setAttribute("class", "star" + (r === 1 ? " full" : r > 0 ? " some" : "") + (k === now ? " now" : ""));
        });
        travelled.setAttribute("d", line(points.slice(0, now < 0 ? total : now + 1)));
        here.style.display = now < 0 ? "none" : "";
        if (now >= 0) { here.setAttribute("cx", points[now][0]); here.setAttribute("cy", points[now][1]); }
      }
    };
  }

  // ---------- screens ----------
  function progressScreen() {
    var big = el("p", { class: "big" }), sub = el("p", { class: "sub center" });
    var chart = courseChart();
    live(function () {
      var s = model.overall();
      big.textContent = percent(s, 1);
      sub.textContent = count(s) + " episodes and movies watched";
      chart.update();
    });

    var next = el("section", { class: "next", "aria-label": "Up next" });
    live(function () {
      var id = model.next();
      if (!id) {
        next.replaceChildren(el("h2", { text: "All caught up" }),
          el("p", { class: "next-meta", text: "You have watched everything in the timeline." }));
        return;
      }
      var item = model.items[id], stop = catalog.timeline[model.stopOf[id]];
      next.replaceChildren(
        el("h2", { text: "Up next" }),
        el("p", { class: "next-title", text: item.title }),
        el("p", { class: "next-meta", text: (item.seriesId === "MOV" ? "Movie" : item.series + ", " + item.code) + ". Set in " + stop.year + "." }),
        el("p", { class: "next-about", text: catalog.synopses[id] }),
        el("div", { class: "actions" },
          el("button", { type: "button", class: "primary", text: "Mark watched",
            onclick: function () { change([id], true, "Watched " + item.title); } }),
          el("a", { class: "secondary", href: "#/timeline", text: "See in timeline",
            onclick: function () { jumpTo = model.stopOf[id]; } })));
    });

    var list = el("div", { class: "series-list" });
    model.groups.forEach(function (g) {
      var pct = el("span", { class: "pct" }), meter = el("span", { class: "meter" });
      var link = el("a", { class: "series", href: "#/series/" + g.id },
        el("span", { class: "name", text: g.name }), pct, meter);
      live(function () {
        var s = model.stats(g.ids);
        pct.textContent = percent(s);
        meter.replaceChildren(gauge(seasonsOf(g)), el("span", { class: "count", text: count(s) }));
        link.classList.toggle("done", s.done === s.total);
      });
      list.append(link);
    });
    view.append(el("h1", { class: "brand", text: "Chronolog" }), 
      el("a", { class: "scope", href: "#/timeline", "aria-label": "Open the timeline" },
        chart.node, el("div", { class: "readout" }, big)), sub, next,
      el("h2", { class: "section", text: "By series" }), list);
  }

  var jumpTo = null;
  function scrollToStop(i) {
    var target = document.getElementById("f-t" + i);
    if (target) target.scrollIntoView({ block: "start" });
  }
  function timelineScreen() {
    var now = model.next(), current = now ? model.stopOf[now] : -1;
    view.append(el("h1", { text: "Timeline" }),
      el("p", { class: "sub", text: "Everything in the order it happens." }));
    if (now) view.append(el("button", { type: "button", class: "jump", text: "Go to up next",
      onclick: function () {
        var id = model.next();
        if (!id) return;
        var i = model.stopOf[id], head = document.querySelector("#f-t" + i + " .fold-head");
        if (head.getAttribute("aria-expanded") === "false") head.click();
        scrollToStop(i);
      } }));
    var route = el("div", { class: "route" });
    view.append(route);
    catalog.timeline.forEach(function (stop, i) {
      var head = el("span", { class: "head" },
        el("span", { class: "year", text: stop.year }),
        el("span", { class: "name", text: stopTitle(stop) }),
        el("span", { class: "label", text: stop.kind === "movie" ? "Movie" : stop.label }));
      if (i === jumpTo) open["t" + i] = true;
      var section = fold("t" + i, stop.items, head, stop.note, i === current);
      live(function () {
        var id = model.next();
        section.classList.toggle("now", !!id && model.stopOf[id] === i);
      });
      route.append(section);
    });
  }

  function seriesScreen(id) {
    var g = groupOf(id);
    if (!g) { location.replace("#/"); return; }
    var pct = el("p", { class: "big small" }), sub = el("p", { class: "sub" }), meter = el("div", { class: "wide" });
    live(function () {
      var s = model.stats(g.ids);
      pct.textContent = percent(s);
      sub.textContent = count(s) + (id === "MOV" ? " movies watched" : " episodes watched");
      meter.replaceChildren(gauge(seasonsOf(g)));
    });
    view.append(el("a", { class: "back", href: "#/", text: "All series",
      onclick: function (e) { if (history.length > 1) { e.preventDefault(); history.back(); } } }),
      el("h1", { text: g.name }), pct, sub, meter);
    if (id === "MOV") {
      view.append(el("div", { class: "plain" }));
      g.ids.forEach(function (m) { view.lastChild.append(itemRow(m)); });
      return;
    }
    var series = catalog.series.find(function (s) { return s.id === id; });
    var firstOpen = series.seasons.findIndex(function (season) {
      return season.episodes.some(function (ep) { return !model.isWatched(ep.id); });
    });
    series.seasons.forEach(function (season, i) {
      var ids = season.episodes.map(function (ep) { return ep.id; });
      view.append(fold(id + "-" + season.n, ids,
        el("span", { class: "head" }, el("span", { class: "name", text: season.label })), null, i === firstOpen));
    });
  }

  // ---------- routing ----------
  function render() {
    var next = location.hash.replace(/^#/, "") || "/";
    if (route !== null) scrolls[route] = window.scrollY;
    var changed = next !== route;
    route = next;
    updaters = [];
    view.replaceChildren();
    var parts = next.split("/");
    if (parts[1] === "timeline") timelineScreen();
    else if (parts[1] === "series") seriesScreen(parts[2]);
    else progressScreen();
    document.querySelectorAll("#tabs a").forEach(function (a) {
      var on = a.getAttribute("href") === (parts[1] === "timeline" ? "#/timeline" : "#/");
      if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    if (parts[1] === "timeline" && jumpTo !== null) { scrollToStop(jumpTo); jumpTo = null; }
    else window.scrollTo(0, scrolls[next] || 0);
    if (changed) view.focus({ preventScroll: true });
  }
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  window.addEventListener("hashchange", render);
  render();
})();
