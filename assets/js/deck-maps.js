/**
 * DeckMapController — Single persistent TripMapEngine pooling & reparenting controller
 * for the 2027 Osaka · Kyoto · Nara 16:9 presentation slide deck.
 *
 * Guarantees:
 *   - Exactly 1 TripMapEngine / MapLibre WebGL context across the entire 29-slide deck.
 *   - Clean reparenting between .deck-map-slot (map slides) and #deckMapParking (780x570 offscreen).
 *   - Never calls fitCurrent() after renderDay() so defaultPreset framing is preserved.
 *   - Resolves Day 4 A/B choice identically to app.js getResolvedDayObj() for both
 *     d4-morning-ab and d4-hotel-pickup (returnTracks and transitFromPrev.line).
 */
(function (global) {
  'use strict';

  var STOP_EVENTS = ['click', 'mousedown', 'pointerdown', 'wheel', 'touchstart'];

  function resolveElement(elOrSelector) {
    if (!elOrSelector || typeof document === 'undefined') {
      return null;
    }
    if (typeof elOrSelector === 'string') {
      return document.querySelector(elOrSelector);
    }
    return elOrSelector;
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

  function normalizeOverviewFilter(raw) {
    if (!raw || raw === 'all') {
      return 'all';
    }
    var val = String(raw).trim().toLowerCase();
    if (val === 'day1' || val === 'day2' || val === 'day3' || val === 'day4') {
      return val;
    }
    return 'all';
  }

  function DeckMapController(options) {
    var opts = options && typeof options === 'object' ? options : {};
    this.options = opts;
    this.data = opts.data || global.TRIP_DATA || {};

    this.mode = null; // 'overview' | 'day'
    this.dayId = null; // 'day1' | 'day2' | 'day3' | 'day4'
    this.overviewFilter = 'all';
    this.styleMode = 'vector';
    this.layerState = { showMeals: false, showSnacks: false };
    this.day4Choice = opts.day4Choice === 'B' ? 'B' : 'A';
    this.activeStopId = null;
    this.mounted = false;
    this.currentSlot = null;

    this.parkingEl = this._ensureParkingEl(opts.parkingEl);
    this.frameEl = this._ensureFrameEl(opts.frameEl);
    this.mapEl = this.frameEl.querySelector('#deckLiveMap');
    this.layerGroupEl = this.frameEl.querySelector('.deck-map-layer-group');
    this.overviewBarEl = this.frameEl.querySelector('.deck-map-overview-bar');
    this.day4BarEl = this.frameEl.querySelector('.deck-map-day4-bar');
    this.stopBarEl = this.frameEl.querySelector('.deck-map-stop-bar');

    this._bindFrameGuards();
    this._bindToolbarEvents();
    this.engine = this._ensureEngine();
    this._syncToolbarState();
  }

  DeckMapController.prototype._getData = function () {
    if (this.data && Array.isArray(this.data.days)) {
      return this.data;
    }
    if (global.TRIP_DATA) {
      this.data = global.TRIP_DATA;
    }
    return this.data || {};
  };

  DeckMapController.prototype._ensureParkingEl = function (provided) {
    var el = resolveElement(provided) || (typeof document !== 'undefined' ? document.getElementById('deckMapParking') : null);
    if (!el && typeof document !== 'undefined') {
      el = document.createElement('div');
      el.id = 'deckMapParking';
      var stage = document.getElementById('stage') || document.body;
      stage.appendChild(el);
    }
    return el;
  };

  DeckMapController.prototype._ensureFrameEl = function (provided) {
    var existing = resolveElement(provided) || (typeof document !== 'undefined' ? document.getElementById('deckMapFrame') : null);
    if (existing) {
      if (!existing.querySelector('#deckLiveMap')) {
        existing.innerHTML = this._buildFrameInnerHtml();
      }
      if (!existing.parentNode && this.parkingEl) {
        this.parkingEl.appendChild(existing);
      }
      return existing;
    }

    var frame = document.createElement('div');
    frame.id = 'deckMapFrame';
    frame.className = 'deck-map-frame';
    frame.innerHTML = this._buildFrameInnerHtml();
    if (this.parkingEl) {
      this.parkingEl.appendChild(frame);
    }
    return frame;
  };

  DeckMapController.prototype._buildFrameInnerHtml = function () {
    return (
      '<div id="deckLiveMap" aria-label="오사카 교토 나라 고해상도 지도"></div>' +
      '<div class="deck-map-toolbar" role="toolbar" aria-label="지도 보기 도구">' +
        '<div class="deck-map-group" role="group" aria-label="지도 스타일">' +
          '<button type="button" class="deck-map-btn is-active" data-map-style="vector" aria-pressed="true">벡터</button>' +
          '<button type="button" class="deck-map-btn" data-map-style="satellite" aria-pressed="false">위성</button>' +
        '</div>' +
        '<div class="deck-map-group deck-map-layer-group" hidden role="group" aria-label="맛집 레이어">' +
          '<button type="button" class="deck-map-btn is-meal" data-map-layer="meals" aria-pressed="false">식당핀</button>' +
          '<button type="button" class="deck-map-btn is-snack" data-map-layer="snacks" aria-pressed="false">간식핀</button>' +
        '</div>' +
        '<div class="deck-map-group">' +
          '<button type="button" class="deck-map-btn" data-map-action="fit">전체보기</button>' +
        '</div>' +
      '</div>' +
      '<div class="deck-map-overview-bar" hidden role="group" aria-label="일차 동선 필터">' +
        '<button type="button" class="deck-map-chip is-active" data-overview-day="all" aria-pressed="true">전체</button>' +
        '<button type="button" class="deck-map-chip" data-overview-day="day1" aria-pressed="false">1일차</button>' +
        '<button type="button" class="deck-map-chip" data-overview-day="day2" aria-pressed="false">2일차</button>' +
        '<button type="button" class="deck-map-chip" data-overview-day="day3" aria-pressed="false">3일차</button>' +
        '<button type="button" class="deck-map-chip" data-overview-day="day4" aria-pressed="false">4일차</button>' +
      '</div>' +
      '<div class="deck-map-day4-bar" hidden role="group" aria-label="4일차 오전 코스 선택">' +
        '<button type="button" class="deck-map-chip is-active" data-map-day4="A" aria-pressed="true">A안 · 우메다</button>' +
        '<button type="button" class="deck-map-chip" data-map-day4="B" aria-pressed="false">B안 · 난바·구로몬</button>' +
      '</div>' +
      '<div class="deck-map-stop-bar" hidden role="group" aria-label="스톱 구간 선택"></div>'
    );
  };

  DeckMapController.prototype._bindFrameGuards = function () {
    if (!this.frameEl || this.frameEl.getAttribute('data-deck-map-guarded') === '1') {
      return;
    }
    this.frameEl.setAttribute('data-deck-map-guarded', '1');
    for (var i = 0; i < STOP_EVENTS.length; i++) {
      this.frameEl.addEventListener(STOP_EVENTS[i], function (evt) {
        evt.stopPropagation();
      });
    }
  };

  DeckMapController.prototype._bindToolbarEvents = function () {
    if (!this.frameEl || this.frameEl.getAttribute('data-deck-toolbar-bound') === '1') {
      return;
    }
    this.frameEl.setAttribute('data-deck-toolbar-bound', '1');
    var self = this;

    this.frameEl.addEventListener('click', function (evt) {
      var target = evt.target && evt.target.closest ? evt.target.closest('button') : null;
      if (!target) {
        return;
      }

      var styleVal = target.getAttribute('data-map-style');
      if (styleVal) {
        evt.stopPropagation();
        self.setStyleMode(styleVal);
        return;
      }

      var layerVal = target.getAttribute('data-map-layer');
      if (layerVal === 'meals') {
        evt.stopPropagation();
        self.setFoodLayers({ showMeals: !self.layerState.showMeals });
        return;
      }
      if (layerVal === 'snacks') {
        evt.stopPropagation();
        self.setFoodLayers({ showSnacks: !self.layerState.showSnacks });
        return;
      }

      var actionVal = target.getAttribute('data-map-action');
      if (actionVal === 'fit') {
        evt.stopPropagation();
        self.fitAll();
        return;
      }

      var ovDay = target.getAttribute('data-overview-day');
      if (ovDay) {
        evt.stopPropagation();
        if (global.DeckNav && typeof global.DeckNav.setOverviewFilter === 'function') {
          global.DeckNav.setOverviewFilter(ovDay);
        } else {
          self.setOverviewFilter(ovDay);
        }
        return;
      }

      var d4Choice = target.getAttribute('data-map-day4');
      if (d4Choice) {
        evt.stopPropagation();
        if (global.DeckNav && typeof global.DeckNav.setDay4Choice === 'function') {
          global.DeckNav.setDay4Choice(d4Choice);
        } else {
          self.setDay4Choice(d4Choice);
        }
        return;
      }

      var stopId = target.getAttribute('data-map-stop-id');
      if (stopId) {
        evt.stopPropagation();
        self.focusStop(stopId);
      }
    });
  };

  DeckMapController.prototype._ensureEngine = function () {
    if (global.__deckMapEngine) {
      return global.__deckMapEngine;
    }
    if (typeof global.TripMapEngine !== 'function' || !this.mapEl) {
      return null;
    }

    var self = this;
    global.__deckMapEngine = new global.TripMapEngine(this.mapEl, {
      onStopClick: function (stopId, dayId) {
        self.activeStopId = stopId;
        self._syncStopHighlights(stopId);
        if (typeof self.options.onStopClick === 'function') {
          self.options.onStopClick(stopId, dayId);
        }
      },
      onFoodClick: function (foodId) {
        if (typeof self.options.onFoodClick === 'function') {
          self.options.onFoodClick(foodId);
        }
      }
    });
    return global.__deckMapEngine;
  };

  DeckMapController.prototype._getDayById = function (dayId) {
    var data = this._getData();
    var days = Array.isArray(data.days) ? data.days : [];
    for (var i = 0; i < days.length; i++) {
      if (days[i] && days[i].id === dayId) {
        return days[i];
      }
    }
    return null;
  };

  DeckMapController.prototype._getResolvedDayObj = function (dayId) {
    var dayObj = this._getDayById(dayId);
    if (!dayObj || dayObj.id !== 'day4' || !Array.isArray(dayObj.stops)) {
      return dayObj;
    }
    var choice = this.day4Choice === 'B' ? 'B' : 'A';
    var morningStop = null;
    for (var i = 0; i < dayObj.stops.length; i++) {
      if (dayObj.stops[i] && dayObj.stops[i].id === 'd4-morning-ab') {
        morningStop = dayObj.stops[i];
        break;
      }
    }
    var opts = morningStop && morningStop.day4Options ? morningStop.day4Options : null;
    var opt = opts ? (opts[choice] || opts.A || null) : null;
    if (!opt) {
      return dayObj;
    }

    var resolvedStops = dayObj.stops.map(function (st) {
      if (!st) {
        return st;
      }
      if (st.id === 'd4-morning-ab') {
        var nextTransit = st.transitFromPrev
          ? Object.assign({}, st.transitFromPrev, {
              line: opt.transitLine || st.transitFromPrev.line,
              duration: opt.duration || st.transitFromPrev.duration
            })
          : null;
        return Object.assign({}, st, {
          shortName: opt.shortName || st.shortName,
          area: opt.area || st.area,
          lng: typeof opt.lng === 'number' ? opt.lng : st.lng,
          lat: typeof opt.lat === 'number' ? opt.lat : st.lat,
          legTracks: Array.isArray(opt.legTracks) ? opt.legTracks.slice() : st.legTracks,
          transitFromPrev: nextTransit,
          summary: opt.summary || st.summary,
          highlights: Array.isArray(opt.highlights) ? opt.highlights.slice() : st.highlights,
          nearbyFoodIds: Array.isArray(opt.nearbyFoodIds) ? opt.nearbyFoodIds.slice() : st.nearbyFoodIds,
          split: opt.split !== undefined ? opt.split : st.split
        });
      }
      if (st.id === 'd4-hotel-pickup') {
        var retTracks = Array.isArray(opt.returnTracks) ? opt.returnTracks.slice() : st.legTracks;
        var retLine =
          choice === 'B'
            ? '미도스지선 난바 → 혼마치 복귀'
            : '미도스지선 우메다 → 혼마치 복귀';
        var nextRetTransit = st.transitFromPrev
          ? Object.assign({}, st.transitFromPrev, { line: retLine })
          : null;
        return Object.assign({}, st, {
          legTracks: retTracks,
          transitFromPrev: nextRetTransit
        });
      }
      return st;
    });

    return Object.assign({}, dayObj, { stops: resolvedStops });
  };

  DeckMapController.prototype._renderStopChips = function (dayObj) {
    if (!this.stopBarEl) {
      return;
    }
    var stops = dayObj && Array.isArray(dayObj.stops) ? dayObj.stops : [];
    var html = '';
    for (var i = 0; i < stops.length; i++) {
      var st = stops[i];
      if (!st || !st.id) {
        continue;
      }
      var num = st.num !== undefined && st.num !== null ? String(st.num) : String(i + 1);
      var label = st.shortName || st.name || '';
      var isActive = this.activeStopId === st.id;
      html +=
        '<button type="button" class="deck-map-stop-chip' +
        (isActive ? ' is-active' : '') +
        '" data-map-stop-id="' +
        escapeHtml(st.id) +
        '" aria-pressed="' +
        (isActive ? 'true' : 'false') +
        '">' +
        escapeHtml(num + '. ' + label) +
        '</button>';
    }
    this.stopBarEl.innerHTML = html;
  };

  DeckMapController.prototype._syncStopHighlights = function (stopId) {
    if (this.stopBarEl) {
      var chips = this.stopBarEl.querySelectorAll('[data-map-stop-id]');
      for (var i = 0; i < chips.length; i++) {
        var match = chips[i].getAttribute('data-map-stop-id') === stopId;
        chips[i].classList.toggle('is-active', match);
        chips[i].setAttribute('aria-pressed', match ? 'true' : 'false');
      }
    }
    var scope = this.currentSlot && this.currentSlot.closest ? (this.currentSlot.closest('.slide') || document) : document;
    var rows = scope.querySelectorAll('[data-focus-stop]');
    for (var j = 0; j < rows.length; j++) {
      var rowMatch = rows[j].getAttribute('data-focus-stop') === stopId;
      rows[j].classList.toggle('is-active', rowMatch);
    }
  };

  DeckMapController.prototype._syncToolbarState = function () {
    var isOverview = this.mode === 'overview';
    var isDay4 = this.mode === 'day' && this.dayId === 'day4';

    if (this.layerGroupEl) {
      this.layerGroupEl.hidden = isOverview;
    }
    if (this.overviewBarEl) {
      this.overviewBarEl.hidden = !isOverview;
    }
    if (this.day4BarEl) {
      this.day4BarEl.hidden = !isDay4;
    }
    if (this.stopBarEl) {
      this.stopBarEl.hidden = isOverview || this.mode !== 'day';
    }

    var styleBtns = this.frameEl.querySelectorAll('[data-map-style]');
    for (var i = 0; i < styleBtns.length; i++) {
      var activeStyle = styleBtns[i].getAttribute('data-map-style') === this.styleMode;
      styleBtns[i].classList.toggle('is-active', activeStyle);
      styleBtns[i].setAttribute('aria-pressed', activeStyle ? 'true' : 'false');
    }

    var mealBtn = this.frameEl.querySelector('[data-map-layer="meals"]');
    if (mealBtn) {
      mealBtn.classList.toggle('is-active', Boolean(this.layerState.showMeals));
      mealBtn.setAttribute('aria-pressed', this.layerState.showMeals ? 'true' : 'false');
    }

    var snackBtn = this.frameEl.querySelector('[data-map-layer="snacks"]');
    if (snackBtn) {
      snackBtn.classList.toggle('is-active', Boolean(this.layerState.showSnacks));
      snackBtn.setAttribute('aria-pressed', this.layerState.showSnacks ? 'true' : 'false');
    }

    var ovBtns = this.frameEl.querySelectorAll('[data-overview-day]');
    for (var j = 0; j < ovBtns.length; j++) {
      var activeOv = ovBtns[j].getAttribute('data-overview-day') === this.overviewFilter;
      ovBtns[j].classList.toggle('is-active', activeOv);
      ovBtns[j].setAttribute('aria-pressed', activeOv ? 'true' : 'false');
    }

    var d4Btns = this.frameEl.querySelectorAll('[data-map-day4]');
    for (var k = 0; k < d4Btns.length; k++) {
      var activeD4 = d4Btns[k].getAttribute('data-map-day4') === this.day4Choice;
      d4Btns[k].classList.toggle('is-active', activeD4);
      d4Btns[k].setAttribute('aria-pressed', activeD4 ? 'true' : 'false');
    }
  };

  /**
   * Reparent #deckMapFrame into target slotEl and render either overview or a single day.
   * Never calls fitCurrent() after renderDay() so defaultPreset framing is preserved.
   */
  DeckMapController.prototype.mountTo = function (slotEl, mode, opts) {
    var targetSlot = resolveElement(slotEl);
    if (!targetSlot || !this.frameEl) {
      return false;
    }

    var options = opts && typeof opts === 'object' ? opts : {};
    var data = this._getData();
    var engine = this._ensureEngine();

    if (options.day4Choice === 'A' || options.day4Choice === 'B') {
      this.day4Choice = options.day4Choice;
    }
    if (options.dayFilter || options.overviewFilter) {
      this.overviewFilter = normalizeOverviewFilter(options.dayFilter || options.overviewFilter);
    }
    if (typeof options.showMeals === 'boolean') {
      this.layerState.showMeals = options.showMeals;
    }
    if (typeof options.showSnacks === 'boolean') {
      this.layerState.showSnacks = options.showSnacks;
    }

    if (this.frameEl.parentNode !== targetSlot) {
      targetSlot.appendChild(this.frameEl);
    }
    this.mounted = true;
    this.currentSlot = targetSlot;

    if (engine) {
      engine.resize();
    }

    if (mode === 'overview') {
      this.mode = 'overview';
      this.dayId = null;
      this.activeStopId = null;
      this._syncToolbarState();
      this._syncStopHighlights(null);

      if (engine) {
        if (this.overviewFilter === 'all') {
          engine.renderOverview(data.kansaiOverview, data.days || []);
        } else {
          engine.overviewDays = Array.isArray(data.days) ? data.days : [];
          engine.renderOverview(data.kansaiOverview, this.overviewFilter);
        }
      }
    } else {
      var targetDayId = mode === 'day' ? (options.dayId || 'day1') : mode;
      this.mode = 'day';
      this.dayId = targetDayId;
      this.activeStopId = options.focusStopId || null;

      var resolvedDay = this._getResolvedDayObj(targetDayId);
      this._renderStopChips(resolvedDay);
      this._syncToolbarState();

      if (engine && resolvedDay) {
        engine.renderDay(resolvedDay, data.foods || [], this.layerState);
        if (options.focusStopId) {
          this.focusStop(options.focusStopId, { openPopup: false });
        } else {
          this._syncStopHighlights(null);
        }
      }
    }

    if (engine && typeof global.requestAnimationFrame === 'function') {
      global.requestAnimationFrame(function () {
        engine.resize();
      });
    }

    return true;
  };

  /**
   * Park #deckMapFrame offscreen in #deckMapParking when navigating to non-map slides.
   */
  DeckMapController.prototype.park = function () {
    if (this.engine) {
      if (typeof this.engine.stopTour === 'function') {
        this.engine.stopTour();
      }
      if (typeof this.engine._closePopup === 'function') {
        this.engine._closePopup();
      }
    }
    if (this.frameEl && this.parkingEl && this.frameEl.parentNode !== this.parkingEl) {
      this.parkingEl.appendChild(this.frameEl);
    }
    this.mounted = false;
    this.currentSlot = null;
  };

  /**
   * Focus a stop along its real rail/walk track with beacon animation and popup.
   */
  DeckMapController.prototype.focusStop = function (stopId, focusOpts) {
    if (!stopId || !this.engine) {
      return false;
    }
    var opts = Object.assign(
      { fitLeg: true, animateBeacon: true, openPopup: true },
      focusOpts && typeof focusOpts === 'object' ? focusOpts : {}
    );
    var ok = this.engine.focusStep(stopId, opts);
    if (ok) {
      this.activeStopId = stopId;
      this._syncStopHighlights(stopId);
    }
    return ok;
  };

  /**
   * Switch Day 4 morning A/B choice and update both d4-morning-ab and d4-hotel-pickup.
   */
  DeckMapController.prototype.setDay4Choice = function (choice, opts) {
    var nextChoice = choice === 'B' ? 'B' : 'A';
    this.day4Choice = nextChoice;
    this._syncToolbarState();

    if (this.mounted && this.mode === 'day' && this.dayId === 'day4' && this.engine) {
      var data = this._getData();
      var resolvedDay = this._getResolvedDayObj('day4');
      this._renderStopChips(resolvedDay);

      var skipFit = Boolean(opts && opts.skipFit) || Boolean(this.activeStopId);
      if (resolvedDay) {
        this.engine.renderDay(
          resolvedDay,
          data.foods || [],
          this.layerState,
          skipFit ? { skipFit: true } : undefined
        );
        if (this.activeStopId) {
          this.focusStop(this.activeStopId, { openPopup: false });
        } else {
          this._syncStopHighlights(null);
        }
      }
    }

    if (typeof this.options.onDay4ChoiceChange === 'function') {
      this.options.onDay4ChoiceChange(nextChoice);
    }
    return nextChoice;
  };

  DeckMapController.prototype.setOverviewFilter = function (filter, opts) {
    var nextFilter = normalizeOverviewFilter(filter);
    this.overviewFilter = nextFilter;
    this._syncToolbarState();

    if (this.mounted && this.mode === 'overview' && this.engine) {
      var data = this._getData();
      if (nextFilter === 'all') {
        this.engine.renderOverview(data.kansaiOverview, data.days || []);
      } else {
        this.engine.overviewDays = Array.isArray(data.days) ? data.days : [];
        this.engine.renderOverview(data.kansaiOverview, nextFilter);
      }
    }

    if (!(opts && opts.silent) && typeof this.options.onOverviewFilterChange === 'function') {
      this.options.onOverviewFilterChange(nextFilter);
    }
    return nextFilter;
  };

  DeckMapController.prototype.setStyleMode = function (styleMode) {
    var nextStyle = styleMode === 'satellite' ? 'satellite' : 'vector';
    this.styleMode = nextStyle;
    this._syncToolbarState();
    if (this.engine && typeof this.engine.setStyleMode === 'function') {
      this.engine.setStyleMode(nextStyle);
    }
    return nextStyle;
  };

  DeckMapController.prototype.setFoodLayers = function (nextState) {
    if (nextState && typeof nextState === 'object') {
      if (typeof nextState.showMeals === 'boolean') {
        this.layerState.showMeals = nextState.showMeals;
      }
      if (typeof nextState.showSnacks === 'boolean') {
        this.layerState.showSnacks = nextState.showSnacks;
      }
    }
    this._syncToolbarState();
    if (this.engine && typeof this.engine.setFoodLayers === 'function') {
      this.engine.setFoodLayers(this.layerState);
    }
    return Object.assign({}, this.layerState);
  };

  DeckMapController.prototype.fitAll = function () {
    if (this.engine && typeof this.engine.fitCurrent === 'function') {
      this.activeStopId = null;
      this._syncStopHighlights(null);
      this.engine.fitCurrent();
    }
  };

  DeckMapController.prototype.resize = function () {
    if (this.engine && typeof this.engine.resize === 'function') {
      this.engine.resize();
    }
  };

  DeckMapController.prototype.getActiveWebGLCount = function () {
    if (typeof document === 'undefined') {
      return 0;
    }
    return document.querySelectorAll('canvas.maplibregl-canvas').length;
  };

  DeckMapController.prototype.getState = function () {
    return {
      mode: this.mode,
      dayId: this.dayId,
      overviewFilter: this.overviewFilter,
      styleMode: this.styleMode,
      layerState: Object.assign({}, this.layerState),
      day4Choice: this.day4Choice,
      activeStopId: this.activeStopId,
      mounted: this.mounted
    };
  };

  global.DeckMapController = DeckMapController;
})(window);
