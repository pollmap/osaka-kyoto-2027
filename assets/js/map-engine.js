/**
 * TripMapEngine v3 — MapLibre GL JS v4.7.1 persistent navigation map engine
 * for the 2027 Osaka · Kyoto · Nara 100dvh family travel navigation web app.
 *
 * Styles (0 API keys):
 *   - 'vector'    : OpenFreeMap Bright (Retina crisp vector tiles)
 *   - 'satellite' : Esri World Imagery + Esri World Boundaries & Places
 *
 * v3 Rail Palette (no orange):
 *   - day1: #1D4ED8 | day2: #0F766E | day3: #BE123C | day4: #334155
 *
 * Public API:
 *   new window.TripMapEngine(containerEl, callbacks)
 *   - callbacks: { onStopClick(stopId, dayId), onFoodClick(foodId), onTourStep(stop, idx, total), onTourEnd(), onModeChange(mode) }
 *   - setStyleMode('vector' | 'satellite') / getStyleMode()
 *   - renderOverview(overviewData, daysArrayOrFilter)
 *   - renderDay(dayObj, allFoods, layerState = { showMeals: false, showSnacks: false })
 *   - focusStep(stopId, opts = { fitLeg: true, animateBeacon: true, openPopup: false })
 *   - renderDiningMap(allFoods, filteredFoods)
 *   - applyPreset(presetId, options) / getActivePresetId()
 *   - setFoodLayers({ showMeals, showSnacks })
 *   - focusStop(stopId, opts)
 *   - focusFood(foodId)
 *   - fitCurrent()
 *   - startTour() / stopTour() / isTourRunning()
 *   - resize() / destroy()
 */
(function (global) {
  'use strict';

  var VECTOR_STYLE_URL = 'https://tiles.openfreemap.org/styles/bright';
  var ESRI_IMAGERY_TILES =
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
  var ESRI_LABELS_TILES =
    'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}';

  var DAY_PALETTE = {
    day1: '#1D4ED8',
    day2: '#0F766E',
    day3: '#BE123C',
    day4: '#334155'
  };

  var DEFAULT_CENTER = [135.5023, 34.6851]; // Osaka Hommachi
  var DEFAULT_ZOOM = 10.6;
  var PC_DAY_FIT_PADDING = { top: 84, bottom: 168, left: 56, right: 88 };
  var PC_LEG_FIT_PADDING = { top: 96, bottom: 196, left: 72, right: 96 };
  var OVERVIEW_FIT_PADDING = { top: 72, bottom: 64, left: 44, right: 44 };
  var DINING_FIT_PADDING = { top: 78, bottom: 64, left: 44, right: 44 };

  var OVERVIEW_PIN_OFFSETS = {
    'pin-umeda': [-10, -20],
    'pin-hotel': [-14, -14],
    'pin-castle': [14, -16],
    'pin-namba': [-12, -12],
    'pin-harukas': [12, -10],
    'pin-kyoto': [-12, -14],
    'pin-fushimi': [10, -10],
    'pin-kiyomizu': [14, -18]
  };

  var TOUR_INTERVAL_MS = 3200;
  var BEACON_DURATION_MS = 1100;
  var BEACON_HOLD_MS = 260;
  var ZOOM_LABEL_THRESHOLD = 12.2;
  var OVERVIEW_LABEL_THRESHOLD = 11.4;
  var PRESET_FIT_DURATION = 650;
  var LEG_FIT_DURATION = 650;
  var EASE_FOCUS_DURATION = 580;

  var TRACK_SOURCE_ID = 'tmap-tracks-source';
  var ACTIVE_LEG_SOURCE_ID = 'tmap-active-leg-source';
  var BEACON_SOURCE_ID = 'tmap-beacon-source';

  function createSatelliteStyle() {
    return {
      version: 8,
      name: 'Esri World Imagery Hybrid',
      sources: {
        'esri-world-imagery': {
          type: 'raster',
          tiles: [ESRI_IMAGERY_TILES],
          tileSize: 256,
          maxzoom: 19,
          attribution:
            'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics'
        },
        'esri-reference-places': {
          type: 'raster',
          tiles: [ESRI_LABELS_TILES],
          tileSize: 256,
          maxzoom: 19
        }
      },
      layers: [
        {
          id: 'esri-world-imagery-layer',
          type: 'raster',
          source: 'esri-world-imagery',
          minzoom: 0,
          maxzoom: 22
        },
        {
          id: 'esri-reference-places-layer',
          type: 'raster',
          source: 'esri-reference-places',
          minzoom: 0,
          maxzoom: 22,
          paint: {
            'raster-opacity': 0.92
          }
        }
      ]
    };
  }

  function escapeHtml(value) {
    if (value === null || value === undefined) {
      return '';
    }
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function toFiniteNumber(value) {
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }
    if (typeof value === 'string' && value.trim() !== '') {
      var parsed = Number(value);
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }
    return null;
  }

  function extractLngLat(item) {
    if (!item || typeof item !== 'object') {
      return null;
    }
    var lng = toFiniteNumber(item.lng !== undefined ? item.lng : item.lon);
    var lat = toFiniteNumber(item.lat);
    if (lng !== null && lat !== null) {
      return [lng, lat];
    }
    if (Array.isArray(item.coords) && item.coords.length >= 2) {
      var cLng = toFiniteNumber(item.coords[0]);
      var cLat = toFiniteNumber(item.coords[1]);
      if (cLng !== null && cLat !== null) {
        return [cLng, cLat];
      }
    }
    return null;
  }

  function sanitizeLineCoords(coords) {
    if (!Array.isArray(coords)) {
      return [];
    }
    var out = [];
    for (var i = 0; i < coords.length; i++) {
      var pt = coords[i];
      if (Array.isArray(pt) && pt.length >= 2) {
        var lng = toFiniteNumber(pt[0]);
        var lat = toFiniteNumber(pt[1]);
        if (lng !== null && lat !== null) {
          out.push([lng, lat]);
        }
      }
    }
    return out;
  }

  function normalizeDayKey(dayVal) {
    if (dayVal === null || dayVal === undefined || dayVal === '') {
      return 'all';
    }
    var str = String(dayVal).trim().toLowerCase();
    if (str === 'all') {
      return 'all';
    }
    if (/^[1-9]\d*$/.test(str)) {
      return 'day' + str;
    }
    return str;
  }

  function getDayColor(dayVal, fallbackColor) {
    var key = normalizeDayKey(dayVal);
    if (DAY_PALETTE[key]) {
      return DAY_PALETTE[key];
    }
    return fallbackColor || DAY_PALETTE.day1;
  }

  function matchesDayFilter(itemDay, dayFilter) {
    if (!dayFilter || dayFilter === 'all') {
      return true;
    }
    if (Array.isArray(itemDay)) {
      for (var i = 0; i < itemDay.length; i++) {
        if (normalizeDayKey(itemDay[i]) === dayFilter) {
          return true;
        }
      }
      return false;
    }
    return normalizeDayKey(itemDay) === dayFilter;
  }

  function distMeters(a, b) {
    if (!a || !b) {
      return Infinity;
    }
    var meanLatRad = ((a[1] + b[1]) * 0.5 * Math.PI) / 180;
    var dy = (b[1] - a[1]) * 111320;
    var dx = (b[0] - a[0]) * 111320 * Math.cos(meanLatRad);
    return Math.sqrt(dx * dx + dy * dy);
  }

  function closestVertexIndex(coords, target) {
    var bestIdx = 0;
    var bestDist = Infinity;
    for (var i = 0; i < coords.length; i++) {
      var d = distMeters(coords[i], target);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    return { index: bestIdx, dist: bestDist };
  }

  function slicePolyline(coords, fromIdx, toIdx) {
    var out = [];
    if (fromIdx <= toIdx) {
      for (var i = fromIdx; i <= toIdx; i++) {
        out.push(coords[i]);
      }
    } else {
      for (var j = fromIdx; j >= toIdx; j--) {
        out.push(coords[j]);
      }
    }
    return out;
  }

  function polylineLengthMeters(coords) {
    var sum = 0;
    for (var i = 1; i < coords.length; i++) {
      sum += distMeters(coords[i - 1], coords[i]);
    }
    return sum;
  }

  function buildSmoothArcCoords(startPt, endPt) {
    var steps = 24;
    var dx = endPt[0] - startPt[0];
    var dy = endPt[1] - startPt[1];
    var len = Math.sqrt(dx * dx + dy * dy);
    if (len < 1e-7) {
      return [startPt, endPt];
    }
    // Gentle perpendicular curve (6% bow) for visual clarity when no rail track exists
    var midLng = (startPt[0] + endPt[0]) * 0.5 - dy * 0.06;
    var midLat = (startPt[1] + endPt[1]) * 0.5 + dx * 0.06;
    var pts = [];
    for (var i = 0; i <= steps; i++) {
      var t = i / steps;
      var inv = 1 - t;
      pts.push([
        inv * inv * startPt[0] + 2 * inv * t * midLng + t * t * endPt[0],
        inv * inv * startPt[1] + 2 * inv * t * midLat + t * t * endPt[1]
      ]);
    }
    return pts;
  }

  function closestVertexIndexWithBias(coords, target, minIdx) {
    var bestIdx = 0;
    var bestDist = Infinity;
    for (var i = 0; i < coords.length; i++) {
      var d = distMeters(coords[i], target);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    if (typeof minIdx === 'number' && minIdx > 0) {
      for (var j = minIdx; j < coords.length; j++) {
        var dj = distMeters(coords[j], target);
        if (dj <= bestDist + 35) {
          return { index: j, dist: dj };
        }
      }
    }
    return { index: bestIdx, dist: bestDist };
  }

  function findClosestTrackJunction(coordsA, coordsB, minIdxA) {
    var bestA = 0;
    var bestB = 0;
    var bestDist = Infinity;
    for (var i = 0; i < coordsA.length; i++) {
      for (var j = 0; j < coordsB.length; j++) {
        var d = distMeters(coordsA[i], coordsB[j]);
        if (d < bestDist) {
          bestDist = d;
          bestA = i;
          bestB = j;
        }
      }
    }
    if (typeof minIdxA === 'number' && minIdxA > 0) {
      for (var ai = minIdxA; ai < coordsA.length; ai++) {
        for (var bj = 0; bj < coordsB.length; bj++) {
          var da = distMeters(coordsA[ai], coordsB[bj]);
          if (da <= bestDist + 35) {
            return { indexA: ai, indexB: bj, dist: da };
          }
        }
      }
    }
    return { indexA: bestA, indexB: bestB, dist: bestDist };
  }

  function stitchOrderedTracks(startPt, endPt, validTracks) {
    if (!Array.isArray(validTracks) || validTracks.length < 2) {
      return null;
    }
    var n = validTracks.length;
    var entryIndices = new Array(n);
    var exitIndices = new Array(n);

    var startSnap = closestVertexIndex(validTracks[0].coords, startPt);
    if (startSnap.dist > 2800) {
      return null;
    }
    entryIndices[0] = startSnap.index;

    for (var k = 0; k < n - 1; k++) {
      var minExit = k === 0 ? entryIndices[0] : entryIndices[k];
      var junc = findClosestTrackJunction(
        validTracks[k].coords,
        validTracks[k + 1].coords,
        minExit
      );
      if (junc.dist > 2200) {
        return null;
      }
      exitIndices[k] = junc.indexA;
      entryIndices[k + 1] = junc.indexB;
    }

    var endSnap = closestVertexIndexWithBias(
      validTracks[n - 1].coords,
      endPt,
      entryIndices[n - 1]
    );
    if (endSnap.dist > 2800) {
      return null;
    }
    exitIndices[n - 1] = endSnap.index;

    var stitched = [];
    function appendCoord(pt) {
      if (
        stitched.length === 0 ||
        distMeters(stitched[stitched.length - 1], pt) > 4
      ) {
        stitched.push(pt);
      }
    }

    if (distMeters(startPt, validTracks[0].coords[entryIndices[0]]) > 35) {
      appendCoord(startPt);
    }

    for (var t = 0; t < n; t++) {
      var seg = slicePolyline(validTracks[t].coords, entryIndices[t], exitIndices[t]);
      for (var p = 0; p < seg.length; p++) {
        appendCoord(seg[p]);
      }
    }

    if (
      distMeters(validTracks[n - 1].coords[exitIndices[n - 1]], endPt) > 35
    ) {
      appendCoord(endPt);
    }

    return stitched.length >= 2 ? stitched : null;
  }

  function extractActiveLegCoords(startPt, endPt, dayTracks, preferredMode, hasExplicitOrder) {
    var validTracks = [];
    if (Array.isArray(dayTracks)) {
      for (var i = 0; i < dayTracks.length; i++) {
        var coords = sanitizeLineCoords(dayTracks[i] && dayTracks[i].coords);
        if (coords.length >= 2) {
          validTracks.push({
            mode: dayTracks[i].mode === 'walk' ? 'walk' : 'rail',
            coords: coords
          });
        }
      }
    }

    if (validTracks.length === 0) {
      return buildSmoothArcCoords(startPt, endPt);
    }

    // 0. Explicit ordered legTracks multi-segment stitching (prevents skipping walk transfers or diagonal shortcuts)
    if (hasExplicitOrder && validTracks.length >= 2) {
      var orderedCoords = stitchOrderedTracks(startPt, endPt, validTracks);
      if (orderedCoords && orderedCoords.length >= 2) {
        return orderedCoords;
      }
    }

    // 1. Check direct single-track match first (650m threshold avoids false matches across transfer legs)
    var bestSingle = null;
    var bestSingleScore = Infinity;
    for (var t = 0; t < validTracks.length; t++) {
      var tr = validTracks[t];
      var nearStart = closestVertexIndex(tr.coords, startPt);
      var nearEnd = closestVertexIndexWithBias(tr.coords, endPt, nearStart.index);
      if (nearStart.dist <= 650 && nearEnd.dist <= 650 && nearStart.index !== nearEnd.index) {
        var modePenalty = preferredMode && tr.mode !== preferredMode ? 500 : 0;
        var score = nearStart.dist + nearEnd.dist + modePenalty;
        if (score < bestSingleScore) {
          bestSingleScore = score;
          bestSingle = slicePolyline(tr.coords, nearStart.index, nearEnd.index);
        }
      }
    }
    if (bestSingle && bestSingle.length >= 2) {
      var stitchedSingle = bestSingle.slice();
      if (distMeters(startPt, stitchedSingle[0]) > 35) {
        stitchedSingle.unshift(startPt);
      }
      if (distMeters(endPt, stitchedSingle[stitchedSingle.length - 1]) > 35) {
        stitchedSingle.push(endPt);
      }
      return stitchedSingle;
    }

    // 2. Multi-track transfer graph (Dijkstra over anchor vertices of the day's tracks)
    // Supports 2-3 track chains such as Nankai + Midosuji, Midosuji + JR Kyoto + JR Nara, Kintetsu + JR Loop
    var anchorIndicesPerTrack = [];
    for (var a = 0; a < validTracks.length; a++) {
      var set = {};
      var trA = validTracks[a].coords;
      set[0] = true;
      set[trA.length - 1] = true;
      set[closestVertexIndex(trA, startPt).index] = true;
      set[closestVertexIndex(trA, endPt).index] = true;
      // Add closest junction vertices to every other track's endpoints
      for (var b = 0; b < validTracks.length; b++) {
        if (a === b) {
          continue;
        }
        var trB = validTracks[b].coords;
        var jStart = closestVertexIndex(trA, trB[0]);
        if (jStart.dist <= 2200) {
          set[jStart.index] = true;
        }
        var jEnd = closestVertexIndex(trA, trB[trB.length - 1]);
        if (jEnd.dist <= 2200) {
          set[jEnd.index] = true;
        }
      }
      var sorted = Object.keys(set)
        .map(Number)
        .sort(function (x, y) {
          return x - y;
        });
      anchorIndicesPerTrack.push(sorted);
    }

    // Build graph nodes: 0 = START, 1 = END, 2..N = track anchor vertices
    var nodes = [
      { type: 'start', pt: startPt },
      { type: 'end', pt: endPt }
    ];
    var adj = [[], []];
    var trackNodeIds = [];

    for (var ti = 0; ti < validTracks.length; ti++) {
      var anchors = anchorIndicesPerTrack[ti];
      var ids = [];
      for (var ai = 0; ai < anchors.length; ai++) {
        var vIdx = anchors[ai];
        var nodeId = nodes.length;
        nodes.push({
          type: 'track',
          trackIdx: ti,
          vertexIdx: vIdx,
          pt: validTracks[ti].coords[vIdx]
        });
        adj.push([]);
        ids.push(nodeId);
      }
      trackNodeIds.push(ids);

      // Connect consecutive anchors along the same track (bidirectional)
      for (var k = 1; k < ids.length; k++) {
        var uId = ids[k - 1];
        var vId = ids[k];
        var segCoords = slicePolyline(
          validTracks[ti].coords,
          nodes[uId].vertexIdx,
          nodes[vId].vertexIdx
        );
        var segLen = Math.max(1, polylineLengthMeters(segCoords));
        var modeWeight =
          preferredMode && validTracks[ti].mode !== preferredMode ? segLen * 1.15 : segLen;
        adj[uId].push({ to: vId, weight: modeWeight, coords: segCoords });
        adj[vId].push({
          to: uId,
          weight: modeWeight,
          coords: segCoords.slice().reverse()
        });
      }
    }

    // Connect START/END and cross-track transfer edges
    var ENDPOINT_SNAP_M = 2800;
    var TRANSFER_SNAP_M = 2200;

    for (var n = 2; n < nodes.length; n++) {
      var dS = distMeters(startPt, nodes[n].pt);
      if (dS <= ENDPOINT_SNAP_M) {
        adj[0].push({ to: n, weight: dS * 1.3, coords: [startPt, nodes[n].pt] });
      }
      var dE = distMeters(nodes[n].pt, endPt);
      if (dE <= ENDPOINT_SNAP_M) {
        adj[n].push({ to: 1, weight: dE * 1.3, coords: [nodes[n].pt, endPt] });
      }
    }

    for (var n1 = 2; n1 < nodes.length; n1++) {
      for (var n2 = n1 + 1; n2 < nodes.length; n2++) {
        if (nodes[n1].trackIdx === nodes[n2].trackIdx) {
          continue;
        }
        var dT = distMeters(nodes[n1].pt, nodes[n2].pt);
        if (dT <= TRANSFER_SNAP_M) {
          var transferCost = dT * 1.6 + 320;
          adj[n1].push({ to: n2, weight: transferCost, coords: [nodes[n1].pt, nodes[n2].pt] });
          adj[n2].push({ to: n1, weight: transferCost, coords: [nodes[n2].pt, nodes[n1].pt] });
        }
      }
    }

    // Dijkstra (graph has at most 40 nodes, instant execution)
    var distArr = new Array(nodes.length);
    var visited = new Array(nodes.length);
    var prevNode = new Array(nodes.length);
    var prevEdge = new Array(nodes.length);
    for (var d = 0; d < nodes.length; d++) {
      distArr[d] = Infinity;
      visited[d] = false;
      prevNode[d] = -1;
      prevEdge[d] = null;
    }
    distArr[0] = 0;

    for (var step = 0; step < nodes.length; step++) {
      var bestU = -1;
      var bestD = Infinity;
      for (var q = 0; q < nodes.length; q++) {
        if (!visited[q] && distArr[q] < bestD) {
          bestD = distArr[q];
          bestU = q;
        }
      }
      if (bestU === -1 || bestU === 1) {
        break;
      }
      visited[bestU] = true;
      var edges = adj[bestU];
      for (var e = 0; e < edges.length; e++) {
        var edge = edges[e];
        var cand = distArr[bestU] + edge.weight;
        if (cand < distArr[edge.to]) {
          distArr[edge.to] = cand;
          prevNode[edge.to] = bestU;
          prevEdge[edge.to] = edge;
        }
      }
    }

    if (prevNode[1] !== -1) {
      var edgeStack = [];
      var cur = 1;
      while (cur !== 0 && prevNode[cur] !== -1) {
        edgeStack.push(prevEdge[cur]);
        cur = prevNode[cur];
      }
      edgeStack.reverse();

      var resultCoords = [];
      for (var s = 0; s < edgeStack.length; s++) {
        var seg = edgeStack[s].coords;
        for (var p = 0; p < seg.length; p++) {
          if (
            resultCoords.length === 0 ||
            distMeters(resultCoords[resultCoords.length - 1], seg[p]) > 4
          ) {
            resultCoords.push(seg[p]);
          }
        }
      }
      if (resultCoords.length >= 2) {
        return resultCoords;
      }
    }

    // 3. Fallback smooth curved arc
    return buildSmoothArcCoords(startPt, endPt);
  }

  function interpolateAlongPolyline(coords, cumDist, targetDist) {
    if (!coords || coords.length === 0) {
      return null;
    }
    if (coords.length === 1 || targetDist <= 0) {
      return coords[0];
    }
    var total = cumDist[cumDist.length - 1];
    if (targetDist >= total || total <= 0) {
      return coords[coords.length - 1];
    }
    for (var i = 1; i < cumDist.length; i++) {
      if (cumDist[i] >= targetDist) {
        var segStart = cumDist[i - 1];
        var segLen = cumDist[i] - segStart;
        var ratio = segLen > 0 ? (targetDist - segStart) / segLen : 0;
        var a = coords[i - 1];
        var b = coords[i];
        return [a[0] + (b[0] - a[0]) * ratio, a[1] + (b[1] - a[1]) * ratio];
      }
    }
    return coords[coords.length - 1];
  }

  function checkWebGLSupport() {
    if (typeof document === 'undefined') {
      return false;
    }
    try {
      var canvas = document.createElement('canvas');
      if (!canvas || typeof canvas.getContext !== 'function') {
        return false;
      }
      var gl =
        canvas.getContext('webgl2') ||
        canvas.getContext('webgl') ||
        canvas.getContext('experimental-webgl');
      return Boolean(gl);
    } catch (_err) {
      return false;
    }
  }

  function classifyPaymentKind(payment) {
    if (!payment) {
      return '';
    }
    if (typeof payment === 'object' && payment.kind) {
      return String(payment.kind).toLowerCase();
    }
    var text = typeof payment === 'object' ? String(payment.label || '') : String(payment);
    if (text.indexOf('현금') !== -1 && text.indexOf('카드') === -1) {
      return 'cash';
    }
    if (text.indexOf('QR') !== -1 || text.indexOf('qr') !== -1) {
      return 'qr';
    }
    if (text.indexOf('무료') !== -1) {
      return 'free';
    }
    return 'card';
  }

  function shortenFoodLabel(name, maxLen) {
    if (!name) {
      return '';
    }
    var clean = String(name).replace(/\s*\([^)]*\)\s*/g, '').trim();
    if (!clean) {
      clean = String(name).trim();
    }
    var limit = maxLen || 10;
    if (clean.length <= limit) {
      return clean;
    }
    return clean.slice(0, limit - 1) + '…';
  }

  function buildPaymentBadgeHtml(payment) {
    if (!payment) {
      return '';
    }
    var label = typeof payment === 'object' ? payment.label || '' : String(payment);
    if (!label) {
      return '';
    }
    var kind = classifyPaymentKind(payment);
    var classes = ['tmap-popup-badge'];
    if (kind === 'cash') {
      classes.push('cash');
    }
    if (kind) {
      classes.push('is-' + escapeHtml(kind));
    }
    return '<span class="' + classes.join(' ') + '">' + escapeHtml(label) + '</span>';
  }

  function buildStopPopupHtml(stop) {
    var numLabel =
      stop.num !== undefined && stop.num !== null ? String(stop.num) : '';
    var titleText = (numLabel ? numLabel + '. ' : '') + (stop.name || stop.shortName || '');

    var html = '<div class="tmap-popup tmap-popup--stop">';
    if (stop.img) {
      html +=
        '<div class="tmap-popup-thumb-wrap"><img class="tmap-popup-thumb" src="' +
        escapeHtml(stop.img) +
        '" alt="' +
        escapeHtml(stop.name || '') +
        '" loading="lazy" /></div>';
    }

    var badgeHtml = buildPaymentBadgeHtml(stop.payment);
    if (badgeHtml) {
      html += badgeHtml;
    }

    html += '<h4 class="tmap-popup-title">' + escapeHtml(titleText) + '</h4>';

    var subParts = [];
    if (stop.time) {
      subParts.push(escapeHtml(stop.time));
    }
    if (stop.area) {
      subParts.push(escapeHtml(stop.area));
    }
    if (subParts.length) {
      html += '<p class="tmap-popup-sub">' + subParts.join(' · ') + '</p>';
    }

    if (stop.summary) {
      html += '<p class="tmap-popup-meta">' + escapeHtml(stop.summary) + '</p>';
    }

    var tipParts = [];
    if (stop.transitFromPrev && stop.transitFromPrev.line) {
      var tr = stop.transitFromPrev;
      var transitText = tr.line;
      if (tr.duration) {
        transitText += ' · ' + tr.duration;
      }
      if (tr.total6p) {
        transitText += ' · 6인 ' + tr.total6p;
      }
      tipParts.push(transitText);
    }
    if (stop.payment && typeof stop.payment === 'object' && stop.payment.detail) {
      tipParts.push(stop.payment.detail);
    }
    if (tipParts.length) {
      html += '<p class="tmap-popup-tip">' + escapeHtml(tipParts.join(' / ')) + '</p>';
    }

    html += '</div>';
    return html;
  }

  function buildFoodPopupHtml(food) {
    var isSnack = food.kind === 'snack';
    var tagText = food.category || (isSnack ? '간식·디저트' : '식당');
    var tagClass = isSnack ? 'tmap-popup-badge snack' : 'tmap-popup-badge';

    var html = '<div class="tmap-popup tmap-popup--food">';

    if (food.img) {
      html +=
        '<div class="tmap-popup-thumb-wrap"><img class="tmap-popup-thumb" src="' +
        escapeHtml(food.img) +
        '" alt="' +
        escapeHtml(food.name || '') +
        '" loading="lazy" /></div>';
    }

    html += '<span class="' + tagClass + '">' + escapeHtml(tagText) + '</span> ';
    html += buildPaymentBadgeHtml(food.payment);

    var titleText = food.name || '';
    if (food.nameJa) {
      titleText += ' (' + food.nameJa + ')';
    }
    html += '<h4 class="tmap-popup-title">' + escapeHtml(titleText) + '</h4>';

    var subParts = [];
    if (food.area) {
      subParts.push(escapeHtml(food.area));
    }
    if (food.price) {
      subParts.push(escapeHtml(food.price));
    }
    if (food.hours) {
      subParts.push(escapeHtml(food.hours));
    }
    if (subParts.length) {
      html += '<p class="tmap-popup-sub">' + subParts.join(' · ') + '</p>';
    }

    if (Array.isArray(food.menus) && food.menus.length > 0) {
      var menuText = food.menus.slice(0, 3).map(escapeHtml).join(' · ');
      html += '<p class="tmap-popup-meta">' + menuText + '</p>';
    }

    var tipParts = [];
    if (food.reviewTip) {
      tipParts.push(food.reviewTip);
    }
    if (food.seating6p) {
      tipParts.push(food.seating6p);
    }
    if (tipParts.length) {
      html += '<p class="tmap-popup-tip">' + escapeHtml(tipParts.join(' · ')) + '</p>';
    }

    if (
      typeof food.googleMapsUrl === 'string' &&
      /^https?:\/\//i.test(food.googleMapsUrl)
    ) {
      html +=
        '<p class="tmap-popup-meta"><a class="tmap-popup-link" href="' +
        escapeHtml(food.googleMapsUrl) +
        '" target="_blank" rel="noopener noreferrer">구글 지도 사진·리뷰 보기 ↗</a></p>';
    }

    html += '</div>';
    return html;
  }

  function buildOverviewPinPopupHtml(pin) {
    var html = '<div class="tmap-popup tmap-popup--overview">';
    if (pin.badge) {
      html += '<span class="tmap-popup-badge">' + escapeHtml(pin.badge) + '</span>';
    }
    html += '<h4 class="tmap-popup-title">' + escapeHtml(pin.name || '') + '</h4>';
    if (pin.sub) {
      html += '<p class="tmap-popup-sub">' + escapeHtml(pin.sub) + '</p>';
    }
    html += '</div>';
    return html;
  }

  function emptyFeatureCollection() {
    return { type: 'FeatureCollection', features: [] };
  }

  /**
   * @param {HTMLElement|string} containerEl
   * @param {Object} [callbacks]
   */
  function TripMapEngine(containerEl, callbacks) {
    if (typeof containerEl === 'string' && typeof document !== 'undefined') {
      this.container =
        document.getElementById(containerEl) || document.querySelector(containerEl);
    } else {
      this.container = containerEl || null;
    }

    var cb = callbacks && typeof callbacks === 'object' ? callbacks : {};
    this.callbacks = {
      onStopClick: typeof cb.onStopClick === 'function' ? cb.onStopClick : null,
      onFoodClick: typeof cb.onFoodClick === 'function' ? cb.onFoodClick : null,
      onTourStep: typeof cb.onTourStep === 'function' ? cb.onTourStep : null,
      onTourEnd: typeof cb.onTourEnd === 'function' ? cb.onTourEnd : null,
      onModeChange: typeof cb.onModeChange === 'function' ? cb.onModeChange : null
    };

    this.map = null;
    this.styleMode = 'vector';
    this.mode = null; // 'overview' | 'day' | 'dining'
    this.overviewData = null;
    this.overviewDays = [];
    this.overviewDayFilter = 'all';
    this.currentDay = null;
    this.allFoods = [];
    this.diningFoods = [];
    this.layerState = { showMeals: false, showSnacks: false };
    this.forcedFoodIds = new Set();

    this.activeStopId = null;
    this.activeFoodId = null;
    this.activePresetId = null;
    this.activeLeg = null; // { coords: [[lng,lat],...], mode: 'rail'|'walk', color: string }
    this.beaconPoint = null; // { lngLat: [lng,lat], color: string }

    this.stopMarkers = new Map();
    this.foodMarkers = new Map();
    this.overviewMarkers = [];
    this.activePopup = null;

    this.tourTimer = null;
    this.tourIndex = -1;
    this.tourActive = false;

    this._beaconRaf = null;
    this._beaconHoldTimer = null;
    this._styleReady = false;
    this._destroyed = false;
    this._fallbackActive = false;
    this._statusBannerEl = null;
    this._resizeObserver = null;
    this._resizeRaf = null;
    this._hasShownInitialStyleError = false;
    this._lastMobileState = this._isMobileViewport();
    this._userToggledAttrib = false;
    this._attribObservers = [];

    this._initMap();
  }

  TripMapEngine.prototype._isMobileViewport = function () {
    return typeof global.innerWidth === 'number' && global.innerWidth <= 1023;
  };

  TripMapEngine.prototype._resetMapPadding = function () {
    if (this.map && typeof this.map.setPadding === 'function') {
      this.map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
    }
  };

  TripMapEngine.prototype._getFitPadding = function (kind) {
    var isMobile = this._isMobileViewport();
    if (!isMobile) {
      if (kind === 'leg') return PC_LEG_FIT_PADDING;
      if (kind === 'overview') return OVERVIEW_FIT_PADDING;
      if (kind === 'dining') return DINING_FIT_PADDING;
      return PC_DAY_FIT_PADDING;
    }

    var mapRect = this.container ? this.container.getBoundingClientRect() : null;
    var mapH = mapRect && mapRect.height > 0 ? mapRect.height : 338;

    var maxOverlayBottom = 0;
    if (mapRect && typeof document !== 'undefined') {
      var stageRoot = this.container.parentElement || document;
      var selectors = ['#mapTopStack', '#navHud', '#mapPresetOverlay'];
      for (var i = 0; i < selectors.length; i++) {
        var el = stageRoot.querySelector(selectors[i]);
        if (el && !el.hidden) {
          var rect = el.getBoundingClientRect();
          if (rect.height > 0) {
            maxOverlayBottom = Math.max(maxOverlayBottom, rect.bottom - mapRect.top);
          }
        }
      }
    }

    var topCap = Math.max(108, Math.round(mapH * 0.43));
    var rawTop = maxOverlayBottom > 0 ? Math.round(maxOverlayBottom + 22) : 108;
    var topPx = Math.min(topCap, Math.max(108, rawTop));

    var bottomPx = kind === 'leg' ? 114 : 104;
    if (kind === 'overview' || kind === 'dining') {
      topPx = Math.min(topPx, 78);
      bottomPx = 96;
    }

    if (topPx + bottomPx > mapH - 76) {
      var avail = Math.max(40, Math.round(mapH - 76));
      topPx = Math.min(topPx, Math.round(avail * 0.56));
      bottomPx = Math.max(40, avail - topPx);
    }

    if (kind === 'leg') {
      return { top: topPx, bottom: bottomPx, left: 64, right: 90 };
    }
    if (kind === 'overview') {
      return { top: topPx, bottom: bottomPx, left: 40, right: 44 };
    }
    if (kind === 'dining') {
      return { top: topPx, bottom: bottomPx, left: 40, right: 44 };
    }
    return { top: topPx, bottom: bottomPx, left: 60, right: 86 };
  };

  TripMapEngine.prototype._attachAttributionGuards = function () {
    if (!this.container || this._destroyed) {
      return;
    }
    var self = this;
    var attribEls = this.container.querySelectorAll('.maplibregl-ctrl-attrib');
    for (var i = 0; i < attribEls.length; i++) {
      (function (attribEl) {
        if (attribEl.getAttribute('data-tmap-attrib-bound') === '1') {
          return;
        }
        attribEl.setAttribute('data-tmap-attrib-bound', '1');

        var btn = attribEl.querySelector('.maplibregl-ctrl-attrib-button');
        if (btn) {
          btn.addEventListener('click', function () {
            self._userToggledAttrib = true;
          });
        }

        if (typeof global.MutationObserver === 'function') {
          try {
            var obs = new global.MutationObserver(function () {
              if (self._destroyed || !self._isMobileViewport() || self._userToggledAttrib) {
                return;
              }
              if (
                attribEl.classList.contains('maplibregl-compact-show') ||
                attribEl.hasAttribute('open')
              ) {
                attribEl.classList.remove('maplibregl-compact-show');
                attribEl.removeAttribute('open');
              }
            });
            obs.observe(attribEl, {
              attributes: true,
              attributeFilter: ['class', 'open']
            });
            self._attribObservers.push(obs);
          } catch (_obsErr) {
            // Ignore MutationObserver errors
          }
        }
      })(attribEls[i]);
    }
  };

  TripMapEngine.prototype.setAttributionCompactMobile = function () {
    if (!this.container || this._destroyed) {
      return;
    }
    this._attachAttributionGuards();
    if (!this._isMobileViewport() || this._userToggledAttrib) {
      return;
    }
    var attribEls = this.container.querySelectorAll('.maplibregl-ctrl-attrib');
    for (var i = 0; i < attribEls.length; i++) {
      attribEls[i].classList.remove('maplibregl-compact-show');
      attribEls[i].removeAttribute('open');
    }
  };

  TripMapEngine.prototype._initMap = function () {
    if (!this.container) {
      this._fallbackActive = true;
      return;
    }

    if (typeof global.maplibregl === 'undefined' || !global.maplibregl.Map) {
      this._renderFallback(
        '지도를 불러올 수 없습니다',
        '오프라인 상태이거나 지도 라이브러리를 로드하지 못했습니다. 네트워크 연결 후 새로고침해 주세요.'
      );
      return;
    }

    if (!checkWebGLSupport()) {
      this._renderFallback(
        'WebGL 지도를 표시할 수 없습니다',
        '현재 브라우저 또는 기기에서 WebGL 가속이 비활성화되어 있습니다. 일정 안내와 이동 경로 텍스트는 정상적으로 확인할 수 있습니다.'
      );
      return;
    }

    try {
      this.map = new global.maplibregl.Map({
        container: this.container,
        style: VECTOR_STYLE_URL,
        center: DEFAULT_CENTER,
        zoom: DEFAULT_ZOOM,
        minZoom: 6.5,
        maxZoom: 19,
        scrollZoom: true,
        attributionControl: { compact: true },
        cooperativeGestures: false,
        fadeDuration: 180
      });
    } catch (_err) {
      this._renderFallback(
        '지도 초기화에 실패했습니다',
        '그래픽 컨텍스트를 생성하지 못했습니다. 브라우저를 새로고침하거나 하드웨어 가속 설정을 확인해 주세요.'
      );
      return;
    }

    this.container.classList.add('tmap-ready');
    this._syncZoomClass();

    try {
      this.map.addControl(
        new global.maplibregl.NavigationControl({
          showCompass: !this._isMobileViewport(),
          showZoom: true,
          visualizePitch: false
        }),
        'bottom-right'
      );
      this.map.addControl(
        new global.maplibregl.ScaleControl({
          maxWidth: 96,
          unit: 'metric'
        }),
        'bottom-left'
      );
    } catch (_ctrlErr) {
      // Non-critical control setup
    }

    this.setAttributionCompactMobile();

    var self = this;

    this.map.on('style.load', function () {
      if (self._destroyed) {
        return;
      }
      self._styleReady = true;
      self._hasShownInitialStyleError = false;
      self._clearStatusBanner();
      self._restoreSceneAfterStyleLoad();
      self._syncZoomClass();
      self.setAttributionCompactMobile();
    });

    var keepAttribCompact = function () {
      if (!self._destroyed) {
        self.setAttributionCompactMobile();
      }
    };
    this.map.on('sourcedata', keepAttribCompact);
    this.map.on('idle', keepAttribCompact);

    var syncZoom = function () {
      if (!self._destroyed) {
        self._syncZoomClass();
      }
    };
    this.map.on('zoom', syncZoom);
    this.map.on('zoomend', syncZoom);
    this.map.on('moveend', syncZoom);

    this.map.on('error', function (evt) {
      if (self._destroyed) {
        return;
      }
      var err = evt && evt.error ? evt.error : null;
      var status = err && typeof err.status === 'number' ? err.status : 0;
      var isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

      if (
        !self._styleReady &&
        !self._hasShownInitialStyleError &&
        (isOffline || status === 0 || status >= 400)
      ) {
        self._hasShownInitialStyleError = true;
        self._showStatusBanner(
          isOffline
            ? '오프라인 상태입니다. 네트워크 연결 시 배경 지도가 자동으로 표시됩니다.'
            : '배경 지도 타일을 불러오는 중 지연이 발생했습니다. 위성/벡터 전환 또는 새로고침을 시도해 주세요.'
        );
      }
    });

    // Stop guided tour immediately upon manual map interaction
    var stopOnUserInteract = function (evt) {
      if (!self.tourActive) {
        return;
      }
      if (!evt || evt.originalEvent) {
        self.stopTour();
      }
    };

    this.map.on('dragstart', function () {
      if (self.tourActive) {
        self.stopTour();
      }
    });
    this.map.on('wheel', stopOnUserInteract);
    this.map.on('touchstart', function () {
      if (self.tourActive) {
        self.stopTour();
      }
    });
    this.map.on('zoomstart', stopOnUserInteract);
    this.map.on('rotatestart', stopOnUserInteract);

    // Built-in ResizeObserver: guarantees zero canvas distortion on mobile sheet height changes (22/42/64dvh) or tab switch
    if (typeof global.ResizeObserver === 'function') {
      try {
        this._resizeObserver = new global.ResizeObserver(function () {
          if (self._destroyed) {
            return;
          }
          self.resize();
          if (self._resizeRaf) {
            global.cancelAnimationFrame(self._resizeRaf);
          }
          if (typeof global.requestAnimationFrame === 'function') {
            self._resizeRaf = global.requestAnimationFrame(function () {
              self._resizeRaf = null;
              self.resize();
            });
          }
        });
        this._resizeObserver.observe(this.container);
      } catch (_roErr) {
        this._resizeObserver = null;
      }
    }
  };

  TripMapEngine.prototype._setMode = function (nextMode) {
    var prev = this.mode;
    this.mode = nextMode;
    if (this.container) {
      this.container.setAttribute('data-map-mode', nextMode || '');
    }
    if (prev !== nextMode && this.callbacks.onModeChange) {
      this.callbacks.onModeChange(nextMode);
    }
  };

  TripMapEngine.prototype._renderFallback = function (title, description) {
    this._fallbackActive = true;
    if (!this.container || typeof document === 'undefined') {
      return;
    }
    this.container.classList.add('tmap-fallback-host');
    this.container.innerHTML =
      '<div class="tmap-fallback" role="status">' +
      '<div class="tmap-fallback-title">' +
      escapeHtml(title) +
      '</div>' +
      '<p class="tmap-fallback-desc">' +
      escapeHtml(description) +
      '</p>' +
      '</div>';
  };

  TripMapEngine.prototype._showStatusBanner = function (message) {
    if (!this.container || typeof document === 'undefined') {
      return;
    }
    if (!this._statusBannerEl) {
      var banner = document.createElement('div');
      banner.className = 'tmap-fallback tmap-status-banner';
      banner.setAttribute('role', 'status');
      this.container.appendChild(banner);
      this._statusBannerEl = banner;
    }
    this._statusBannerEl.textContent = message;
  };

  TripMapEngine.prototype._clearStatusBanner = function () {
    if (this._statusBannerEl && this._statusBannerEl.parentNode) {
      this._statusBannerEl.parentNode.removeChild(this._statusBannerEl);
    }
    this._statusBannerEl = null;
  };

  /**
   * Toggle `.is-zoomed-out` on container when zoom < 12.2 so crowded non-active pin labels
   * stay hidden at regional scale and reappear cleanly when zoomed in.
   */
  TripMapEngine.prototype._syncZoomClass = function () {
    if (!this.container || !this.map || this._destroyed || this._fallbackActive) {
      return;
    }
    try {
      var zoom = typeof this.map.getZoom === 'function' ? this.map.getZoom() : DEFAULT_ZOOM;
      var threshold = this.mode === 'overview' ? OVERVIEW_LABEL_THRESHOLD : ZOOM_LABEL_THRESHOLD;
      this.container.classList.toggle('is-zoomed-out', zoom < threshold);
    } catch (_err) {
      // Ignore transient zoom read errors
    }
  };

  /**
   * Switch between 'vector' (OpenFreeMap Bright) and 'satellite' (Esri World Imagery + labels).
   * Automatically restores all tracks, active leg, beacon, markers, filters, and active selection on style.load.
   */
  TripMapEngine.prototype.setStyleMode = function (mode) {
    var nextMode = mode === 'satellite' ? 'satellite' : 'vector';
    if (this._destroyed || this._fallbackActive || !this.map) {
      this.styleMode = nextMode;
      return;
    }
    if (this.styleMode === nextMode && this._styleReady) {
      return;
    }

    this.styleMode = nextMode;
    this._styleReady = false;
    this._hasShownInitialStyleError = false;

    if (this.container) {
      this.container.classList.toggle('is-satellite', nextMode === 'satellite');
    }

    var styleSpec = nextMode === 'satellite' ? createSatelliteStyle() : VECTOR_STYLE_URL;
    try {
      this.map.setStyle(styleSpec, { diff: false });
    } catch (_err) {
      this._showStatusBanner('지도 스타일을 전환하지 못했습니다. 잠시 후 다시 시도해 주세요.');
    }
  };

  TripMapEngine.prototype.getStyleMode = function () {
    return this.styleMode;
  };

  /**
   * Restore all custom GeoJSON layers and markers after style.load without resetting camera.
   */
  TripMapEngine.prototype._restoreSceneAfterStyleLoad = function () {
    if (this._destroyed || this._fallbackActive || !this.map) {
      return;
    }

    this._syncTrackLayers();
    this._syncActiveLegLayers();
    this._syncBeaconLayer();

    if (this.mode === 'overview') {
      if (this.overviewMarkers.length === 0 && this.overviewData) {
        this._renderOverviewMarkers();
      }
    } else if (this.mode === 'day') {
      if (this.stopMarkers.size === 0 && this.currentDay) {
        this._renderStopMarkers();
      }
      this._syncFoodMarkers();
      this._applyActiveMarkerClasses();
    } else if (this.mode === 'dining') {
      if (this.foodMarkers.size === 0 && this.diningFoods.length > 0) {
        this._renderDiningMarkers();
      }
      this._applyActiveMarkerClasses();
    }
  };

  /**
   * Render Kansai 4-day round-trip overview routes and major landmark pins.
   * Supports v3 `renderOverview(overviewData, daysArray)` and legacy `renderOverview(overviewData, dayFilter)`.
   * Clicking a landmark pin invokes `onStopClick(stopId, dayId)`.
   */
  TripMapEngine.prototype.renderOverview = function (overviewData, daysArrayOrFilter) {
    this.stopTour();
    this._stopBeaconAnimation();
    this._closePopup();

    this.overviewData = overviewData || { tracks: [], pins: [] };
    if (Array.isArray(daysArrayOrFilter)) {
      this.overviewDays = daysArrayOrFilter;
      this.overviewDayFilter = 'all';
    } else if (typeof daysArrayOrFilter === 'string' && daysArrayOrFilter.trim() !== '') {
      this.overviewDayFilter = normalizeDayKey(daysArrayOrFilter);
      if (this.overviewDays.length === 0 && global.TRIP_DATA && Array.isArray(global.TRIP_DATA.days)) {
        this.overviewDays = global.TRIP_DATA.days;
      }
    } else {
      this.overviewDayFilter = 'all';
      if (global.TRIP_DATA && Array.isArray(global.TRIP_DATA.days)) {
        this.overviewDays = global.TRIP_DATA.days;
      }
    }

    this.currentDay = null;
    this.activePresetId = null;
    this.activeLeg = null;
    this.activeStopId = null;
    this.activeFoodId = null;
    this.forcedFoodIds.clear();
    this._setMode('overview');

    if (this._destroyed || this._fallbackActive || !this.map) {
      return;
    }

    this._clearAllMarkers();
    this._syncTrackLayers();
    this._syncActiveLegLayers();
    this._syncBeaconLayer();
    this._renderOverviewMarkers();
    this._resetMapPadding();
    this._fitOverviewBounds(this.overviewDayFilter);
    this._syncZoomClass();
  };

  /**
   * Render a single day's complete round-trip routes, numbered stop pins, and optional food pins.
   * Automatically frames the day's default preset unless `opts.skipFit === true`.
   */
  TripMapEngine.prototype.renderDay = function (dayObj, allFoods, layerState, opts) {
    this.stopTour();
    this._stopBeaconAnimation();
    this._closePopup();

    this.currentDay = dayObj || null;
    this.allFoods = Array.isArray(allFoods) ? allFoods : [];
    this.layerState = {
      showMeals: Boolean(layerState && layerState.showMeals),
      showSnacks: Boolean(layerState && layerState.showSnacks)
    };
    this.forcedFoodIds.clear();
    this.activeLeg = null;
    this.activeStopId = null;
    this.activeFoodId = null;
    this.activePresetId = null;
    this._setMode('day');

    if (this._destroyed || this._fallbackActive || !this.map) {
      return;
    }

    this._resetMapPadding();
    this._clearAllMarkers();
    this._syncTrackLayers();
    this._syncActiveLegLayers();
    this._syncBeaconLayer();
    this._renderStopMarkers();
    this._syncFoodMarkers();
    this._syncZoomClass();

    if (opts && opts.skipFit === true) {
      return;
    }

    var defaultPreset = this._findDefaultPreset(this.currentDay);
    if (defaultPreset) {
      this.applyPreset(defaultPreset.id, { duration: PRESET_FIT_DURATION });
    } else {
      this._fitDayBounds(this.currentDay);
    }
  };

  /**
   * Core v3 turn-by-turn navigation method:
   * - Highlights the active route leg between prevStop and stopId (8px white casing + 5px bright theme line, dashed for walk)
   * - Tones down non-active day tracks to opacity 0.28
   * - Animates a glowing beacon dot along the real track geometry over 1.1s
   * - Smartly frames both prevStop and stopId (`fitBounds`, maxZoom 15.2, duration 650ms) or eases to first stop
   * - Pulse-highlights the active stop marker (`.is-active`)
   *
   * @param {string} stopId
   * @param {{ fitLeg?: boolean, animateBeacon?: boolean, openPopup?: boolean, zoom?: number, duration?: number, _fromTour?: boolean }} [opts]
   * @returns {boolean}
   */
  TripMapEngine.prototype.focusStep = function (stopId, opts) {
    if (this._destroyed || this._fallbackActive || !this.map || !this.currentDay) {
      return false;
    }
    var stops = Array.isArray(this.currentDay.stops) ? this.currentDay.stops : [];
    var targetIdx = -1;
    for (var i = 0; i < stops.length; i++) {
      if (stops[i] && stops[i].id === stopId) {
        targetIdx = i;
        break;
      }
    }
    if (targetIdx === -1) {
      return false;
    }

    var target = stops[targetIdx];
    var targetLngLat = extractLngLat(target);
    if (!targetLngLat) {
      return false;
    }

    var options = opts && typeof opts === 'object' ? opts : {};
    var fitLeg = options.fitLeg !== false;
    var animateBeacon = options.animateBeacon !== false;
    var openPopup = options.openPopup === true;
    var fromTour = Boolean(options._fromTour);

    if (!fromTour && this.tourActive) {
      this.stopTour();
    }

    this._stopBeaconAnimation();
    this.activeStopId = target.id;
    this.activeFoodId = null;
    this.activePresetId = null;
    this._applyActiveMarkerClasses();

    var prevStop = targetIdx > 0 ? stops[targetIdx - 1] : null;
    var prevLngLat = prevStop ? extractLngLat(prevStop) : null;
    var themeColor = getDayColor(this.currentDay.id, this.currentDay.themeColor);

    if (prevStop && prevLngLat) {
      var legMode =
        target.transitFromPrev && target.transitFromPrev.mode === 'walk'
          ? 'walk'
          : 'rail';

      var tracksForLeg = this.currentDay.tracks;
      var hasExplicitOrder = false;
      if (
        Array.isArray(target.legTracks) &&
        target.legTracks.length > 0 &&
        Array.isArray(this.currentDay.tracks)
      ) {
        var trackById = new Map();
        for (var ti = 0; ti < this.currentDay.tracks.length; ti++) {
          var dt = this.currentDay.tracks[ti];
          if (dt && dt.id) {
            trackById.set(dt.id, dt);
          }
        }
        var subset = [];
        for (var li = 0; li < target.legTracks.length; li++) {
          var found = trackById.get(target.legTracks[li]);
          if (found) {
            subset.push(found);
          }
        }
        if (subset.length > 0) {
          tracksForLeg = subset;
          hasExplicitOrder = true;
        }
      }

      var legCoords = extractActiveLegCoords(
        prevLngLat,
        targetLngLat,
        tracksForLeg,
        legMode,
        hasExplicitOrder
      );

      this.activeLeg = {
        coords: legCoords,
        mode: legMode,
        color: themeColor
      };

      // Tone down inactive tracks to 0.28 and draw bright active leg on top
      this._syncTrackLayers();
      this._syncActiveLegLayers();

      if (fitLeg) {
        var bounds = new global.maplibregl.LngLatBounds(prevLngLat, prevLngLat);
        bounds.extend(targetLngLat);
        for (var c = 0; c < legCoords.length; c++) {
          bounds.extend(legCoords[c]);
        }
        this._resetMapPadding();
        this.map.fitBounds(bounds, {
          padding: this._getFitPadding('leg'),
          maxZoom: typeof options.maxZoom === 'number' ? options.maxZoom : 15.2,
          duration:
            typeof options.duration === 'number' ? options.duration : LEG_FIT_DURATION,
          essential: true
        });
      } else {
        this._resetMapPadding();
        var legPad = this._getFitPadding('leg');
        var yOffset = Math.max(-24, Math.min(24, Math.round((legPad.top - legPad.bottom) / 2)));
        var moveMethod = typeof this.map.easeTo === 'function' ? 'easeTo' : 'flyTo';
        this.map[moveMethod]({
          center: targetLngLat,
          zoom: typeof options.zoom === 'number' ? options.zoom : 14.8,
          offset: [0, yOffset],
          duration:
            typeof options.duration === 'number' ? options.duration : EASE_FOCUS_DURATION,
          essential: true
        });
      }

      if (animateBeacon && legCoords.length >= 2) {
        this._startBeaconAnimation(legCoords, themeColor, BEACON_DURATION_MS);
      } else {
        this._syncBeaconLayer();
      }
    } else {
      // First stop: no incoming leg; keep full route clear and ease to starting point
      this.activeLeg = null;
      this._syncTrackLayers();
      this._syncActiveLegLayers();
      this._syncBeaconLayer();

      if (options.preserveBounds !== true) {
        this._resetMapPadding();
        var startPad = this._getFitPadding('leg');
        var startYOffset = Math.max(-24, Math.min(24, Math.round((startPad.top - startPad.bottom) / 2)));
        var defaultStartZoom = target.id === 'd1-kix' ? 13.4 : 14.5;
        var startMove = typeof this.map.easeTo === 'function' ? 'easeTo' : 'flyTo';
        this.map[startMove]({
          center: targetLngLat,
          zoom: typeof options.zoom === 'number' ? options.zoom : defaultStartZoom,
          offset: [0, startYOffset],
          duration:
            typeof options.duration === 'number' ? options.duration : EASE_FOCUS_DURATION,
          essential: true
        });
      }
    }

    if (openPopup) {
      this._openStopPopup(target, targetLngLat);
    } else {
      this._closePopup();
    }

    return true;
  };

  /**
   * Backwards-compatible stop focus method; delegates internally to `focusStep`.
   * Defaults to opening popup + zooming to 14.8 unless caller overrides opts.
   */
  TripMapEngine.prototype.focusStop = function (stopId, opts) {
    var options = opts && typeof opts === 'object' ? opts : {};
    var merged = {
      fitLeg: typeof options.fitLeg === 'boolean' ? options.fitLeg : false,
      animateBeacon:
        typeof options.animateBeacon === 'boolean' ? options.animateBeacon : false,
      openPopup: options.openPopup !== false,
      zoom: typeof options.zoom === 'number' ? options.zoom : 14.8,
      duration: options.duration,
      _fromTour: Boolean(options._fromTour)
    };
    return this.focusStep(stopId, merged);
  };

  /**
   * Dining tab map mode: render all filtered restaurant & snack pins and fit map bounds cleanly.
   * Clicking a pin opens a rich photo-thumbnail popup and invokes `onFoodClick(foodId)`.
   *
   * @param {Array} allFoods
   * @param {Array} [filteredFoods]
   */
  TripMapEngine.prototype.renderDiningMap = function (allFoods, filteredFoods) {
    this.stopTour();
    this._stopBeaconAnimation();
    this._closePopup();

    this.allFoods = Array.isArray(allFoods) ? allFoods : [];
    this.diningFoods = Array.isArray(filteredFoods) ? filteredFoods : this.allFoods;
    this.currentDay = null;
    this.activePresetId = null;
    this.activeLeg = null;
    this.activeStopId = null;
    this.activeFoodId = null;
    this.forcedFoodIds.clear();
    this._setMode('dining');

    if (this._destroyed || this._fallbackActive || !this.map) {
      return;
    }

    this._clearAllMarkers();
    this._syncTrackLayers();
    this._syncActiveLegLayers();
    this._syncBeaconLayer();
    this._renderDiningMarkers();
    this._resetMapPadding();
    this._fitDiningBounds(this.diningFoods);
    this._syncZoomClass();
  };

  TripMapEngine.prototype._findDefaultPreset = function (dayObj) {
    if (!dayObj || !Array.isArray(dayObj.mapPresets)) {
      return null;
    }
    for (var i = 0; i < dayObj.mapPresets.length; i++) {
      var p = dayObj.mapPresets[i];
      if (p && p.default === true && p.id) {
        return p;
      }
    }
    return null;
  };

  TripMapEngine.prototype._extractPresetBounds = function (preset) {
    if (!preset || !Array.isArray(preset.bounds)) {
      return null;
    }
    var b = preset.bounds;
    if (b.length === 2 && Array.isArray(b[0]) && Array.isArray(b[1])) {
      var lng1 = toFiniteNumber(b[0][0]);
      var lat1 = toFiniteNumber(b[0][1]);
      var lng2 = toFiniteNumber(b[1][0]);
      var lat2 = toFiniteNumber(b[1][1]);
      if (lng1 !== null && lat1 !== null && lng2 !== null && lat2 !== null) {
        return [
          [Math.min(lng1, lng2), Math.min(lat1, lat2)],
          [Math.max(lng1, lng2), Math.max(lat1, lat2)]
        ];
      }
    }
    if (b.length === 4) {
      var fLng1 = toFiniteNumber(b[0]);
      var fLat1 = toFiniteNumber(b[1]);
      var fLng2 = toFiniteNumber(b[2]);
      var fLat2 = toFiniteNumber(b[3]);
      if (fLng1 !== null && fLat1 !== null && fLng2 !== null && fLat2 !== null) {
        return [
          [Math.min(fLng1, fLng2), Math.min(fLat1, fLat2)],
          [Math.max(fLng1, fLng2), Math.max(fLat1, fLat2)]
        ];
      }
    }
    return null;
  };

  /**
   * Smoothly move the map viewport to a smart area preset defined in `dayObj.mapPresets`.
   */
  TripMapEngine.prototype.applyPreset = function (presetId, options) {
    if (this._destroyed || this._fallbackActive || !this.map || !this.currentDay) {
      return false;
    }
    var duration =
      options && typeof options.duration === 'number'
        ? options.duration
        : PRESET_FIT_DURATION;

    var presets = Array.isArray(this.currentDay.mapPresets)
      ? this.currentDay.mapPresets
      : [];
    var preset = null;
    for (var i = 0; i < presets.length; i++) {
      if (presets[i] && presets[i].id === presetId) {
        preset = presets[i];
        break;
      }
    }

    if (!preset) {
      if (presetId === 'full') {
        this.stopTour();
        this._stopBeaconAnimation();
        this._closePopup();
        this.activePresetId = 'full';
        this.activeLeg = null;
        this.activeStopId = null;
        this.activeFoodId = null;
        this._syncTrackLayers();
        this._syncActiveLegLayers();
        this._syncBeaconLayer();
        this._applyActiveMarkerClasses();
        this._fitDayBounds(this.currentDay, duration);
        return true;
      }
      return false;
    }

    this.stopTour();
    this._stopBeaconAnimation();
    this._closePopup();
    this.activePresetId = preset.id;
    this.activeLeg = null;
    this.activeStopId = null;
    this.activeFoodId = null;
    this._syncTrackLayers();
    this._syncActiveLegLayers();
    this._syncBeaconLayer();
    this._applyActiveMarkerClasses();

    var swNe = this._extractPresetBounds(preset);
    if (swNe) {
      this._resetMapPadding();
      var bounds = new global.maplibregl.LngLatBounds(swNe[0], swNe[1]);
      this.map.fitBounds(bounds, {
        padding: this._getFitPadding('day'),
        maxZoom: typeof preset.maxZoom === 'number' ? preset.maxZoom : 15.8,
        duration: duration,
        essential: true
      });
      return true;
    }

    if (Array.isArray(preset.center) && preset.center.length >= 2) {
      var cLng = toFiniteNumber(preset.center[0]);
      var cLat = toFiniteNumber(preset.center[1]);
      if (cLng !== null && cLat !== null) {
        var moveFn = typeof this.map.easeTo === 'function' ? 'easeTo' : 'flyTo';
        this.map[moveFn]({
          center: [cLng, cLat],
          zoom: typeof preset.zoom === 'number' ? preset.zoom : 13.8,
          duration: duration,
          essential: true
        });
        return true;
      }
    }

    this._fitDayBounds(this.currentDay, duration);
    return true;
  };

  TripMapEngine.prototype.getActivePresetId = function () {
    return this.activePresetId;
  };

  /**
   * Toggle meal and snack markers immediately without changing map zoom or center.
   */
  TripMapEngine.prototype.setFoodLayers = function (layerState) {
    if (!layerState || typeof layerState !== 'object') {
      return;
    }
    if (typeof layerState.showMeals === 'boolean') {
      this.layerState.showMeals = layerState.showMeals;
    }
    if (typeof layerState.showSnacks === 'boolean') {
      this.layerState.showSnacks = layerState.showSnacks;
    }

    var self = this;
    if (this.forcedFoodIds.size > 0) {
      var foodById = this._indexFoods();
      this.forcedFoodIds.forEach(function (id) {
        var f = foodById.get(id);
        if (!f) {
          self.forcedFoodIds.delete(id);
          return;
        }
        var isSnack = f.kind === 'snack';
        if (
          (isSnack && !self.layerState.showSnacks) ||
          (!isSnack && !self.layerState.showMeals)
        ) {
          self.forcedFoodIds.delete(id);
          if (self.activeFoodId === id) {
            self.activeFoodId = null;
            self._closePopup();
          }
        }
      });
    }

    if (this._destroyed || this._fallbackActive || !this.map || this.mode !== 'day') {
      return;
    }

    this._syncFoodMarkers();
    this._applyActiveMarkerClasses();
  };

  /**
   * Automatically reveal a meal/snack marker if hidden, fly to it, and open its rich photo popup.
   */
  TripMapEngine.prototype.focusFood = function (foodId) {
    if (this._destroyed || this._fallbackActive || !this.map) {
      return false;
    }

    var food = this._findFoodById(foodId);
    if (!food) {
      return false;
    }
    var lngLat = extractLngLat(food);
    if (!lngLat) {
      return false;
    }

    if (this.tourActive) {
      this.stopTour();
    }

    this.forcedFoodIds.add(food.id);
    if (this.mode === 'day') {
      this._syncFoodMarkers();
    } else {
      this._ensureSingleFoodMarker(food);
    }

    this.activeFoodId = food.id;
    this.activeStopId = null;
    this._applyActiveMarkerClasses();

    var isMobileDining = this._isMobileViewport() && this.mode === 'dining';
    if (isMobileDining) {
      this._closePopup();
    } else {
      this._openFoodPopup(food, lngLat);
    }

    this._resetMapPadding();
    this.map.flyTo({
      center: lngLat,
      zoom: 15.8,
      speed: 1.2,
      curve: 1.3,
      essential: true
    });

    return true;
  };

  /**
   * Re-fit map bounds to the full extent of the currently rendered mode (overview, day, or dining).
   */
  TripMapEngine.prototype.fitCurrent = function () {
    if (this._destroyed || this._fallbackActive || !this.map) {
      return;
    }
    this._stopBeaconAnimation();
    if (this.mode === 'overview') {
      this._fitOverviewBounds(this.overviewDayFilter);
    } else if (this.mode === 'day') {
      this.activePresetId = null;
      this.activeLeg = null;
      this._syncTrackLayers();
      this._syncActiveLegLayers();
      this._syncBeaconLayer();
      this._fitDayBounds(this.currentDay);
    } else if (this.mode === 'dining') {
      this._fitDiningBounds(this.diningFoods);
    }
  };

  /**
   * Guided tour: step through the current day's stops every 3.2 seconds using
   * `focusStep(..., { fitLeg: true, animateBeacon: true, openPopup: false })`.
   * Notifies `onTourStep(stop, idx, total)` and `onTourEnd()`.
   */
  TripMapEngine.prototype.startTour = function () {
    if (this._destroyed || this._fallbackActive || !this.map || this.mode !== 'day') {
      return;
    }
    var stops =
      this.currentDay && Array.isArray(this.currentDay.stops)
        ? this.currentDay.stops.filter(function (s) {
            return Boolean(extractLngLat(s));
          })
        : [];
    if (stops.length === 0) {
      if (this.callbacks.onTourEnd) {
        this.callbacks.onTourEnd();
      }
      return;
    }

    this._clearTourTimer();
    this.tourActive = true;
    this.tourIndex = 0;

    var self = this;
    var total = stops.length;

    var runStep = function () {
      if (!self.tourActive || self._destroyed) {
        return;
      }
      var stop = stops[self.tourIndex];
      if (!stop) {
        self.stopTour();
        return;
      }

      self.focusStep(stop.id, {
        fitLeg: true,
        animateBeacon: true,
        openPopup: false,
        _fromTour: true
      });
      if (self.callbacks.onTourStep) {
        self.callbacks.onTourStep(stop, self.tourIndex, total);
      }

      self.tourTimer = global.setTimeout(function () {
        if (!self.tourActive || self._destroyed) {
          return;
        }
        self.tourIndex += 1;
        if (self.tourIndex < total) {
          runStep();
        } else {
          self.stopTour();
        }
      }, TOUR_INTERVAL_MS);
    };

    runStep();
  };

  TripMapEngine.prototype.stopTour = function () {
    this._clearTourTimer();
    if (this.tourActive) {
      this.tourActive = false;
      this.tourIndex = -1;
      if (this.callbacks.onTourEnd) {
        this.callbacks.onTourEnd();
      }
    }
  };

  TripMapEngine.prototype.isTourRunning = function () {
    return this.tourActive;
  };

  TripMapEngine.prototype._clearTourTimer = function () {
    if (this.tourTimer !== null) {
      global.clearTimeout(this.tourTimer);
      this.tourTimer = null;
    }
  };

  /**
   * Safely trigger MapLibre canvas resize when container dimensions change.
   */
  TripMapEngine.prototype.resize = function () {
    if (this._destroyed || this._fallbackActive || !this.map) {
      return;
    }
    try {
      this.map.resize();
      var nowMobile = this._isMobileViewport();
      if (nowMobile && !this._lastMobileState) {
        this._userToggledAttrib = false;
      }
      if (nowMobile) {
        this.setAttributionCompactMobile();
      }
      this._lastMobileState = nowMobile;
    } catch (_err) {
      // Ignore transient resize errors if container is temporarily hidden
    }
  };

  /**
   * Clean up map resources, animations, listeners, markers, and ResizeObserver.
   */
  TripMapEngine.prototype.destroy = function () {
    if (this._destroyed) {
      return;
    }
    this.stopTour();
    this._stopBeaconAnimation();
    this._destroyed = true;
    this._closePopup();
    this._clearAllMarkers();
    this._clearStatusBanner();

    if (Array.isArray(this._attribObservers)) {
      for (var ao = 0; ao < this._attribObservers.length; ao++) {
        try {
          this._attribObservers[ao].disconnect();
        } catch (_aoErr) {
          // Ignore
        }
      }
      this._attribObservers = [];
    }

    if (this._resizeRaf && typeof global.cancelAnimationFrame === 'function') {
      global.cancelAnimationFrame(this._resizeRaf);
      this._resizeRaf = null;
    }
    if (this._resizeObserver) {
      try {
        this._resizeObserver.disconnect();
      } catch (_err) {
        // Ignore
      }
      this._resizeObserver = null;
    }
    if (this.map) {
      try {
        this.map.remove();
      } catch (_mapErr) {
        // Ignore
      }
      this.map = null;
    }
  };

  /* ------------------------------------------------------------------
   * Internal Moving Beacon Animation (requestAnimationFrame)
   * ------------------------------------------------------------------ */

  TripMapEngine.prototype._stopBeaconAnimation = function () {
    if (this._beaconRaf !== null && typeof global.cancelAnimationFrame === 'function') {
      global.cancelAnimationFrame(this._beaconRaf);
      this._beaconRaf = null;
    }
    if (this._beaconHoldTimer !== null) {
      global.clearTimeout(this._beaconHoldTimer);
      this._beaconHoldTimer = null;
    }
    this.beaconPoint = null;
    this._syncBeaconLayer();
  };

  TripMapEngine.prototype._startBeaconAnimation = function (coords, color, durationMs) {
    this._stopBeaconAnimation();
    if (!coords || coords.length < 2 || this._destroyed || this._fallbackActive) {
      return;
    }

    var cumDist = [0];
    var running = 0;
    for (var i = 1; i < coords.length; i++) {
      running += distMeters(coords[i - 1], coords[i]);
      cumDist.push(running);
    }

    var self = this;
    var duration = typeof durationMs === 'number' && durationMs > 0 ? durationMs : BEACON_DURATION_MS;
    var nowFn =
      typeof global.performance !== 'undefined' && typeof global.performance.now === 'function'
        ? function () {
            return global.performance.now();
          }
        : function () {
            return Date.now();
          };

    if (typeof global.requestAnimationFrame !== 'function') {
      this.beaconPoint = { lngLat: coords[coords.length - 1], color: color };
      this._syncBeaconLayer();
      return;
    }

    var startTime = nowFn();

    var tick = function () {
      if (self._destroyed || self._fallbackActive) {
        self._beaconRaf = null;
        return;
      }
      var elapsed = nowFn() - startTime;
      var t = Math.min(1, Math.max(0, elapsed / duration));
      // Smooth cubic ease-in-out
      var eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      var pt = interpolateAlongPolyline(coords, cumDist, eased * running);

      if (pt) {
        self.beaconPoint = { lngLat: pt, color: color };
        self._syncBeaconLayer();
      }

      if (t < 1) {
        self._beaconRaf = global.requestAnimationFrame(tick);
      } else {
        self._beaconRaf = null;
        self._beaconHoldTimer = global.setTimeout(function () {
          self._beaconHoldTimer = null;
          if (!self._destroyed) {
            self.beaconPoint = null;
            self._syncBeaconLayer();
          }
        }, BEACON_HOLD_MS);
      }
    };

    this.beaconPoint = { lngLat: coords[0], color: color };
    this._syncBeaconLayer();
    this._beaconRaf = global.requestAnimationFrame(tick);
  };

  /* ------------------------------------------------------------------
   * Internal GeoJSON Track, Active Leg & Beacon Layer Management
   * ------------------------------------------------------------------ */

  TripMapEngine.prototype._buildTrackGeoJson = function () {
    var features = [];

    if (this.mode === 'overview' && this.overviewData && Array.isArray(this.overviewData.tracks)) {
      var filter = this.overviewDayFilter || 'all';
      var tracks = this.overviewData.tracks;

      for (var i = 0; i < tracks.length; i++) {
        var tr = tracks[i];
        var coords = sanitizeLineCoords(tr && tr.coords);
        if (coords.length < 2) {
          continue;
        }
        var dayKey = tr.day || tr.dayId || 'day1';
        var highlighted = filter === 'all' || matchesDayFilter(dayKey, filter);
        var trackMode = tr.mode === 'walk' ? 'walk' : 'rail';
        var lineColor = getDayColor(dayKey, tr.color);

        features.push({
          type: 'Feature',
          properties: {
            id: tr.id || 'ov-track-' + i,
            label: tr.label || '',
            mode: trackMode,
            color: lineColor,
            opacity: highlighted ? 0.94 : 0.16,
            casingOpacity: highlighted ? 0.92 : 0.12,
            dimmed: highlighted ? 0 : 1
          },
          geometry: {
            type: 'LineString',
            coordinates: coords
          }
        });
      }
    } else if (this.mode === 'day' && this.currentDay && Array.isArray(this.currentDay.tracks)) {
      var dayColor = getDayColor(this.currentDay.id, this.currentDay.themeColor);
      var dayTracks = this.currentDay.tracks;
      var hasActiveLeg = Boolean(this.activeLeg && this.activeLeg.coords && this.activeLeg.coords.length >= 2);
      var baseOpacity = hasActiveLeg ? 0.28 : 0.94;
      var baseCasingOpacity = hasActiveLeg ? 0.24 : 0.92;

      for (var j = 0; j < dayTracks.length; j++) {
        var dtr = dayTracks[j];
        var dCoords = sanitizeLineCoords(dtr && dtr.coords);
        if (dCoords.length < 2) {
          continue;
        }
        var dMode = dtr.mode === 'walk' ? 'walk' : 'rail';
        features.push({
          type: 'Feature',
          properties: {
            id: dtr.id || 'day-track-' + j,
            label: dtr.label || '',
            mode: dMode,
            color: dayColor,
            opacity: baseOpacity,
            casingOpacity: baseCasingOpacity,
            dimmed: 0
          },
          geometry: {
            type: 'LineString',
            coordinates: dCoords
          }
        });
      }
    }

    return {
      type: 'FeatureCollection',
      features: features
    };
  };

  TripMapEngine.prototype._buildActiveLegGeoJson = function () {
    if (!this.activeLeg || !Array.isArray(this.activeLeg.coords) || this.activeLeg.coords.length < 2) {
      return emptyFeatureCollection();
    }
    return {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {
            mode: this.activeLeg.mode === 'walk' ? 'walk' : 'rail',
            color: this.activeLeg.color || DAY_PALETTE.day1
          },
          geometry: {
            type: 'LineString',
            coordinates: this.activeLeg.coords
          }
        }
      ]
    };
  };

  TripMapEngine.prototype._buildBeaconGeoJson = function () {
    if (!this.beaconPoint || !Array.isArray(this.beaconPoint.lngLat)) {
      return emptyFeatureCollection();
    }
    return {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {
            color: this.beaconPoint.color || DAY_PALETTE.day1
          },
          geometry: {
            type: 'Point',
            coordinates: this.beaconPoint.lngLat
          }
        }
      ]
    };
  };

  TripMapEngine.prototype._syncTrackLayers = function () {
    if (!this.map || !this._styleReady || this._destroyed || this._fallbackActive) {
      return;
    }

    var geojson = this._buildTrackGeoJson();
    var existingSource = null;
    try {
      existingSource = this.map.getSource(TRACK_SOURCE_ID);
    } catch (_err) {
      return;
    }

    if (existingSource) {
      existingSource.setData(geojson);
      return;
    }

    try {
      this.map.addSource(TRACK_SOURCE_ID, {
        type: 'geojson',
        data: geojson
      });

      // 1. Dimmed tracks (rendered underneath highlighted tracks in overview filter mode)
      this.map.addLayer({
        id: 'tmap-tracks-dimmed-casing',
        type: 'line',
        source: TRACK_SOURCE_ID,
        filter: ['==', ['get', 'dimmed'], 1],
        layout: {
          'line-cap': 'round',
          'line-join': 'round'
        },
        paint: {
          'line-color': '#FFFFFF',
          'line-width': 6.5,
          'line-opacity': ['get', 'casingOpacity']
        }
      });

      this.map.addLayer({
        id: 'tmap-tracks-dimmed-rail',
        type: 'line',
        source: TRACK_SOURCE_ID,
        filter: ['all', ['==', ['get', 'dimmed'], 1], ['!=', ['get', 'mode'], 'walk']],
        layout: {
          'line-cap': 'round',
          'line-join': 'round'
        },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 4,
          'line-opacity': 0.16
        }
      });

      this.map.addLayer({
        id: 'tmap-tracks-dimmed-walk',
        type: 'line',
        source: TRACK_SOURCE_ID,
        filter: ['all', ['==', ['get', 'dimmed'], 1], ['==', ['get', 'mode'], 'walk']],
        layout: {
          'line-cap': 'round',
          'line-join': 'round'
        },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 3.2,
          'line-dasharray': [2, 1.5],
          'line-opacity': 0.16
        }
      });

      // 2. Base rail tracks: white casing 7.5px + solid foreground 4.5px
      this.map.addLayer({
        id: 'tmap-tracks-rail-casing',
        type: 'line',
        source: TRACK_SOURCE_ID,
        filter: ['all', ['==', ['get', 'dimmed'], 0], ['!=', ['get', 'mode'], 'walk']],
        layout: {
          'line-cap': 'round',
          'line-join': 'round'
        },
        paint: {
          'line-color': '#FFFFFF',
          'line-width': 7.5,
          'line-opacity': ['get', 'casingOpacity']
        }
      });

      this.map.addLayer({
        id: 'tmap-tracks-rail',
        type: 'line',
        source: TRACK_SOURCE_ID,
        filter: ['all', ['==', ['get', 'dimmed'], 0], ['!=', ['get', 'mode'], 'walk']],
        layout: {
          'line-cap': 'round',
          'line-join': 'round'
        },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 4.5,
          'line-opacity': ['get', 'opacity']
        }
      });

      // 3. Base walk tracks: white casing 6px + dashed line [2, 1.5]
      this.map.addLayer({
        id: 'tmap-tracks-walk-casing',
        type: 'line',
        source: TRACK_SOURCE_ID,
        filter: ['all', ['==', ['get', 'dimmed'], 0], ['==', ['get', 'mode'], 'walk']],
        layout: {
          'line-cap': 'round',
          'line-join': 'round'
        },
        paint: {
          'line-color': '#FFFFFF',
          'line-width': 6,
          'line-opacity': ['get', 'casingOpacity']
        }
      });

      this.map.addLayer({
        id: 'tmap-tracks-walk',
        type: 'line',
        source: TRACK_SOURCE_ID,
        filter: ['all', ['==', ['get', 'dimmed'], 0], ['==', ['get', 'mode'], 'walk']],
        layout: {
          'line-cap': 'round',
          'line-join': 'round'
        },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 3.5,
          'line-dasharray': [2, 1.5],
          'line-opacity': ['get', 'opacity']
        }
      });
    } catch (_layerErr) {
      // Style may be mid-transition; style.load will re-invoke
    }
  };

  TripMapEngine.prototype._syncActiveLegLayers = function () {
    if (!this.map || !this._styleReady || this._destroyed || this._fallbackActive) {
      return;
    }

    var geojson = this._buildActiveLegGeoJson();
    var existingSource = null;
    try {
      existingSource = this.map.getSource(ACTIVE_LEG_SOURCE_ID);
    } catch (_err) {
      return;
    }

    if (existingSource) {
      existingSource.setData(geojson);
      return;
    }

    try {
      this.map.addSource(ACTIVE_LEG_SOURCE_ID, {
        type: 'geojson',
        data: geojson
      });

      // Active leg white casing (8px) rendered on top of toned-down base routes
      this.map.addLayer({
        id: 'tmap-active-leg-casing',
        type: 'line',
        source: ACTIVE_LEG_SOURCE_ID,
        layout: {
          'line-cap': 'round',
          'line-join': 'round'
        },
        paint: {
          'line-color': '#FFFFFF',
          'line-width': 8,
          'line-opacity': 0.96
        }
      });

      // Active leg rail line (5px solid bright theme color)
      this.map.addLayer({
        id: 'tmap-active-leg',
        type: 'line',
        source: ACTIVE_LEG_SOURCE_ID,
        filter: ['!=', ['get', 'mode'], 'walk'],
        layout: {
          'line-cap': 'round',
          'line-join': 'round'
        },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 5,
          'line-opacity': 1
        }
      });

      // Active leg walk line (4.5px dashed bright theme color)
      this.map.addLayer({
        id: 'tmap-active-leg-walk',
        type: 'line',
        source: ACTIVE_LEG_SOURCE_ID,
        filter: ['==', ['get', 'mode'], 'walk'],
        layout: {
          'line-cap': 'round',
          'line-join': 'round'
        },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 4.5,
          'line-dasharray': [2, 1.5],
          'line-opacity': 1
        }
      });
    } catch (_err) {
      // Ignore if mid-style transition
    }
  };

  TripMapEngine.prototype._syncBeaconLayer = function () {
    if (!this.map || !this._styleReady || this._destroyed || this._fallbackActive) {
      return;
    }

    var geojson = this._buildBeaconGeoJson();
    var existingSource = null;
    try {
      existingSource = this.map.getSource(BEACON_SOURCE_ID);
    } catch (_err) {
      return;
    }

    if (existingSource) {
      existingSource.setData(geojson);
      return;
    }

    try {
      this.map.addSource(BEACON_SOURCE_ID, {
        type: 'geojson',
        data: geojson
      });

      this.map.addLayer({
        id: 'tmap-beacon-halo',
        type: 'circle',
        source: BEACON_SOURCE_ID,
        paint: {
          'circle-radius': 13,
          'circle-color': ['get', 'color'],
          'circle-opacity': 0.3,
          'circle-blur': 0.45
        }
      });

      this.map.addLayer({
        id: 'tmap-beacon',
        type: 'circle',
        source: BEACON_SOURCE_ID,
        paint: {
          'circle-radius': 6.5,
          'circle-color': ['get', 'color'],
          'circle-stroke-color': '#FFFFFF',
          'circle-stroke-width': 2.5,
          'circle-opacity': 1
        }
      });
    } catch (_err) {
      // Ignore if mid-style transition
    }
  };

  /* ------------------------------------------------------------------
   * Internal HTML Marker Management
   * ------------------------------------------------------------------ */

  TripMapEngine.prototype._clearAllMarkers = function () {
    this.stopMarkers.forEach(function (entry) {
      entry.marker.remove();
    });
    this.stopMarkers.clear();

    this.foodMarkers.forEach(function (entry) {
      entry.marker.remove();
    });
    this.foodMarkers.clear();

    for (var i = 0; i < this.overviewMarkers.length; i++) {
      this.overviewMarkers[i].marker.remove();
    }
    this.overviewMarkers = [];
  };

  TripMapEngine.prototype._resolveOverviewPinTarget = function (pin, lngLat) {
    var rawDay = pin.day || pin.dayId || 'all';
    var normalizedDay = normalizeDayKey(rawDay);
    var resolvedDayId = normalizedDay === 'all' ? 'day1' : normalizedDay;

    if (pin.stopId) {
      return { stopId: pin.stopId, dayId: resolvedDayId };
    }

    var daysPool =
      Array.isArray(this.overviewDays) && this.overviewDays.length > 0
        ? this.overviewDays
        : global.TRIP_DATA && Array.isArray(global.TRIP_DATA.days)
          ? global.TRIP_DATA.days
          : [];

    var bestStopId = null;
    var bestDayId = resolvedDayId;
    var bestDist = Infinity;

    for (var d = 0; d < daysPool.length; d++) {
      var dayObj = daysPool[d];
      if (!dayObj || !Array.isArray(dayObj.stops)) {
        continue;
      }
      if (normalizedDay !== 'all' && normalizeDayKey(dayObj.id) !== normalizedDay) {
        continue;
      }
      for (var s = 0; s < dayObj.stops.length; s++) {
        var st = dayObj.stops[s];
        var stPt = extractLngLat(st);
        if (!stPt) {
          continue;
        }
        var dist = distMeters(lngLat, stPt);
        if (dist < bestDist) {
          bestDist = dist;
          bestStopId = st.id;
          bestDayId = dayObj.id;
        }
      }
    }

    return {
      stopId: bestStopId || pin.id || null,
      dayId: bestDayId
    };
  };

  TripMapEngine.prototype._renderOverviewMarkers = function () {
    if (!this.map || !this.overviewData || !Array.isArray(this.overviewData.pins)) {
      return;
    }
    var self = this;
    var filter = this.overviewDayFilter || 'all';
    var pins = this.overviewData.pins;

    for (var i = 0; i < pins.length; i++) {
      (function (pin) {
        var lngLat = extractLngLat(pin);
        if (!lngLat) {
          return;
        }
        var pinDay = pin.day || pin.dayId || 'all';
        var isSharedPin = normalizeDayKey(pinDay) === 'all';
        var isHighlighted =
          filter === 'all' || isSharedPin || matchesDayFilter(pinDay, filter);
        if (!isHighlighted) {
          return;
        }

        var pinColor = isSharedPin
          ? '#0F172A'
          : getDayColor(pinDay, pin.color);

        var el = document.createElement('div');
        el.className = 'tmap-pin tmap-overview-pin';
        el.setAttribute('role', 'button');
        el.setAttribute('tabindex', '0');
        el.setAttribute('data-pin-id', pin.id || '');
        el.setAttribute('data-day', normalizeDayKey(pinDay));
        el.setAttribute(
          'aria-label',
          (pin.badge ? pin.badge + ' ' : '') + (pin.name || '')
        );
        el.style.setProperty('--pin-color', pinColor);

        var numSpan = document.createElement('span');
        numSpan.className = 'tmap-pin-num';
        numSpan.textContent = pin.badge || '●';

        var labelSpan = document.createElement('span');
        labelSpan.className = 'tmap-pin-label';
        labelSpan.textContent = pin.name || '';

        el.appendChild(numSpan);
        el.appendChild(labelSpan);

        var handleActivate = function (evt) {
          if (evt) {
            evt.stopPropagation();
          }
          self._openOverviewPopup(pin, lngLat);
          if (self.callbacks.onStopClick) {
            var resolved = self._resolveOverviewPinTarget(pin, lngLat);
            self.callbacks.onStopClick(resolved.stopId, resolved.dayId);
          }
        };

        el.addEventListener('click', handleActivate);
        el.addEventListener('keydown', function (evt) {
          if (evt.key === 'Enter' || evt.key === ' ') {
            evt.preventDefault();
            handleActivate(evt);
          }
        });

        var pinOffset = OVERVIEW_PIN_OFFSETS[pin.id] || [0, -15];
        var marker = new global.maplibregl.Marker({
          element: el,
          anchor: 'top',
          offset: pinOffset
        })
          .setLngLat(lngLat)
          .addTo(self.map);

        self.overviewMarkers.push({ marker: marker, el: el, pin: pin });
      })(pins[i]);
    }
  };

  TripMapEngine.prototype._renderStopMarkers = function () {
    if (!this.map || !this.currentDay || !Array.isArray(this.currentDay.stops)) {
      return;
    }
    var self = this;
    var stops = this.currentDay.stops;
    var dayId = this.currentDay.id || null;
    var themeColor = getDayColor(dayId, this.currentDay.themeColor);

    // Pre-compute deterministic horizontal separation for stops within 25m (e.g., Honmachi Hotel start & return)
    var stopOffsets = new Array(stops.length);
    for (var si = 0; si < stops.length; si++) {
      var ptA = extractLngLat(stops[si]);
      if (!ptA) {
        stopOffsets[si] = [0, -15];
        continue;
      }
      var peers = [];
      for (var sj = 0; sj < stops.length; sj++) {
        var ptB = extractLngLat(stops[sj]);
        if (ptB && distMeters(ptA, ptB) <= 25) {
          peers.push(sj);
        }
      }
      if (peers.length >= 2) {
        var posInCluster = peers.indexOf(si);
        if (posInCluster === 0) {
          stopOffsets[si] = [-22, -15];
        } else if (posInCluster === 1) {
          stopOffsets[si] = [22, -15];
        } else {
          stopOffsets[si] = [0, -28];
        }
      } else {
        stopOffsets[si] = [0, -15];
      }
    }

    for (var i = 0; i < stops.length; i++) {
      (function (stop, idx) {
        var lngLat = extractLngLat(stop);
        if (!lngLat) {
          return;
        }

        var numText =
          stop.num !== undefined && stop.num !== null
            ? String(stop.num)
            : String(idx + 1);
        var labelText = stop.shortName || stop.name || '';

        var el = document.createElement('div');
        el.className = 'tmap-pin';
        el.setAttribute('role', 'button');
        el.setAttribute('tabindex', '0');
        el.setAttribute('data-stop-id', stop.id || '');
        el.setAttribute('aria-label', numText + '. ' + (stop.name || labelText));
        el.style.setProperty('--pin-color', themeColor);

        var numSpan = document.createElement('span');
        numSpan.className = 'tmap-pin-num';
        numSpan.textContent = numText;

        var labelSpan = document.createElement('span');
        labelSpan.className = 'tmap-pin-label';
        labelSpan.textContent = labelText;

        el.appendChild(numSpan);
        el.appendChild(labelSpan);

        var handleActivate = function (evt) {
          if (evt) {
            evt.stopPropagation();
          }
          if (self.tourActive) {
            self.stopTour();
          }
          self.activeStopId = stop.id;
          self.activeFoodId = null;
          self._applyActiveMarkerClasses();
          self._openStopPopup(stop, lngLat);
          if (self.callbacks.onStopClick) {
            self.callbacks.onStopClick(stop.id, dayId);
          }
        };

        el.addEventListener('click', handleActivate);
        el.addEventListener('keydown', function (evt) {
          if (evt.key === 'Enter' || evt.key === ' ') {
            evt.preventDefault();
            handleActivate(evt);
          }
        });

        var marker = new global.maplibregl.Marker({
          element: el,
          anchor: 'top',
          offset: stopOffsets[idx] || [0, -15]
        })
          .setLngLat(lngLat)
          .addTo(self.map);

        self.stopMarkers.set(stop.id, { marker: marker, el: el, stop: stop });
      })(stops[i], i);
    }

    this._applyActiveMarkerClasses();
  };

  TripMapEngine.prototype._renderDiningMarkers = function () {
    if (!this.map || !Array.isArray(this.diningFoods)) {
      return;
    }
    for (var i = 0; i < this.diningFoods.length; i++) {
      var food = this.diningFoods[i];
      if (food && food.id && extractLngLat(food)) {
        this._ensureSingleFoodMarker(food);
      }
    }
    this._applyActiveMarkerClasses();
  };

  TripMapEngine.prototype._syncFoodMarkers = function () {
    if (!this.map || this._destroyed || this._fallbackActive) {
      return;
    }

    var dayId = this.currentDay ? this.currentDay.id : null;
    var desiredFoods = new Map();

    var pool = this._getFoodPool();
    for (var i = 0; i < pool.length; i++) {
      var food = pool[i];
      if (!food || !food.id || !extractLngLat(food)) {
        continue;
      }

      var isForced = this.forcedFoodIds.has(food.id);
      var inDay =
        dayId &&
        Array.isArray(food.dayIds) &&
        food.dayIds.indexOf(dayId) !== -1;
      var isSnack = food.kind === 'snack';
      var layerEnabled = isSnack ? this.layerState.showSnacks : this.layerState.showMeals;

      if (isForced || (inDay && layerEnabled)) {
        desiredFoods.set(food.id, food);
      }
    }

    var self = this;
    this.foodMarkers.forEach(function (entry, id) {
      if (!desiredFoods.has(id)) {
        entry.marker.remove();
        self.foodMarkers.delete(id);
      }
    });

    desiredFoods.forEach(function (food) {
      if (!self.foodMarkers.has(food.id)) {
        self._ensureSingleFoodMarker(food);
      }
    });
  };

  TripMapEngine.prototype._ensureSingleFoodMarker = function (food) {
    if (!this.map || !food || !food.id || this.foodMarkers.has(food.id)) {
      return;
    }
    var lngLat = extractLngLat(food);
    if (!lngLat) {
      return;
    }

    var self = this;
    var isSnack = food.kind === 'snack';

    var el = document.createElement('div');
    el.className = 'tmap-food-pin' + (isSnack ? ' snack' : ' meal');
    el.setAttribute('role', 'button');
    el.setAttribute('tabindex', '0');
    el.setAttribute('data-food-id', food.id);
    el.setAttribute('data-kind', isSnack ? 'snack' : 'meal');
    el.setAttribute('title', food.name || '');
    el.setAttribute(
      'aria-label',
      (isSnack ? '간식 ' : '식당 ') + (food.name || '')
    );
    el.textContent = shortenFoodLabel(food.name || (isSnack ? '간식' : '식당'), 10);

    var handleActivate = function (evt) {
      if (evt) {
        evt.stopPropagation();
      }
      if (self.tourActive) {
        self.stopTour();
      }
      self.activeFoodId = food.id;
      self.activeStopId = null;
      self._applyActiveMarkerClasses();
      if (self._isMobileViewport() && self.mode === 'dining') {
        self._closePopup();
      } else {
        self._openFoodPopup(food, lngLat);
      }
      if (self.callbacks.onFoodClick) {
        self.callbacks.onFoodClick(food.id);
      }
    };

    el.addEventListener('click', handleActivate);
    el.addEventListener('keydown', function (evt) {
      if (evt.key === 'Enter' || evt.key === ' ') {
        evt.preventDefault();
        handleActivate(evt);
      }
    });

    var marker = new global.maplibregl.Marker({
      element: el,
      anchor: 'center'
    })
      .setLngLat(lngLat)
      .addTo(this.map);

    this.foodMarkers.set(food.id, { marker: marker, el: el, food: food });
  };

  TripMapEngine.prototype._applyActiveMarkerClasses = function () {
    var activeStopId = this.activeStopId;
    var activeFoodId = this.activeFoodId;

    this.stopMarkers.forEach(function (entry, id) {
      entry.el.classList.toggle('is-active', id === activeStopId);
    });

    this.foodMarkers.forEach(function (entry, id) {
      entry.el.classList.toggle('is-active', id === activeFoodId);
    });
  };

  TripMapEngine.prototype._getFoodPool = function () {
    if (Array.isArray(this.allFoods) && this.allFoods.length > 0) {
      return this.allFoods;
    }
    if (global.TRIP_DATA && Array.isArray(global.TRIP_DATA.foods)) {
      return global.TRIP_DATA.foods;
    }
    return [];
  };

  TripMapEngine.prototype._indexFoods = function () {
    var map = new Map();
    var pool = this._getFoodPool();
    for (var i = 0; i < pool.length; i++) {
      if (pool[i] && pool[i].id) {
        map.set(pool[i].id, pool[i]);
      }
    }
    return map;
  };

  TripMapEngine.prototype._findFoodById = function (foodId) {
    var pool = this._getFoodPool();
    for (var i = 0; i < pool.length; i++) {
      if (pool[i] && pool[i].id === foodId) {
        return pool[i];
      }
    }
    return null;
  };

  /* ------------------------------------------------------------------
   * Internal Popup Management
   * ------------------------------------------------------------------ */

  TripMapEngine.prototype._closePopup = function () {
    if (this.activePopup) {
      try {
        this.activePopup.remove();
      } catch (_err) {
        // Ignore
      }
      this.activePopup = null;
    }
  };

  TripMapEngine.prototype._openPopupAt = function (lngLat, html) {
    if (!this.map || this._destroyed || this._fallbackActive) {
      return;
    }
    this._closePopup();
    this.activePopup = new global.maplibregl.Popup({
      offset: 20,
      closeButton: true,
      closeOnClick: true,
      focusAfterOpen: false,
      maxWidth: '290px',
      className: 'tmap-popup-shell'
    })
      .setLngLat(lngLat)
      .setHTML(html)
      .addTo(this.map);

    if (this.activePopup && typeof this.activePopup.getElement === 'function') {
      var popEl = this.activePopup.getElement();
      if (popEl) {
        var innerPopup = popEl.querySelector('.tmap-popup');
        if (innerPopup) {
          innerPopup.scrollTop = 0;
        }
      }
    }
  };

  TripMapEngine.prototype._openStopPopup = function (stop, lngLat) {
    var coords = lngLat || extractLngLat(stop);
    if (!coords) {
      return;
    }
    this._openPopupAt(coords, buildStopPopupHtml(stop));
  };

  TripMapEngine.prototype._openFoodPopup = function (food, lngLat) {
    var coords = lngLat || extractLngLat(food);
    if (!coords) {
      return;
    }
    this._openPopupAt(coords, buildFoodPopupHtml(food));
  };

  TripMapEngine.prototype._openOverviewPopup = function (pin, lngLat) {
    var coords = lngLat || extractLngLat(pin);
    if (!coords) {
      return;
    }
    this._openPopupAt(coords, buildOverviewPinPopupHtml(pin));
  };

  /* ------------------------------------------------------------------
   * Internal Bounds Calculation
   * ------------------------------------------------------------------ */

  TripMapEngine.prototype._fitPoints = function (points, padding, maxZoom, duration) {
    if (!this.map || !Array.isArray(points) || points.length === 0) {
      return;
    }
    var animDuration = typeof duration === 'number' ? duration : 650;
    if (points.length === 1) {
      var moveMethod = typeof this.map.easeTo === 'function' ? 'easeTo' : 'flyTo';
      this.map[moveMethod]({
        center: points[0],
        zoom: Math.min(maxZoom || 14.8, 14.8),
        duration: animDuration,
        essential: true
      });
      return;
    }

    var bounds = new global.maplibregl.LngLatBounds(points[0], points[0]);
    for (var i = 1; i < points.length; i++) {
      bounds.extend(points[i]);
    }

    this._resetMapPadding();
    this.map.fitBounds(bounds, {
      padding: padding || this._getFitPadding('day'),
      maxZoom: maxZoom || 15.4,
      duration: animDuration,
      essential: true
    });
  };

  TripMapEngine.prototype._fitOverviewBounds = function (dayFilter) {
    if (!this.overviewData) {
      return;
    }
    var filter = normalizeDayKey(dayFilter || 'all');
    var matchedPoints = [];
    var allPoints = [];

    var tracks = Array.isArray(this.overviewData.tracks) ? this.overviewData.tracks : [];
    for (var i = 0; i < tracks.length; i++) {
      var coords = sanitizeLineCoords(tracks[i] && tracks[i].coords);
      var trackMatch =
        filter === 'all' || matchesDayFilter(tracks[i].day || tracks[i].dayId, filter);
      for (var c = 0; c < coords.length; c++) {
        allPoints.push(coords[c]);
        if (trackMatch) {
          matchedPoints.push(coords[c]);
        }
      }
    }

    var pins = Array.isArray(this.overviewData.pins) ? this.overviewData.pins : [];
    for (var j = 0; j < pins.length; j++) {
      var pt = extractLngLat(pins[j]);
      if (!pt) {
        continue;
      }
      allPoints.push(pt);
      var pDay = pins[j].day || pins[j].dayId || 'all';
      if (filter === 'all' || matchesDayFilter(pDay, filter)) {
        matchedPoints.push(pt);
      }
    }

    var targetPoints = matchedPoints.length > 0 ? matchedPoints : allPoints;
    this._fitPoints(targetPoints, this._getFitPadding('overview'), 14.5, 650);
  };

  TripMapEngine.prototype._fitDayBounds = function (dayObj, duration) {
    if (!dayObj) {
      return;
    }
    var points = [];

    if (Array.isArray(dayObj.stops)) {
      for (var i = 0; i < dayObj.stops.length; i++) {
        var pt = extractLngLat(dayObj.stops[i]);
        if (pt) {
          points.push(pt);
        }
      }
    }

    if (Array.isArray(dayObj.tracks)) {
      for (var j = 0; j < dayObj.tracks.length; j++) {
        var coords = sanitizeLineCoords(dayObj.tracks[j] && dayObj.tracks[j].coords);
        for (var c = 0; c < coords.length; c++) {
          points.push(coords[c]);
        }
      }
    }

    this._fitPoints(points, this._getFitPadding('day'), 15.5, duration);
  };

  TripMapEngine.prototype._fitDiningBounds = function (foods) {
    if (!Array.isArray(foods) || foods.length === 0) {
      return;
    }
    var points = [];
    for (var i = 0; i < foods.length; i++) {
      var pt = extractLngLat(foods[i]);
      if (pt) {
        points.push(pt);
      }
    }
    this._fitPoints(points, this._getFitPadding('dining'), 15.2, 650);
  };

  // Export globally
  global.TripMapEngine = TripMapEngine;
})(typeof window !== 'undefined' ? window : globalThis);
