(function () {
  'use strict';

  var DATA = window.TRIP_DATA;
  if (!DATA) return;

  var state = {
    tab: 'schedule',       // 'schedule' | 'dining' | 'map' | 'info'
    day: 'overview',       // 'overview' | 'day1' | 'day2' | 'day3' | 'day4'
    diningKind: 'meal',    // 'meal' | 'snack' | 'all'  (Meals First!)
    diningCity: '전체',
    diningCat: '전체',
    diningSearch: '',
    cardOnly: false,
    mapMode: 'overview',   // 'overview' | 'day1'..'day4' | 'dining'
    mapMealsOn: false,
    mapSatellite: false,
    highlightFoodId: null
  };

  var mapEngine = null;
  var pendingMapAction = null;

  var foodById = {};
  (DATA.foods || []).forEach(function (f) {
    foodById[f.id] = f;
  });

  var dayById = {};
  (DATA.days || []).forEach(function (d) {
    dayById[d.id] = d;
  });

  function esc(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function gmapsUrl(query, lat, lng) {
    if (query) {
      return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(query);
    }
    return 'https://www.google.com/maps/search/?api=1&query=' + lat + ',' + lng;
  }

  function isCashOnly(paymentText) {
    var s = String(paymentText || '');
    return s.indexOf('현금전용') !== -1 || s.indexOf('현금 전용') !== -1;
  }

  // =========================================================================
  // Tab Switching
  // =========================================================================
  function switchTab(nextTab, opts) {
    opts = opts || {};
    state.tab = nextTab;
    var root = document.getElementById('appRoot');
    root.setAttribute('data-tab', nextTab);

    document.querySelectorAll('.tab-view').forEach(function (sec) {
      var active = sec.getAttribute('data-view') === nextTab;
      sec.hidden = !active;
      sec.classList.toggle('is-active', active);
    });

    document.querySelectorAll('[data-tab]').forEach(function (btn) {
      if (btn.id === 'appRoot') return;
      var active = btn.getAttribute('data-tab') === nextTab;
      btn.classList.toggle('is-active', active);
      if (btn.getAttribute('role') === 'tab') {
        btn.setAttribute('aria-selected', String(active));
      }
    });

    if (nextTab === 'map') {
      ensureMapReady();
      window.requestAnimationFrame(function () {
        if (mapEngine) {
          mapEngine.resize();
          if (pendingMapAction) {
            var act = pendingMapAction;
            pendingMapAction = null;
            act();
          } else {
            renderMapMode(state.mapMode);
          }
        }
      });
    } else if (!opts.preserveScroll) {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }

  // =========================================================================
  // Schedule Tab
  // =========================================================================
  function setScheduleDay(dayId) {
    state.day = dayId;
    document.querySelectorAll('#scheduleDayBar .day-pill').forEach(function (btn) {
      var active = btn.getAttribute('data-day') === dayId;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    renderSchedule();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function renderSchedule() {
    var box = document.getElementById('scheduleBody');
    if (state.day === 'overview') {
      renderOverviewHtml(box);
      return;
    }
    var day = dayById[state.day];
    if (!day) return;
    renderDayTimelineHtml(box, day);
  }

  function renderOverviewHtml(box) {
    var meta = DATA.meta;
    var qs = meta.quickSummary;
    var mealCount = DATA.foods.filter(function (f) { return f.kind === 'meal'; }).length;

    var checksHtml = qs.mustChecks.map(function (c) {
      return (
        '<div class="check-card tone-' + esc(c.tone) + '">' +
          '<strong>' + esc(c.title) + '</strong>' +
          '<p>' + esc(c.detail) + '</p>' +
        '</div>'
      );
    }).join('');

    var daysHtml = qs.days.map(function (d) {
      return (
        '<button type="button" class="day-sum-card" data-jump-day="' + esc(d.dayId) + '">' +
          '<div class="day-sum-top">' +
            '<span class="day-badge ' + esc(d.dayId) + '">' + esc(d.badge) + '</span>' +
            '<span class="day-sum-go">상세 일정 보기 →</span>' +
          '</div>' +
          '<h3>' + esc(d.title) + '</h3>' +
          '<p>' + esc(d.route) + '</p>' +
        '</button>'
      );
    }).join('');

    var flightsHtml = meta.flights.map(function (fl) {
      return (
        '<div class="step-row">' +
          '<span class="step-badge">' + esc(fl.team.slice(0, 2)) + '</span>' +
          '<div>' +
            '<strong>' + esc(fl.team) + '</strong>' +
            '<p>입국: ' + esc(fl.outbound) + '<br/>귀국: ' + esc(fl.inbound) + '<br/>' + esc(fl.note) + '</p>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    box.innerHTML =
      '<div class="hero-banner">' +
        '<img src="./assets/img/osaka_castle.jpg" alt="오사카성 전경" />' +
        '<div class="hero-content">' +
          '<span class="hero-kicker">' + esc(meta.dates) + '</span>' +
          '<h1>' + esc(meta.title) + '</h1>' +
          '<p>' + esc(meta.party) + '</p>' +
          '<div class="hero-actions">' +
            '<button type="button" class="btn-primary" id="heroOpenMapBtn">4일 동선 지도 보기</button>' +
            '<button type="button" class="btn-ghost-dark" id="heroOpenMealsBtn">든든한 밥집 ' + mealCount + '곳</button>' +
          '</div>' +
        '</div>' +
      '</div>' +

      '<h2 class="section-heading">출발 전 꼭 확인할 3가지</h2>' +
      '<div class="checks-grid">' + checksHtml + '</div>' +

      '<h2 class="section-heading">일자별 일정 <small>누르면 상세 이동표로 이동</small></h2>' +
      '<div class="day-summary-grid">' + daysHtml + '</div>' +

      '<h2 class="section-heading">항공편 · 공항 합류</h2>' +
      '<div class="info-card"><div class="step-list">' + flightsHtml + '</div></div>';

    document.getElementById('heroOpenMapBtn').addEventListener('click', function () {
      openMapWith('overview');
    });
    document.getElementById('heroOpenMealsBtn').addEventListener('click', function () {
      switchTab('dining');
    });
    box.querySelectorAll('[data-jump-day]').forEach(function (el) {
      el.addEventListener('click', function () {
        setScheduleDay(el.getAttribute('data-jump-day'));
      });
    });
  }

  function renderDayTimelineHtml(box, day) {
    var dayNum = day.id.replace('day', '');
    var badgesHtml = (day.badges || []).map(function (b) {
      return '<span class="soft-tag">' + esc(b) + '</span>';
    }).join('');

    var itemsHtml = (day.stops || []).map(function (st, idx) {
      var connector = '';
      if (st.transitFromPrev) {
        var tr = st.transitFromPrev;
        var tTxt = [tr.mode, tr.duration, tr.cost6p || tr.cost].filter(Boolean).join(' · ');
        connector = '<div class="transit-connector">↓ ' + esc(tTxt) + '</div>';
      }

      var payHtml = '';
      if (st.payment && st.payment.label) {
        var cashCls = st.payment.kind === 'cash' ? ' is-cash' : '';
        payHtml = '<span class="pay-pill' + cashCls + '">' + esc(st.payment.label) + '</span>';
      }

      var hiHtml = (st.highlights && st.highlights.length)
        ? '<ul class="stop-bullets">' + st.highlights.map(function (h) { return '<li>' + esc(h) + '</li>'; }).join('') + '</ul>'
        : '';

      var splitHtml = '';
      if (st.split && st.split.team4 && st.split.team2) {
        splitHtml =
          '<div class="split-box">' +
            '<div class="split-item"><strong>' + esc(st.split.team4.label) + '</strong>' + esc(st.split.team4.detail) + '</div>' +
            '<div class="split-item"><strong>' + esc(st.split.team2.label) + '</strong>' + esc(st.split.team2.detail) + '</div>' +
          '</div>';
      }

      var tipHtml = (st.tips && st.tips.length)
        ? '<div class="tip-box">' + st.tips.map(function (t) { return '• ' + esc(t); }).join('<br/>') + '</div>'
        : '';

      var nearbyHtml = '';
      if (st.nearbyFoodIds && st.nearbyFoodIds.length) {
        var chips = st.nearbyFoodIds.map(function (fid) {
          var f = foodById[fid];
          if (!f) return '';
          var snCls = f.kind === 'snack' ? ' is-snack' : '';
          return '<button type="button" class="nearby-chip' + snCls + '" data-open-food="' + esc(fid) + '">' + esc(f.name) + '</button>';
        }).filter(Boolean).join('');
        if (chips) {
          nearbyHtml =
            '<div class="nearby-wrap">' +
              '<div class="nearby-label">이 구역 추천 밥집 · 대안 (누르면 상세 보기)</div>' +
              '<div class="nearby-chips">' + chips + '</div>' +
            '</div>';
        }
      }

      var gUrl = gmapsUrl(st.shortName + ' ' + st.area + ' Japan', st.lat, st.lng);
      var imgTag = st.img
        ? '<img class="stop-thumb" src="' + esc(st.img) + '" alt="' + esc(st.shortName || st.name) + '" loading="lazy" data-lightbox-src="' + esc(st.img) + '" data-lightbox-cap="' + esc(st.name) + '" />'
        : '';

      return (
        connector +
        '<article class="stop-card">' +
          '<div class="stop-head">' +
            '<span class="stop-num ' + esc(day.id) + '">' + esc(st.num || (idx + 1)) + '</span>' +
            '<div class="stop-title-wrap">' +
              '<div class="stop-time-row">' +
                '<span class="stop-time ' + esc(day.id) + '">' + esc(st.time) + '</span>' +
                payHtml +
              '</div>' +
              '<h3>' + esc(st.name) + '</h3>' +
            '</div>' +
            imgTag +
          '</div>' +
          '<div class="stop-body">' +
            '<p class="stop-summary">' + esc(st.summary) + '</p>' +
            hiHtml +
            splitHtml +
            tipHtml +
            nearbyHtml +
            '<div class="card-actions">' +
              '<a class="act-btn is-gmaps" href="' + esc(gUrl) + '" target="_blank" rel="noopener">구글 지도 길찾기</a>' +
              '<button type="button" class="act-btn" data-map-stop="' + esc(st.id) + '" data-map-day="' + esc(day.id) + '">지도 핀 보기</button>' +
            '</div>' +
          '</div>' +
        '</article>'
      );
    }).join('');

    box.innerHTML =
      '<div class="day-banner ' + esc(day.id) + '">' +
        '<div class="day-banner-head">' +
          '<span class="day-badge ' + esc(day.id) + '">DAY ' + esc(dayNum) + ' · ' + esc(day.date || '') + '</span>' +
          '<button type="button" class="btn-outline" id="btnViewDayMap">이 날 동선 지도로 보기</button>' +
        '</div>' +
        '<h2>' + esc(day.title) + '</h2>' +
        '<p>' + esc(day.summary || '') + '</p>' +
        '<div class="badge-row">' + badgesHtml + '</div>' +
      '</div>' +
      '<div class="timeline-list">' + itemsHtml + '</div>';

    document.getElementById('btnViewDayMap').addEventListener('click', function () {
      openMapWith(day.id);
    });

    box.querySelectorAll('[data-map-stop]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var did = btn.getAttribute('data-map-day');
        var sid = btn.getAttribute('data-map-stop');
        openMapWith(did, { stopId: sid });
      });
    });

    box.querySelectorAll('[data-open-food]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        jumpToFoodCard(btn.getAttribute('data-open-food'));
      });
    });
  }

  // =========================================================================
  // Dining Tab (Meals-First 54 Spots)
  // =========================================================================
  function getFilteredFoods() {
    var q = state.diningSearch.trim().toLowerCase();
    return DATA.foods.filter(function (f) {
      if (state.diningKind !== 'all' && f.kind !== state.diningKind) return false;
      if (state.diningCity !== '전체' && f.city !== state.diningCity) return false;
      if (state.diningKind !== 'snack' && state.diningCat !== '전체' && f.category !== state.diningCat) return false;
      if (state.cardOnly && isCashOnly(f.payment)) return false;
      if (q) {
        var hay = [f.name, f.nameJa, f.city, f.area, f.category, (f.menus || []).join(' '), f.reviewTip].join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }

  function renderDining() {
    var catBar = document.getElementById('diningCatBar');
    catBar.hidden = (state.diningKind === 'snack');

    var list = getFilteredFoods();
    document.getElementById('diningResultCount').textContent = list.length + '곳';
    var box = document.getElementById('diningBody');

    if (!list.length) {
      box.innerHTML =
        '<div class="empty-state">' +
          '<strong>조건에 맞는 식당이 없습니다.</strong>' +
          '<p>필터를 초기화하거나 다른 키워드로 검색해 보세요.</p>' +
        '</div>';
      return;
    }

    var html = list.map(function (f) {
      var cashBadge = isCashOnly(f.payment)
        ? '<span class="pay-pill is-cash">현금 전용</span>'
        : '<span class="pay-pill">카드 가능</span>';
      var hiCls = (state.highlightFoodId === f.id) ? ' is-highlighted' : '';
      var menusHtml = (f.menus || []).map(function (m) { return '<li>' + esc(m) + '</li>'; }).join('');
      var gUrl = f.googleMapsUrl || gmapsUrl((f.nameJa || f.name) + ' ' + f.city, f.lat, f.lng);

      return (
        '<article class="food-card' + hiCls + '" id="card-' + esc(f.id) + '">' +
          '<div class="food-photo-wrap" data-lightbox-src="' + esc(f.img) + '" data-lightbox-cap="' + esc(f.name + ' — ' + f.price) + '">' +
            '<img src="' + esc(f.img) + '" alt="' + esc(f.name) + '" loading="lazy" />' +
            '<span class="food-price-badge">' + esc(f.price) + '</span>' +
            '<span class="food-cat-badge">' + esc(f.category) + '</span>' +
          '</div>' +
          '<div class="food-body">' +
            '<div class="food-meta-top">' +
              '<span>' + esc(f.city + ' · ' + f.area) + '</span>' +
              cashBadge +
            '</div>' +
            '<h3>' + esc(f.name) + '</h3>' +
            '<div class="food-ja">' + esc(f.nameJa || '') + '</div>' +
            '<ul class="food-menus">' + menusHtml + '</ul>' +
            '<div class="food-info-rows">' +
              '<div><strong>영업</strong>' + esc(f.hours) + '</div>' +
              '<div><strong>휴무</strong>' + esc(f.closedDays) + '</div>' +
              '<div><strong>6인</strong>' + esc(f.seating6p) + '</div>' +
            '</div>' +
            '<div class="food-tip">' + esc(f.reviewTip) + '</div>' +
            '<div class="card-actions">' +
              '<a class="act-btn is-gmaps" href="' + esc(gUrl) + '" target="_blank" rel="noopener">구글 지도 길찾기</a>' +
              '<button type="button" class="act-btn" data-map-food="' + esc(f.id) + '">지도 위치 보기</button>' +
            '</div>' +
          '</div>' +
        '</article>'
      );
    }).join('');

    box.innerHTML = '<div class="food-grid">' + html + '</div>';

    box.querySelectorAll('[data-map-food]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        openMapWith('dining', { foodId: btn.getAttribute('data-map-food') });
      });
    });
  }

  function jumpToFoodCard(foodId) {
    var f = foodById[foodId];
    if (!f) return;
    state.diningKind = f.kind === 'snack' ? 'snack' : 'meal';
    state.diningCity = '전체';
    state.diningCat = '전체';
    state.diningSearch = '';
    state.cardOnly = false;
    state.highlightFoodId = foodId;
    document.getElementById('diningSearchInput').value = '';
    document.getElementById('cardOnlyCheck').checked = false;
    syncDiningFilterUI();
    renderDining();
    switchTab('dining', { preserveScroll: true });
    window.requestAnimationFrame(function () {
      var el = document.getElementById('card-' + foodId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
  }

  function syncDiningFilterUI() {
    document.querySelectorAll('#diningKindBar .kseg-btn').forEach(function (b) {
      b.classList.toggle('is-active', b.getAttribute('data-kind') === state.diningKind);
    });
    document.querySelectorAll('#diningCityBar .chip').forEach(function (b) {
      b.classList.toggle('is-active', b.getAttribute('data-city') === state.diningCity);
    });
    document.querySelectorAll('#diningCatBar .chip').forEach(function (b) {
      b.classList.toggle('is-active', b.getAttribute('data-cat') === state.diningCat);
    });
  }

  // =========================================================================
  // Dedicated Full-Screen Map Tab
  // =========================================================================
  function ensureMapReady() {
    if (mapEngine || typeof window.TripMapEngine !== 'function') return;
    var el = document.getElementById('liveMap');
    mapEngine = new window.TripMapEngine(el, {
      onStopClick: function (stopId, dayId) {
        var d = dayById[dayId];
        if (!d) return;
        var st = (d.stops || []).find(function (x) { return x.id === stopId; });
        if (st) showMapBottomStop(st, d);
      },
      onFoodClick: function (foodId) {
        var f = foodById[foodId];
        if (f) showMapBottomFood(f);
      }
    });
  }

  function openMapWith(mode, focusOpts) {
    state.mapMode = mode;
    syncMapModePills();
    pendingMapAction = function () {
      renderMapMode(mode, focusOpts);
    };
    switchTab('map');
  }

  function syncMapModePills() {
    document.querySelectorAll('#mapDayBar .mpill').forEach(function (b) {
      b.classList.toggle('is-active', b.getAttribute('data-map-mode') === state.mapMode);
    });
  }

  function renderMapMode(mode, focusOpts) {
    state.mapMode = mode;
    syncMapModePills();
    hideMapBottomCard();
    if (!mapEngine) return;

    if (mode === 'overview') {
      mapEngine.renderOverview(DATA.kansaiOverview, DATA.days);
    } else if (mode === 'dining') {
      var list = getFilteredFoods();
      mapEngine.renderDiningMap(DATA.foods, list.length ? list : DATA.foods);
      if (focusOpts && focusOpts.foodId) {
        mapEngine.focusFood(focusOpts.foodId);
        var f = foodById[focusOpts.foodId];
        if (f) showMapBottomFood(f);
      }
    } else {
      var d = dayById[mode];
      if (!d) return;
      mapEngine.renderDay(d, DATA.foods, { showMeals: state.mapMealsOn, showSnacks: false });
      if (focusOpts && focusOpts.stopId) {
        mapEngine.focusStop(focusOpts.stopId, { openPopup: false });
        var st = (d.stops || []).find(function (x) { return x.id === focusOpts.stopId; });
        if (st) showMapBottomStop(st, d);
      }
    }
  }

  function hideMapBottomCard() {
    var c = document.getElementById('mapBottomCard');
    c.hidden = true;
    c.innerHTML = '';
  }

  function showMapBottomStop(st, day) {
    var c = document.getElementById('mapBottomCard');
    var gUrl = gmapsUrl((st.shortName || st.name) + ' ' + st.area + ' Japan', st.lat, st.lng);
    c.innerHTML =
      '<div class="mbc-top">' +
        (st.img ? '<img src="' + esc(st.img) + '" alt="' + esc(st.shortName) + '" />' : '') +
        '<div class="mbc-info">' +
          '<small>' + esc(day.id.toUpperCase() + ' · ' + st.time) + '</small>' +
          '<strong>' + esc(st.name) + '</strong>' +
          '<p>' + esc(st.summary) + '</p>' +
        '</div>' +
        '<button type="button" class="mbc-close" id="mbcCloseBtn" aria-label="닫기">×</button>' +
      '</div>' +
      '<div class="card-actions">' +
        '<a class="act-btn is-gmaps" href="' + esc(gUrl) + '" target="_blank" rel="noopener">구글 지도 길찾기</a>' +
        '<button type="button" class="act-btn" id="mbcGoDayBtn">일정 카드 보기</button>' +
      '</div>';
    c.hidden = false;
    document.getElementById('mbcCloseBtn').addEventListener('click', hideMapBottomCard);
    document.getElementById('mbcGoDayBtn').addEventListener('click', function () {
      setScheduleDay(day.id);
      switchTab('schedule');
    });
  }

  function showMapBottomFood(f) {
    var c = document.getElementById('mapBottomCard');
    var gUrl = f.googleMapsUrl || gmapsUrl((f.nameJa || f.name) + ' ' + f.city, f.lat, f.lng);
    c.innerHTML =
      '<div class="mbc-top">' +
        '<img src="' + esc(f.img) + '" alt="' + esc(f.name) + '" />' +
        '<div class="mbc-info">' +
          '<small>' + esc(f.city + ' · ' + f.area + ' · ' + f.price) + '</small>' +
          '<strong>' + esc(f.name) + '</strong>' +
          '<p>' + esc(f.hours + ' · ' + f.payment) + '</p>' +
        '</div>' +
        '<button type="button" class="mbc-close" id="mbcCloseBtn" aria-label="닫기">×</button>' +
      '</div>' +
      '<div class="card-actions">' +
        '<a class="act-btn is-gmaps" href="' + esc(gUrl) + '" target="_blank" rel="noopener">구글 지도 길찾기</a>' +
        '<button type="button" class="act-btn" id="mbcGoFoodBtn">밥집 상세 보기</button>' +
      '</div>';
    c.hidden = false;
    document.getElementById('mbcCloseBtn').addEventListener('click', hideMapBottomCard);
    document.getElementById('mbcGoFoodBtn').addEventListener('click', function () {
      jumpToFoodCard(f.id);
    });
  }

  // =========================================================================
  // Info Tab (Samsung/Android ICOCA · Hotel · Fees · Checklist · Bans · Emergency)
  // =========================================================================
  function renderInfo() {
    var box = document.getElementById('infoBody');
    var g = DATA.guides;
    var hotel = DATA.meta.hotel;
    var em = g.emergency;

    var icocaCompRows = (g.icocaComparison || []).map(function (row) {
      return (
        '<tr>' +
          '<td><strong>' + esc(row.target) + '</strong></td>' +
          '<td>' + esc(row.where) + '<br/><strong>' + esc(row.initialCost) + '</strong><br/>' + esc(row.note) + '</td>' +
        '</tr>'
      );
    }).join('');

    var icocaStepRows = (g.icocaSteps || []).map(function (st) {
      return (
        '<div class="step-row">' +
          '<span class="step-badge">' + esc(st.step) + '</span>' +
          '<div><strong>' + esc(st.title) + '</strong><p>' + esc(st.detail) + '</p></div>' +
        '</div>'
      );
    }).join('');

    var icocaBudgetRows = (g.icocaBudgets || []).map(function (b) {
      return (
        '<tr>' +
          '<td><strong>' + esc(b.group) + '</strong></td>' +
          '<td class="num"><strong>' + Number(b.exact4DayTotalJpy).toLocaleString() + '엔</strong></td>' +
          '<td>' + esc(b.chargeGuide) + '</td>' +
        '</tr>'
      );
    }).join('');

    var feeRows = [
      ['오사카성 천수각', '1,200', '무료(여권)', '4,800', '카드 · 패스', false],
      ['고자부네 놀잇배', '1,800', '900', '9,000', '현장 · 패스', false],
      ['츠텐카쿠 + 슬라이더', '2,600', '1,400', '13,200', '카드 · 금요일 패스', false],
      ['톤보리 리버크루즈', '2,000', '500', '9,000', '현장 · 패스', false],
      ['교토 청수사', '500', '200', '2,400', '현금 전용', true],
      ['우메다 HEP FIVE', '1,000', '1,000', '6,000', '카드 · QR', false],
      ['나라 도다이지 대불전', '800', '400', '4,000', '현금 전용', true],
      ['하루카스 300 (전날 e티켓)', '1,980', '810', '9,540', '사전 e티켓', false]
    ].map(function (r) {
      return (
        '<tr class="' + (r[5] ? 'is-cash-row' : '') + '">' +
          '<td>' + esc(r[0]) + '</td>' +
          '<td class="num">' + esc(r[1]) + '</td>' +
          '<td class="num">' + esc(r[2]) + '</td>' +
          '<td class="num"><strong>' + esc(r[3]) + '</strong></td>' +
          '<td>' + esc(r[4]) + '</td>' +
        '</tr>'
      );
    }).join('');

    var taxStepsHtml = (g.taxFreeSteps || []).map(function (st) {
      return (
        '<div class="step-row">' +
          '<span class="step-badge">' + esc(st.step) + '</span>' +
          '<div><strong>' + esc(st.title) + '</strong><p>' + esc(st.detail) + '</p></div>' +
        '</div>'
      );
    }).join('');

    var banCardsHtml = (g.quarantine || []).map(function (q, idx) {
      var cls = idx < 3 ? ' is-warn' : '';
      return (
        '<div class="info-card' + cls + '">' +
          '<h3>' + esc(q.item) + '</h3>' +
          '<p style="margin:0;"><strong>[' + esc(q.status) + ']</strong> ' + esc(q.detail) + '</p>' +
        '</div>'
      );
    }).join('');

    var hotelMapUrl = gmapsUrl('Osaka View Hotel Honmachi');

    box.innerHTML =
      // Section 1: Physical ICOCA (Android Only)
      '<div class="info-section" id="sec-icoca">' +
        '<h2 class="section-heading">실물 교통카드 ICOCA (전원 안드로이드 · 초기 현금 12,000엔)</h2>' +
        '<div class="info-card">' +
          '<table class="kv-table"><thead><tr><th style="width:32%;">구분</th><th>간사이공항역 2층 발급 안내</th></tr></thead><tbody>' + icocaCompRows + '</tbody></table>' +
        '</div>' +
        '<div class="info-card"><h3>공항역 발급 4단계</h3><div class="step-list">' + icocaStepRows + '</div></div>' +
        '<div class="info-card"><h3>4일 실교통비 및 충전 참고</h3>' +
          '<table class="kv-table"><thead><tr><th>대상</th><th class="num">4일 합계</th><th>충전 팁</th></tr></thead><tbody>' + icocaBudgetRows + '</tbody></table>' +
          '<p style="margin:10px 0 0;font-size:13.4px;color:var(--sub);">' + esc(g.icocaRefundTip.zeroFeeStrategy) + '</p>' +
        '</div>' +
      '</div>' +

      // Section 2: Hotel
      '<div class="info-section" id="sec-hotel">' +
        '<h2 class="section-heading">3박 숙소 · 오사카 뷰 호텔 혼마치</h2>' +
        '<div class="info-card">' +
          '<div class="hotel-banner">' +
            '<img src="' + esc(hotel.roomImg || './assets/img/hotel_honmachi_room.jpg') + '" alt="오사카 뷰 호텔 혼마치 스탠다드 트윈" data-lightbox-src="' + esc(hotel.roomImg || './assets/img/hotel_honmachi_room.jpg') + '" data-lightbox-cap="오사카 뷰 호텔 혼마치 스탠다드 트윈 (금연 · 마루 바닥)" />' +
            '<div>' +
              '<h3>' + esc(hotel.name) + '</h3>' +
              '<p style="margin:0 0 8px;font-size:13.8px;">' + esc(hotel.address) + '<br/>전화: ' + esc(hotel.phone) + ' · 체크인 ' + esc(hotel.checkin) + ' / 체크아웃 ' + esc(hotel.checkout) + '</p>' +
              '<a class="btn-primary" href="' + esc(hotelMapUrl) + '" target="_blank" rel="noopener">호텔 구글 지도 열기</a>' +
            '</div>' +
          '</div>' +
          '<table class="kv-table"><tbody>' +
            '<tr><th style="width:26%;">조식 포함</th><td>' + esc(hotel.breakfast) + '</td></tr>' +
            '<tr><th>캐리어 출구</th><td>' + esc(hotel.elvTip) + '</td></tr>' +
            '<tr><th>실내복</th><td>' + esc(hotel.nightwear) + '</td></tr>' +
            '<tr><th>세탁 · 편의</th><td>' + esc(hotel.laundry) + ' · ' + esc(hotel.facilities) + '</td></tr>' +
            '<tr><th>숙박세</th><td>1인 1박 5,000엔 미만 면세 / 5,000–15,000엔 미만 200엔 / 15,000–20,000엔 미만 400엔 (체크인 시 정산)</td></tr>' +
          '</tbody></table>' +
        '</div>' +
      '</div>' +

      // Section 3: Fees
      '<div class="info-section" id="sec-fees">' +
        '<h2 class="section-heading">공식 입장료 · 참고 경비 (단위 엔)</h2>' +
        '<div class="info-card">' +
          '<table class="kv-table"><thead><tr><th>시설</th><th class="num">성인</th><th class="num">어린이</th><th class="num">6인 합계</th><th>결제</th></tr></thead><tbody>' + feeRows + '</tbody></table>' +
          '<div class="tip-box" style="margin-top:12px;margin-bottom:0;">' +
            '<strong>' + esc(DATA.meta.budget.cashTotal) + '</strong><br/>' +
            esc(DATA.meta.budget.split) + '<br/>' +
            esc(DATA.meta.budget.estFood) + '<br/>' +
            esc(DATA.meta.budget.cardNote) +
          '</div>' +
        '</div>' +
        '<div class="info-card is-navy">' +
          '<h3>1일차 오사카 주유패스 1일권 (3,500엔 · 선택)</h3>' +
          '<p style="margin:0 0 8px;"><strong>' + esc(g.amazingPass.cost) + '</strong> · ' + esc(g.amazingPass.savings) + '</p>' +
          '<ul class="stop-bullets">' + g.amazingPass.items.map(function (it) { return '<li>' + esc(it) + '</li>'; }).join('') + '</ul>' +
          '<p style="margin:6px 0 0;font-size:13.2px;color:var(--sub);">' + esc(g.amazingPass.qrRule) + '</p>' +
        '</div>' +
      '</div>' +

      // Section 4: Checklist & Tax-Free
      '<div class="info-section" id="sec-checklist">' +
        '<h2 class="section-heading">출발 전 체크리스트 · 2026.11 사후면세</h2>' +
        '<div class="info-card">' +
          '<table class="kv-table"><tbody>' +
            '<tr><th style="width:30%;">여권 원본 6인</th><td>어린이 ICOCA 대리 발급 · 오사카성 어린이 무료 · 면세 등록 상시 휴대</td></tr>' +
            '<tr><th>Visit Japan Web</th><td>인천편 · 부산편 항공편이 달라 6인 일괄 등록 불가 → 항공편별 따로 등록 (성인 각자 · 아이는 동승 부모 계정, 무료 공식 vjw.digital.go.jp)</td></tr>' +
            '<tr><th>실물 ICOCA 현금</th><td>공항 발급용 초기 현금 12,000엔 (성인 4명 8,000 + 어린이 2명 4,000)</td></tr>' +
            '<tr><th>사전 예약 · 티켓</th><td>하루카스 300 전날 e티켓(10% 할인) · 와규 뷔페(리키마루/아부리야) 예약 · 주유패스(선택)</td></tr>' +
            '<tr><th>전기 · 통신</th><td>110V 돼지코 어댑터 · 보조배터리(기내 몸 소지) · 로밍/eSIM</td></tr>' +
            '<tr><th>1월 의류</th><td>기온 2–9도 · 어린이 실내복 지참 · 슬라이더용 바지 · 편한 운동화</td></tr>' +
          '</tbody></table>' +
        '</div>' +
        '<div class="info-card"><h3>2026.11 사후면세 4단계 (짐 맡기기 전 스캔 필수!)</h3><div class="step-list">' + taxStepsHtml + '</div></div>' +
      '</div>' +

      // Section 5: Prohibited Items
      '<div class="info-section" id="sec-ban">' +
        '<h2 class="section-heading">입국 · 귀국 반입 금지 및 수하물 규정</h2>' +
        banCardsHtml +
      '</div>' +

      // Section 6: Emergency Contacts (1-tap tel:)
      '<div class="info-section" id="sec-emergency">' +
        '<h2 class="section-heading">비상연락처 <small>누르면 바로 전화 연결</small></h2>' +
        '<div class="call-grid">' +
          '<a class="call-btn" href="tel:+81642562345"><span>' + esc(em.consulate) + '</span><strong>' + esc(em.phone) + '</strong></a>' +
          '<a class="call-btn" href="tel:+819030500746"><span>총영사관 24시 긴급</span><strong>' + esc(em.emergency24) + '</strong></a>' +
          '<a class="call-btn" href="tel:+82232100404"><span>외교부 영사콜센터</span><strong>' + esc(em.callCenter) + '</strong></a>' +
          '<a class="call-btn" href="tel:+81662615111"><span>오사카 뷰 호텔 혼마치</span><strong>' + esc(hotel.phone) + '</strong></a>' +
          '<a class="call-btn" href="tel:110"><span>일본 경찰 신고</span><strong>110</strong></a>' +
          '<a class="call-btn" href="tel:119"><span>일본 구급 · 화재</span><strong>119</strong></a>' +
        '</div>' +
        '<div class="info-card" style="margin-top:12px;">' +
          '<h3>일본 현지에서 꼭 기억할 3가지</h3>' +
          '<ul class="stop-bullets" style="margin-bottom:0;">' +
            '<li>길거리 쓰레기통이 매우 적습니다 — 작은 비닐봉지 1장을 가방에 상시 휴대하세요.</li>' +
            '<li>니시키 시장 · 산넨자카 등은 걸으며 취식 금지입니다 — 가게 앞 지정 자리에서 먹고 이동합니다.</li>' +
            '<li>오사카 에스컬레이터는 오른쪽 서기, 교토 · 나라는 앞사람 방향을 따라 서면 됩니다.</li>' +
          '</ul>' +
        '</div>' +
      '</div>';
  }

  // =========================================================================
  // Lightbox
  // =========================================================================
  function openLightbox(src, caption) {
    var lb = document.getElementById('lightbox');
    document.getElementById('lightboxImg').src = src;
    document.getElementById('lightboxCaption').textContent = caption || '';
    lb.hidden = false;
  }

  function closeLightbox() {
    document.getElementById('lightbox').hidden = true;
  }

  // =========================================================================
  // Event Wiring & Bootstrap
  // =========================================================================
  function init() {
    var mealCnt = DATA.foods.filter(function (f) { return f.kind === 'meal'; }).length;
    var snackCnt = DATA.foods.filter(function (f) { return f.kind === 'snack'; }).length;
    document.getElementById('navMealCount').textContent = mealCnt;
    document.getElementById('cntMeal').textContent = mealCnt;
    document.getElementById('cntSnack').textContent = snackCnt;
    document.getElementById('cntAll').textContent = DATA.foods.length;

    // Top & Bottom tab switching
    document.querySelectorAll('#desktopNav .dnav-btn, #bottomNav .bnav-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        switchTab(btn.getAttribute('data-tab'));
      });
    });

    document.getElementById('brandHomeBtn').addEventListener('click', function () {
      setScheduleDay('overview');
      switchTab('schedule');
    });

    // Schedule day bar
    document.querySelectorAll('#scheduleDayBar .day-pill').forEach(function (btn) {
      btn.addEventListener('click', function () {
        setScheduleDay(btn.getAttribute('data-day'));
      });
    });

    // Dining filters
    document.querySelectorAll('#diningKindBar .kseg-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.diningKind = btn.getAttribute('data-kind');
        state.highlightFoodId = null;
        syncDiningFilterUI();
        renderDining();
      });
    });

    document.querySelectorAll('#diningCityBar .chip').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.diningCity = btn.getAttribute('data-city');
        state.highlightFoodId = null;
        syncDiningFilterUI();
        renderDining();
      });
    });

    document.querySelectorAll('#diningCatBar .chip').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.diningCat = btn.getAttribute('data-cat');
        state.highlightFoodId = null;
        syncDiningFilterUI();
        renderDining();
      });
    });

    document.getElementById('diningSearchInput').addEventListener('input', function (e) {
      state.diningSearch = e.target.value || '';
      state.highlightFoodId = null;
      renderDining();
    });

    document.getElementById('cardOnlyCheck').addEventListener('change', function (e) {
      state.cardOnly = !!e.target.checked;
      renderDining();
    });

    document.getElementById('openDiningOnMapBtn').addEventListener('click', function () {
      openMapWith('dining');
    });

    // Map toolbar controls
    document.querySelectorAll('#mapDayBar .mpill').forEach(function (btn) {
      btn.addEventListener('click', function () {
        renderMapMode(btn.getAttribute('data-map-mode'));
      });
    });

    document.getElementById('mapBtnSatellite').addEventListener('click', function () {
      if (!mapEngine) return;
      state.mapSatellite = !state.mapSatellite;
      this.setAttribute('aria-pressed', String(state.mapSatellite));
      mapEngine.setStyleMode(state.mapSatellite ? 'satellite' : 'vector');
    });

    document.getElementById('mapBtnMeals').addEventListener('click', function () {
      if (!mapEngine) return;
      state.mapMealsOn = !state.mapMealsOn;
      this.setAttribute('aria-pressed', String(state.mapMealsOn));
      mapEngine.setFoodLayers({ showMeals: state.mapMealsOn, showSnacks: false });
    });

    document.getElementById('mapBtnFit').addEventListener('click', function () {
      if (mapEngine) mapEngine.fitCurrent();
    });

    // Info anchor pills
    document.querySelectorAll('#infoAnchorBar .chip').forEach(function (btn) {
      btn.addEventListener('click', function () {
        document.querySelectorAll('#infoAnchorBar .chip').forEach(function (c) {
          c.classList.toggle('is-active', c === btn);
        });
        var target = document.getElementById(btn.getAttribute('data-anchor'));
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });

    // Delegated Lightbox click
    document.addEventListener('click', function (e) {
      var trigger = e.target.closest('[data-lightbox-src]');
      if (trigger) {
        openLightbox(trigger.getAttribute('data-lightbox-src'), trigger.getAttribute('data-lightbox-cap'));
      }
    });
    document.getElementById('lightboxClose').addEventListener('click', closeLightbox);
    document.getElementById('lightboxBackdrop').addEventListener('click', closeLightbox);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeLightbox();
    });

    // Initial render
    renderSchedule();
    renderDining();
    renderInfo();
  }

  init();
})();
