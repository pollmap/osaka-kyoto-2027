/**
 * 2027 오사카 · 교토 · 나라 — v3 Full-Viewport (100dvh) Travel Navigation App
 * Consumes window.TRIP_DATA and window.TripMapEngine v3 defensively.
 */
(function (global) {
  'use strict';

  var DAY_COLORS = {
    overview: '#14181F',
    day1: '#1D4ED8',
    day2: '#0F766E',
    day3: '#BE123C',
    day4: '#334155'
  };

  var DEFAULT_QUICK_RULES = [
    {
      tone: 'indigo',
      title: '어린이 ICOCA 2장 (만 11세 · 만 9세)',
      detail: '두 아이 모두 초등 어린이 반값 적용. 간사이공항역 2층 JR 창구에서 어른 1명이 여권 원본 2개로 대리 발급합니다.'
    },
    {
      tone: 'alert',
      title: '현금 전용 사찰 입장권 준비',
      detail: '청수사(6인 2,400엔)와 도다이지 대불전(6인 4,000엔)은 현금 결제만 가능하므로 사전에 엔화를 챙겨 두세요.'
    },
    {
      tone: 'pine',
      title: '귀국 시 위탁 전 사후면세 스캔',
      detail: '2026.11 사후면세 제도 적용. 간사이공항 수하물 위탁 전에 세관 키오스크에서 여권과 면세 품목을 먼저 스캔합니다.'
    }
  ];

  var FALLBACK_ICOCA_COMPARISON = [
    {
      id: 'adult-iphone',
      target: '성인 · 아이폰 (Apple Wallet 모바일 ICOCA)',
      where: '출국 전 한국에서 Apple 지갑(+) → 교통카드 → 일본 → ICOCA 1분 발급',
      initialCost: '보증금 0엔 · 최소 충전 1,000엔부터 즉시 충전',
      paymentRule: 'Apple Pay 지원 카드 중 Mastercard · AMEX 권장. 현대카드 VISA는 거절 사례가 잦아 VISA만 있으면 Apple 지갑 Suica(간사이 100% 호환) 또는 실물 구매 이용.',
      airportWait: '공항 줄 대기 0초 (익스프레스 교통카드 태그 즉시 통과)',
      note: '별도 일본 앱 없이 Apple 지갑에서 바로 발급 · 충전됩니다.'
    },
    {
      id: 'adult-android',
      target: '성인 · 안드로이드 · 실물 카드',
      where: '간사이공항역 2층 JR/난카이 한국어 자동발매기 (여권 불필요)',
      initialCost: '현금 2,000엔 (보증금 500엔 + 사용 잔액 1,500엔)',
      paymentRule: '한국 출시 안드로이드폰(갤럭시 등)은 펠리카(FeliCa) 미탑재로 모바일 ICOCA 불가. 반드시 실물 카드를 현금으로 구매하세요.',
      airportWait: '발매기 다수 설치로 대기 약 1–3분',
      note: '전철역 한국어 발매기(현금)와 편의점 계산대에서 추가 충전합니다.'
    },
    {
      id: 'child-physical',
      target: '만 11세 · 만 9세 어린이 2명 (어린이 ICOCA 반값)',
      where: '간사이공항역 2층 JR 티켓 오피스(미도리노마도구치, 초록 간판)',
      initialCost: '현금 4,000엔 (2장 합계 · 각 보증금 500 + 잔액 1,500엔)',
      paymentRule: '자동발매기 불가. 어른 1명이 어린이 여권 원본 2개와 현금을 제시해 대리 발급할 수 있습니다.',
      airportWait: '창구 대기 5–20분 · 한마디: "코도모 이코카 니마이 쿠다사이"',
      note: '간사이 전 노선 개찰구에서 자동으로 약 50% 어린이 운임이 차감됩니다.'
    }
  ];

  var state = {
    data: null,
    foodsById: new Map(),
    activeTab: 'nav',          // 'nav' | 'dining' | 'transport' | 'prep'
    activeDayId: 'overview',   // 'overview' | 'day1' | 'day2' | 'day3' | 'day4'
    activeStopIndex: 0,
    viewMode: 'detail',        // 'detail' | 'timeline'
    mobileDiningMode: 'list',  // 'list' | 'map'
    mapHeight: 'mid',          // 'tall' | 'mid'
    day4Choice: 'A',           // 'A' | 'B'
    styleMode: 'vector',       // 'vector' | 'satellite'
    layerState: { showMeals: false, showSnacks: false },
    activePresetId: null,
    tourRunning: false,
    selectedFoodId: null,
    dining: {
      city: '전체',
      category: '전체',
      excludeCashOnly: false,
      query: ''
    },
    lightbox: {
      items: [],
      index: 0,
      lastFocus: null
    }
  };

  var mapEngine = null;

  /* ========================================================================
   * Utilities
   * ======================================================================== */

  function escapeHtml(val) {
    if (val === null || val === undefined) {
      return '';
    }
    return String(val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatNumber(n) {
    if (typeof n !== 'number' || !Number.isFinite(n)) {
      return String(n || '');
    }
    return n.toLocaleString('ko-KR');
  }

  function normalizeCategory(str) {
    return String(str || '').replace(/\s*·\s*/g, '·').trim();
  }

  function isCashOnlyPayment(paymentText) {
    var text = String(paymentText || '').replace(/\s+/g, '');
    if (!text) return false;
    if (text.indexOf('현금전용') !== -1 || text.indexOf('현금만') !== -1) return true;
    var hasCash = text.indexOf('현금') !== -1;
    var hasCard =
      text.indexOf('카드') !== -1 ||
      text.indexOf('ICOCA') !== -1 ||
      text.indexOf('QR') !== -1 ||
      text.indexOf('전자') !== -1;
    return hasCash && !hasCard;
  }

  function formatTelHref(raw) {
    var str = String(raw || '').trim();
    if (!str) return '';
    var hasPlus = str.charAt(0) === '+' || str.indexOf('+81') !== -1 || str.indexOf('+82') !== -1;
    var digits = str.replace(/[^\d]/g, '');
    return digits ? 'tel:' + (hasPlus ? '+' : '') + digits : '';
  }

  function getGoogleMapsUrl(food) {
    if (food && food.googleMapsUrl) return food.googleMapsUrl;
    if (!food) return 'https://www.google.com/maps';
    var q = [food.nameJa || food.name, food.area || food.city].filter(Boolean).join(' ');
    return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);
  }

  function getDayColor(dayId) {
    return DAY_COLORS[dayId] || '#1D4ED8';
  }

  function getDayById(dayId) {
    if (!state.data || !Array.isArray(state.data.days)) return null;
    for (var i = 0; i < state.data.days.length; i++) {
      if (state.data.days[i].id === dayId) return state.data.days[i];
    }
    return null;
  }

  function getResolvedDayObj(dayObj) {
    if (!dayObj || dayObj.id !== 'day4' || !Array.isArray(dayObj.stops)) {
      return dayObj;
    }
    var choice = state.day4Choice === 'B' ? 'B' : 'A';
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
      if (!st) return st;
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
        var retLine = choice === 'B'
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
  }

  function clearActivePresetChips() {
    state.activePresetId = null;
    var chips = document.querySelectorAll('#mapPresetOverlay .preset-chip.is-active');
    for (var i = 0; i < chips.length; i++) {
      chips[i].classList.remove('is-active');
    }
  }

  function buildDay4SwitchHtml(dayObj) {
    if (!dayObj || dayObj.id !== 'day4' || !Array.isArray(dayObj.stops)) return '';
    var morningStop = null;
    for (var i = 0; i < dayObj.stops.length; i++) {
      if (dayObj.stops[i] && dayObj.stops[i].id === 'd4-morning-ab') {
        morningStop = dayObj.stops[i];
        break;
      }
    }
    var opts = morningStop && morningStop.day4Options ? morningStop.day4Options : null;
    var labelA = (opts && opts.A && opts.A.tabLabel) ? opts.A.tabLabel : 'A안 · 우메다 쇼핑·런치';
    var labelB = (opts && opts.B && opts.B.tabLabel) ? opts.B.tabLabel : 'B안 · 난바·구로몬 시장';
    var isA = state.day4Choice !== 'B';
    return (
      '<div class="day4-ab-switch" role="group" aria-label="4일차 오전 코스 선택">' +
      '<button type="button" class="day4-ab-btn' + (isA ? ' is-active' : '') + '" data-day4-choice="A" aria-pressed="' + (isA ? 'true' : 'false') + '">' + escapeHtml(labelA) + '</button>' +
      '<button type="button" class="day4-ab-btn' + (!isA ? ' is-active' : '') + '" data-day4-choice="B" aria-pressed="' + (!isA ? 'true' : 'false') + '">' + escapeHtml(labelB) + '</button>' +
      '</div>'
    );
  }

  function bindDay4SwitchEvents(container) {
    if (!container) return;
    var btns = container.querySelectorAll('[data-day4-choice]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].addEventListener('click', function () {
        setDay4Choice(this.getAttribute('data-day4-choice'));
      });
    }
  }

  function setDay4Choice(choice) {
    state.day4Choice = choice === 'B' ? 'B' : 'A';
    var rawDay = getDayById('day4');
    if (!rawDay) return;
    var resolvedDay = getResolvedDayObj(rawDay);

    if (state.activeDayId === 'day4') {
      var stops = Array.isArray(resolvedDay.stops) ? resolvedDay.stops : [];
      var activeStop = stops[state.activeStopIndex] || stops[1] || stops[0];

      renderTurnBar(resolvedDay);
      updateNavHud(resolvedDay, activeStop);
      renderNavSheetContent(resolvedDay);

      if (state.activeTab === 'nav' && mapEngine) {
        clearActivePresetChips();
        mapEngine.renderDay(resolvedDay, state.data.foods || [], state.layerState, { skipFit: true });
        if (activeStop) {
          callFocusStep(activeStop.id, { fitLeg: true, animateBeacon: true, openPopup: false });
        }
      }
    }
  }

  function formatDayShortLabel(dayId) {
    var map = { day1: '1일차', day2: '2일차', day3: '3일차', day4: '4일차' };
    return map[dayId] || dayId;
  }

  function collectStopPhotos(stop) {
    var list = [];
    var seen = new Set();
    function add(src, caption) {
      if (!src || seen.has(src)) return;
      seen.add(src);
      list.push({ src: src, caption: caption || (stop && stop.name) || '' });
    }
    if (stop && Array.isArray(stop.gallery) && stop.gallery.length > 0) {
      for (var i = 0; i < stop.gallery.length; i++) {
        var g = stop.gallery[i];
        if (typeof g === 'string') add(g, stop.name);
        else if (g && g.src) add(g.src, g.caption || stop.name);
      }
    }
    if (list.length === 0 && stop && stop.img) {
      add(stop.img, stop.name);
    }
    return list;
  }

  function normalizePayment(payment) {
    if (!payment) return null;
    if (typeof payment === 'string') {
      var k = isCashOnlyPayment(payment)
        ? 'cash'
        : payment.indexOf('QR') !== -1
        ? 'qr'
        : payment.indexOf('무료') !== -1
        ? 'free'
        : 'card';
      return { kind: k, label: payment, detail: '' };
    }
    return {
      kind: (payment.kind || 'card').toLowerCase(),
      label: payment.label || '',
      detail: payment.detail || ''
    };
  }

  function getPaymentKindTitle(kind) {
    if (kind === 'cash') return '현금 전용';
    if (kind === 'qr') return 'QR · e티켓';
    if (kind === 'free') return '무료 입장';
    return '카드 · ICOCA';
  }

  function formatMenusList(menus) {
    if (!Array.isArray(menus)) return [];
    return menus
      .slice(0, 4)
      .map(function (m) {
        if (typeof m === 'string') return m;
        if (m && typeof m === 'object') return [m.name || m.label, m.price].filter(Boolean).join(' — ');
        return '';
      })
      .filter(Boolean);
  }

  function renderTextOrObjLi(item) {
    if (typeof item === 'string') return '<li>' + escapeHtml(item) + '</li>';
    if (item && typeof item === 'object') {
      var t = item.title || item.place || item.item || item.label || '';
      var b = item.detail || item.text || item.rule || item.note || '';
      if (t && b) return '<li><strong>' + escapeHtml(t) + '</strong> — ' + escapeHtml(b) + '</li>';
      return '<li>' + escapeHtml(t || b) + '</li>';
    }
    return '';
  }

  function toStringArray(val) {
    if (!val) return [];
    return Array.isArray(val) ? val : [String(val)];
  }

  function isMobileViewport() {
    return global.innerWidth <= 1023;
  }

  function safeMapResize() {
    if (!mapEngine || typeof mapEngine.resize !== 'function') return;
    mapEngine.resize();
    setTimeout(function () {
      if (mapEngine && typeof mapEngine.resize === 'function') {
        mapEngine.resize();
      }
    }, 230);
  }

  /* ========================================================================
   * Shell & Tab Navigation
   * ======================================================================== */

  function setTab(tabName) {
    var prevTab = state.activeTab;
    state.activeTab = tabName;

    var shell = document.getElementById('appShell');
    if (shell) shell.setAttribute('data-tab', tabName);

    // Sync PC & Mobile tab buttons (exclude #appShell root!)
    var tabBtns = document.querySelectorAll('button[data-tab]');
    for (var i = 0; i < tabBtns.length; i++) {
      var match = tabBtns[i].getAttribute('data-tab') === tabName;
      tabBtns[i].classList.toggle('is-active', match);
      if (tabBtns[i].getAttribute('role') === 'tab') {
        tabBtns[i].setAttribute('aria-selected', match ? 'true' : 'false');
      }
    }

    // Mobile top context bars
    var mDayStrip = document.getElementById('mobileDayStrip');
    var mDiningBar = document.getElementById('mobileDiningBar');
    var mGuideBar = document.getElementById('mobileGuideBar');
    var mGuideTitle = document.getElementById('mobileGuideTitle');

    if (mDayStrip) mDayStrip.hidden = tabName !== 'nav';
    if (mDiningBar) mDiningBar.hidden = tabName !== 'dining';
    if (mGuideBar) mGuideBar.hidden = tabName !== 'transport' && tabName !== 'prep';
    if (mGuideTitle) {
      mGuideTitle.textContent = tabName === 'transport' ? '교통 · ICOCA 안내' : '숙소 · 여행 준비';
    }

    // Workspaces & Panel Views
    var mapLayout = document.getElementById('mapAppLayout');
    var navPanel = document.getElementById('navPanelView');
    var diningPanel = document.getElementById('diningPanelView');
    var transportWs = document.getElementById('transportWorkspace');
    var prepWs = document.getElementById('prepWorkspace');

    var isMapTab = tabName === 'nav' || tabName === 'dining';
    if (mapLayout) mapLayout.hidden = !isMapTab;
    if (navPanel) navPanel.hidden = tabName !== 'nav';
    if (diningPanel) diningPanel.hidden = tabName !== 'dining';
    if (transportWs) transportWs.hidden = tabName !== 'transport';
    if (prepWs) prepWs.hidden = tabName !== 'prep';

    if (prevTab === 'nav' && tabName !== 'nav' && mapEngine && state.tourRunning) {
      mapEngine.stopTour();
      setTourUI(false);
    }

    if (tabName === 'nav') {
      syncMapOverlayVisibility();
      if (state.activeDayId === 'overview') {
        renderOverviewOnMap();
      } else {
        renderActiveDayOnMap(true);
      }
      safeMapResize();
    } else if (tabName === 'dining') {
      syncMapOverlayVisibility();
      renderDiningPanel();
      syncDiningMap();
      safeMapResize();
    } else if (tabName === 'transport') {
      renderTransportTab();
    } else if (tabName === 'prep') {
      renderPrepTab();
    }
  }

  function syncMapOverlayVisibility() {
    var hud = document.getElementById('navHud');
    var presets = document.getElementById('mapPresetOverlay');
    var mealsBtn = document.getElementById('mapMealsBtn');
    var snacksBtn = document.getElementById('mapSnacksBtn');

    var isNavDay = state.activeTab === 'nav' && state.activeDayId !== 'overview';
    if (hud) hud.hidden = !isNavDay;
    if (presets) presets.hidden = !isNavDay;
    if (mealsBtn) mealsBtn.hidden = !isNavDay;
    if (snacksBtn) snacksBtn.hidden = !isNavDay;
  }

  function setMobileDiningMode(mode) {
    state.mobileDiningMode = mode === 'map' ? 'map' : 'list';
    var shell = document.getElementById('appShell');
    if (shell) shell.setAttribute('data-mobile-dining', state.mobileDiningMode);

    var btns = document.querySelectorAll('button[data-mobile-dining]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].classList.toggle('is-active', btns[i].getAttribute('data-mobile-dining') === state.mobileDiningMode);
    }

    var selFoodBox = document.getElementById('mobileSelectedFood');
    if (selFoodBox) {
      selFoodBox.hidden = !(isMobileViewport() && state.mobileDiningMode === 'map');
    }

    if (state.mobileDiningMode === 'map') {
      renderMobileSelectedFood();
      syncDiningMap();
      safeMapResize();
    }
  }

  function setMapHeight(heightKey) {
    var normalized = heightKey === 'tall' ? 'tall' : 'mid';
    state.mapHeight = normalized;
    var shell = document.getElementById('appShell');
    if (shell) shell.setAttribute('data-map-height', normalized);

    var btns = document.querySelectorAll('#mapHeightSwitcher [data-height]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].classList.toggle('is-active', btns[i].getAttribute('data-height') === normalized);
    }
    safeMapResize();
  }

  /* ========================================================================
   * Tab 1: Navigation (Overview & Day Turn-by-Turn)
   * ======================================================================== */

  function selectDay(dayId, initialStopId) {
    if (mapEngine && state.tourRunning) {
      mapEngine.stopTour();
      setTourUI(false);
    }

    state.activeDayId = dayId || 'overview';
    var color = getDayColor(state.activeDayId);

    var shell = document.getElementById('appShell');
    if (shell) {
      shell.setAttribute('data-day', state.activeDayId);
      shell.style.setProperty('--day-active', color);
    }

    // Sync PC & Mobile day buttons (exclude #appShell root!)
    var dayBtns = document.querySelectorAll('button[data-day]');
    for (var i = 0; i < dayBtns.length; i++) {
      var match = dayBtns[i].getAttribute('data-day') === state.activeDayId;
      dayBtns[i].classList.toggle('is-active', match);
      if (dayBtns[i].getAttribute('role') === 'tab') {
        dayBtns[i].setAttribute('aria-selected', match ? 'true' : 'false');
      }
    }

    var turnWrap = document.getElementById('turnBarWrap');

    if (state.activeDayId === 'overview') {
      if (turnWrap) turnWrap.hidden = true;
      syncMapOverlayVisibility();
      renderOverviewPanel();
      if (state.activeTab === 'nav') {
        renderOverviewOnMap();
      }
      return;
    }

    var rawDayObj = getDayById(state.activeDayId);
    if (!rawDayObj) {
      selectDay('overview');
      return;
    }

    var dayObj = getResolvedDayObj(rawDayObj);
    var stops = Array.isArray(dayObj.stops) ? dayObj.stops : [];
    var targetIdx = 0;
    if (initialStopId) {
      for (var s = 0; s < stops.length; s++) {
        if (stops[s].id === initialStopId) {
          targetIdx = s;
          break;
        }
      }
    }
    state.activeStopIndex = targetIdx;

    if (turnWrap) turnWrap.hidden = false;
    syncMapOverlayVisibility();
    renderMapPresets(dayObj);
    renderTurnBar(dayObj);
    renderNavSheetContent(dayObj);
    updateNavHud(dayObj, stops[targetIdx]);

    if (state.activeTab === 'nav') {
      renderActiveDayOnMap(true);
    }
  }

  function renderOverviewOnMap() {
    if (!mapEngine || !state.data) return;
    if (typeof mapEngine.renderOverview === 'function') {
      mapEngine.renderOverview(state.data.kansaiOverview, state.data.days);
    }
  }

  function renderActiveDayOnMap(shouldFocusStep) {
    if (!mapEngine || !state.data) return;
    var rawDayObj = getDayById(state.activeDayId);
    if (!rawDayObj) return;
    var dayObj = getResolvedDayObj(rawDayObj);
    var skipFit = Boolean(shouldFocusStep);
    mapEngine.renderDay(dayObj, state.data.foods || [], state.layerState, { skipFit: skipFit });

    var stops = Array.isArray(dayObj.stops) ? dayObj.stops : [];
    var stop = stops[state.activeStopIndex];
    if (shouldFocusStep && stop) {
      clearActivePresetChips();
      callFocusStep(stop.id, { fitLeg: true, animateBeacon: true, openPopup: false });
    }
  }

  function callFocusStep(stopId, opts) {
    if (!mapEngine) return;
    if (typeof mapEngine.focusStep === 'function') {
      mapEngine.focusStep(stopId, opts || { fitLeg: true, animateBeacon: true, openPopup: false });
    } else if (typeof mapEngine.focusStop === 'function') {
      mapEngine.focusStop(stopId, opts);
    }
  }

  function renderOverviewPanel() {
    var scrollEl = document.getElementById('navSheetScroll');
    if (!scrollEl || !state.data) return;

    var meta = state.data.meta || {};
    var days = Array.isArray(state.data.days) ? state.data.days : [];
    var qs = meta.quickSummary || {};

    // Hero 3 photos
    var heroPhotos = [];
    if (Array.isArray(meta.heroPhotos) && meta.heroPhotos.length > 0) {
      for (var p = 0; p < Math.min(3, meta.heroPhotos.length); p++) {
        var hp = meta.heroPhotos[p];
        if (typeof hp === 'string') heroPhotos.push({ src: hp, caption: ['오사카', '교토', '나라'][p] || '' });
        else if (hp && hp.src) heroPhotos.push({ src: hp.src, caption: hp.caption || hp.tag || '' });
      }
    }

    var heroStripHtml = heroPhotos.length
      ? '<div class="overview-hero-strip">' +
        heroPhotos
          .map(function (ph, idx) {
            return (
              '<figure class="ov-photo" data-ov-photo="' + idx + '">' +
              '<img src="' + escapeHtml(ph.src) + '" alt="' + escapeHtml(ph.caption) + '" loading="' + (idx === 0 ? 'eager' : 'lazy') + '" />' +
              '<figcaption>' + escapeHtml(ph.caption) + '</figcaption>' +
              '</figure>'
            );
          })
          .join('') +
        '</div>'
      : '';

    // 4-day round-trip jump cards
    var qsDays = qs.days || qs.routes || qs.timeline;
    var dayCards = [];
    if (Array.isArray(qsDays) && qsDays.length > 0) {
      dayCards = qsDays.map(function (item, idx) {
        var dId = item.dayId || item.id || ('day' + (idx + 1));
        var dObj = getDayById(dId);
        return {
          dayId: dId,
          badge: item.badge || (idx + 1) + '일차',
          date: dObj ? dObj.date : '',
          title: item.title || (dObj ? dObj.shortTitle : ''),
          route: item.route || item.flow || item.summary || ''
        };
      });
    } else {
      dayCards = days.map(function (d) {
        var names = Array.isArray(d.stops) ? d.stops.map(function (s) { return s.shortName || s.name; }) : [];
        return {
          dayId: d.id,
          badge: (d.dayNum ? d.dayNum + '일차' : formatDayShortLabel(d.id)),
          date: d.date || '',
          title: d.shortTitle || d.title || '',
          route: names.join(' → ')
        };
      });
    }

    var dayJumpHtml =
      '<div class="day-jump-list">' +
      dayCards
        .map(function (c) {
          var col = getDayColor(c.dayId);
          return (
            '<button type="button" class="day-jump-card" data-jump-day="' + escapeHtml(c.dayId) + '">' +
            '<div class="day-jump-top">' +
            '<span class="day-pill"><span class="day-dot" style="background:' + escapeHtml(col) + '"></span>' + escapeHtml(c.badge + (c.date ? ' · ' + c.date : '')) + '</span>' +
            '<span class="day-jump-go" style="color:' + escapeHtml(col) + '">내비 시작 →</span>' +
            '</div>' +
            '<span class="day-jump-title">' + escapeHtml(c.title) + '</span>' +
            '<span class="day-jump-route">' + escapeHtml(c.route) + '</span>' +
            '</button>'
          );
        })
        .join('') +
      '</div>';

    // 3 Essential Rules
    var rawRules = qs.mustChecks || qs.checks || qs.rules || DEFAULT_QUICK_RULES;
    var rules = Array.isArray(rawRules) && rawRules.length > 0 ? rawRules.slice(0, 3) : DEFAULT_QUICK_RULES;
    var rulesHtml =
      '<div class="panel-card">' +
      '<span class="panel-kicker">10-SECOND BRIEFING</span>' +
      '<h3 class="panel-title">출발 전 꼭 챙길 3가지</h3>' +
      '<ol class="rules-list">' +
      rules
        .map(function (r, idx) {
          var title = typeof r === 'string' ? r : (r.title || r.label || '');
          var detail = typeof r === 'string' ? '' : (r.detail || r.text || '');
          var tone = (r && r.tone) || (idx === 1 ? 'alert' : idx === 2 ? 'pine' : 'indigo');
          var tClass = tone === 'alert' || tone === 'cash' ? ' tone-alert' : tone === 'pine' ? ' tone-pine' : '';
          return (
            '<li class="rule-row' + tClass + '">' +
            '<span class="rule-num">0' + (idx + 1) + '</span>' +
            '<div class="rule-text"><strong>' + escapeHtml(title) + '</strong>' +
            (detail ? '<p>' + escapeHtml(detail) + '</p>' : '') +
            '</div></li>'
          );
        })
        .join('') +
      '</ol>' +
      '</div>';

    // Flights
    var flights = Array.isArray(meta.flights) ? meta.flights : [];
    var flightsHtml = flights.length
      ? '<div class="panel-card">' +
        '<span class="panel-kicker">FLIGHT MEETING</span>' +
        '<h3 class="panel-title">인천 · 부산 항공 합류</h3>' +
        '<div class="flight-mini-list">' +
        flights
          .map(function (fl) {
            return (
              '<div class="flight-mini-item">' +
              '<strong>' + escapeHtml(fl.team || '') + '</strong>' +
              (fl.outbound ? '<p>출국: ' + escapeHtml(fl.outbound) + '</p>' : '') +
              (fl.inbound ? '<p>귀국: ' + escapeHtml(fl.inbound) + '</p>' : '') +
              (fl.note ? '<p>' + escapeHtml(fl.note) + '</p>' : '') +
              '</div>'
            );
          })
          .join('') +
        '</div></div>'
      : '';

    var budget = meta.budget || {};
    var budgetHtml =
      '<div class="panel-card">' +
      '<span class="panel-kicker">6-PERSON BUDGET · CASH &amp; CARD</span>' +
      '<h3 class="panel-title">공동 현금 · 식비 · 현금전용 기준</h3>' +
      '<ul class="stop-bullets">' +
      '<li><strong>' + escapeHtml(budget.cashTotal || '공동 현금 200,000엔 + 카드 병행') + '</strong> — ' + escapeHtml(budget.split || '각 팀 100,000엔씩 분담') + '</li>' +
      '<li><strong>실속 식비:</strong> ' + escapeHtml(budget.estFood || '6인 3박 4일 실속 식비 약 65,000–95,000엔 (1인 한 끼 600–2,000엔대 중심)') + '</li>' +
      '<li><strong>현금전용 입장:</strong> 교토 청수사 6인 2,400엔 · 나라 도다이지 대불전 6인 4,000엔 (사슴 센베이 200엔)</li>' +
      '</ul>' +
      '</div>';

    scrollEl.innerHTML =
      '<div class="overview-intro">' +
      heroStripHtml +
      '<div class="panel-card">' +
      '<span class="panel-kicker">4-DAY ROUND-TRIP NAVIGATOR</span>' +
      '<h2 class="panel-title">일자별 왕복 내비 시작</h2>' +
      '<p class="panel-sub">날짜를 누르면 지도가 해당 구역으로 이동하고, 이전·다음 버튼으로 구간별 길찾기를 볼 수 있습니다.</p>' +
      '</div>' +
      dayJumpHtml +
      rulesHtml +
      '<div class="mini-kpi-grid">' +
      '<div class="mini-kpi"><span>일정</span><strong>3박 4일 (1.15–1.18)</strong></div>' +
      '<div class="mini-kpi"><span>구성</span><strong>성인 4 + 만 11·9세</strong></div>' +
      '<div class="mini-kpi"><span>숙소</span><strong>혼마치 뷰 호텔 3박</strong></div>' +
      '<div class="mini-kpi"><span>공항급행</span><strong>6인 편도 5,820엔</strong></div>' +
      '<div class="mini-kpi"><span>공동 현금</span><strong>200,000엔 (각 팀 10만)</strong></div>' +
      '<div class="mini-kpi"><span>실속 식비</span><strong>1인 600–2,000엔대</strong></div>' +
      '</div>' +
      budgetHtml +
      flightsHtml +
      '</div>';

    scrollEl.scrollTop = 0;

    // Bind overview clicks
    var ovPhotos = scrollEl.querySelectorAll('[data-ov-photo]');
    for (var pi = 0; pi < ovPhotos.length; pi++) {
      (function (idx) {
        ovPhotos[idx].addEventListener('click', function () {
          openLightbox(heroPhotos, idx);
        });
      })(pi);
    }

    var jumpCards = scrollEl.querySelectorAll('[data-jump-day]');
    for (var ji = 0; ji < jumpCards.length; ji++) {
      jumpCards[ji].addEventListener('click', function () {
        selectDay(this.getAttribute('data-jump-day'));
      });
    }
  }

  function renderMapPresets(dayObj) {
    var overlay = document.getElementById('mapPresetOverlay');
    if (!overlay) return;

    var presets = (dayObj && Array.isArray(dayObj.mapPresets)) ? dayObj.mapPresets : [];
    if (presets.length === 0) {
      overlay.innerHTML = '';
      overlay.hidden = true;
      return;
    }

    var def = presets[0];
    for (var i = 0; i < presets.length; i++) {
      if (presets[i] && presets[i].default) {
        def = presets[i];
        break;
      }
    }
    state.activePresetId = def ? def.id : null;

    overlay.hidden = state.activeTab !== 'nav' || state.activeDayId === 'overview';
    overlay.innerHTML = presets
      .map(function (pr) {
        var act = pr.id === state.activePresetId;
        return (
          '<button type="button" class="preset-chip' + (act ? ' is-active' : '') + '" data-preset-id="' + escapeHtml(pr.id) + '">' +
          escapeHtml(pr.label || pr.id) +
          '</button>'
        );
      })
      .join('');

    var btns = overlay.querySelectorAll('[data-preset-id]');
    for (var b = 0; b < btns.length; b++) {
      btns[b].addEventListener('click', function () {
        var pid = this.getAttribute('data-preset-id');
        state.activePresetId = pid;
        for (var k = 0; k < btns.length; k++) {
          btns[k].classList.toggle('is-active', btns[k] === this);
        }
        if (mapEngine && typeof mapEngine.applyPreset === 'function') {
          mapEngine.applyPreset(pid);
        } else if (mapEngine) {
          mapEngine.fitCurrent();
        }
      });
    }
  }

  function renderTurnBar(dayObj) {
    var stops = Array.isArray(dayObj.stops) ? dayObj.stops : [];
    var idx = state.activeStopIndex;
    var total = stops.length;

    var prevBtn = document.getElementById('prevStopBtn');
    var nextBtn = document.getElementById('nextStopBtn');
    var counter = document.getElementById('turnCounter');
    var chipsEl = document.getElementById('stopChips');

    if (prevBtn) prevBtn.disabled = idx <= 0;
    if (nextBtn) nextBtn.disabled = idx >= total - 1;
    if (counter) counter.textContent = (idx + 1) + ' / ' + total;

    if (chipsEl) {
      chipsEl.innerHTML = stops
        .map(function (st, sIdx) {
          var num = st.num !== undefined && st.num !== null ? String(st.num) : String(sIdx + 1);
          var isAct = sIdx === idx;
          return (
            '<button type="button" class="stop-chip' + (isAct ? ' is-active' : '') + '" data-stop-idx="' + sIdx + '" title="' + escapeHtml(st.shortName || st.name || '') + '">' +
            escapeHtml(num) +
            '</button>'
          );
        })
        .join('');

      var chipBtns = chipsEl.querySelectorAll('[data-stop-idx]');
      for (var c = 0; c < chipBtns.length; c++) {
        chipBtns[c].addEventListener('click', function () {
          var targetIdx = parseInt(this.getAttribute('data-stop-idx'), 10);
          if (!Number.isNaN(targetIdx)) {
            goToStopIndex(targetIdx, { animateMap: true });
          }
        });
      }
    }
  }

  function updateNavHud(dayObj, stop) {
    var hud = document.getElementById('navHud');
    var dot = document.getElementById('navHudDot');
    var titleEl = document.getElementById('navHudTitle');
    var subEl = document.getElementById('navHudSub');
    if (!hud || !dayObj || !stop) return;

    var stops = Array.isArray(dayObj.stops) ? dayObj.stops : [];
    var color = getDayColor(dayObj.id);
    if (dot) dot.style.background = color;
    if (titleEl) {
      titleEl.textContent = (state.activeStopIndex + 1) + '/' + stops.length + ' ' + (stop.shortName || stop.name || '');
    }
    if (subEl) {
      var tr = stop.transitFromPrev;
      if (tr) {
        var parts = [tr.line, tr.duration, tr.total6p ? '6인 ' + tr.total6p : ''].filter(Boolean);
        subEl.textContent = parts.join(' · ');
      } else {
        subEl.textContent = [stop.time, stop.area].filter(Boolean).join(' · ') || dayObj.shortTitle || '';
      }
    }
  }

  function goToStopIndex(nextIdx, opts) {
    var rawDayObj = getDayById(state.activeDayId);
    if (!rawDayObj || !Array.isArray(rawDayObj.stops)) return;
    var dayObj = getResolvedDayObj(rawDayObj);
    var stops = dayObj.stops;
    var clamped = Math.max(0, Math.min(nextIdx, stops.length - 1));

    var options = opts || {};
    if (options.stopTour !== false && mapEngine && state.tourRunning) {
      mapEngine.stopTour();
      setTourUI(false);
    }

    state.activeStopIndex = clamped;
    var stop = stops[clamped];

    clearActivePresetChips();
    renderTurnBar(dayObj);
    updateNavHud(dayObj, stop);
    renderNavSheetContent(dayObj);

    if (options.animateMap !== false && stop) {
      callFocusStep(stop.id, { fitLeg: true, animateBeacon: true, openPopup: false });
    }
  }

  function renderNavSheetContent(dayObj) {
    var scrollEl = document.getElementById('navSheetScroll');
    if (!scrollEl || !dayObj) return;

    dayObj = getResolvedDayObj(dayObj);
    var stops = Array.isArray(dayObj.stops) ? dayObj.stops : [];
    var activeStop = stops[state.activeStopIndex] || stops[0];

    if (state.viewMode === 'timeline') {
      renderDayTimelineView(scrollEl, dayObj, stops);
      return;
    }

    if (!activeStop) {
      scrollEl.innerHTML = '';
      return;
    }

    // 1. Compact 1-2 line transit leg strip (Step >= 2)
    var legHtml = '';
    if (activeStop.transitFromPrev) {
      var tr = activeStop.transitFromPrev;
      var mode = (tr.mode || 'rail').toLowerCase();
      var modeLabel = mode === 'walk' ? '도보' : mode === 'shuttle' ? '셔틀' : '전철';
      var fareParts = [];
      if (tr.total6p) fareParts.push('6인 ' + tr.total6p);
      else if (tr.fareAdult) fareParts.push('성인 ' + tr.fareAdult);
      var fareMeta = [tr.duration, fareParts.join('')].filter(Boolean).join(' · ');

      legHtml =
        '<div class="leg-strip">' +
        '<div class="leg-strip-main">' +
        '<span class="mode-pill mode-' + escapeHtml(mode) + '">' + escapeHtml(modeLabel) + '</span>' +
        (tr.line ? '<span class="leg-strip-line">' + escapeHtml(tr.line) + '</span>' : '') +
        (fareMeta ? '<span class="leg-strip-meta">' + escapeHtml(fareMeta) + '</span>' : '') +
        '</div>' +
        (tr.tip ? '<p class="leg-strip-tip">' + escapeHtml(tr.tip) + '</p>' : '') +
        '</div>';
    }

    // Photos carousel
    var photos = collectStopPhotos(activeStop);
    var photosHtml = '';
    if (photos.length > 0) {
      photosHtml =
        '<div class="stop-photo-rail' + (photos.length > 1 ? ' has-multi' : '') + '">' +
        photos
          .map(function (ph, pIdx) {
            return (
              '<figure class="stop-photo-slide" data-slide-idx="' + pIdx + '">' +
              '<img src="' + escapeHtml(ph.src) + '" alt="' + escapeHtml(ph.caption) + '" loading="eager" />' +
              (ph.caption ? '<figcaption>' + escapeHtml(ph.caption) + '</figcaption>' : '') +
              '</figure>'
            );
          })
          .join('') +
        '</div>';
    }

    // Highlights
    var highlights = Array.isArray(activeStop.highlights) ? activeStop.highlights.filter(Boolean) : [];
    var hlHtml = highlights.length
      ? '<ul class="stop-bullets">' + highlights.map(function (h) { return '<li>' + escapeHtml(h) + '</li>'; }).join('') + '</ul>'
      : '';

    // 2-Team Split
    var splitHtml = '';
    if (activeStop.split && (activeStop.split.team4 || activeStop.split.team2)) {
      splitHtml =
        '<div class="split-teams-box">' +
        '<p class="split-teams-kicker">현장 2팀 분담 동선</p>' +
        '<div class="split-teams-grid">' +
        (activeStop.split.team4
          ? '<div class="split-col"><strong>' + escapeHtml(activeStop.split.team4.label || '4인 팀') + '</strong><p>' + escapeHtml(activeStop.split.team4.text || '') + '</p></div>'
          : '') +
        (activeStop.split.team2
          ? '<div class="split-col alt"><strong>' + escapeHtml(activeStop.split.team2.label || '2인 팀') + '</strong><p>' + escapeHtml(activeStop.split.team2.text || '') + '</p></div>'
          : '') +
        '</div></div>';
    }

    // Payment strip
    var pay = normalizePayment(activeStop.payment);
    var payHtml = pay && (pay.label || pay.detail)
      ? '<div class="pay-strip kind-' + escapeHtml(pay.kind) + '">' +
        '<span class="pay-pill kind-' + escapeHtml(pay.kind) + '">' + escapeHtml(getPaymentKindTitle(pay.kind)) + '</span>' +
        (pay.label ? '<strong>' + escapeHtml(pay.label) + '</strong>' : '') +
        (pay.detail ? '<span>' + escapeHtml(pay.detail) + '</span>' : '') +
        '</div>'
      : '';

    // Day 4 A/B switcher (rendered prominently on Step 2 and Step 3)
    var day4SwitchHtml =
      dayObj.id === 'day4' && (activeStop.id === 'd4-morning-ab' || activeStop.id === 'd4-hotel-pickup')
        ? buildDay4SwitchHtml(dayObj)
        : '';

    // Day badges on Step 1
    var badges = state.activeStopIndex === 0 && Array.isArray(dayObj.badges) ? dayObj.badges.filter(Boolean) : [];
    var badgesHtml = badges.length
      ? '<div class="day-badges-row">' +
        badges.map(function (b) { return '<span class="day-badge-chip">' + escapeHtml(b) + '</span>'; }).join('') +
        '</div>'
      : '';

    // Tips
    var tips = Array.isArray(activeStop.tips) ? activeStop.tips.filter(Boolean) : [];
    var tipsHtml = tips.length
      ? '<ul class="stop-bullets">' + tips.map(function (t) { return '<li>' + escapeHtml(t) + '</li>'; }).join('') + '</ul>'
      : '';

    // Local stop alerts + Day 1st-stop alerts (placed below core content so first fold shows title, pay, and photo)
    var combinedAlerts = [];
    if (Array.isArray(activeStop.localAlerts)) {
      for (var la = 0; la < activeStop.localAlerts.length; la++) {
        if (activeStop.localAlerts[la]) combinedAlerts.push(activeStop.localAlerts[la]);
      }
    }
    if (state.activeStopIndex === 0 && Array.isArray(dayObj.alerts)) {
      for (var da = 0; da < dayObj.alerts.length; da++) {
        if (dayObj.alerts[da] && combinedAlerts.indexOf(dayObj.alerts[da]) === -1) {
          combinedAlerts.push(dayObj.alerts[da]);
        }
      }
    }
    var alertHtml = combinedAlerts.length
      ? '<div class="alert-box"><strong>현장 주의 · 공사 안내</strong><ul>' + combinedAlerts.map(renderTextOrObjLi).join('') + '</ul></div>'
      : '';

    // Nearby foods with real-photo thumbnails
    var nearbyHtml = '';
    if (Array.isArray(activeStop.nearbyFoodIds) && activeStop.nearbyFoodIds.length > 0) {
      var resolved = [];
      for (var nf = 0; nf < activeStop.nearbyFoodIds.length; nf++) {
        var fObj = state.foodsById.get(activeStop.nearbyFoodIds[nf]);
        if (fObj) resolved.push(fObj);
      }
      if (resolved.length > 0) {
        nearbyHtml =
          '<div class="nearby-block">' +
          '<p class="nearby-heading">이 스톱 주변 추천 먹거리 · 간식 (클릭 시 지도 핀 이동)</p>' +
          '<div class="nearby-chips-grid">' +
          resolved
            .map(function (food) {
              var gmapUrl = getGoogleMapsUrl(food);
              var metaStr = [food.category, food.price].filter(Boolean).join(' · ');
              return (
                '<div class="nearby-chip">' +
                (food.img ? '<img class="nearby-thumb" src="' + escapeHtml(food.img) + '" alt="' + escapeHtml(food.name) + '" loading="lazy" />' : '') +
                '<button type="button" class="nearby-chip-btn" data-nearby-food="' + escapeHtml(food.id) + '">' +
                '<span class="nearby-chip-name">' + escapeHtml(food.name) + '</span>' +
                '<span class="nearby-chip-meta">' + escapeHtml(metaStr) + '</span>' +
                '</button>' +
                '<a class="mini-gmap-link" href="' + escapeHtml(gmapUrl) + '" target="_blank" rel="noopener noreferrer">지도 ↗</a>' +
                '</div>'
              );
            })
            .join('') +
          '</div></div>';
      }
    }

    var numLabel = activeStop.num !== undefined && activeStop.num !== null ? String(activeStop.num) : String(state.activeStopIndex + 1);

    scrollEl.innerHTML =
      '<div class="stop-detail-wrap">' +
      legHtml +
      '<article class="active-stop-card">' +
      '<div class="stop-card-head">' +
      '<span class="stop-num-circle">' + escapeHtml(numLabel) + '</span>' +
      '<div>' +
      '<div class="stop-card-meta">' +
      (activeStop.time ? '<span class="stop-time-tag">' + escapeHtml(activeStop.time) + '</span>' : '') +
      (activeStop.area ? '<span class="stop-area-tag">' + escapeHtml(activeStop.area) + '</span>' : '') +
      '</div>' +
      '<h3 class="stop-card-title">' + escapeHtml(activeStop.name || activeStop.shortName || '') + '</h3>' +
      '</div>' +
      '</div>' +
      day4SwitchHtml +
      payHtml +
      badgesHtml +
      photosHtml +
      (activeStop.summary ? '<p class="stop-prose">' + escapeHtml(activeStop.summary) + '</p>' : '') +
      hlHtml +
      splitHtml +
      tipsHtml +
      nearbyHtml +
      '</article>' +
      alertHtml +
      '</div>';

    scrollEl.scrollTop = 0;

    bindDay4SwitchEvents(scrollEl);

    // Bind photo lightbox
    var slides = scrollEl.querySelectorAll('[data-slide-idx]');
    for (var sl = 0; sl < slides.length; sl++) {
      (function (idx) {
        slides[idx].addEventListener('click', function () {
          openLightbox(photos, idx);
        });
      })(sl);
    }

    // Bind nearby food pin focus
    var nearbyBtns = scrollEl.querySelectorAll('[data-nearby-food]');
    for (var nb = 0; nb < nearbyBtns.length; nb++) {
      nearbyBtns[nb].addEventListener('click', function () {
        var fid = this.getAttribute('data-nearby-food');
        if (mapEngine && typeof mapEngine.focusFood === 'function') {
          mapEngine.focusFood(fid);
        }
      });
    }
  }

  function renderDayTimelineView(scrollEl, dayObj, stops) {
    dayObj = getResolvedDayObj(dayObj);
    stops = Array.isArray(dayObj.stops) ? dayObj.stops : stops;
    var badges = Array.isArray(dayObj.badges) ? dayObj.badges.filter(Boolean) : [];
    var badgesHtml = badges.length
      ? '<div class="day-badges-row">' +
        badges.map(function (b) { return '<span class="day-badge-chip">' + escapeHtml(b) + '</span>'; }).join('') +
        '</div>'
      : '';
    var day4SwitchHtml = dayObj.id === 'day4' ? '<div style="margin-top:10px">' + buildDay4SwitchHtml(dayObj) + '</div>' : '';

    var html =
      '<div class="timeline-list">' +
      '<div class="panel-card">' +
      '<span class="panel-kicker">' + escapeHtml((dayObj.dayNum ? dayObj.dayNum + '일차' : '') + (dayObj.date ? ' · ' + dayObj.date : '')) + '</span>' +
      '<h3 class="panel-title">' + escapeHtml(dayObj.title || dayObj.shortTitle || '') + '</h3>' +
      '<p class="panel-sub">' + escapeHtml(dayObj.summary || '') + '</p>' +
      badgesHtml +
      day4SwitchHtml +
      '</div>' +
      stops
        .map(function (st, idx) {
          var isAct = idx === state.activeStopIndex;
          var num = st.num !== undefined && st.num !== null ? String(st.num) : String(idx + 1);
          var photos = collectStopPhotos(st);
          var thumb = photos.length > 0 ? photos[0].src : '';
          var trText = st.transitFromPrev
            ? [st.transitFromPrev.line, st.transitFromPrev.duration, st.transitFromPrev.total6p ? '6인 ' + st.transitFromPrev.total6p : ''].filter(Boolean).join(' · ')
            : st.area || '';
          return (
            '<button type="button" class="tl-item' + (isAct ? ' is-active' : '') + '" data-tl-idx="' + idx + '">' +
            '<span class="stop-num-circle" style="width:28px;height:28px;font-size:13px">' + escapeHtml(num) + '</span>' +
            '<div class="tl-body">' +
            '<div class="tl-meta">' + escapeHtml([st.time, st.area].filter(Boolean).join(' · ')) + '</div>' +
            '<div class="tl-name">' + escapeHtml(st.name || st.shortName || '') + '</div>' +
            (trText ? '<div class="tl-transit">' + escapeHtml(trText) + '</div>' : '') +
            '</div>' +
            (thumb ? '<img class="tl-thumb" src="' + escapeHtml(thumb) + '" alt="" loading="lazy" />' : '') +
            '</button>'
          );
        })
        .join('') +
      '</div>';

    scrollEl.innerHTML = html;

    bindDay4SwitchEvents(scrollEl);

    var items = scrollEl.querySelectorAll('[data-tl-idx]');
    for (var i = 0; i < items.length; i++) {
      items[i].addEventListener('click', function () {
        var idx = parseInt(this.getAttribute('data-tl-idx'), 10);
        if (!Number.isNaN(idx)) {
          state.viewMode = 'detail';
          syncViewModeButtons();
          goToStopIndex(idx, { animateMap: true });
        }
      });
    }
  }

  function syncViewModeButtons() {
    var btns = document.querySelectorAll('button[data-view-mode]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].classList.toggle('is-active', btns[i].getAttribute('data-view-mode') === state.viewMode);
    }
  }

  function setTourUI(running) {
    state.tourRunning = running;
    var btn = document.getElementById('tourBtn');
    if (btn) {
      btn.classList.toggle('is-playing', running);
      btn.setAttribute('aria-pressed', running ? 'true' : 'false');
      btn.textContent = running ? '■ 중지' : '▶ 주행';
    }
  }

  /* ========================================================================
   * Tab 2: Dining & Snacks Explorer (PC Split + Mobile List/Map Toggle)
   * ======================================================================== */

  function getFilteredFoods() {
    var all = (state.data && Array.isArray(state.data.foods)) ? state.data.foods : [];
    var f = state.dining;
    var normCat = normalizeCategory(f.category);

    return all.filter(function (item) {
      if (!item) return false;
      if (f.city !== '전체' && item.city !== f.city) return false;
      if (f.category !== '전체' && normalizeCategory(item.category) !== normCat) return false;
      if (f.excludeCashOnly && isCashOnlyPayment(item.payment)) return false;
      if (f.query) {
        var hay = [
          item.name,
          item.nameJa,
          item.city,
          item.area,
          item.category,
          item.price,
          formatMenusList(item.menus).join(' '),
          item.reviewTip
        ].join(' ').toLowerCase();
        if (hay.indexOf(f.query) === -1) return false;
      }
      return true;
    });
  }

  function syncDiningMap() {
    if (!mapEngine || !state.data) return;
    var all = state.data.foods || [];
    var filtered = getFilteredFoods();
    if (typeof mapEngine.renderDiningMap === 'function') {
      mapEngine.renderDiningMap(all, filtered);
    } else {
      renderOverviewOnMap();
    }
  }

  function buildFoodCardHtml(food, isCompactMobile) {
    var cashOnly = isCashOnlyPayment(food.payment);
    var isSnack = food.kind === 'snack';
    var menus = formatMenusList(food.menus);
    var gmapUrl = getGoogleMapsUrl(food);
    var isSelected = food.id === state.selectedFoodId;
    var daysStr = Array.isArray(food.dayIds) ? food.dayIds.map(formatDayShortLabel).join('·') : '';

    return (
      '<article class="food-card' + (isCompactMobile ? ' is-compact' : '') + (isSelected ? ' is-selected' : '') + '" data-food-card="' + escapeHtml(food.id) + '">' +
      (food.img
        ? '<div class="food-media" data-food-photo="' + escapeHtml(food.id) + '">' +
          '<img src="' + escapeHtml(food.img) + '" alt="' + escapeHtml(food.name) + '" loading="lazy" />' +
          '<div class="food-badges-top">' +
          '<span class="fbadge-dark">' + escapeHtml([food.city, food.area].filter(Boolean).join(' · ')) + '</span>' +
          (cashOnly ? '<span class="fbadge-cash">현금전용</span>' : '') +
          '</div></div>'
        : '') +
      '<div class="food-body">' +
      '<div class="food-head-row">' +
      '<span class="fcat-pill' + (isSnack ? ' is-snack' : '') + '">' + escapeHtml(food.category || (isSnack ? '간식·디저트' : '식당')) + '</span>' +
      '<span class="food-ja">' + escapeHtml([(!food.img || isCompactMobile) ? [food.city, food.area].filter(Boolean).join(' · ') : '', daysStr].filter(Boolean).join(' · ')) + (cashOnly && !food.img ? ' · 현금전용' : '') + '</span>' +
      '</div>' +
      '<div>' +
      '<h4 class="food-title">' + escapeHtml(food.name || '') + '</h4>' +
      (!isCompactMobile && food.nameJa ? '<span class="food-ja">' + escapeHtml(food.nameJa) + '</span>' : '') +
      '</div>' +
      (food.price ? '<div class="food-price">' + escapeHtml(food.price) + '</div>' : '') +
      (!isCompactMobile && menus.length ? '<p class="food-menus">' + escapeHtml(menus.join(' · ')) + '</p>' : '') +
      (!isCompactMobile
        ? '<div class="food-meta">' +
          escapeHtml([food.hours, food.closedDays ? '휴무 ' + food.closedDays : '', food.payment, food.seating6p ? '6인: ' + food.seating6p : ''].filter(Boolean).join(' / ')) +
          '</div>'
        : '<div class="food-meta">' +
          escapeHtml([food.hours, food.payment].filter(Boolean).join(' / ')) +
          '</div>') +
      (!isCompactMobile && food.reviewTip ? '<div class="food-tip">' + escapeHtml(food.reviewTip) + '</div>' : '') +
      '<div class="food-actions">' +
      (!isCompactMobile
        ? '<button type="button" class="btn-map-focus" data-food-locate="' + escapeHtml(food.id) + '">지도 위치</button>'
        : '<button type="button" class="btn-map-focus" data-back-dining-list="true">목록으로</button>') +
      '<a class="btn-gmap" href="' + escapeHtml(gmapUrl) + '" target="_blank" rel="noopener noreferrer">' + (food.img ? '구글 지도 ↗' : '구글 지도 사진·리뷰 ↗') + '</a>' +
      '</div>' +
      '</div>' +
      '</article>'
    );
  }

  function renderDiningPanel() {
    var scrollEl = document.getElementById('diningSheetScroll');
    var countBadge = document.getElementById('diningCountBadge');
    var mobileCount = document.getElementById('mobileDiningCount');
    if (!scrollEl) return;

    var filtered = getFilteredFoods();
    // Sort real-photo shops first cleanly
    filtered.sort(function (a, b) {
      var aImg = a && a.img ? 1 : 0;
      var bImg = b && b.img ? 1 : 0;
      return bImg - aImg;
    });

    if (countBadge) countBadge.textContent = filtered.length + '곳';
    if (mobileCount) mobileCount.textContent = filtered.length + '곳';

    if (filtered.length === 0) {
      scrollEl.innerHTML = '<div class="panel-card"><p class="panel-sub">조건에 맞는 식당이나 간식이 없습니다. 필터를 넓혀 보세요.</p></div>';
      return;
    }

    scrollEl.innerHTML =
      '<div class="dining-cards-stack">' +
      filtered.map(function (food) { return buildFoodCardHtml(food, false); }).join('') +
      '</div>';

    // Bind photo lightbox
    var mediaEls = scrollEl.querySelectorAll('[data-food-photo]');
    for (var mi = 0; mi < mediaEls.length; mi++) {
      mediaEls[mi].addEventListener('click', function () {
        var food = state.foodsById.get(this.getAttribute('data-food-photo'));
        if (food && food.img) {
          openLightbox([{ src: food.img, caption: [food.name, food.area, food.price].filter(Boolean).join(' · ') }], 0);
        }
      });
    }

    // Bind locate button
    var locBtns = scrollEl.querySelectorAll('[data-food-locate]');
    for (var li = 0; li < locBtns.length; li++) {
      locBtns[li].addEventListener('click', function () {
        var fid = this.getAttribute('data-food-locate');
        state.selectedFoodId = fid;
        if (isMobileViewport()) {
          setMobileDiningMode('map');
          setTimeout(function () {
            if (mapEngine && typeof mapEngine.focusFood === 'function') {
              mapEngine.focusFood(fid);
            }
          }, 160);
        } else {
          highlightFoodCard(fid, false);
          if (mapEngine && typeof mapEngine.focusFood === 'function') {
            mapEngine.focusFood(fid);
          }
        }
      });
    }
  }

  function renderMobileSelectedFood() {
    var box = document.getElementById('mobileSelectedFood');
    if (!box) return;
    var food = state.selectedFoodId ? state.foodsById.get(state.selectedFoodId) : getFilteredFoods()[0];
    if (!food) {
      box.innerHTML = '<div class="panel-card"><p class="panel-sub">지도에서 식당 또는 간식 핀을 탭하세요.</p></div>';
      return;
    }
    state.selectedFoodId = food.id;
    box.innerHTML = buildFoodCardHtml(food, true);

    var backBtn = box.querySelector('[data-back-dining-list]');
    if (backBtn) {
      backBtn.addEventListener('click', function () {
        setMobileDiningMode('list');
      });
    }
    var media = box.querySelector('[data-food-photo]');
    if (media && food.img) {
      media.addEventListener('click', function () {
        openLightbox([{ src: food.img, caption: [food.name, food.area, food.price].filter(Boolean).join(' · ') }], 0);
      });
    }
  }

  function highlightFoodCard(foodId, shouldScroll) {
    state.selectedFoodId = foodId;
    var cards = document.querySelectorAll('#diningSheetScroll [data-food-card]');
    for (var i = 0; i < cards.length; i++) {
      var match = cards[i].getAttribute('data-food-card') === foodId;
      cards[i].classList.toggle('is-selected', match);
      if (match && shouldScroll) {
        cards[i].scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }

  /* ========================================================================
   * Tab 3: 교통 · ICOCA (Adult iPhone / Adult Android / Child 2p + Budgets + Pass)
   * ======================================================================== */

  function renderStepListHtml(steps) {
    if (!Array.isArray(steps) || !steps.length) return '';
    return (
      '<ol class="gstep-list">' +
      steps
        .map(function (st, idx) {
          var num = (st && st.step) ? String(st.step) : String(idx + 1);
          if (typeof st === 'string') {
            return '<li class="gstep-item"><span class="gstep-num">' + escapeHtml(num) + '</span><div class="gstep-body"><p>' + escapeHtml(st) + '</p></div></li>';
          }
          return (
            '<li class="gstep-item">' +
            '<span class="gstep-num">' + escapeHtml(num) + '</span>' +
            '<div class="gstep-body">' +
            (st.title ? '<strong>' + escapeHtml(st.title) + '</strong>' : '') +
            (st.detail || st.text ? '<p>' + escapeHtml(st.detail || st.text) + '</p>' : '') +
            '</div></li>'
          );
        })
        .join('') +
      '</ol>'
    );
  }

  function bindGuideJumpLinks(root) {
    if (!root) return;
    var links = root.querySelectorAll('.guide-jump-chip[href^="#"]');
    for (var i = 0; i < links.length; i++) {
      links[i].addEventListener('click', function (evt) {
        var href = this.getAttribute('href');
        if (!href || href.length < 2) return;
        var target = root.querySelector(href);
        if (target && typeof target.scrollIntoView === 'function') {
          evt.preventDefault();
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
    }
  }

  function renderTransportTab() {
    var root = document.getElementById('transportContent');
    if (!root || !state.data) return;

    var g = state.data.guides || {};
    var comp = Array.isArray(g.icocaComparison) && g.icocaComparison.length > 0
      ? g.icocaComparison
      : FALLBACK_ICOCA_COMPARISON;

    var compHtml =
      '<section class="guide-section" id="sec-icoca-comp">' +
      '<span class="panel-kicker">ADULT &amp; CHILD ICOCA GUIDE</span>' +
      '<h3 class="guide-section-title">어른 ICOCA · 어린이 ICOCA 3갈래 발급 비교</h3>' +
      '<div class="guide-3col">' +
      comp
        .map(function (c, idx) {
          var toneClass = idx === 0 ? ' is-blue' : idx === 1 ? ' is-teal' : ' is-rose';
          var tag = idx === 0 ? '성인 · 아이폰' : idx === 1 ? '성인 · 안드로이드' : '어린이 2명 (반값)';
          return (
            '<article class="compare-card' + toneClass + '">' +
            '<span class="compare-tag">' + escapeHtml(tag) + '</span>' +
            '<h4>' + escapeHtml(c.target || '') + '</h4>' +
            '<ul>' +
            (c.where ? '<li><strong>발급처:</strong> ' + escapeHtml(c.where) + '</li>' : '') +
            (c.initialCost ? '<li><strong>초기 비용:</strong> ' + escapeHtml(c.initialCost) + '</li>' : '') +
            (c.paymentRule ? '<li><strong>결제·주의:</strong> ' + escapeHtml(c.paymentRule) + '</li>' : '') +
            (c.airportWait ? '<li><strong>공항 대기:</strong> ' + escapeHtml(c.airportWait) + '</li>' : '') +
            (c.note ? '<li>' + escapeHtml(c.note) + '</li>' : '') +
            '</ul>' +
            '</article>'
          );
        })
        .join('') +
      '</div>' +
      '</section>';

    // Budgets + Refund tip
    var budgets = Array.isArray(g.icocaBudgets) ? g.icocaBudgets : [];
    var refund = g.icocaRefundTip || null;
    var budgetsHtml = '';
    if (budgets.length > 0 || refund) {
      budgetsHtml =
        '<section class="guide-section" id="sec-icoca-budget">' +
        '<span class="panel-kicker">4-DAY TRANSPORT BUDGET &amp; RECHARGE</span>' +
        '<h3 class="guide-section-title">4일 개인별 실교통비 합산 및 권장 충전액</h3>' +
        (budgets.length
          ? '<div class="table-wrap"><table class="gtable">' +
            '<thead><tr><th>구분</th><th>일차별 실제 운임 내역</th><th>4일 실교통비</th><th>권장 충전액</th></tr></thead>' +
            '<tbody>' +
            budgets
              .map(function (b) {
                var bd = b.breakdown || {};
                var bdText = [
                  bd.day1 ? '1일: ' + bd.day1 : '',
                  bd.day2 ? '2일: ' + bd.day2 : '',
                  bd.day3 ? '3일: ' + bd.day3 : '',
                  bd.day4 ? '4일: ' + bd.day4 : ''
                ].filter(Boolean).join('<br />');
                var exactStr = b.exact4DayTotalJpy ? formatNumber(b.exact4DayTotalJpy) + '엔' : (b.total || '');
                var recStr = b.recommendedChargeJpy ? formatNumber(b.recommendedChargeJpy) + '엔' : (b.recommended || '');
                var recSub = b.recommendedDetail || '';
                return (
                  '<tr>' +
                  '<td data-label="구분"><span class="td-val"><strong>' + escapeHtml(b.group || '') + '</strong></span>' + (b.chargeGuide ? '<p style="margin:6px 0 0;font-size:13px;color:var(--ink-secondary)">' + escapeHtml(b.chargeGuide) + '</p>' : '') + '</td>' +
                  '<td data-label="일차별 실제 운임 내역" style="font-size:13px;line-height:1.55"><span class="td-val">' + bdText + '</span></td>' +
                  '<td data-label="4일 실교통비"><span class="td-val"><strong>' + escapeHtml(exactStr) + '</strong></span></td>' +
                  '<td data-label="권장 충전액"><span class="td-val"><strong style="color:var(--day1)">' + escapeHtml(recStr) + '</strong>' + (recSub ? '<br /><span style="font-size:12.5px;color:var(--ink-secondary)">' + escapeHtml(recSub) + '</span>' : '') + '</span></td>' +
                  '</tr>'
                );
              })
              .join('') +
            '</tbody></table></div>'
          : '') +
        (refund
          ? '<div class="guide-2col" style="margin-top:14px">' +
            '<div class="compare-card"><h4>충전 방법 3가지</h4><ul>' +
            toStringArray(refund.rechargeMethods).map(renderTextOrObjLi).join('') +
            '</ul></div>' +
            '<div class="compare-card is-teal"><h4>귀국 시 환불 수수료 · 0원 소진 전략</h4>' +
            (refund.refundRule ? '<p><strong>환불 규정:</strong> ' + escapeHtml(refund.refundRule) + '</p>' : '') +
            (refund.zeroFeeStrategy ? '<p><strong>추천 전략:</strong> ' + escapeHtml(refund.zeroFeeStrategy) + '</p>' : '') +
            '</div></div>'
          : '') +
        '</section>';
    }

    // Airport 4 steps + Tips + Child savings
    var icocaSteps = Array.isArray(g.icocaSteps) ? g.icocaSteps : [];
    var icocaTips = Array.isArray(g.icocaTips) ? g.icocaTips : [];
    var childSavings = Array.isArray(g.childSavings) ? g.childSavings : [];
    var airportHtml =
      '<section class="guide-section" id="sec-icoca-airport">' +
      '<span class="panel-kicker">KIX AIRPORT STEP-BY-STEP</span>' +
      '<h3 class="guide-section-title">공항역 2층 발급 4단계 및 어린이 반값 절감</h3>' +
      '<div class="guide-2col">' +
      '<div>' + renderStepListHtml(icocaSteps) + '</div>' +
      '<div class="compare-card"><h4>현장 우회 · 실전 팁</h4><ul>' +
      icocaTips.map(renderTextOrObjLi).join('') +
      '</ul>' +
      (childSavings.length
        ? '<h4 style="margin-top:10px">만 11세 · 만 9세 어린이 절감 내역</h4><ul>' +
          childSavings.map(function (r) {
            return '<li><strong>' + escapeHtml(r.item || '') + '</strong> — ' + escapeHtml(r.detail || '') + '</li>';
          }).join('') +
          '</ul>'
        : '') +
      '</div></div></section>';

    // Day 1 Amazing Pass Summary + Matrix
    var day1Matrix = Array.isArray(g.day1PassMatrix) ? g.day1PassMatrix : [];
    var amazingPass = g.amazingPass || null;
    var passSummaryHtml = '';
    if (amazingPass) {
      var passItems = Array.isArray(amazingPass.items) ? amazingPass.items : [];
      passSummaryHtml =
        '<div class="pass-summary-card">' +
        '<div class="pass-summary-head">' +
        '<h4 class="pass-summary-title">삼촌·숙모 2인 전용 오사카 주유패스 1일권 (3,500엔 × 2 = 7,000엔)</h4>' +
        '<span class="pass-savings-pill">' + escapeHtml(amazingPass.savings || '+9,820엔 순절감') + '</span>' +
        '</div>' +
        '<div class="pass-kpi-grid">' +
        '<div class="pass-kpi-box"><span>2인 패스 구매비</span><strong>' + escapeHtml(amazingPass.cost || '7,000엔') + '</strong></div>' +
        '<div class="pass-kpi-box"><span>정상가 합계</span><strong>' + escapeHtml(amazingPass.regular || '16,820엔') + '</strong></div>' +
        '<div class="pass-kpi-box is-highlight"><span>순절감</span><strong>' + escapeHtml(amazingPass.savings || '+9,820엔') + '</strong></div>' +
        '</div>' +
        (passItems.length
          ? '<ul class="pass-items-grid">' +
            passItems.map(function (it) { return '<li>' + escapeHtml(it) + '</li>'; }).join('') +
            '</ul>'
          : '') +
        '</div>';
    }

    var passHtml = '';
    if (day1Matrix.length > 0 || amazingPass) {
      passHtml =
        '<section class="guide-section" id="sec-amazing-pass">' +
        '<span class="panel-kicker">DAY 1 OSAKA AMAZING PASS MATRIX</span>' +
        '<h3 class="guide-section-title">1일차 주유패스 요약 및 구간별 결제 비교</h3>' +
        passSummaryHtml +
        (day1Matrix.length
          ? '<div class="table-wrap"><table class="gtable">' +
            '<thead><tr><th>1일차 구간 · 시설</th><th>삼촌·숙모 2인 (주유패스 QR)</th><th>만 11·9세 어린이 2인</th><th>나머지 성인 2인</th></tr></thead>' +
            '<tbody>' +
            day1Matrix
              .map(function (row) {
                return (
                  '<tr>' +
                  '<td data-label="1일차 구간 · 시설"><span class="td-val"><strong>' + escapeHtml(row.stop || '') + '</strong></span></td>' +
                  '<td data-label="삼촌·숙모 2인 (주유패스 QR)"><span class="td-val">' + escapeHtml(row.passCouple2p || '') + '</span></td>' +
                  '<td data-label="만 11·9세 어린이 2인"><span class="td-val">' + escapeHtml(row.children2p || '') + '</span></td>' +
                  '<td data-label="나머지 성인 2인"><span class="td-val">' + escapeHtml(row.otherAdults2p || '') + '</span></td>' +
                  '</tr>'
                );
              })
              .join('') +
            '</tbody></table></div>'
          : '') +
        (amazingPass && amazingPass.qrRule
          ? '<div class="alert-box" style="margin-top:12px"><strong>스룻토 QRtto 1분 갱신 · 스크린샷 불가</strong><p style="margin:0">' + escapeHtml(amazingPass.qrRule) + '</p></div>'
          : '') +
        '</section>';
    }

    // Payment Matrix
    var matrix = Array.isArray(g.paymentMatrix) ? g.paymentMatrix : [];
    var matrixHtml = matrix.length
      ? '<section class="guide-section" id="sec-payment-matrix">' +
        '<span class="panel-kicker">PAYMENT · QR · CASH-ONLY</span>' +
        '<h3 class="guide-section-title">관광지 · 교통 결제 수단 총람</h3>' +
        '<div class="table-wrap"><table class="gtable">' +
        '<thead><tr><th>장소 · 항목</th><th>구분</th><th>결제 수단</th><th>실전 주의사항</th></tr></thead>' +
        '<tbody>' +
        matrix
          .map(function (row) {
            var k = (row.kind || (isCashOnlyPayment(row.method) ? 'cash' : 'card')).toLowerCase();
            return (
              '<tr>' +
              '<td data-label="장소 · 항목"><span class="td-val"><strong>' + escapeHtml(row.place || '') + '</strong></span></td>' +
              '<td data-label="구분"><span class="td-val"><span class="pay-pill kind-' + escapeHtml(k) + '">' + escapeHtml(getPaymentKindTitle(k)) + '</span></span></td>' +
              '<td data-label="결제 수단"><span class="td-val">' + escapeHtml(row.method || '') + '</span></td>' +
              '<td data-label="실전 주의사항"><span class="td-val">' + escapeHtml(row.note || '') + '</span></td>' +
              '</tr>'
            );
          })
          .join('') +
        '</tbody></table></div></section>'
      : '';

    root.innerHTML =
      '<div class="guide-hero">' +
      '<span class="panel-kicker">TRANSPORT &amp; ICOCA HUB</span>' +
      '<h2>교통 · 어른/어린이 ICOCA · 주유패스 총정리</h2>' +
      '<p>성인 아이폰·안드로이드와 만 11·9세 어린이 2명의 교통카드 발급, 4일 실교통비 권장 충전액, 1일차 주유패스 사용처를 한눈에 정리했습니다.</p>' +
      '<nav class="guide-jump-bar" aria-label="교통 섹션 빠른 이동">' +
      '<a class="guide-jump-chip" href="#sec-icoca-comp">ICOCA 3갈래 비교</a>' +
      '<a class="guide-jump-chip" href="#sec-icoca-budget">4일 교통비·충전</a>' +
      '<a class="guide-jump-chip" href="#sec-icoca-airport">공항 발급 4단계</a>' +
      '<a class="guide-jump-chip" href="#sec-amazing-pass">1일차 주유패스</a>' +
      '<a class="guide-jump-chip" href="#sec-payment-matrix">결제 수단 총람</a>' +
      '</nav>' +
      '</div>' +
      compHtml +
      budgetsHtml +
      airportHtml +
      passHtml +
      matrixHtml;

    bindGuideJumpLinks(root);
  }

  /* ========================================================================
   * Tab 4: 숙소 · 준비 (Flights, Hotel, Cash 200k Plan, Tax-Free, Emergency)
   * ======================================================================== */

  function renderPrepTab() {
    var root = document.getElementById('prepContent');
    if (!root || !state.data) return;

    var meta = state.data.meta || {};
    var budget = meta.budget || {};
    var g = state.data.guides || {};
    var hotel = meta.hotel || {};
    var flights = Array.isArray(meta.flights) ? meta.flights : [];
    var taxRows = Array.isArray(g.accommodationTax) ? g.accommodationTax : [];
    var cashPlan = g.cashBudgetPlan || null;
    var taxFreeSteps = Array.isArray(g.taxFreeSteps) ? g.taxFreeSteps : [];
    var quarantine = Array.isArray(g.quarantine) ? g.quarantine : [];
    var alerts = Array.isArray(g.constructionAlerts) ? g.constructionAlerts : [];
    var em = g.emergency || {};

    // 0. Budget & Cash-only overview
    var budgetSummaryHtml =
      '<section class="guide-section" id="sec-prep-budget">' +
      '<span class="panel-kicker">BUDGET · CASH-ONLY · DINING</span>' +
      '<h3 class="guide-section-title">공동 현금 · 실속 식비 · 현금전용 입장 요약</h3>' +
      '<div class="guide-3col">' +
      '<div class="compare-card is-blue"><span class="compare-tag">공동 현금 + 카드</span><h4>' + escapeHtml(budget.cashTotal || '공동 현금 200,000엔 + 카드 병행') + '</h4><p>' + escapeHtml(budget.split || '각 팀 100,000엔씩 분담') + '</p></div>' +
      '<div class="compare-card is-teal"><span class="compare-tag">실속 식비 기준</span><h4>1인 600–2,000엔대</h4><p>' + escapeHtml(budget.estFood || '6인 3박 4일 실속 식비 약 65,000–95,000엔 (1인 한 끼 600–2,000엔대 중심)') + '</p></div>' +
      '<div class="compare-card is-rose"><span class="compare-tag">현금전용 필수</span><h4>청수사 2,400엔 · 도다이지 4,000엔</h4><p>청수사(6인 2,400엔) · 도다이지 대불전(6인 4,000엔) · 사슴 센베이(200엔)는 카드·QR 불가입니다.</p></div>' +
      '</div>' +
      (budget.cardNote ? '<p class="panel-sub" style="margin-top:10px">' + escapeHtml(budget.cardNote) + '</p>' : '') +
      '</section>';

    // 1. Flights & Day 4 return timeline
    var flightsHtml =
      '<section class="guide-section" id="sec-prep-flights">' +
      '<span class="panel-kicker">FLIGHTS &amp; RETURN TIMELINE</span>' +
      '<h3 class="guide-section-title">인천 · 부산 항공 합류 및 1/18 귀국 역산 타임라인</h3>' +
      '<div class="guide-2col">' +
      flights
        .map(function (fl) {
          return (
            '<div class="compare-card is-blue">' +
            '<span class="compare-tag">' + escapeHtml(fl.team || '') + '</span>' +
            '<ul>' +
            (fl.outbound ? '<li><strong>출국:</strong> ' + escapeHtml(fl.outbound) + '</li>' : '') +
            (fl.inbound ? '<li><strong>귀국:</strong> ' + escapeHtml(fl.inbound) + '</li>' : '') +
            (fl.note ? '<li>' + escapeHtml(fl.note) + '</li>' : '') +
            '</ul></div>'
          );
        })
        .join('') +
      '</div>' +
      '<div class="compare-card" style="margin-top:12px">' +
      '<h4>1/18 (월) 귀국 역산 체크포인트</h4>' +
      '<ul>' +
      '<li><strong>09:30</strong> 호텔 체크아웃 및 프런트 무료 짐 보관 → 오전 선택 코스(A 우메다 / B 난바·구로몬)</li>' +
      '<li><strong>13:45</strong> 호텔 프런트 짐 수령 후 혼마치역 출발 (미도스지선 난바 → 난카이 공항급행)</li>' +
      '<li><strong>15:00</strong> 간사이공항 도착 → <strong>위탁 수하물 부치기 전 사후면세 키오스크 스캔</strong> → 출국 수속</li>' +
      '<li><strong>18:20 / 19:15</strong> 인천팀 · 부산팀 각 귀국편 탑승</li>' +
      '</ul></div>' +
      '</section>';

    // 2. Hotel & Osaka Accommodation Tax
    var hotelPhoneHref = formatTelHref(hotel.phone);
    var hotelHtml =
      '<section class="guide-section" id="sec-prep-hotel">' +
      '<span class="panel-kicker">3-NIGHT BASECAMP</span>' +
      '<h3 class="guide-section-title">' + escapeHtml(hotel.name || '오사카 뷰 호텔 혼마치') + '</h3>' +
      '<p class="panel-sub" style="margin-bottom:14px">' +
      escapeHtml(hotel.address || '') +
      (hotel.phone ? ' · <a href="' + escapeHtml(hotelPhoneHref) + '">' + escapeHtml(hotel.phone) + '</a>' : '') +
      (hotel.checkin ? ' · 체크인 ' + escapeHtml(hotel.checkin) + ' / 체크아웃 ' + escapeHtml(hotel.checkout || '') : '') +
      '</p>' +
      '<div class="guide-2col">' +
      (hotel.elvTip ? '<div class="compare-card"><h4>혼마치역 7번 · 2번 출구 엘리베이터</h4><p>' + escapeHtml(hotel.elvTip) + '</p></div>' : '') +
      (hotel.nightwear ? '<div class="compare-card"><h4>잠옷(성인 115cm) · 아동 실내복</h4><p>' + escapeHtml(hotel.nightwear) + '</p></div>' : '') +
      (hotel.laundry ? '<div class="compare-card"><h4>6F · 17F 코인세탁실</h4><p>' + escapeHtml(hotel.laundry) + '</p></div>' : '') +
      (hotel.facilities ? '<div class="compare-card"><h4>5F 전자레인지 · 편의점 · 시설</h4><p>' + escapeHtml(toStringArray(hotel.facilities).join(' · ')) + '</p></div>' : '') +
      '</div>' +
      '<div class="guide-2col" style="margin-top:12px">' +
      '<div class="compare-card is-teal"><h4>투숙 장점</h4><ul>' + toStringArray(hotel.pros).map(renderTextOrObjLi).join('') + '</ul></div>' +
      '<div class="compare-card is-rose"><h4>참고 · 아쉬운 점</h4><ul>' + toStringArray(hotel.cons).map(renderTextOrObjLi).join('') + '</ul></div>' +
      '</div>' +
      (taxRows.length
        ? '<h4 style="margin:18px 0 8px;font-size:15.5px">2025.09 개정 오사카부 숙박세 구간표 (1인 1박 세전)</h4>' +
          '<div class="table-wrap"><table class="gtable"><thead><tr><th>숙박 요금 구간</th><th>숙박세</th></tr></thead><tbody>' +
          taxRows.map(function (r) {
            return '<tr><td data-label="숙박 요금 구간"><span class="td-val">' + escapeHtml(r.bracket || r.range || '') + '</span></td><td data-label="숙박세"><span class="td-val"><strong>' + escapeHtml(r.tax || r.rate || '') + '</strong></span></td></tr>';
          }).join('') +
          '</tbody></table></div>'
        : '') +
      '</section>';

    // 3. Cash 200,000 JPY Budget Plan
    var cashHtml = '';
    if (cashPlan && Array.isArray(cashPlan.allocations)) {
      cashHtml =
        '<section class="guide-section" id="sec-prep-cash">' +
        '<span class="panel-kicker">CASH &amp; CARD PLAN</span>' +
        '<h3 class="guide-section-title">공동 현금 ' + formatNumber(cashPlan.totalCashJpy || 200000) + '엔 배분표 (팀당 ' + formatNumber(cashPlan.perTeamCashJpy || 100000) + '엔)</h3>' +
        '<div class="table-wrap"><table class="gtable">' +
        '<thead><tr><th>배분 항목</th><th>예산</th><th>상세 사용처</th></tr></thead>' +
        '<tbody>' +
        cashPlan.allocations
          .map(function (a) {
            return '<tr><td data-label="배분 항목"><span class="td-val"><strong>' + escapeHtml(a.category || '') + '</strong></span></td><td data-label="예산"><span class="td-val"><strong>' + formatNumber(a.amountJpy || 0) + '엔</strong></span></td><td data-label="상세 사용처"><span class="td-val">' + escapeHtml(a.detail || '') + '</span></td></tr>';
          })
          .join('') +
        '</tbody></table></div>' +
        (Array.isArray(cashPlan.cardParallel) && cashPlan.cardParallel.length
          ? '<div class="compare-card is-blue" style="margin-top:12px"><h4>카드 병행 · ATM 수수료 팁</h4><ul>' +
            cashPlan.cardParallel.map(renderTextOrObjLi).join('') +
            '</ul></div>'
          : '') +
        '</section>';
    }

    // 4. Tax-Free 2026.11 & Quarantine & Construction Alerts
    var taxQuarHtml =
      '<section class="guide-section" id="sec-prep-taxfree">' +
      '<span class="panel-kicker">TAX-FREE &amp; QUARANTINE</span>' +
      '<h3 class="guide-section-title">2026.11 사후면세 4단계 및 한국 입국 검역 금지</h3>' +
      '<div class="guide-2col">' +
      '<div>' + renderStepListHtml(taxFreeSteps) + '</div>' +
      '<div class="compare-card is-rose"><span class="compare-tag">반입 금지 4대 품목</span><ul>' +
      quarantine.map(renderTextOrObjLi).join('') +
      '</ul></div>' +
      '</div>' +
      (alerts.length
        ? '<div class="alert-box" style="margin-top:12px"><strong>2027.01 현장 공사 · 운영 확인</strong><ul>' + alerts.map(renderTextOrObjLi).join('') + '</ul></div>'
        : '') +
      '</section>';

    // 5. Emergency One-Tap Call
    var phoneMain = em.phone || '+81-6-4256-2345';
    var phone24 = em.emergency24 || '+81-90-3050-0746';
    var phoneCall = em.callCenter || '+82-2-3210-0404';
    var emergencyHtml =
      '<section class="guide-section" id="sec-prep-emergency">' +
      '<span class="panel-kicker">EMERGENCY · ONE-TAP CALL</span>' +
      '<h3 class="guide-section-title">' + escapeHtml(em.consulate || '주오사카 대한민국 총영사관 비상연락처') + '</h3>' +
      (em.address ? '<p class="panel-sub" style="margin-bottom:14px">' + escapeHtml(em.address) + (em.hours ? ' · ' + escapeHtml(em.hours) : '') + '</p>' : '') +
      '<div class="guide-2col">' +
      '<div class="tel-card"><strong>주오사카 총영사관 대표전화</strong><a class="tel-btn" href="' + escapeHtml(formatTelHref(phoneMain) || 'tel:+81642562345') + '"><span>' + escapeHtml(phoneMain) + '</span><span>발신 →</span></a></div>' +
      '<div class="tel-card is-urgent"><strong>24시간 긴급전화 (사건사고)</strong><a class="tel-btn" href="' + escapeHtml(formatTelHref(phone24) || 'tel:+819030500746') + '"><span>' + escapeHtml(phone24) + '</span><span>긴급 발신 →</span></a></div>' +
      '<div class="tel-card"><strong>외교부 영사콜센터 (24시 한국어)</strong><a class="tel-btn" href="' + escapeHtml(formatTelHref(phoneCall) || 'tel:+82232100404') + '"><span>' + escapeHtml(phoneCall) + '</span><span>발신 →</span></a></div>' +
      '<div class="tel-card is-urgent"><strong>일본 현지 경찰 · 구급·화재</strong><div style="display:flex;gap:8px"><a class="tel-btn" style="flex:1" href="tel:110"><span>경찰 110</span><span>발신</span></a><a class="tel-btn" style="flex:1" href="tel:119"><span>구급 119</span><span>발신</span></a></div></div>' +
      '</div></section>';

    root.innerHTML =
      '<div class="guide-hero">' +
      '<span class="panel-kicker">STAY · BUDGET · SAFETY</span>' +
      '<h2>숙소 · 항공 합류 · 현금 배분 · 사후면세 준비</h2>' +
      '<p>공동 현금 20만 엔 배분표, 혼마치 호텔 실전 이용법, 2026.11 사후면세 절차와 비상연락처를 모았습니다.</p>' +
      '<nav class="guide-jump-bar" aria-label="준비 섹션 빠른 이동">' +
      '<a class="guide-jump-chip" href="#sec-prep-budget">공동 현금·식비</a>' +
      '<a class="guide-jump-chip" href="#sec-prep-flights">항공·귀국 역산</a>' +
      '<a class="guide-jump-chip" href="#sec-prep-hotel">혼마치 호텔</a>' +
      '<a class="guide-jump-chip" href="#sec-prep-cash">현금 20만엔 배분</a>' +
      '<a class="guide-jump-chip" href="#sec-prep-taxfree">사후면세·검역</a>' +
      '<a class="guide-jump-chip" href="#sec-prep-emergency">비상연락처</a>' +
      '</nav>' +
      '</div>' +
      budgetSummaryHtml +
      flightsHtml +
      hotelHtml +
      cashHtml +
      taxQuarHtml +
      emergencyHtml;

    bindGuideJumpLinks(root);
  }

  /* ========================================================================
   * Lightbox Modal
   * ======================================================================== */

  function openLightbox(items, startIndex) {
    if (!Array.isArray(items) || items.length === 0) return;
    var modal = document.getElementById('lightbox');
    if (!modal) return;

    state.lightbox.items = items;
    state.lightbox.index = Math.max(0, Math.min(startIndex || 0, items.length - 1));
    state.lightbox.lastFocus = document.activeElement;

    updateLightboxView();
    modal.hidden = false;
    var closeBtn = document.getElementById('lightboxClose');
    if (closeBtn) closeBtn.focus();
  }

  function updateLightboxView() {
    var items = state.lightbox.items;
    var idx = state.lightbox.index;
    var cur = items[idx];
    if (!cur) return;

    var imgEl = document.getElementById('lightboxImg');
    var capEl = document.getElementById('lightboxCaption');
    var prevBtn = document.getElementById('lightboxPrev');
    var nextBtn = document.getElementById('lightboxNext');

    if (imgEl) {
      imgEl.src = cur.src;
      imgEl.alt = cur.caption || '';
    }
    if (capEl) {
      var prefix = items.length > 1 ? '(' + (idx + 1) + ' / ' + items.length + ') ' : '';
      capEl.textContent = prefix + (cur.caption || '');
    }
    if (prevBtn) prevBtn.hidden = items.length <= 1;
    if (nextBtn) nextBtn.hidden = items.length <= 1;
  }

  function closeLightbox() {
    var modal = document.getElementById('lightbox');
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    if (state.lightbox.lastFocus && typeof state.lightbox.lastFocus.focus === 'function') {
      state.lightbox.lastFocus.focus();
    }
    state.lightbox.lastFocus = null;
  }

  function stepLightbox(delta) {
    var len = state.lightbox.items.length;
    if (len <= 1) return;
    state.lightbox.index = (state.lightbox.index + delta + len) % len;
    updateLightboxView();
  }

  /* ========================================================================
   * Event Wiring & Bootstrap
   * ======================================================================== */

  function bindGlobalEvents() {
    // Brand click -> nav overview
    var brandBtn = document.getElementById('appBrandBtn');
    if (brandBtn) {
      brandBtn.addEventListener('click', function () {
        setTab('nav');
        selectDay('overview');
      });
    }

    // Main 4 tabs (PC & Mobile buttons only — never #appShell!)
    var tabBtns = document.querySelectorAll('button[data-tab]');
    for (var t = 0; t < tabBtns.length; t++) {
      tabBtns[t].addEventListener('click', function () {
        setTab(this.getAttribute('data-tab'));
      });
    }

    // Day switchers (PC & Mobile buttons only — never #appShell!)
    var dayBtns = document.querySelectorAll('button[data-day]');
    for (var d = 0; d < dayBtns.length; d++) {
      dayBtns[d].addEventListener('click', function () {
        selectDay(this.getAttribute('data-day'));
      });
    }

    // Turn-by-turn Prev / Next / Tour
    var prevBtn = document.getElementById('prevStopBtn');
    var nextBtn = document.getElementById('nextStopBtn');
    var tourBtn = document.getElementById('tourBtn');

    if (prevBtn) {
      prevBtn.addEventListener('click', function () {
        goToStopIndex(state.activeStopIndex - 1, { animateMap: true });
      });
    }
    if (nextBtn) {
      nextBtn.addEventListener('click', function () {
        goToStopIndex(state.activeStopIndex + 1, { animateMap: true });
      });
    }
    if (tourBtn) {
      tourBtn.addEventListener('click', function () {
        if (!mapEngine) return;
        if (state.tourRunning) {
          mapEngine.stopTour();
          setTourUI(false);
        } else {
          setTourUI(true);
          mapEngine.startTour();
        }
      });
    }

    // View mode (Detail / Timeline)
    var vmBtns = document.querySelectorAll('button[data-view-mode]');
    for (var v = 0; v < vmBtns.length; v++) {
      vmBtns[v].addEventListener('click', function () {
        state.viewMode = this.getAttribute('data-view-mode') || 'detail';
        syncViewModeButtons();
        var rawDayObj = getDayById(state.activeDayId);
        if (rawDayObj) renderNavSheetContent(getResolvedDayObj(rawDayObj));
      });
    }

    // Map floating controls
    var styleBtn = document.getElementById('mapStyleBtn');
    var mealsBtn = document.getElementById('mapMealsBtn');
    var snacksBtn = document.getElementById('mapSnacksBtn');
    var fitBtn = document.getElementById('mapFitBtn');

    if (styleBtn) {
      styleBtn.addEventListener('click', function () {
        state.styleMode = state.styleMode === 'satellite' ? 'vector' : 'satellite';
        var isSat = state.styleMode === 'satellite';
        styleBtn.classList.toggle('is-active', isSat);
        styleBtn.setAttribute('aria-pressed', isSat ? 'true' : 'false');
        styleBtn.textContent = isSat ? '벡터' : '위성';
        if (mapEngine) mapEngine.setStyleMode(state.styleMode);
      });
    }
    if (mealsBtn) {
      mealsBtn.addEventListener('click', function () {
        state.layerState.showMeals = !state.layerState.showMeals;
        mealsBtn.classList.toggle('is-meals-on', state.layerState.showMeals);
        mealsBtn.setAttribute('aria-pressed', state.layerState.showMeals ? 'true' : 'false');
        if (mapEngine) mapEngine.setFoodLayers(state.layerState);
      });
    }
    if (snacksBtn) {
      snacksBtn.addEventListener('click', function () {
        state.layerState.showSnacks = !state.layerState.showSnacks;
        snacksBtn.classList.toggle('is-snacks-on', state.layerState.showSnacks);
        snacksBtn.setAttribute('aria-pressed', state.layerState.showSnacks ? 'true' : 'false');
        if (mapEngine) mapEngine.setFoodLayers(state.layerState);
      });
    }
    if (fitBtn) {
      fitBtn.addEventListener('click', function () {
        if (mapEngine) mapEngine.fitCurrent();
      });
    }

    // Mobile map height switcher
    var heightBtns = document.querySelectorAll('#mapHeightSwitcher [data-height]');
    for (var h = 0; h < heightBtns.length; h++) {
      heightBtns[h].addEventListener('click', function () {
        setMapHeight(this.getAttribute('data-height'));
      });
    }

    // Mobile dining list/map toggle (buttons only — never #appShell!)
    var mdBtns = document.querySelectorAll('button[data-mobile-dining]');
    for (var md = 0; md < mdBtns.length; md++) {
      mdBtns[md].addEventListener('click', function () {
        setMobileDiningMode(this.getAttribute('data-mobile-dining'));
      });
    }

    // Dining filters
    var cityBtns = document.querySelectorAll('#cityFilterGroup [data-city]');
    for (var ci = 0; ci < cityBtns.length; ci++) {
      cityBtns[ci].addEventListener('click', function () {
        state.dining.city = this.getAttribute('data-city') || '전체';
        for (var k = 0; k < cityBtns.length; k++) cityBtns[k].classList.toggle('is-active', cityBtns[k] === this);
        renderDiningPanel();
        syncDiningMap();
      });
    }

    var catBtns = document.querySelectorAll('#categoryFilterGroup [data-category]');
    for (var ca = 0; ca < catBtns.length; ca++) {
      catBtns[ca].addEventListener('click', function () {
        state.dining.category = this.getAttribute('data-category') || '전체';
        for (var k = 0; k < catBtns.length; k++) catBtns[k].classList.toggle('is-active', catBtns[k] === this);
        renderDiningPanel();
        syncDiningMap();
      });
    }

    var cashToggle = document.getElementById('excludeCashOnly');
    if (cashToggle) {
      cashToggle.addEventListener('change', function () {
        state.dining.excludeCashOnly = Boolean(this.checked);
        renderDiningPanel();
        syncDiningMap();
      });
    }

    var searchInput = document.getElementById('diningSearch');
    if (searchInput) {
      searchInput.addEventListener('input', function () {
        state.dining.query = String(this.value || '').trim().toLowerCase();
        renderDiningPanel();
        syncDiningMap();
      });
    }

    // Lightbox events
    var lbModal = document.getElementById('lightbox');
    var lbClose = document.getElementById('lightboxClose');
    var lbPrev = document.getElementById('lightboxPrev');
    var lbNext = document.getElementById('lightboxNext');
    if (lbClose) lbClose.addEventListener('click', closeLightbox);
    if (lbPrev) lbPrev.addEventListener('click', function () { stepLightbox(-1); });
    if (lbNext) lbNext.addEventListener('click', function () { stepLightbox(1); });
    if (lbModal) {
      lbModal.addEventListener('click', function (evt) {
        if (evt.target && evt.target.getAttribute('data-lightbox-close') === 'true') closeLightbox();
      });
    }
    document.addEventListener('keydown', function (evt) {
      if (!lbModal || lbModal.hidden) return;
      if (evt.key === 'Escape') closeLightbox();
      else if (evt.key === 'ArrowLeft') stepLightbox(-1);
      else if (evt.key === 'ArrowRight') stepLightbox(1);
    });

    global.addEventListener('resize', function () {
      var selFoodBox = document.getElementById('mobileSelectedFood');
      if (selFoodBox) {
        selFoodBox.hidden = !(isMobileViewport() && state.activeTab === 'dining' && state.mobileDiningMode === 'map');
      }
      safeMapResize();
    });
  }

  function initMapEngine() {
    var mapEl = document.getElementById('liveMap');
    if (!mapEl) return;

    if (typeof global.TripMapEngine !== 'function') {
      mapEl.innerHTML = '<div class="tmap-fallback"><div class="tmap-fallback-title">지도 엔진 대기 중</div></div>';
      return;
    }

    mapEngine = new global.TripMapEngine(mapEl, {
      onStopClick: function (stopId, dayId) {
        if (state.activeTab !== 'nav') setTab('nav');
        if (state.activeDayId === 'overview' && dayId && dayId !== 'all' && dayId !== 'overview') {
          selectDay(dayId, stopId);
          return;
        }
        var rawDayObj = getDayById(state.activeDayId);
        var dayObj = getResolvedDayObj(rawDayObj);
        if (!dayObj || !Array.isArray(dayObj.stops)) return;
        for (var i = 0; i < dayObj.stops.length; i++) {
          if (dayObj.stops[i].id === stopId) {
            goToStopIndex(i, { animateMap: false });
            break;
          }
        }
      },
      onFoodClick: function (foodId) {
        state.selectedFoodId = foodId;
        if (state.activeTab === 'dining') {
          if (isMobileViewport() && state.mobileDiningMode === 'map') {
            renderMobileSelectedFood();
          } else {
            highlightFoodCard(foodId, true);
          }
        }
      },
      onTourStep: function (stopOrId, idx) {
        var rawDayObj = getDayById(state.activeDayId);
        var dayObj = getResolvedDayObj(rawDayObj);
        if (!dayObj || !Array.isArray(dayObj.stops)) return;
        var targetIdx = typeof idx === 'number' ? idx : state.activeStopIndex;
        if (typeof stopOrId === 'string') {
          for (var i = 0; i < dayObj.stops.length; i++) {
            if (dayObj.stops[i].id === stopOrId) { targetIdx = i; break; }
          }
        } else if (stopOrId && stopOrId.id) {
          for (var j = 0; j < dayObj.stops.length; j++) {
            if (dayObj.stops[j].id === stopOrId.id) { targetIdx = j; break; }
          }
        }
        goToStopIndex(targetIdx, { animateMap: false, stopTour: false });
      },
      onTourEnd: function () {
        setTourUI(false);
      }
    });
  }

  function init() {
    state.data = global.TRIP_DATA || null;
    if (!state.data) return;

    state.foodsById.clear();
    var foods = Array.isArray(state.data.foods) ? state.data.foods : [];
    for (var i = 0; i < foods.length; i++) {
      if (foods[i] && foods[i].id) state.foodsById.set(foods[i].id, foods[i]);
    }

    bindGlobalEvents();
    initMapEngine();

    // Start in Nav tab -> Overview
    selectDay('overview');
    renderDiningPanel();
    renderTransportTab();
    renderPrepTab();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(typeof window !== 'undefined' ? window : globalThis);
