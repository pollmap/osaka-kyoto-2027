/**
 * 2027 오사카 · 교토 · 나라 — Main Web App Controller
 * Consumes window.TRIP_DATA and window.TripMapEngine defensively.
 */
(function (global) {
  'use strict';

  var DAY_DEFAULT_COLORS = ['#1C3557', '#1E5649', '#881337', '#4B5563'];

  var DEFAULT_QUICK_RULES = [
    {
      tone: 'indigo',
      title: '어린이 ICOCA 2장 (만 11세 · 만 9세)',
      detail: '두 아이 모두 초등 어린이 반값 적용. 간사이공항 JR 창구에서 여권을 제시해 어린이용 2장을 발급합니다.'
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

  var state = {
    data: null,
    foodsById: new Map(),
    activeDayId: 'day1',
    activeStopId: null,
    activePresetId: null,
    autoTrack: true,
    scrollSyncLockUntil: 0,
    overviewFilter: 'all',
    overviewStyle: 'vector',
    dayStyle: 'vector',
    layerState: { showMeals: false, showSnacks: false },
    tourRunning: false,
    dining: {
      city: '전체',
      category: '전체',
      excludeCashOnly: false,
      query: ''
    },
    activeGuideTab: 'icoca',
    lightbox: {
      items: [],
      index: 0,
      lastFocus: null
    }
  };

  var overviewMap = null;
  var dayMap = null;
  var stopScrollObserver = null;

  /* ========================================================================
   * Utility Helpers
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

  function normalizeCategory(str) {
    return String(str || '')
      .replace(/\s*·\s*/g, '·')
      .trim();
  }

  function isCashOnlyPayment(paymentText) {
    var text = String(paymentText || '').replace(/\s+/g, '');
    if (!text) {
      return false;
    }
    if (text.indexOf('현금전용') !== -1 || text.indexOf('현금만') !== -1) {
      return true;
    }
    var mentionsCash = text.indexOf('현금') !== -1;
    var mentionsCard =
      text.indexOf('카드') !== -1 ||
      text.indexOf('ICOCA') !== -1 ||
      text.indexOf('QR') !== -1 ||
      text.indexOf('전자') !== -1;
    return mentionsCash && !mentionsCard;
  }

  function formatTelHref(raw) {
    var str = String(raw || '').trim();
    if (!str) {
      return '';
    }
    var hasPlus = str.charAt(0) === '+' || str.indexOf('+81') !== -1 || str.indexOf('+82') !== -1;
    var digits = str.replace(/[^\d]/g, '');
    if (!digits) {
      return '';
    }
    return 'tel:' + (hasPlus ? '+' : '') + digits;
  }

  function getGoogleMapsUrl(food) {
    if (food && food.googleMapsUrl) {
      return food.googleMapsUrl;
    }
    if (!food) {
      return 'https://www.google.com/maps';
    }
    var query = [food.nameJa || food.name, food.area || food.city]
      .filter(Boolean)
      .join(' ');
    return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(query);
  }

  function getDayColor(dayObj, idx) {
    if (dayObj && dayObj.themeColor) {
      return dayObj.themeColor;
    }
    return DAY_DEFAULT_COLORS[(idx || 0) % DAY_DEFAULT_COLORS.length];
  }

  function getDayById(dayId) {
    if (!state.data || !Array.isArray(state.data.days)) {
      return null;
    }
    for (var i = 0; i < state.data.days.length; i++) {
      if (state.data.days[i].id === dayId) {
        return state.data.days[i];
      }
    }
    return state.data.days[0] || null;
  }

  function getDayIndex(dayId) {
    if (!state.data || !Array.isArray(state.data.days)) {
      return 0;
    }
    for (var i = 0; i < state.data.days.length; i++) {
      if (state.data.days[i].id === dayId) {
        return i;
      }
    }
    return 0;
  }

  function formatDayShortLabel(dayId) {
    var map = { day1: '1일차', day2: '2일차', day3: '3일차', day4: '4일차' };
    return map[dayId] || dayId;
  }

  function resolveFoodPrimaryDay(food) {
    if (food && Array.isArray(food.dayIds) && food.dayIds.length > 0) {
      return food.dayIds[0];
    }
    if (food && food.city === '교토') {
      return 'day2';
    }
    if (food && food.city === '나라') {
      return 'day3';
    }
    return 'day1';
  }

  function collectStopPhotos(stop) {
    var list = [];
    var seen = new Set();

    function pushPhoto(src, caption) {
      if (!src || seen.has(src)) {
        return;
      }
      seen.add(src);
      list.push({ src: src, caption: caption || stop.name || '' });
    }

    if (Array.isArray(stop.gallery) && stop.gallery.length > 0) {
      for (var i = 0; i < stop.gallery.length; i++) {
        var g = stop.gallery[i];
        if (typeof g === 'string') {
          pushPhoto(g, stop.name);
        } else if (g && g.src) {
          pushPhoto(g.src, g.caption || stop.name);
        }
      }
    }
    if (list.length === 0 && stop.img) {
      pushPhoto(stop.img, stop.name);
    }
    return list;
  }

  function normalizePayment(payment) {
    if (!payment) {
      return null;
    }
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
    switch (kind) {
      case 'cash':
        return '현금 전용';
      case 'qr':
        return 'QR · e티켓';
      case 'free':
        return '무료 입장';
      default:
        return '카드 · ICOCA';
    }
  }

  function renderTextOrObjectListItem(item) {
    if (typeof item === 'string') {
      return '<li>' + escapeHtml(item) + '</li>';
    }
    if (item && typeof item === 'object') {
      var title = item.title || item.place || item.item || item.label || '';
      var body = item.detail || item.text || item.rule || item.note || '';
      if (title && body) {
        return '<li><strong>' + escapeHtml(title) + '</strong> — ' + escapeHtml(body) + '</li>';
      }
      return '<li>' + escapeHtml(title || body) + '</li>';
    }
    return '';
  }

  function toStringArray(val) {
    if (!val) {
      return [];
    }
    if (Array.isArray(val)) {
      return val;
    }
    return [String(val)];
  }

  function lockScrollSync(ms) {
    var nextUntil = Date.now() + (ms || 1000);
    state.scrollSyncLockUntil = Math.max(state.scrollSyncLockUntil || 0, nextUntil);
  }

  /* ========================================================================
   * Section 1: Navigation & Scroll Spy
   * ======================================================================== */

  function setActiveNavButton(targetKey) {
    var btns = document.querySelectorAll('.nav-btn[data-nav]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].classList.toggle('is-active', btns[i].getAttribute('data-nav') === targetKey);
    }
  }

  function bindNavigation() {
    var navBtns = document.querySelectorAll('[data-nav]');
    for (var i = 0; i < navBtns.length; i++) {
      navBtns[i].addEventListener('click', function (evt) {
        var target = this.getAttribute('data-nav');
        if (!target) {
          return;
        }
        if (this.tagName === 'A') {
          evt.preventDefault();
        }

        if (target === 'day1' || target === 'day2' || target === 'day3' || target === 'day4') {
          selectDay(target, { scrollToItinerary: true });
          setActiveNavButton(target);
          return;
        }

        var el = document.getElementById(target);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          setActiveNavButton(target);
        }
      });
    }

    var backTopBtn = document.getElementById('backToTopBtn');
    if (backTopBtn) {
      backTopBtn.addEventListener('click', function () {
        global.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }

    if (typeof global.IntersectionObserver === 'function') {
      var sectionIds = ['overview', 'itinerary', 'dining', 'guides'];
      var observer = new global.IntersectionObserver(
        function (entries) {
          for (var j = 0; j < entries.length; j++) {
            if (entries[j].isIntersecting) {
              var id = entries[j].target.id;
              if (id === 'itinerary') {
                setActiveNavButton(state.activeDayId);
              } else {
                setActiveNavButton(id);
              }
            }
          }
        },
        { rootMargin: '-30% 0px -55% 0px', threshold: 0.01 }
      );

      for (var s = 0; s < sectionIds.length; s++) {
        var sec = document.getElementById(sectionIds[s]);
        if (sec) {
          observer.observe(sec);
        }
      }
    }
  }

  /* ========================================================================
   * Section 2: Hero, 10-Second Quick Summary, Flights & Overview Map
   * ======================================================================== */

  function renderQuickSummary(meta, days) {
    var timelineEl = document.getElementById('quickTimeline');
    var rulesEl = document.getElementById('quickRules');
    var qs = (meta && meta.quickSummary) || null;

    if (timelineEl) {
      var rows = [];
      var qsDays = qs && (qs.days || qs.routes || qs.timeline);
      if (Array.isArray(qsDays) && qsDays.length > 0) {
        rows = qsDays.map(function (item, idx) {
          var dayId = item.dayId || item.id || ('day' + (idx + 1));
          var dayObj = getDayById(dayId);
          return {
            dayId: dayId,
            badge: item.badge || item.dayLabel || (idx + 1) + '일차',
            title: item.title || (dayObj ? dayObj.shortTitle : ''),
            route: item.route || item.flow || item.summary || item.text || '',
            color: getDayColor(dayObj, idx)
          };
        });
      } else {
        rows = days.map(function (day, idx) {
          var stopNames = Array.isArray(day.stops)
            ? day.stops.map(function (s) { return s.shortName || s.name; }).filter(Boolean)
            : [];
          return {
            dayId: day.id,
            badge: (day.dayNum ? day.dayNum + '일차' : formatDayShortLabel(day.id)),
            title: day.shortTitle || day.title || '',
            route: stopNames.length > 0 ? stopNames.join(' → ') : (day.summary || ''),
            color: getDayColor(day, idx)
          };
        });
      }

      timelineEl.innerHTML = rows
        .map(function (row) {
          return (
            '<button type="button" class="quick-day-row" data-jump-day="' + escapeHtml(row.dayId) + '">' +
            '<span class="quick-day-badge"><span class="day-dot" style="background:' + escapeHtml(row.color) + '"></span>' + escapeHtml(row.badge) + '</span>' +
            '<span class="quick-day-main">' +
            '<span class="quick-day-title">' + escapeHtml(row.title) + '</span>' +
            '<span class="quick-day-route">' + escapeHtml(row.route) + '</span>' +
            '</span>' +
            '<span class="quick-day-arrow">상세 보기 →</span>' +
            '</button>'
          );
        })
        .join('');

      var jumpBtns = timelineEl.querySelectorAll('[data-jump-day]');
      for (var j = 0; j < jumpBtns.length; j++) {
        jumpBtns[j].addEventListener('click', function () {
          selectDay(this.getAttribute('data-jump-day'), { scrollToItinerary: true });
        });
      }
    }

    if (rulesEl) {
      var rawRules =
        (qs && (qs.mustChecks || qs.checks || qs.rules || qs.essentials)) ||
        DEFAULT_QUICK_RULES;
      var normalizedRules = Array.isArray(rawRules) && rawRules.length > 0
        ? rawRules.slice(0, 3)
        : DEFAULT_QUICK_RULES;

      rulesEl.innerHTML =
        '<h3 class="quick-rules-title">출발 전 꼭 챙길 3가지</h3>' +
        '<ol class="quick-rule-list">' +
        normalizedRules
          .map(function (rule, idx) {
            var numStr = '0' + (idx + 1);
            var title = typeof rule === 'string' ? rule : (rule.title || rule.label || '');
            var detail = typeof rule === 'string' ? '' : (rule.detail || rule.text || rule.desc || '');
            var tone = (rule && rule.tone) || (idx === 1 ? 'alert' : idx === 2 ? 'pine' : 'indigo');
            var toneClass = tone === 'alert' || tone === 'cash' ? ' is-alert' : tone === 'pine' ? ' is-pine' : '';
            return (
              '<li class="quick-rule-item' + toneClass + '">' +
              '<span class="quick-rule-num">' + escapeHtml(numStr) + '</span>' +
              '<div class="quick-rule-body">' +
              (title ? '<strong>' + escapeHtml(title) + '</strong>' : '') +
              (detail ? '<p>' + escapeHtml(detail) + '</p>' : '') +
              '</div>' +
              '</li>'
            );
          })
          .join('') +
        '</ol>';
    }
  }

  function renderHeroAndOverview() {
    var data = state.data;
    var meta = (data && data.meta) || {};
    var days = (data && Array.isArray(data.days)) ? data.days : [];

    var datesEl = document.getElementById('heroDates');
    var titleEl = document.getElementById('heroTitle');
    var subEl = document.getElementById('heroSubtitle');

    if (datesEl && meta.dates) {
      datesEl.textContent = meta.dates + (meta.party ? ' · ' + meta.party : '');
    }
    if (titleEl && meta.title) {
      titleEl.textContent = meta.title;
    }
    if (subEl && meta.subtitle) {
      subEl.textContent = meta.subtitle;
    }

    // Hero 3 photos
    var galleryEl = document.getElementById('heroGallery');
    if (galleryEl) {
      var photos = [];
      if (Array.isArray(meta.heroPhotos) && meta.heroPhotos.length > 0) {
        for (var p = 0; p < Math.min(3, meta.heroPhotos.length); p++) {
          var hp = meta.heroPhotos[p];
          if (typeof hp === 'string') {
            photos.push({ src: hp, caption: ['오사카', '교토', '나라'][p] || '', tag: ['OSAKA', 'KYOTO', 'NARA'][p] || '' });
          } else if (hp && hp.src) {
            photos.push({
              src: hp.src,
              caption: hp.caption || hp.title || '',
              tag: hp.tag || hp.label || hp.city || ['OSAKA', 'KYOTO', 'NARA'][p] || ''
            });
          }
        }
      } else {
        for (var d = 0; d < Math.min(3, days.length); d++) {
          var firstStop = days[d] && Array.isArray(days[d].stops) ? days[d].stops[1] || days[d].stops[0] : null;
          if (firstStop && firstStop.img) {
            photos.push({
              src: firstStop.img,
              caption: firstStop.name || days[d].shortTitle || '',
              tag: ['OSAKA', 'KYOTO', 'NARA'][d] || ''
            });
          }
        }
      }

      if (photos.length > 0) {
        galleryEl.innerHTML = photos
          .map(function (photo, idx) {
            return (
              '<figure class="hero-photo-card" data-hero-photo="' + idx + '" tabindex="0" role="button" aria-label="' + escapeHtml(photo.caption || '대표 사진 크게 보기') + '">' +
              '<img src="' + escapeHtml(photo.src) + '" alt="' + escapeHtml(photo.caption) + '" loading="' + (idx === 0 ? 'eager' : 'lazy') + '" />' +
              '<figcaption class="hero-photo-caption">' +
              '<span>' + escapeHtml(photo.caption) + '</span>' +
              (photo.tag ? '<span class="hero-photo-tag">' + escapeHtml(photo.tag) + '</span>' : '') +
              '</figcaption>' +
              '</figure>'
            );
          })
          .join('');

        var heroCards = galleryEl.querySelectorAll('.hero-photo-card');
        for (var hc = 0; hc < heroCards.length; hc++) {
          (function (idx) {
            var openHero = function () {
              openLightbox(photos, idx);
            };
            heroCards[idx].addEventListener('click', openHero);
            heroCards[idx].addEventListener('keydown', function (e) {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                openHero();
              }
            });
          })(hc);
        }
      } else {
        galleryEl.style.display = 'none';
      }
    }

    // 10-Second Quick Summary
    renderQuickSummary(meta, days);

    // Flights strip
    var flightsEl = document.getElementById('flightsStrip');
    if (flightsEl) {
      var flights = Array.isArray(meta.flights) ? meta.flights : [];
      if (flights.length > 0) {
        flightsEl.innerHTML = flights
          .map(function (fl) {
            return (
              '<article class="flight-card">' +
              '<div class="flight-card-head">' +
              '<span class="flight-team">' + escapeHtml(fl.team || '') + '</span>' +
              '<span class="flight-badge">간사이공항 합류</span>' +
              '</div>' +
              '<div class="flight-legs">' +
              (fl.outbound ? '<span class="flight-leg"><strong>출국</strong>' + escapeHtml(fl.outbound) + '</span>' : '') +
              (fl.inbound ? '<span class="flight-leg"><strong>귀국</strong>' + escapeHtml(fl.inbound) + '</span>' : '') +
              '</div>' +
              (fl.note ? '<p class="flight-note">' + escapeHtml(fl.note) + '</p>' : '') +
              '</article>'
            );
          })
          .join('');
      } else {
        flightsEl.style.display = 'none';
      }
    }
  }

  function initOverviewMap() {
    var container = document.getElementById('overviewMap');
    if (!container) {
      return;
    }
    if (typeof global.TripMapEngine !== 'function') {
      container.innerHTML =
        '<div class="tmap-fallback"><div class="tmap-fallback-title">지도 엔진 대기 중</div><p class="tmap-fallback-desc">지도를 불러오는 중입니다. 잠시 후 새로고침해 주세요.</p></div>';
      return;
    }

    overviewMap = new global.TripMapEngine(container, {});
    if (state.data && state.data.kansaiOverview) {
      overviewMap.renderOverview(state.data.kansaiOverview, state.overviewFilter);
    }

    var filterBtns = document.querySelectorAll('#overviewFilterGroup [data-overview-day]');
    for (var i = 0; i < filterBtns.length; i++) {
      filterBtns[i].addEventListener('click', function () {
        var nextFilter = this.getAttribute('data-overview-day') || 'all';
        state.overviewFilter = nextFilter;
        for (var k = 0; k < filterBtns.length; k++) {
          filterBtns[k].classList.toggle('is-active', filterBtns[k] === this);
        }
        if (overviewMap && state.data && state.data.kansaiOverview) {
          overviewMap.renderOverview(state.data.kansaiOverview, nextFilter);
        }
      });
    }

    var styleBtns = document.querySelectorAll('#overviewStyleGroup [data-overview-style]');
    for (var s = 0; s < styleBtns.length; s++) {
      styleBtns[s].addEventListener('click', function () {
        var nextStyle = this.getAttribute('data-overview-style') || 'vector';
        state.overviewStyle = nextStyle;
        for (var m = 0; m < styleBtns.length; m++) {
          styleBtns[m].classList.toggle('is-active', styleBtns[m] === this);
        }
        if (overviewMap) {
          overviewMap.setStyleMode(nextStyle);
        }
      });
    }

    var fitBtn = document.getElementById('overviewFitBtn');
    if (fitBtn) {
      fitBtn.addEventListener('click', function () {
        if (overviewMap) {
          overviewMap.fitCurrent();
        }
      });
    }
  }

  /* ========================================================================
   * Section 3: Day-by-Day Split Explorer (#itinerary)
   * ======================================================================== */

  function renderDayTabs() {
    var tabsEl = document.getElementById('dayTabs');
    var days = (state.data && Array.isArray(state.data.days)) ? state.data.days : [];
    if (!tabsEl || days.length === 0) {
      return;
    }

    tabsEl.innerHTML = days
      .map(function (day, idx) {
        var color = getDayColor(day, idx);
        var isActive = day.id === state.activeDayId;
        var label = day.tabLabel || (day.dayNum ? day.dayNum + '일차 ' : '') + (day.shortTitle || day.title || '');
        return (
          '<button type="button" class="day-tab' + (isActive ? ' is-active' : '') + '" role="tab" aria-selected="' + (isActive ? 'true' : 'false') + '" data-day-tab="' + escapeHtml(day.id) + '">' +
          '<span class="day-tab-dot" style="background:' + (isActive ? '#FFFFFF' : escapeHtml(color)) + '"></span>' +
          '<span>' + escapeHtml(label) + '</span>' +
          '</button>'
        );
      })
      .join('');

    var btns = tabsEl.querySelectorAll('[data-day-tab]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].addEventListener('click', function () {
        var dayId = this.getAttribute('data-day-tab');
        selectDay(dayId, { scrollToItinerary: false });
      });
    }
  }

  function renderDayPresets(dayObj) {
    var groupEl = document.getElementById('dayPresetGroup');
    if (!groupEl) {
      return;
    }

    var presets = (dayObj && Array.isArray(dayObj.mapPresets) && dayObj.mapPresets.length > 0)
      ? dayObj.mapPresets
      : [{ id: 'full', label: '전체 보기', default: true }];

    var defaultPreset = presets[0];
    for (var i = 0; i < presets.length; i++) {
      if (presets[i] && presets[i].default) {
        defaultPreset = presets[i];
        break;
      }
    }
    state.activePresetId = defaultPreset ? defaultPreset.id : null;

    groupEl.innerHTML = presets
      .map(function (pr) {
        var isAct = pr.id === state.activePresetId;
        return (
          '<button type="button" class="preset-btn' + (isAct ? ' is-active' : '') + '" data-preset-id="' + escapeHtml(pr.id) + '">' +
          escapeHtml(pr.label || pr.id) +
          '</button>'
        );
      })
      .join('');

    var btns = groupEl.querySelectorAll('[data-preset-id]');
    for (var b = 0; b < btns.length; b++) {
      btns[b].addEventListener('click', function () {
        var presetId = this.getAttribute('data-preset-id');
        state.activePresetId = presetId;
        for (var k = 0; k < btns.length; k++) {
          btns[k].classList.toggle('is-active', btns[k] === this);
        }
        lockScrollSync(1300);
        if (dayMap) {
          if (typeof dayMap.applyPreset === 'function') {
            dayMap.applyPreset(presetId);
          } else {
            dayMap.fitCurrent();
          }
        }
      });
    }
  }

  function updateDayTabUI() {
    var btns = document.querySelectorAll('#dayTabs [data-day-tab]');
    for (var i = 0; i < btns.length; i++) {
      var id = btns[i].getAttribute('data-day-tab');
      var active = id === state.activeDayId;
      btns[i].classList.toggle('is-active', active);
      btns[i].setAttribute('aria-selected', active ? 'true' : 'false');
      var dot = btns[i].querySelector('.day-tab-dot');
      if (dot) {
        var dayObj = getDayById(id);
        var dayIdx = getDayIndex(id);
        dot.style.background = active ? '#FFFFFF' : getDayColor(dayObj, dayIdx);
      }
    }

    var activeDay = getDayById(state.activeDayId);
    var mobileTitle = document.getElementById('mobileMapTitle');
    if (mobileTitle && activeDay) {
      mobileTitle.textContent =
        (activeDay.dayNum ? activeDay.dayNum + '일차 ' : '') +
        (activeDay.shortTitle || activeDay.title || '') +
        ' 동선 지도';
    }
  }

  function setupStopScrollSync() {
    if (stopScrollObserver) {
      stopScrollObserver.disconnect();
      stopScrollObserver = null;
    }

    if (typeof global.IntersectionObserver !== 'function') {
      return;
    }

    var cards = document.querySelectorAll('#dayStopsList [data-stop-card]');
    if (!cards.length) {
      return;
    }

    stopScrollObserver = new global.IntersectionObserver(
      function (entries) {
        if (!state.autoTrack || state.tourRunning || Date.now() < state.scrollSyncLockUntil) {
          return;
        }
        var bestEntry = null;
        for (var i = 0; i < entries.length; i++) {
          if (entries[i].isIntersecting) {
            if (!bestEntry || entries[i].intersectionRatio > bestEntry.intersectionRatio) {
              bestEntry = entries[i];
            }
          }
        }
        if (!bestEntry) {
          return;
        }
        var stopId = bestEntry.target.getAttribute('data-stop-card');
        if (!stopId || stopId === state.activeStopId) {
          return;
        }
        highlightStopCard(stopId, false);
        if (dayMap) {
          dayMap.focusStop(stopId, { openPopup: false });
        }
      },
      { rootMargin: '-28% 0px -54% 0px', threshold: [0.05, 0.25] }
    );

    for (var c = 0; c < cards.length; c++) {
      stopScrollObserver.observe(cards[c]);
    }
  }

  function renderDayStory(dayObj) {
    var headerSlot = document.getElementById('dayHeaderSlot');
    var alertsSlot = document.getElementById('dayAlertsSlot');
    var stopsList = document.getElementById('dayStopsList');
    if (!dayObj || !headerSlot || !alertsSlot || !stopsList) {
      return;
    }

    var dayIdx = getDayIndex(dayObj.id);
    var themeColor = getDayColor(dayObj, dayIdx);
    var badges = Array.isArray(dayObj.badges) ? dayObj.badges : [];

    headerSlot.innerHTML =
      '<div class="day-header-block">' +
      '<div class="day-header-meta">' +
      '<span class="day-header-pill"><span class="day-dot" style="background:' + escapeHtml(themeColor) + '"></span>' + escapeHtml((dayObj.dayNum ? dayObj.dayNum + '일차' : '') + (dayObj.date ? ' · ' + dayObj.date : '')) + '</span>' +
      '</div>' +
      '<h3 class="day-header-title">' + escapeHtml(dayObj.title || dayObj.shortTitle || '') + '</h3>' +
      (dayObj.summary ? '<p class="day-header-summary">' + escapeHtml(dayObj.summary) + '</p>' : '') +
      (badges.length > 0
        ? '<div class="day-badges-row">' +
          badges.map(function (b) { return '<span class="meta-tag">' + escapeHtml(b) + '</span>'; }).join('') +
          '</div>'
        : '') +
      '</div>';

    var alerts = Array.isArray(dayObj.alerts) ? dayObj.alerts.filter(Boolean) : [];
    if (alerts.length > 0) {
      alertsSlot.innerHTML =
        '<div class="day-alert-banner" role="note">' +
        '<span class="day-alert-label">현장 주의 · 공사 안내</span>' +
        '<ul class="day-alert-list">' +
        alerts.map(renderTextOrObjectListItem).join('') +
        '</ul>' +
        '</div>';
    } else {
      alertsSlot.innerHTML = '';
    }

    var stops = Array.isArray(dayObj.stops) ? dayObj.stops : [];
    var streamHtml = '';

    for (var i = 0; i < stops.length; i++) {
      var stop = stops[i];
      var numLabel = stop.num !== undefined && stop.num !== null ? String(stop.num) : String(i + 1);

      // Transit connector before stop
      if (stop.transitFromPrev) {
        var tr = stop.transitFromPrev;
        var mode = (tr.mode || 'rail').toLowerCase();
        var modeLabel = mode === 'walk' ? '도보' : mode === 'shuttle' ? '셔틀' : '전철';
        var fareParts = [];
        if (tr.fareAdult) {
          fareParts.push('성인 ' + escapeHtml(tr.fareAdult));
        }
        if (tr.fareChild) {
          fareParts.push('어린이 ' + escapeHtml(tr.fareChild));
        }
        if (tr.total6p) {
          fareParts.push('<span class="transit-total">6인 합계 ' + escapeHtml(tr.total6p) + '</span>');
        }

        streamHtml +=
          '<div class="transit-connector' + (mode === 'walk' ? ' is-walk' : '') + '">' +
          '<div class="transit-box">' +
          '<div class="transit-main">' +
          '<span class="transit-mode-pill mode-' + escapeHtml(mode) + '">' + escapeHtml(modeLabel) + '</span>' +
          (tr.line ? '<span class="transit-line">' + escapeHtml(tr.line) + '</span>' : '') +
          (tr.duration ? '<span class="transit-duration">' + escapeHtml(tr.duration) + '</span>' : '') +
          '</div>' +
          (fareParts.length > 0 ? '<div class="transit-fares">' + fareParts.join('<span>·</span>') + '</div>' : '') +
          (tr.tip ? '<p class="transit-tip">' + escapeHtml(tr.tip) + '</p>' : '') +
          '</div>' +
          '</div>';
      }

      // Stop real photos (rendered ONLY when photos exist)
      var photos = collectStopPhotos(stop);
      var galleryHtml = '';
      if (photos.length > 0) {
        var countClass = photos.length === 1 ? 'count-1' : photos.length === 2 ? 'count-2' : photos.length === 3 ? 'count-3 count-many' : 'count-many';
        galleryHtml =
          '<div class="stop-gallery ' + countClass + '">' +
          photos
            .map(function (ph, pIdx) {
              return (
                '<figure class="stop-photo-fig" data-stop-photo="' + escapeHtml(stop.id) + '" data-photo-index="' + pIdx + '">' +
                '<img src="' + escapeHtml(ph.src) + '" alt="' + escapeHtml(ph.caption) + '" loading="lazy" />' +
                (ph.caption ? '<figcaption>' + escapeHtml(ph.caption) + '</figcaption>' : '') +
                '</figure>'
              );
            })
            .join('') +
          '</div>';
      }

      // Highlights
      var highlights = Array.isArray(stop.highlights) ? stop.highlights.filter(Boolean) : [];
      var highlightsHtml =
        highlights.length > 0
          ? '<ul class="stop-highlights">' +
            highlights.map(function (h) { return '<li>' + escapeHtml(h) + '</li>'; }).join('') +
            '</ul>'
          : '';

      // 2-team split
      var splitHtml = '';
      if (stop.split && (stop.split.team4 || stop.split.team2)) {
        splitHtml =
          '<div class="stop-split-box">' +
          '<p class="stop-split-heading">현장 2팀 분담 동선</p>' +
          '<div class="stop-split-grid">' +
          (stop.split.team4
            ? '<div class="split-team-card"><span class="split-team-label">' + escapeHtml(stop.split.team4.label || '4인 팀') + '</span><p class="split-team-text">' + escapeHtml(stop.split.team4.text || '') + '</p></div>'
            : '') +
          (stop.split.team2
            ? '<div class="split-team-card team-alt"><span class="split-team-label">' + escapeHtml(stop.split.team2.label || '2인 팀') + '</span><p class="split-team-text">' + escapeHtml(stop.split.team2.text || '') + '</p></div>'
            : '') +
          '</div>' +
          '</div>';
      }

      // Payment info
      var pay = normalizePayment(stop.payment);
      var payHtml = '';
      if (pay && (pay.label || pay.detail)) {
        payHtml =
          '<div class="stop-payment pay-' + escapeHtml(pay.kind) + '">' +
          '<span class="pay-badge kind-' + escapeHtml(pay.kind) + '">' + escapeHtml(getPaymentKindTitle(pay.kind)) + '</span>' +
          (pay.label ? '<span class="pay-label">' + escapeHtml(pay.label) + '</span>' : '') +
          (pay.detail ? '<span class="pay-detail">' + escapeHtml(pay.detail) + '</span>' : '') +
          '</div>';
      }

      // Tips
      var tips = Array.isArray(stop.tips) ? stop.tips.filter(Boolean) : [];
      var tipsHtml =
        tips.length > 0
          ? '<ul class="stop-tips">' +
            tips.map(function (t) { return '<li>' + escapeHtml(t) + '</li>'; }).join('') +
            '</ul>'
          : '';

      // Nearby Foods Chips (Map Jump + Google Maps Direct Link)
      var nearbyHtml = '';
      if (Array.isArray(stop.nearbyFoodIds) && stop.nearbyFoodIds.length > 0) {
        var resolvedFoods = [];
        for (var nf = 0; nf < stop.nearbyFoodIds.length; nf++) {
          var fObj = state.foodsById.get(stop.nearbyFoodIds[nf]);
          if (fObj) {
            resolvedFoods.push(fObj);
          }
        }
        if (resolvedFoods.length > 0) {
          nearbyHtml =
            '<div class="stop-nearby">' +
            '<p class="stop-nearby-title">이 스톱 주변 추천 먹거리 · 간식</p>' +
            '<div class="nearby-food-list">' +
            resolvedFoods
              .map(function (food) {
                var isSnack = food.kind === 'snack';
                var metaStr = [food.category, food.price].filter(Boolean).join(' · ');
                var gmapUrl = getGoogleMapsUrl(food);
                return (
                  '<div class="nearby-food-chip">' +
                  '<button type="button" class="nearby-food-main" data-nearby-food="' + escapeHtml(food.id) + '" title="지도에서 위치 보기">' +
                  '<span class="nearby-food-name"><span class="nearby-kind-dot' + (isSnack ? ' snack' : '') + '"></span>' + escapeHtml(food.name) + '</span>' +
                  '<span class="nearby-food-meta">' + escapeHtml(metaStr) + '</span>' +
                  '</button>' +
                  '<a class="nearby-gmap-link" href="' + escapeHtml(gmapUrl) + '" target="_blank" rel="noopener noreferrer" data-stop-prop="true" aria-label="' + escapeHtml(food.name) + ' 구글 지도 열기">구글 지도 ↗</a>' +
                  '</div>'
                );
              })
              .join('') +
            '</div>' +
            '</div>';
        }
      }

      streamHtml +=
        '<article class="stop-card' + (state.activeStopId === stop.id ? ' is-active' : '') + '" data-stop-card="' + escapeHtml(stop.id) + '">' +
        '<div class="stop-head">' +
        '<div class="stop-head-left">' +
        '<span class="stop-num-badge" style="background:' + escapeHtml(themeColor) + '">' + escapeHtml(numLabel) + '</span>' +
        '<div>' +
        '<div class="stop-meta-line">' +
        (stop.time ? '<span class="stop-time">' + escapeHtml(stop.time) + '</span>' : '') +
        (stop.area ? '<span class="stop-area">' + escapeHtml(stop.area) + '</span>' : '') +
        '</div>' +
        '<h4 class="stop-name">' + escapeHtml(stop.name || stop.shortName || '') + '</h4>' +
        '</div>' +
        '</div>' +
        '<button type="button" class="stop-focus-btn" data-focus-stop="' + escapeHtml(stop.id) + '">지도 위치</button>' +
        '</div>' +
        galleryHtml +
        (stop.summary ? '<p class="stop-summary">' + escapeHtml(stop.summary) + '</p>' : '') +
        highlightsHtml +
        splitHtml +
        payHtml +
        tipsHtml +
        nearbyHtml +
        '</article>';
    }

    stopsList.innerHTML = streamHtml;
    bindStopStoryEvents(dayObj);
    setupStopScrollSync();
  }

  function bindStopStoryEvents(dayObj) {
    var stopsList = document.getElementById('dayStopsList');
    if (!stopsList) {
      return;
    }

    var stopById = new Map();
    if (dayObj && Array.isArray(dayObj.stops)) {
      for (var i = 0; i < dayObj.stops.length; i++) {
        stopById.set(dayObj.stops[i].id, dayObj.stops[i]);
      }
    }

    // Stop photo lightbox
    var photoFigs = stopsList.querySelectorAll('[data-stop-photo]');
    for (var p = 0; p < photoFigs.length; p++) {
      photoFigs[p].addEventListener('click', function (evt) {
        evt.stopPropagation();
        var stopId = this.getAttribute('data-stop-photo');
        var idx = parseInt(this.getAttribute('data-photo-index'), 10) || 0;
        var st = stopById.get(stopId);
        if (st) {
          openLightbox(collectStopPhotos(st), idx);
        }
      });
    }

    // Stop propagation on external Google Maps links inside stop cards
    var extLinks = stopsList.querySelectorAll('[data-stop-prop="true"]');
    for (var ex = 0; ex < extLinks.length; ex++) {
      extLinks[ex].addEventListener('click', function (evt) {
        evt.stopPropagation();
      });
    }

    // Nearby food buttons
    var nearbyBtns = stopsList.querySelectorAll('[data-nearby-food]');
    for (var nf = 0; nf < nearbyBtns.length; nf++) {
      nearbyBtns[nf].addEventListener('click', function (evt) {
        evt.stopPropagation();
        lockScrollSync(1200);
        focusFoodOnDayMap(this.getAttribute('data-nearby-food'));
      });
    }

    // Stop card click -> open popup on direct click
    var cards = stopsList.querySelectorAll('[data-stop-card]');
    for (var c = 0; c < cards.length; c++) {
      cards[c].addEventListener('click', function () {
        var stopId = this.getAttribute('data-stop-card');
        lockScrollSync(900);
        highlightStopCard(stopId, false);
        ensureMobileMapExpanded();
        if (dayMap) {
          dayMap.focusStop(stopId, { openPopup: true });
        }
      });
    }
  }

  function highlightStopCard(stopId, shouldScroll) {
    state.activeStopId = stopId;
    var cards = document.querySelectorAll('#dayStopsList [data-stop-card]');
    for (var i = 0; i < cards.length; i++) {
      var isMatch = cards[i].getAttribute('data-stop-card') === stopId;
      cards[i].classList.toggle('is-active', isMatch);
      if (isMatch && shouldScroll) {
        lockScrollSync(900);
        cards[i].scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }

  function setTourUI(running, text) {
    state.tourRunning = running;
    var btn = document.getElementById('tourToggleBtn');
    var pill = document.getElementById('tourStatusPill');
    var statusText = document.getElementById('tourStatusText');

    if (btn) {
      btn.classList.toggle('is-playing', running);
      btn.setAttribute('aria-pressed', running ? 'true' : 'false');
      btn.textContent = running ? '안내 중지 ■' : '동선 따라가기 ▶';
    }
    if (pill) {
      pill.hidden = !running;
    }
    if (statusText && text) {
      statusText.textContent = text;
    }
  }

  function syncFoodLayerButtons() {
    var mealsBtn = document.getElementById('toggleMealsBtn');
    var snacksBtn = document.getElementById('toggleSnacksBtn');
    if (mealsBtn) {
      mealsBtn.classList.toggle('is-active', state.layerState.showMeals);
      mealsBtn.setAttribute('aria-pressed', state.layerState.showMeals ? 'true' : 'false');
    }
    if (snacksBtn) {
      snacksBtn.classList.toggle('is-active-snack', state.layerState.showSnacks);
      snacksBtn.setAttribute('aria-pressed', state.layerState.showSnacks ? 'true' : 'false');
    }
  }

  function syncAutoTrackButton() {
    var btn = document.getElementById('autoTrackToggleBtn');
    if (!btn) {
      return;
    }
    btn.classList.toggle('is-track-on', state.autoTrack);
    btn.setAttribute('aria-pressed', state.autoTrack ? 'true' : 'false');
    btn.textContent = state.autoTrack ? '자동 추적 ON' : '자동 추적 OFF';
  }

  function ensureMobileMapExpanded() {
    var pane = document.getElementById('dayMapPane');
    var toggleBtn = document.getElementById('mobileMapToggle');
    if (pane && pane.classList.contains('is-collapsed')) {
      pane.classList.remove('is-collapsed');
      if (toggleBtn) {
        toggleBtn.setAttribute('aria-expanded', 'true');
        toggleBtn.textContent = '지도 접기';
      }
      if (dayMap) {
        setTimeout(function () {
          dayMap.resize();
        }, 60);
      }
    }
  }

  function selectDay(dayId, options) {
    var opts = options || {};
    var dayObj = getDayById(dayId);
    if (!dayObj) {
      return;
    }

    if (dayMap && state.tourRunning) {
      dayMap.stopTour();
    }
    setTourUI(false);
    lockScrollSync(1100);

    state.activeDayId = dayObj.id;
    state.activeStopId = null;

    updateDayTabUI();
    renderDayPresets(dayObj);
    renderDayStory(dayObj);

    if (dayMap) {
      dayMap.renderDay(dayObj, state.data ? state.data.foods : [], state.layerState);
    }

    if (opts.scrollToItinerary) {
      var section = document.getElementById('itinerary');
      if (section) {
        section.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      setActiveNavButton(dayObj.id);
    }
  }

  function focusFoodOnDayMap(foodId) {
    var food = state.foodsById.get(foodId);
    if (!food) {
      return;
    }
    lockScrollSync(2000);
    ensureMobileMapExpanded();
    if (dayMap) {
      dayMap.focusFood(foodId);
    }
  }

  function jumpToFoodOnItineraryMap(foodId) {
    var food = state.foodsById.get(foodId);
    if (!food) {
      return;
    }
    var targetDayId = resolveFoodPrimaryDay(food);
    var isSnack = food.kind === 'snack';

    if (isSnack) {
      state.layerState.showSnacks = true;
    } else {
      state.layerState.showMeals = true;
    }
    syncFoodLayerButtons();
    lockScrollSync(2400);

    if (state.activeDayId !== targetDayId) {
      selectDay(targetDayId, { scrollToItinerary: true });
    } else {
      if (dayMap) {
        dayMap.setFoodLayers(state.layerState);
      }
      var section = document.getElementById('itinerary');
      if (section) {
        section.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      setActiveNavButton(targetDayId);
    }

    ensureMobileMapExpanded();

    setTimeout(function () {
      lockScrollSync(2000);
      if (dayMap) {
        dayMap.resize();
        dayMap.focusFood(foodId);
      }
    }, 340);
  }

  function initDayMap() {
    var container = document.getElementById('dayMap');
    if (!container) {
      return;
    }

    if (typeof global.TripMapEngine !== 'function') {
      container.innerHTML =
        '<div class="tmap-fallback"><div class="tmap-fallback-title">지도 엔진 대기 중</div><p class="tmap-fallback-desc">우측 시간순 일정과 교통 요금 안내는 바로 확인하실 수 있습니다.</p></div>';
      return;
    }

    dayMap = new global.TripMapEngine(container, {
      onStopClick: function (stopId) {
        highlightStopCard(stopId, true);
      },
      onFoodClick: function (_foodId) {
        // Popup opens via map-engine
      },
      onTourStep: function (stopId, index, total) {
        var dayObj = getDayById(state.activeDayId);
        var stopName = '';
        if (dayObj && Array.isArray(dayObj.stops)) {
          for (var i = 0; i < dayObj.stops.length; i++) {
            if (dayObj.stops[i].id === stopId) {
              stopName = dayObj.stops[i].shortName || dayObj.stops[i].name || '';
              break;
            }
          }
        }
        setTourUI(true, (index + 1) + ' / ' + total + (stopName ? ' · ' + stopName : ''));
        highlightStopCard(stopId, true);
      },
      onTourEnd: function () {
        setTourUI(false);
      }
    });

    // Style toggle
    var styleBtns = document.querySelectorAll('#dayStyleGroup [data-day-style]');
    for (var s = 0; s < styleBtns.length; s++) {
      styleBtns[s].addEventListener('click', function () {
        var nextStyle = this.getAttribute('data-day-style') || 'vector';
        state.dayStyle = nextStyle;
        for (var m = 0; m < styleBtns.length; m++) {
          styleBtns[m].classList.toggle('is-active', styleBtns[m] === this);
        }
        if (dayMap) {
          dayMap.setStyleMode(nextStyle);
        }
      });
    }

    var mealsBtn = document.getElementById('toggleMealsBtn');
    if (mealsBtn) {
      mealsBtn.addEventListener('click', function () {
        state.layerState.showMeals = !state.layerState.showMeals;
        syncFoodLayerButtons();
        if (dayMap) {
          dayMap.setFoodLayers(state.layerState);
        }
      });
    }

    var snacksBtn = document.getElementById('toggleSnacksBtn');
    if (snacksBtn) {
      snacksBtn.addEventListener('click', function () {
        state.layerState.showSnacks = !state.layerState.showSnacks;
        syncFoodLayerButtons();
        if (dayMap) {
          dayMap.setFoodLayers(state.layerState);
        }
      });
    }

    var autoTrackBtn = document.getElementById('autoTrackToggleBtn');
    if (autoTrackBtn) {
      autoTrackBtn.addEventListener('click', function () {
        state.autoTrack = !state.autoTrack;
        syncAutoTrackButton();
      });
    }

    var tourBtn = document.getElementById('tourToggleBtn');
    if (tourBtn) {
      tourBtn.addEventListener('click', function () {
        if (!dayMap) {
          return;
        }
        if (state.tourRunning) {
          dayMap.stopTour();
          setTourUI(false);
        } else {
          setTourUI(true, '동선 안내 시작');
          dayMap.startTour();
        }
      });
    }

    var mobileToggle = document.getElementById('mobileMapToggle');
    var mapPane = document.getElementById('dayMapPane');
    if (mobileToggle && mapPane) {
      mobileToggle.addEventListener('click', function () {
        var willCollapse = !mapPane.classList.contains('is-collapsed');
        mapPane.classList.toggle('is-collapsed', willCollapse);
        mobileToggle.setAttribute('aria-expanded', willCollapse ? 'false' : 'true');
        mobileToggle.textContent = willCollapse ? '지도 펼치기' : '지도 접기';
        if (!willCollapse && dayMap) {
          setTimeout(function () {
            dayMap.resize();
          }, 60);
        }
      });
    }

    syncAutoTrackButton();
  }

  /* ========================================================================
   * Section 4: Unified Dining Explorer (Featured Real Photos + Fast List)
   * ======================================================================== */

  function bindDiningFilters() {
    var cityBtns = document.querySelectorAll('#cityFilterGroup [data-city]');
    for (var i = 0; i < cityBtns.length; i++) {
      cityBtns[i].addEventListener('click', function () {
        state.dining.city = this.getAttribute('data-city') || '전체';
        for (var k = 0; k < cityBtns.length; k++) {
          cityBtns[k].classList.toggle('is-active', cityBtns[k] === this);
        }
        renderDiningGrid();
      });
    }

    var catBtns = document.querySelectorAll('#categoryFilterGroup [data-category]');
    for (var c = 0; c < catBtns.length; c++) {
      catBtns[c].addEventListener('click', function () {
        state.dining.category = this.getAttribute('data-category') || '전체';
        for (var m = 0; m < catBtns.length; m++) {
          catBtns[m].classList.toggle('is-active', catBtns[m] === this);
        }
        renderDiningGrid();
      });
    }

    var cashToggle = document.getElementById('excludeCashOnly');
    if (cashToggle) {
      cashToggle.addEventListener('change', function () {
        state.dining.excludeCashOnly = Boolean(this.checked);
        renderDiningGrid();
      });
    }

    var searchInput = document.getElementById('diningSearch');
    if (searchInput) {
      searchInput.addEventListener('input', function () {
        state.dining.query = String(this.value || '').trim().toLowerCase();
        renderDiningGrid();
      });
    }

    var resetBtn = document.getElementById('resetDiningFilters');
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        state.dining = { city: '전체', category: '전체', excludeCashOnly: false, query: '' };
        for (var a = 0; a < cityBtns.length; a++) {
          cityBtns[a].classList.toggle('is-active', cityBtns[a].getAttribute('data-city') === '전체');
        }
        for (var b = 0; b < catBtns.length; b++) {
          catBtns[b].classList.toggle('is-active', catBtns[b].getAttribute('data-category') === '전체');
        }
        if (cashToggle) {
          cashToggle.checked = false;
        }
        if (searchInput) {
          searchInput.value = '';
        }
        renderDiningGrid();
      });
    }
  }

  function formatMenuStrings(menus) {
    if (!Array.isArray(menus)) {
      return [];
    }
    return menus
      .slice(0, 4)
      .map(function (m) {
        if (typeof m === 'string') {
          return m;
        }
        if (m && typeof m === 'object') {
          return [m.name || m.label, m.price].filter(Boolean).join(' — ');
        }
        return '';
      })
      .filter(Boolean);
  }

  function renderDiningGrid() {
    var featuredSec = document.getElementById('diningFeaturedSection');
    var featuredCountEl = document.getElementById('diningFeaturedCount');
    var gridEl = document.getElementById('diningGrid');
    var listSec = document.getElementById('diningListSection');
    var listCountEl = document.getElementById('diningListCount');
    var listEl = document.getElementById('diningList');
    var emptyEl = document.getElementById('diningEmptyState');
    var counterEl = document.getElementById('diningCounter');
    var resetBtn = document.getElementById('resetDiningFilters');

    if (!gridEl || !listEl) {
      return;
    }

    var allFoods = (state.data && Array.isArray(state.data.foods)) ? state.data.foods : [];
    var f = state.dining;
    var normTargetCat = normalizeCategory(f.category);

    var filtered = allFoods.filter(function (item) {
      if (!item) {
        return false;
      }
      if (f.city !== '전체' && item.city !== f.city) {
        return false;
      }
      if (f.category !== '전체' && normalizeCategory(item.category) !== normTargetCat) {
        return false;
      }
      if (f.excludeCashOnly && isCashOnlyPayment(item.payment)) {
        return false;
      }
      if (f.query) {
        var menusJoined = formatMenuStrings(item.menus).join(' ');
        var haystack = [
          item.name,
          item.nameJa,
          item.city,
          item.area,
          item.category,
          item.price,
          menusJoined,
          item.reviewTip
        ]
          .join(' ')
          .toLowerCase();
        if (haystack.indexOf(f.query) === -1) {
          return false;
        }
      }
      return true;
    });

    if (counterEl) {
      counterEl.textContent = '표시 중 ' + filtered.length + '곳 / 전체 ' + allFoods.length + '곳';
    }
    if (resetBtn) {
      var hasActiveFilter =
        f.city !== '전체' || f.category !== '전체' || f.excludeCashOnly || Boolean(f.query);
      resetBtn.hidden = !hasActiveFilter;
    }

    if (filtered.length === 0) {
      if (featuredSec) featuredSec.hidden = true;
      if (listSec) listSec.hidden = true;
      if (emptyEl) emptyEl.hidden = false;
      return;
    }

    if (emptyEl) emptyEl.hidden = true;

    var withPhoto = [];
    var withoutPhoto = [];
    for (var i = 0; i < filtered.length; i++) {
      if (filtered[i].img) {
        withPhoto.push(filtered[i]);
      } else {
        withoutPhoto.push(filtered[i]);
      }
    }

    // 1. Featured Real-Photo Cards
    if (featuredSec) {
      featuredSec.hidden = withPhoto.length === 0;
    }
    if (featuredCountEl) {
      featuredCountEl.textContent = withPhoto.length + '곳 · 고유 매장 실사';
    }

    gridEl.innerHTML = withPhoto
      .map(function (food) {
        var cashOnly = isCashOnlyPayment(food.payment);
        var isSnack = food.kind === 'snack';
        var dayLabels = Array.isArray(food.dayIds)
          ? food.dayIds.map(formatDayShortLabel).join(' · ')
          : '';
        var menuList = formatMenuStrings(food.menus);
        var menusHtml =
          menuList.length > 0
            ? '<ul class="food-menus">' +
              menuList.map(function (line) { return '<li>' + escapeHtml(line) + '</li>'; }).join('') +
              '</ul>'
            : '';
        var gmapUrl = getGoogleMapsUrl(food);

        return (
          '<article class="food-card">' +
          '<div class="food-media" data-food-photo="' + escapeHtml(food.id) + '" role="button" tabindex="0" aria-label="' + escapeHtml(food.name) + ' 사진 확대">' +
          '<img src="' + escapeHtml(food.img) + '" alt="' + escapeHtml(food.name) + '" loading="lazy" />' +
          '<div class="food-media-badges">' +
          '<span class="food-city-pill">' + escapeHtml([food.city, food.area].filter(Boolean).join(' · ')) + '</span>' +
          (cashOnly ? '<span class="food-cash-pill">현금전용</span>' : '') +
          '</div>' +
          '</div>' +
          '<div class="food-body">' +
          '<div class="food-top-tags">' +
          '<span class="food-cat-pill' + (isSnack ? ' is-snack' : '') + '">' + escapeHtml(food.category || (isSnack ? '간식·디저트' : '식당')) + '</span>' +
          (dayLabels ? '<span class="food-days-text">' + escapeHtml(dayLabels) + '</span>' : '') +
          '</div>' +
          '<div class="food-title-group">' +
          '<h4 class="food-name">' + escapeHtml(food.name || '') + '</h4>' +
          (food.nameJa ? '<span class="food-name-ja">' + escapeHtml(food.nameJa) + '</span>' : '') +
          '</div>' +
          (food.price ? '<div class="food-price">' + escapeHtml(food.price) + '</div>' : '') +
          menusHtml +
          '<div class="food-meta-list">' +
          (food.hours || food.closedDays
            ? '<div class="food-meta-row"><span class="food-meta-key">영업·휴무</span><span>' + escapeHtml([food.hours, food.closedDays ? '휴무: ' + food.closedDays : ''].filter(Boolean).join(' / ')) + '</span></div>'
            : '') +
          (food.payment
            ? '<div class="food-meta-row"><span class="food-meta-key">결제</span><span>' + escapeHtml(food.payment) + '</span></div>'
            : '') +
          (food.seating6p
            ? '<div class="food-meta-row"><span class="food-meta-key">6인 좌석</span><span>' + escapeHtml(food.seating6p) + '</span></div>'
            : '') +
          '</div>' +
          (food.reviewTip
            ? '<div class="food-review-box"><strong>솔직 리뷰 · 웨이팅 팁</strong>' + escapeHtml(food.reviewTip) + '</div>'
            : '') +
          '<div class="food-actions-row">' +
          '<button type="button" class="food-map-btn" data-food-locate="' + escapeHtml(food.id) + '">지도 위치 보기</button>' +
          '<a class="food-gmap-btn" href="' + escapeHtml(gmapUrl) + '" target="_blank" rel="noopener noreferrer">구글 지도 ↗</a>' +
          '</div>' +
          '</div>' +
          '</article>'
        );
      })
      .join('');

    // 2. Additional Verified Fast-Scan List (No Duplicate/Fake Images)
    if (listSec) {
      listSec.hidden = withoutPhoto.length === 0;
    }
    if (listCountEl) {
      listCountEl.textContent = withoutPhoto.length + '곳 · 빠른 리스트 & 구글 지도 실사 링크';
    }

    listEl.innerHTML = withoutPhoto
      .map(function (food) {
        var cashOnly = isCashOnlyPayment(food.payment);
        var isSnack = food.kind === 'snack';
        var dayLabels = Array.isArray(food.dayIds)
          ? food.dayIds.map(formatDayShortLabel).join(' · ')
          : '';
        var menuList = formatMenuStrings(food.menus);
        var metaParts = [];
        if (food.hours) metaParts.push('영업 ' + food.hours);
        if (food.closedDays) metaParts.push('휴무 ' + food.closedDays);
        if (food.payment) metaParts.push(food.payment);
        if (food.seating6p) metaParts.push('6인: ' + food.seating6p);
        var gmapUrl = getGoogleMapsUrl(food);

        return (
          '<article class="dining-list-row">' +
          '<div class="dlist-identity">' +
          '<div class="dlist-tags">' +
          '<span class="food-cat-pill' + (isSnack ? ' is-snack' : '') + '">' + escapeHtml(food.category || (isSnack ? '간식·디저트' : '식당')) + '</span>' +
          (cashOnly ? '<span class="food-cash-pill">현금전용</span>' : '') +
          '</div>' +
          '<span class="dlist-area">' + escapeHtml([food.city, food.area, dayLabels].filter(Boolean).join(' · ')) + '</span>' +
          '<h4 class="dlist-name">' + escapeHtml(food.name || '') + '</h4>' +
          (food.nameJa ? '<span class="dlist-ja">' + escapeHtml(food.nameJa) + '</span>' : '') +
          (food.price ? '<span class="dlist-price">' + escapeHtml(food.price) + '</span>' : '') +
          '</div>' +
          '<div class="dlist-details">' +
          (menuList.length > 0 ? '<p class="dlist-menus">' + escapeHtml(menuList.join(' · ')) + '</p>' : '') +
          (metaParts.length > 0 ? '<div class="dlist-meta">' + escapeHtml(metaParts.join(' / ')) + '</div>' : '') +
          (food.reviewTip ? '<p class="dlist-tip">' + escapeHtml(food.reviewTip) + '</p>' : '') +
          '</div>' +
          '<div class="dlist-actions">' +
          '<button type="button" class="food-map-btn" data-food-locate="' + escapeHtml(food.id) + '">지도 보기</button>' +
          '<a class="food-gmap-btn" href="' + escapeHtml(gmapUrl) + '" target="_blank" rel="noopener noreferrer">구글 지도 사진·리뷰 ↗</a>' +
          '</div>' +
          '</article>'
        );
      })
      .join('');

    // Wire photo lightbox (only for real-photo cards)
    var mediaEls = gridEl.querySelectorAll('[data-food-photo]');
    for (var mi = 0; mi < mediaEls.length; mi++) {
      (function (el) {
        var openFn = function () {
          var food = state.foodsById.get(el.getAttribute('data-food-photo'));
          if (food && food.img) {
            openLightbox(
              [{ src: food.img, caption: [food.name, food.area, food.price].filter(Boolean).join(' · ') }],
              0
            );
          }
        };
        el.addEventListener('click', openFn);
        el.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openFn();
          }
        });
      })(mediaEls[mi]);
    }

    // Wire all locate buttons across both featured grid and fast-scan list
    var diningSection = document.getElementById('dining');
    if (diningSection) {
      var locateBtns = diningSection.querySelectorAll('[data-food-locate]');
      for (var li = 0; li < locateBtns.length; li++) {
        locateBtns[li].addEventListener('click', function () {
          jumpToFoodOnItineraryMap(this.getAttribute('data-food-locate'));
        });
      }
    }
  }

  /* ========================================================================
   * Section 5: Practical Guides Hub (#guides)
   * ======================================================================== */

  function bindGuideTabs() {
    var tabs = document.querySelectorAll('#guideTabs [data-guide-tab]');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].addEventListener('click', function () {
        var nextTab = this.getAttribute('data-guide-tab') || 'icoca';
        state.activeGuideTab = nextTab;
        for (var k = 0; k < tabs.length; k++) {
          var isAct = tabs[k] === this;
          tabs[k].classList.toggle('is-active', isAct);
          tabs[k].setAttribute('aria-selected', isAct ? 'true' : 'false');
        }
        renderGuidePanel();
      });
    }
  }

  function renderStepListHtml(steps) {
    if (!Array.isArray(steps) || steps.length === 0) {
      return '';
    }
    return (
      '<ol class="step-list">' +
      steps
        .map(function (st, idx) {
          var num = (st && st.step) ? String(st.step) : String(idx + 1);
          if (typeof st === 'string') {
            return (
              '<li class="step-item">' +
              '<span class="step-index">' + escapeHtml(num) + '</span>' +
              '<div class="step-content"><p>' + escapeHtml(st) + '</p></div>' +
              '</li>'
            );
          }
          var title = st.title || st.label || '';
          var detail = st.detail || st.text || st.desc || '';
          return (
            '<li class="step-item">' +
            '<span class="step-index">' + escapeHtml(num) + '</span>' +
            '<div class="step-content">' +
            (title ? '<strong>' + escapeHtml(title) + '</strong>' : '') +
            (detail ? '<p>' + escapeHtml(detail) + '</p>' : '') +
            '</div>' +
            '</li>'
          );
        })
        .join('') +
      '</ol>'
    );
  }

  function renderGuidePanel() {
    var container = document.getElementById('guidePanelContainer');
    if (!container) {
      return;
    }

    var data = state.data || {};
    var guides = data.guides || {};
    var meta = data.meta || {};
    var tab = state.activeGuideTab;

    if (tab === 'icoca') {
      var icocaSteps = Array.isArray(guides.icocaSteps) ? guides.icocaSteps : [];
      var icocaTips = Array.isArray(guides.icocaTips) ? guides.icocaTips : [];
      var childSavings = Array.isArray(guides.childSavings) ? guides.childSavings : [];

      container.innerHTML =
        '<div class="guide-grid">' +
        '<article class="guide-card">' +
        '<span class="guide-card-kicker">KIX AIRPORT · 4 STEPS</span>' +
        '<h3 class="guide-card-title">공항 ICOCA 및 만 9 · 11세 어린이 2장 발급 절차</h3>' +
        renderStepListHtml(icocaSteps) +
        '</article>' +
        '<article class="guide-card">' +
        '<span class="guide-card-kicker pine">PRACTICAL TIPS</span>' +
        '<h3 class="guide-card-title">대리발급 · 창구 대기 우회 실전 팁</h3>' +
        '<ul class="guide-bullet-list">' +
        icocaTips.map(renderTextOrObjectListItem).join('') +
        '</ul>' +
        '</article>' +
        '<article class="guide-card span-2">' +
        '<span class="guide-card-kicker">CHILD FARE SAVINGS</span>' +
        '<h3 class="guide-card-title">만 11세 · 만 9세 어린이 반값 절감 내역</h3>' +
        '<div class="data-table-wrap"><table class="data-table">' +
        '<thead><tr><th>항목</th><th>적용 기준 및 절감 상세</th></tr></thead>' +
        '<tbody>' +
        childSavings
          .map(function (row) {
            if (typeof row === 'string') {
              return '<tr><td colspan="2">' + escapeHtml(row) + '</td></tr>';
            }
            var detail = row.detail || [row.adult, row.child, row.saving].filter(Boolean).join(' · ');
            return '<tr><td><strong>' + escapeHtml(row.item || '') + '</strong></td><td>' + escapeHtml(detail) + '</td></tr>';
          })
          .join('') +
        '</tbody></table></div>' +
        '</article>' +
        '</div>';
      return;
    }

    if (tab === 'hotel') {
      var hotel = meta.hotel || {};
      var taxRows = Array.isArray(guides.accommodationTax) ? guides.accommodationTax : [];
      var pros = toStringArray(hotel.pros);
      var cons = toStringArray(hotel.cons);
      var facilities = toStringArray(hotel.facilities);
      var phoneHref = formatTelHref(hotel.phone);

      container.innerHTML =
        '<div class="guide-grid">' +
        '<article class="guide-card span-2">' +
        '<span class="guide-card-kicker">3-NIGHT BASECAMP</span>' +
        '<h3 class="guide-card-title">' + escapeHtml(hotel.name || '오사카 뷰 호텔 혼마치') + '</h3>' +
        '<p class="section-lead">' +
        escapeHtml(hotel.address || '') +
        (hotel.phone ? ' · <a href="' + escapeHtml(phoneHref) + '">' + escapeHtml(hotel.phone) + '</a>' : '') +
        (hotel.checkin || hotel.checkout
          ? ' · 체크인 ' + escapeHtml(hotel.checkin || '') + ' / 체크아웃 ' + escapeHtml(hotel.checkout || '')
          : '') +
        '</p>' +
        '<div class="hotel-specs-grid">' +
        (hotel.elvTip ? '<div class="spec-tile"><strong>혼마치역 7번 · 2번 출구 엘리베이터</strong><p>' + escapeHtml(hotel.elvTip) + '</p></div>' : '') +
        (hotel.nightwear ? '<div class="spec-tile"><strong>와플 잠옷 · 어메니티</strong><p>' + escapeHtml(hotel.nightwear) + '</p></div>' : '') +
        (hotel.laundry ? '<div class="spec-tile"><strong>6F · 17F 코인세탁실</strong><p>' + escapeHtml(hotel.laundry) + '</p></div>' : '') +
        (facilities.length > 0 ? '<div class="spec-tile"><strong>5F 전자레인지 · 층별 편의시설</strong><p>' + escapeHtml(facilities.join(' · ')) + '</p></div>' : '') +
        '</div>' +
        '</article>' +
        '<article class="guide-card">' +
        '<span class="guide-card-kicker pine">HONEST GUEST REVIEW</span>' +
        '<h3 class="guide-card-title">투숙 후기 장단점 요약</h3>' +
        '<div class="pros-cons-grid">' +
        '<div class="pros-box"><h4>장점</h4><ul class="guide-bullet-list">' +
        pros.map(renderTextOrObjectListItem).join('') +
        '</ul></div>' +
        '<div class="cons-box"><h4>참고 · 아쉬운 점</h4><ul class="guide-bullet-list">' +
        cons.map(renderTextOrObjectListItem).join('') +
        '</ul></div>' +
        '</div>' +
        '</article>' +
        '<article class="guide-card">' +
        '<span class="guide-card-kicker burgundy">OSAKA TAX · 2025.09 REVISED</span>' +
        '<h3 class="guide-card-title">2025.09 개정 오사카부 숙박세 구간표</h3>' +
        '<div class="data-table-wrap"><table class="data-table">' +
        '<thead><tr><th>1인 1박 숙박 요금 구간 (세전)</th><th>숙박세</th></tr></thead>' +
        '<tbody>' +
        taxRows
          .map(function (r) {
            return '<tr><td>' + escapeHtml(r.bracket || r.range || '') + '</td><td><strong>' + escapeHtml(r.tax || r.rate || '') + '</strong></td></tr>';
          })
          .join('') +
        '</tbody></table></div>' +
        '</article>' +
        '</div>';
      return;
    }

    if (tab === 'payment') {
      var matrix = Array.isArray(guides.paymentMatrix) ? guides.paymentMatrix : [];
      var pass = guides.amazingPass || null;
      var budget = meta.budget || null;
      var alerts = Array.isArray(guides.constructionAlerts) ? guides.constructionAlerts : [];

      container.innerHTML =
        '<div class="guide-grid">' +
        '<article class="guide-card span-2">' +
        '<span class="guide-card-kicker">PAYMENT &amp; QR MATRIX</span>' +
        '<h3 class="guide-card-title">관광지 · 교통 결제 · QR · 현금전용 매트릭스</h3>' +
        '<div class="data-table-wrap"><table class="data-table">' +
        '<thead><tr><th>장소 · 항목</th><th>구분</th><th>결제 수단</th><th>실전 주의사항</th></tr></thead>' +
        '<tbody>' +
        matrix
          .map(function (row) {
            var kind = (row.kind || (isCashOnlyPayment(row.method) ? 'cash' : 'card')).toLowerCase();
            return (
              '<tr>' +
              '<td><strong>' + escapeHtml(row.place || '') + '</strong></td>' +
              '<td><span class="pay-badge kind-' + escapeHtml(kind) + '">' + escapeHtml(getPaymentKindTitle(kind)) + '</span></td>' +
              '<td>' + escapeHtml(row.method || '') + '</td>' +
              '<td>' + escapeHtml(row.note || '') + '</td>' +
              '</tr>'
            );
          })
          .join('') +
        '</tbody></table></div>' +
        '</article>' +
        (pass
          ? '<article class="guide-card">' +
            '<span class="guide-card-kicker">OSAKA AMAZING PASS &amp; QRTTO</span>' +
            '<h3 class="guide-card-title">오사카 주유패스 · 스룻토 QRtto 운용</h3>' +
            '<p class="stop-summary"><strong>패스 비용:</strong> ' + escapeHtml(pass.cost || '') +
            (pass.regular ? ' · <strong>개별 합산:</strong> ' + escapeHtml(pass.regular) : '') +
            (pass.savings ? ' · <strong>절감:</strong> ' + escapeHtml(pass.savings) : '') + '</p>' +
            (Array.isArray(pass.items) && pass.items.length > 0
              ? '<ul class="guide-bullet-list">' + pass.items.map(renderTextOrObjectListItem).join('') + '</ul>'
              : '') +
            (pass.qrRule
              ? '<div class="day-alert-banner" style="margin-top:14px"><span class="day-alert-label">QRtto 1분 갱신 · 스크린샷 불가</span><p style="margin:0;font-size:14.5px;color:#4C1022">' + escapeHtml(pass.qrRule) + '</p></div>'
              : '') +
            '</article>'
          : '') +
        '<article class="guide-card">' +
        '<span class="guide-card-kicker pine">CASH BUDGET &amp; SITE ALERTS</span>' +
        '<h3 class="guide-card-title">현금 준비 기준 및 공사 · 휴무 알림</h3>' +
        (budget
          ? '<ul class="guide-bullet-list" style="margin-bottom:14px">' +
            (budget.cashTotal ? '<li><strong>권장 현금 총액:</strong> ' + escapeHtml(budget.cashTotal) + '</li>' : '') +
            (budget.split ? '<li><strong>지출 내역:</strong> ' + escapeHtml(Array.isArray(budget.split) ? budget.split.join(' · ') : budget.split) + '</li>' : '') +
            (budget.estFood ? '<li><strong>식비 예상:</strong> ' + escapeHtml(budget.estFood) + '</li>' : '') +
            (budget.cardNote ? '<li><strong>카드 결제 팁:</strong> ' + escapeHtml(budget.cardNote) + '</li>' : '') +
            '</ul>'
          : '') +
        (alerts.length > 0
          ? '<div class="day-alert-banner"><span class="day-alert-label">2027.01 현장 공사 · 운영 확인</span><ul class="day-alert-list">' +
            alerts.map(renderTextOrObjectListItem).join('') +
            '</ul></div>'
          : '') +
        '</article>' +
        '</div>';
      return;
    }

    if (tab === 'tax') {
      var taxSteps = Array.isArray(guides.taxFreeSteps) ? guides.taxFreeSteps : [];
      var quarantine = Array.isArray(guides.quarantine) ? guides.quarantine : [];

      container.innerHTML =
        '<div class="guide-grid">' +
        '<article class="guide-card">' +
        '<span class="guide-card-kicker">2026.11 POST-PURCHASE TAX-FREE</span>' +
        '<h3 class="guide-card-title">2026.11 사후면세 환급 절차 (위탁 전 스캔 필수)</h3>' +
        renderStepListHtml(taxSteps) +
        '</article>' +
        '<article class="guide-card">' +
        '<span class="guide-card-kicker burgundy">KOREA CUSTOMS QUARANTINE</span>' +
        '<h3 class="guide-card-title">한국 입국 검역 금지 4대 품목</h3>' +
        '<div class="quarantine-grid">' +
        quarantine
          .map(function (q) {
            if (typeof q === 'string') {
              return '<div class="quarantine-card"><p>' + escapeHtml(q) + '</p></div>';
            }
            return (
              '<div class="quarantine-card">' +
              '<strong>' + escapeHtml(q.item || q.title || '') + '</strong>' +
              '<p>' + escapeHtml(q.detail || q.rule || q.note || '') + '</p>' +
              '</div>'
            );
          })
          .join('') +
        '</div>' +
        '</article>' +
        '</div>';
      return;
    }

    // Emergency tab
    var em = guides.emergency || {};
    var consulatePhone = em.phone || '+81-6-4256-2345';
    var emergency24 = em.emergency24 || '+81-90-3050-0746';
    var callCenter = em.callCenter || '+82-2-3210-0404';
    var police = em.police || '110';
    var fire = em.fire || '119';

    container.innerHTML =
      '<div class="guide-grid">' +
      '<article class="guide-card span-2">' +
      '<span class="guide-card-kicker burgundy">EMERGENCY CONTACTS · ONE-TAP CALL</span>' +
      '<h3 class="guide-card-title">' + escapeHtml(em.consulate || '주오사카 대한민국 총영사관') + '</h3>' +
      (em.address ? '<p class="section-lead">' + escapeHtml(em.address) + (em.hours ? ' · ' + escapeHtml(em.hours) : '') + '</p>' : '') +
      '<div class="emergency-grid" style="margin-top:18px">' +
      '<div class="emergency-call-card">' +
      '<span class="emergency-label">주오사카 총영사관 대표전화 (평일 주간)</span>' +
      '<a class="emergency-tel-link" href="' + escapeHtml(formatTelHref(consulatePhone) || 'tel:+81642562345') + '">' +
      '<span>' + escapeHtml(consulatePhone) + '</span><span>전화 걸기 →</span>' +
      '</a>' +
      '<p class="emergency-sub">여권 분실, 민원 상담, 영사 업무 안내</p>' +
      '</div>' +
      '<div class="emergency-call-card urgent">' +
      '<span class="emergency-label">주오사카 총영사관 24시간 긴급전화</span>' +
      '<a class="emergency-tel-link" href="' + escapeHtml(formatTelHref(emergency24) || 'tel:+819030500746') + '">' +
      '<span>' + escapeHtml(emergency24) + '</span><span>긴급 발신 →</span>' +
      '</a>' +
      '<p class="emergency-sub">야간 · 주말 사건사고, 의료·안전 위급 상황</p>' +
      '</div>' +
      '<div class="emergency-call-card">' +
      '<span class="emergency-label">외교부 영사콜센터 (24시간 한국어)</span>' +
      '<a class="emergency-tel-link" href="' + escapeHtml(formatTelHref(callCenter) || 'tel:+82232100404') + '">' +
      '<span>' + escapeHtml(callCenter) + '</span><span>전화 걸기 →</span>' +
      '</a>' +
      '<p class="emergency-sub">해외 체류 중 24시간 통역 및 긴급 영사 지원</p>' +
      '</div>' +
      '<div class="emergency-call-card urgent">' +
      '<span class="emergency-label">일본 현지 긴급 신고 (경찰 · 구급·화재)</span>' +
      '<div style="display:flex;gap:10px;margin-top:4px">' +
      '<a class="emergency-tel-link" style="flex:1" href="' + escapeHtml(formatTelHref(police) || 'tel:110') + '"><span>경찰 ' + escapeHtml(police) + '</span><span>발신</span></a>' +
      '<a class="emergency-tel-link" style="flex:1" href="' + escapeHtml(formatTelHref(fire) || 'tel:119') + '"><span>구급·화재 ' + escapeHtml(fire) + '</span><span>발신</span></a>' +
      '</div>' +
      '<p class="emergency-sub">공중전화·휴대폰 무료 발신, 호텔 프런트 동시 요청 권장</p>' +
      '</div>' +
      '</div>' +
      '</article>' +
      '</div>';
  }

  /* ========================================================================
   * Section 6: Fullscreen Image Lightbox Modal
   * ======================================================================== */

  function openLightbox(items, startIndex) {
    if (!Array.isArray(items) || items.length === 0) {
      return;
    }
    var modal = document.getElementById('lightbox');
    if (!modal) {
      return;
    }

    state.lightbox.items = items;
    state.lightbox.index = Math.max(0, Math.min(startIndex || 0, items.length - 1));
    state.lightbox.lastFocus = document.activeElement;

    updateLightboxView();
    modal.hidden = false;
    document.body.style.overflow = 'hidden';

    var closeBtn = document.getElementById('lightboxClose');
    if (closeBtn) {
      closeBtn.focus();
    }
  }

  function updateLightboxView() {
    var items = state.lightbox.items;
    var idx = state.lightbox.index;
    var current = items[idx];
    if (!current) {
      return;
    }

    var imgEl = document.getElementById('lightboxImg');
    var capEl = document.getElementById('lightboxCaption');
    var prevBtn = document.getElementById('lightboxPrev');
    var nextBtn = document.getElementById('lightboxNext');

    if (imgEl) {
      imgEl.src = current.src;
      imgEl.alt = current.caption || '';
    }
    if (capEl) {
      var counterPrefix = items.length > 1 ? '(' + (idx + 1) + ' / ' + items.length + ') ' : '';
      capEl.textContent = counterPrefix + (current.caption || '');
    }
    if (prevBtn) {
      prevBtn.hidden = items.length <= 1;
    }
    if (nextBtn) {
      nextBtn.hidden = items.length <= 1;
    }
  }

  function closeLightbox() {
    var modal = document.getElementById('lightbox');
    if (!modal || modal.hidden) {
      return;
    }
    modal.hidden = true;
    document.body.style.overflow = '';
    if (state.lightbox.lastFocus && typeof state.lightbox.lastFocus.focus === 'function') {
      state.lightbox.lastFocus.focus();
    }
    state.lightbox.lastFocus = null;
  }

  function stepLightbox(delta) {
    var len = state.lightbox.items.length;
    if (len <= 1) {
      return;
    }
    state.lightbox.index = (state.lightbox.index + delta + len) % len;
    updateLightboxView();
  }

  function bindLightbox() {
    var modal = document.getElementById('lightbox');
    if (!modal) {
      return;
    }

    var closeBtn = document.getElementById('lightboxClose');
    var prevBtn = document.getElementById('lightboxPrev');
    var nextBtn = document.getElementById('lightboxNext');

    if (closeBtn) {
      closeBtn.addEventListener('click', closeLightbox);
    }
    if (prevBtn) {
      prevBtn.addEventListener('click', function () {
        stepLightbox(-1);
      });
    }
    if (nextBtn) {
      nextBtn.addEventListener('click', function () {
        stepLightbox(1);
      });
    }

    modal.addEventListener('click', function (evt) {
      if (evt.target && evt.target.getAttribute('data-lightbox-close') === 'true') {
        closeLightbox();
      }
    });

    document.addEventListener('keydown', function (evt) {
      if (modal.hidden) {
        return;
      }
      if (evt.key === 'Escape') {
        closeLightbox();
      } else if (evt.key === 'ArrowLeft') {
        stepLightbox(-1);
      } else if (evt.key === 'ArrowRight') {
        stepLightbox(1);
      }
    });
  }

  /* ========================================================================
   * Bootstrap
   * ======================================================================== */

  function indexFoods(foods) {
    state.foodsById.clear();
    if (!Array.isArray(foods)) {
      return;
    }
    for (var i = 0; i < foods.length; i++) {
      if (foods[i] && foods[i].id) {
        state.foodsById.set(foods[i].id, foods[i]);
      }
    }
  }

  function init() {
    state.data = global.TRIP_DATA || null;

    if (!state.data) {
      var heroSub = document.getElementById('heroSubtitle');
      if (heroSub) {
        heroSub.textContent = '여행 데이터를 불러오는 중 문제가 발생했습니다. 잠시 후 새로고침해 주세요.';
      }
      return;
    }

    indexFoods(state.data.foods);

    if (Array.isArray(state.data.days) && state.data.days.length > 0) {
      state.activeDayId = state.data.days[0].id || 'day1';
    }

    bindNavigation();
    bindLightbox();
    bindDiningFilters();
    bindGuideTabs();

    renderHeroAndOverview();
    initOverviewMap();

    renderDayTabs();
    initDayMap();
    selectDay(state.activeDayId, { scrollToItinerary: false });

    renderDiningGrid();
    renderGuidePanel();

    global.addEventListener('resize', function () {
      if (overviewMap) {
        overviewMap.resize();
      }
      if (dayMap) {
        dayMap.resize();
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(typeof window !== 'undefined' ? window : globalThis);
