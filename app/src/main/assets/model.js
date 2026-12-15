// Watch progress: no page code here, so it can be tested on its own.
(function (root) {
  "use strict";

  function createModel(catalog, initial) {
    var items = {}, groups = [], stopOf = {}, watched = new Set();

    catalog.series.forEach(function (series) {
      var ids = [];
      series.seasons.forEach(function (season) {
        season.episodes.forEach(function (ep) {
          var parts = ep.parts || 1;
          items[ep.id] = {
            id: ep.id, title: ep.title, weight: parts, seriesId: series.id, series: series.name,
            code: season.n === 0 ? "Pilot" : "S" + season.n + " E" + ep.e + (parts > 1 ? "–" + (ep.e + parts - 1) : "")
          };
          ids.push(ep.id);
        });
      });
      groups.push({ id: series.id, name: series.name, ids: ids });
    });
    var movieIds = catalog.movies.map(function (m) {
      items[m.id] = { id: m.id, title: m.title, weight: 1, seriesId: "MOV", series: "Movies", code: "Movie" };
      return m.id;
    });
    groups.push({ id: "MOV", name: "Movies", ids: movieIds });

    var order = [];
    catalog.timeline.forEach(function (stop, i) {
      stop.items.forEach(function (id) { stopOf[id] = i; order.push(id); });
    });
    (initial || []).forEach(function (id) { if (items[id]) watched.add(id); });

    function stats(ids) {
      var done = 0, total = 0;
      ids.forEach(function (id) {
        total += items[id].weight;
        if (watched.has(id)) done += items[id].weight;
      });
      return { done: done, total: total, ratio: total ? done / total : 0 };
    }

    return {
      items: items, groups: groups, order: order, stopOf: stopOf,
      isWatched: function (id) { return watched.has(id); },
      set: function (ids, value) {
        // Returns the ids that really changed, so a change can be undone exactly.
        return ids.filter(function (id) {
          if (watched.has(id) === value) return false;
          if (value) watched.add(id); else watched.delete(id);
          return true;
        });
      },
      stats: stats,
      overall: function () { return stats(order); },
      next: function () { return order.find(function (id) { return !watched.has(id); }) || null; },
      serialize: function () { return order.filter(function (id) { return watched.has(id); }); }
    };
  }

  // Rounds down, so 100% only ever means finished, and a first episode never reads as 0%.
  function percent(stat, decimals) {
    if (!stat.done) return "0%";
    if (stat.done === stat.total) return "100%";
    var scale = Math.pow(10, decimals || 0);
    var value = Math.floor(stat.done * 100 * scale / stat.total) / scale;
    return value === 0 ? "<" + 1 / scale + "%" : value.toFixed(decimals || 0) + "%";
  }

  root.Chronolog = { createModel: createModel, percent: percent };
  if (typeof module !== "undefined") module.exports = root.Chronolog;
})(typeof window !== "undefined" ? window : globalThis);
