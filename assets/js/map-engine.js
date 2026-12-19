/**
 * TripMapEngine — MapLibre GL JS v4.7.1 high-DPI vector & satellite map engine
 * for the 2027 Osaka · Kyoto · Nara family travel web guide.
 *
 * Styles (0 API keys):
 *   - 'vector'    : OpenFreeMap Bright (Retina crisp vector tiles)
 *   - 'satellite' : Esri World Imagery + Esri World Boundaries & Places
 *
 * Public API:
 *   new window.TripMapEngine(containerEl, callbacks)
 *   - setStyleMode('vector' | 'satellite')
 *   - getStyleMode()
 *   - renderOverview(overviewData, dayFilter = 'all')
 *   - renderDay(dayObj, allFoods, layerState = { showMeals: false, showSnacks: false })
 *   - applyPreset(presetId, options)
 *   - getActivePresetId()
 *   - setFoodLayers({ showMeals, showSnacks })
 *   - focusStop(stopId, opts = { openPopup: true, zoom: 14.8 })
 *   - focusFood(foodId)
 *   - fitCurrent()
 *   - startTour()
 *   - stopTour()
 *   - isTourRunning()
 *   - resize()
 *   - destroy()
 */
(function (global) {
  'use strict';

  var VECTOR_STYLE_URL = 'https://tiles.openfreemap.org/styles/bright';
  var ESRI_IMAGERY_TILES =
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
  var ESRI_LABELS_TILES =
    'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}';

  var DEFAULT_CENTER = [135.5023, 34.6851]; // Osaka Hommachi
  var DEFAULT_ZOOM = 10.6;
  var DAY_FIT_PADDING = { top: 60, bottom: 50, left: 50, right: 50 };
  var OVERVIEW_FIT_PADDING = { top: 56, bottom: 52, left: 52, right: 52 };
  var TOUR_INTERVAL_MS = 2600;
  var ZOOM_LABEL_THRESHOLD = 12.2;
  var PRESET_FIT_DURATION = 650;
  var SCROLL_SYNC_DURATION = 550;

  var TRACK_SOURCE_ID = 'tmap-tracks-source';
  var TRACK_LAYER_IDS = [
    'tmap-tracks-dimmed-casing',
    'tmap-tracks-dimmed-rail',
    'tmap-tracks-dimmed-walk',
    'tmap-tracks-rail-casing',
    'tmap-tracks-rail',
    'tmap-tracks-walk-casing',
    'tmap-tracks-walk'
  ];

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
    var normalized = normalizeDayKey(itemDay);
    return normalized === dayFilter;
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
      onTourEnd: typeof cb.onTourEnd === 'function' ? cb.onTourEnd : null
    };

    this.map = null;
    this.styleMode = 'vector';
    this.mode = null; // 'overview' | 'day'
    this.overviewData = null;
    this.overviewDayFilter = 'all';
    this.currentDay = null;
    this.allFoods = [];
    this.layerState = { showMeals: false, showSnacks: false };
    this.forcedFoodIds = new Set();

    this.activeStopId = null;
    this.activeFoodId = null;
    this.activePresetId = null;

    this.stopMarkers = new Map();
    this.foodMarkers = new Map();
    this.overviewMarkers = [];
    this.activePopup = null;

    this.tourTimer = null;
    this.tourIndex = -1;
    this.tourActive = false;

    this._styleReady = false;
    this._destroyed = false;
    this._fallbackActive = false;
    this._statusBannerEl = null;
    this._resizeObserver = null;
    this._resizeRaf = null;
    this._hasShownInitialStyleError = false;

    this._initMap();
  }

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
        '현재 브라우저 또는 기기에서 WebGL 가속이 비활성화되어 있습니다. 우측 일정 안내와 이동 경로 텍스트는 정상적으로 확인할 수 있습니다.'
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
        scrollZoom: false,
        attributionControl: { compact: true },
        cooperativeGestures: false,
        fadeDuration: 200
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
          showCompass: true,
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
    });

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

      if (!self._styleReady && !self._hasShownInitialStyleError && (isOffline || status === 0 || status >= 400)) {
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

    // Observe container resize so sticky/responsive layouts stay sharp
    if (typeof global.ResizeObserver === 'function') {
      try {
        this._resizeObserver = new global.ResizeObserver(function () {
          if (self._destroyed) {
            return;
          }
          if (self._resizeRaf) {
            global.cancelAnimationFrame(self._resizeRaf);
          }
          self._resizeRaf = global.requestAnimationFrame(function () {
            self._resizeRaf = null;
            self.resize();
          });
        });
        this._resizeObserver.observe(this.container);
      } catch (_roErr) {
        this._resizeObserver = null;
      }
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
   * Toggle `.is-zoomed-out` on container when zoom < 12.2 so crowded pin labels
   * stay hidden at regional scale and reappear cleanly when zoomed into city areas.
   */
  TripMapEngine.prototype._syncZoomClass = function () {
    if (!this.container || !this.map || this._destroyed || this._fallbackActive) {
      return;
    }
    try {
      var zoom = typeof this.map.getZoom === 'function' ? this.map.getZoom() : DEFAULT_ZOOM;
      this.container.classList.toggle('is-zoomed-out', zoom < ZOOM_LABEL_THRESHOLD);
    } catch (_err) {
      // Ignore transient zoom read errors
    }
  };

  /**
   * Switch between 'vector' (OpenFreeMap Bright) and 'satellite' (Esri World Imagery + labels).
   * Automatically restores tracks, markers, filters, and active selection on style.load.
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
   * Restore all custom GeoJSON track layers and marker states after style.load.
   * Preserves the current camera viewport without re-fitting bounds.
   */
  TripMapEngine.prototype._restoreSceneAfterStyleLoad = function () {
    if (this._destroyed || this._fallbackActive || !this.map) {
      return;
    }

    if (this.mode === 'overview') {
      this._syncTrackLayers();
      if (this.overviewMarkers.length === 0 && this.overviewData) {
        this._renderOverviewMarkers();
      }
    } else if (this.mode === 'day') {
      this._syncTrackLayers();
      if (this.stopMarkers.size === 0 && this.currentDay) {
        this._renderStopMarkers();
      }
      this._syncFoodMarkers();
      this._applyActiveMarkerClasses();
    }
  };

  /**
   * Render Kansai 4-day overview tracks and major landmark pins.
   * @param {Object} overviewData - { tracks: [...], pins: [...] }
   * @param {string} [dayFilter='all'] - 'all' | 'day1' | 'day2' | 'day3' | 'day4'
   */
  TripMapEngine.prototype.renderOverview = function (overviewData, dayFilter) {
    this.stopTour();
    this._closePopup();

    this.mode = 'overview';
    this.overviewData = overviewData || { tracks: [], pins: [] };
    this.overviewDayFilter = normalizeDayKey(dayFilter || 'all');

    this.currentDay = null;
    this.activePresetId = null;
    this.activeStopId = null;
    this.activeFoodId = null;
    this.forcedFoodIds.clear();

    if (this._destroyed || this._fallbackActive || !this.map) {
      return;
    }

    this._clearAllMarkers();
    this._syncTrackLayers();
    this._renderOverviewMarkers();
    this._fitOverviewBounds(this.overviewDayFilter);
  };

  /**
   * Render a single day's rail/walk routes, numbered stop pins, and optional meal/snack pins.
   * Uses the day's default mapPreset if provided, otherwise fits the entire day extent.
   * @param {Object} dayObj
   * @param {Array} allFoods
   * @param {{ showMeals?: boolean, showSnacks?: boolean }} [layerState]
   */
  TripMapEngine.prototype.renderDay = function (dayObj, allFoods, layerState) {
    this.stopTour();
    this._closePopup();

    this.mode = 'day';
    this.currentDay = dayObj || null;
    this.allFoods = Array.isArray(allFoods) ? allFoods : [];
    this.layerState = {
      showMeals: Boolean(layerState && layerState.showMeals),
      showSnacks: Boolean(layerState && layerState.showSnacks)
    };
    this.forcedFoodIds.clear();
    this.activeStopId = null;
    this.activeFoodId = null;
    this.activePresetId = null;

    if (this._destroyed || this._fallbackActive || !this.map) {
      return;
    }

    this._clearAllMarkers();
    this._syncTrackLayers();
    this._renderStopMarkers();
    this._syncFoodMarkers();

    var defaultPreset = this._findDefaultPreset(this.currentDay);
    if (defaultPreset) {
      this.applyPreset(defaultPreset.id, { duration: PRESET_FIT_DURATION });
    } else {
      this._fitDayBounds(this.currentDay);
    }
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
    // [[minLng, minLat], [maxLng, maxLat]]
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
    // [minLng, minLat, maxLng, maxLat]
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
   * @param {string} presetId
   * @param {{ duration?: number }} [options]
   * @returns {boolean}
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
        this._closePopup();
        this.activePresetId = 'full';
        this.activeStopId = null;
        this.activeFoodId = null;
        this._applyActiveMarkerClasses();
        this._fitDayBounds(this.currentDay, duration);
        return true;
      }
      return false;
    }

    this.stopTour();
    this._closePopup();
    this.activePresetId = preset.id;
    this.activeStopId = null;
    this.activeFoodId = null;
    this._applyActiveMarkerClasses();

    var swNe = this._extractPresetBounds(preset);
    if (swNe) {
      var bounds = new global.maplibregl.LngLatBounds(swNe[0], swNe[1]);
      this.map.fitBounds(bounds, {
        padding: DAY_FIT_PADDING,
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
   * @param {{ showMeals?: boolean, showSnacks?: boolean }} layerState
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

    // Clear forced food markers of categories the user explicitly turned off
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
        if ((isSnack && !self.layerState.showSnacks) || (!isSnack && !self.layerState.showMeals)) {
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
   * Move smoothly to a stop in the current day and pulse-highlight its marker.
   * Supports `{ openPopup: false, zoom }` for unobtrusive Scroll-Sync tracking.
   * @param {string} stopId
   * @param {{ openPopup?: boolean, zoom?: number, duration?: number, force?: boolean, _fromTour?: boolean }} [opts]
   * @returns {boolean}
   */
  TripMapEngine.prototype.focusStop = function (stopId, opts) {
    if (this._destroyed || this._fallbackActive || !this.map || !this.currentDay) {
      return false;
    }
    var stops = Array.isArray(this.currentDay.stops) ? this.currentDay.stops : [];
    var target = null;
    for (var i = 0; i < stops.length; i++) {
      if (stops[i] && stops[i].id === stopId) {
        target = stops[i];
        break;
      }
    }
    if (!target) {
      return false;
    }
    var lngLat = extractLngLat(target);
    if (!lngLat) {
      return false;
    }

    var options = opts && typeof opts === 'object' ? opts : {};
    var openPopup = options.openPopup !== false;
    var fromTour = Boolean(options._fromTour);

    if (!fromTour && this.tourActive) {
      this.stopTour();
    }

    // Avoid redundant camera nudges during Scroll-Sync when stop is already active
    if (!openPopup && !options.force && this.activeStopId === target.id) {
      return true;
    }

    this.activeStopId = target.id;
    this.activeFoodId = null;
    this._applyActiveMarkerClasses();

    if (openPopup) {
      this._openStopPopup(target, lngLat);
      var clickZoom = typeof options.zoom === 'number' ? options.zoom : 14.8;
      this.map.flyTo({
        center: lngLat,
        zoom: clickZoom,
        speed: 1.2,
        curve: 1.3,
        essential: true
      });
    } else {
      // Scroll-Sync mode: keep map unobstructed (close stale popup) and glide via easeTo
      this._closePopup();
      var syncZoom;
      if (typeof options.zoom === 'number') {
        syncZoom = options.zoom;
      } else {
        var curZoom =
          typeof this.map.getZoom === 'function' ? this.map.getZoom() : 14.2;
        if (curZoom < 13.6) {
          syncZoom = 14.2;
        } else if (curZoom > 15.2) {
          syncZoom = 14.6;
        } else {
          syncZoom = curZoom;
        }
      }
      var moveMethod = typeof this.map.easeTo === 'function' ? 'easeTo' : 'flyTo';
      this.map[moveMethod]({
        center: lngLat,
        zoom: syncZoom,
        duration:
          typeof options.duration === 'number'
            ? options.duration
            : SCROLL_SYNC_DURATION,
        essential: true
      });
    }

    return true;
  };

  /**
   * Automatically reveal a meal/snack marker if hidden, fly to it, and open its popup.
   * @param {string} foodId
   * @returns {boolean}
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
      // Ensure marker exists even if focusFood is called outside day mode
      this._ensureSingleFoodMarker(food);
    }

    this.activeFoodId = food.id;
    this.activeStopId = null;
    this._applyActiveMarkerClasses();
    this._openFoodPopup(food, lngLat);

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
   * Re-fit map bounds to the full extent of the currently rendered day or overview.
   */
  TripMapEngine.prototype.fitCurrent = function () {
    if (this._destroyed || this._fallbackActive || !this.map) {
      return;
    }
    if (this.mode === 'overview') {
      this._fitOverviewBounds(this.overviewDayFilter);
    } else if (this.mode === 'day') {
      this.activePresetId = null;
      this._fitDayBounds(this.currentDay);
    }
  };

  /**
   * Step through the current day's stops sequentially every 2.6 seconds.
   * Automatically cancels if the user drags/interacts with the map or calls stopTour().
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

    // Reset any prior timer without firing spurious onTourEnd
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

      self.focusStop(stop.id, { _fromTour: true });
      if (self.callbacks.onTourStep) {
        self.callbacks.onTourStep(stop.id, self.tourIndex, total);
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
    } catch (_err) {
      // Ignore transient resize errors if container is temporarily hidden
    }
  };

  /**
   * Clean up map resources, listeners, markers, and ResizeObserver.
   */
  TripMapEngine.prototype.destroy = function () {
    if (this._destroyed) {
      return;
    }
    this.stopTour();
    this._destroyed = true;
    this._closePopup();
    this._clearAllMarkers();
    this._clearStatusBanner();

    if (this._resizeRaf) {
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
   * Internal GeoJSON track layer management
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
        var highlighted =
          filter === 'all' || matchesDayFilter(tr.day || tr.dayId, filter);
        var trackMode = tr.mode === 'walk' ? 'walk' : 'rail';
        features.push({
          type: 'Feature',
          properties: {
            id: tr.id || 'ov-track-' + i,
            label: tr.label || '',
            mode: trackMode,
            color: tr.color || (trackMode === 'walk' ? '#1E5649' : '#1C3557'),
            opacity: highlighted ? 0.95 : 0.16,
            casingOpacity: highlighted ? 0.94 : 0.12,
            dimmed: highlighted ? 0 : 1
          },
          geometry: {
            type: 'LineString',
            coordinates: coords
          }
        });
      }
    } else if (this.mode === 'day' && this.currentDay && Array.isArray(this.currentDay.tracks)) {
      var dayColor = this.currentDay.themeColor || '#1C3557';
      var dayTracks = this.currentDay.tracks;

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
            color: dtr.color || (dMode === 'walk' ? '#1E5649' : dayColor),
            opacity: 0.95,
            casingOpacity: 0.94,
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

      // 2. Highlighted rail tracks: 7.5px white casing + 4.5px solid foreground line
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

      // 3. Highlighted walk tracks: white casing + clean dashed line [2, 1.5]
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
      // Style may be mid-transition; style.load will re-invoke _syncTrackLayers
    }
  };

  /* ------------------------------------------------------------------
   * Internal HTML Marker management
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

        var el = document.createElement('div');
        el.className = 'tmap-pin tmap-overview-pin';
        el.setAttribute('role', 'button');
        el.setAttribute('tabindex', '0');
        el.setAttribute('data-pin-id', pin.id || '');
        el.setAttribute('data-day', normalizeDayKey(pinDay));
        el.setAttribute('aria-label', (pin.badge ? pin.badge + ' ' : '') + (pin.name || ''));
        if (pin.color) {
          el.style.setProperty('--pin-color', pin.color);
        }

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
          offset: [0, -15]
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
    var themeColor = this.currentDay.themeColor || '';

    for (var i = 0; i < stops.length; i++) {
      (function (stop, idx) {
        var lngLat = extractLngLat(stop);
        if (!lngLat) {
          return;
        }

        var numText =
          stop.num !== undefined && stop.num !== null ? String(stop.num) : String(idx + 1);
        var labelText = stop.shortName || stop.name || '';

        var el = document.createElement('div');
        el.className = 'tmap-pin';
        el.setAttribute('role', 'button');
        el.setAttribute('tabindex', '0');
        el.setAttribute('data-stop-id', stop.id || '');
        el.setAttribute('aria-label', numText + '. ' + (stop.name || labelText));
        if (themeColor) {
          el.style.setProperty('--pin-color', themeColor);
        }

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
            self.callbacks.onStopClick(stop.id);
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
          offset: [0, -15]
        })
          .setLngLat(lngLat)
          .addTo(self.map);

        self.stopMarkers.set(stop.id, { marker: marker, el: el, stop: stop });
      })(stops[i], i);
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

    // Remove markers no longer needed
    var self = this;
    this.foodMarkers.forEach(function (entry, id) {
      if (!desiredFoods.has(id)) {
        entry.marker.remove();
        self.foodMarkers.delete(id);
      }
    });

    // Add newly desired food markers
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
      self._openFoodPopup(food, lngLat);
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
   * Internal Popup management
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
      maxWidth: '290px',
      className: 'tmap-popup'
    })
      .setLngLat(lngLat)
      .setHTML(html)
      .addTo(this.map);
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
   * Internal Bounds calculation
   * ------------------------------------------------------------------ */

  TripMapEngine.prototype._fitPoints = function (points, padding, maxZoom, duration) {
    if (!this.map || !Array.isArray(points) || points.length === 0) {
      return;
    }
    var animDuration = typeof duration === 'number' ? duration : 700;
    if (points.length === 1) {
      this.map.flyTo({
        center: points[0],
        zoom: Math.min(maxZoom || 14.5, 14.5),
        duration: animDuration,
        essential: true
      });
      return;
    }

    var bounds = new global.maplibregl.LngLatBounds(points[0], points[0]);
    for (var i = 1; i < points.length; i++) {
      bounds.extend(points[i]);
    }

    this.map.fitBounds(bounds, {
      padding: padding || DAY_FIT_PADDING,
      maxZoom: maxZoom || 15.5,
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
    this._fitPoints(targetPoints, OVERVIEW_FIT_PADDING, 14.5);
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

    this._fitPoints(points, DAY_FIT_PADDING, 15.5, duration);
  };

  // Export globally
  global.TripMapEngine = TripMapEngine;
})(typeof window !== 'undefined' ? window : globalThis);
