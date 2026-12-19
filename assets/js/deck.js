(function (global) {
  'use strict';

  var PARTS = [
    { idx: 0, code: '00', name: '총괄', full: 'PART 00 · 총괄 브리핑' },
    { idx: 1, code: '01', name: '교통·숙소', full: 'PART 01 · 항공 · 숙소 · ICOCA' },
    { idx: 2, code: '02', name: '1일차', full: 'PART 02 · 1일차 (금) 오사카' },
    { idx: 3, code: '03', name: '2일차', full: 'PART 03 · 2일차 (토) 교토 · 우메다' },
    { idx: 4, code: '04', name: '3일차', full: 'PART 04 · 3일차 (일) 나라 · 하루카스' },
    { idx: 5, code: '05', name: '4일차', full: 'PART 05 · 4일차 (월) 오전 택1 · 출국' },
    { idx: 6, code: '06', name: '식사·예산', full: 'PART 06 · 48선 식사 · 20만 엔 예산' },
    { idx: 7, code: '07', name: '출국·비상', full: 'PART 07 · 사후면세 · 검역 · 비상' }
  ];

  var FOOD_GROUPS = {
    s19_honmachi: [
      'food-challenger88', 'food-bread-espresso', 'food-tsurutontan',
      'food-saru', 'food-yayoiken', 'food-nakau'
    ],
    s19_shinsekai: [
      'food-daruma', 'food-yaekatsu'
    ],
    s20_sushi: [
      'food-kurasushi', 'food-sushiro', 'food-daiki-doton'
    ],
    s20_ramen: [
      'food-kamukura', 'food-osaka-ohsho'
    ],
    s20_don: [
      'food-tenya', 'food-yakiniku-like'
    ],
    s20_okono: [
      'food-chibo'
    ],
    s21_snacks: [
      'food-wanaka', 'food-551', 'food-sbux-tsutaya', 'food-marufuku'
    ],
    s21_umeda: [
      'food-sushisay', 'food-budotei', 'food-tajimaya', 'food-hanshin-ikayaki'
    ],
    s22_harukas: [
      'food-touyoutei-harukas', 'food-hokkyokusei', 'food-jin-harukas', 'food-fugetsu-abeno'
    ],
    s23_kyoto1: [
      'food-inafuku', 'food-hisago', 'food-fumiya', 'food-nomura', 'food-tokura', 'food-musashi'
    ],
    s24_kyoto2: [
      'food-katsukura', 'food-takamatsu', 'food-konnamonja', 'food-tokichi'
    ],
    s25_featured: [
      'food-nakatanidou', 'food-daibutsu-ichigo'
    ],
    s25_meals: [
      'food-ganko-nara', 'food-kame', 'food-kamaiki', 'food-mentoan'
    ],
    s26_nara2: [
      'food-ninaichaya', 'food-hiraso', 'food-kanakana', 'food-daibutsu-purin'
    ]
  };

  var FOOD_CONCISE = {
    'food-challenger88': {
      hours: '11:00–22:00 / 일 09:00–18:00 (수휴)',
      tip: '로코모코·로스카츠 1,400엔 · 6인 소파석 예약'
    },
    'food-bread-espresso': {
      hours: '08:00–18:00 (연중무휴)',
      tip: 'MOU 모닝 1,400–1,850엔 · 4+2 착석·포장'
    },
    'food-tsurutontan': {
      hours: '11:00–23:00 (L.O. 22:00 · 연중무휴)',
      tip: '기본 우동 1,000엔대(3타마 무료) · 6인·개실'
    },
    'food-saru': {
      hours: '10:55–15:00 / 17:00–22:00 (일휴)',
      tip: '톤테키 정식 1,300엔부터(밥 무한) · 4+2 오픈런'
    },
    'food-yayoiken': {
      hours: '10:00–23:00 (L.O. 22:30 · 연중무휴)',
      tip: '쇼가야키 정식 890엔 · 도보 5분 4+2 착석'
    },
    'food-nakau': {
      hours: '24시간 영업 (연중무휴)',
      tip: '오야코동 480엔 · 도보 3–4분 4+2 착석'
    },
    'food-daruma': {
      hours: '평일 11:00 / 주말 10:30–22:30',
      tip: '쿠시카츠 143엔부터 · 츠텐카쿠점 대형 테이블'
    },
    'food-yaekatsu': {
      hours: '10:30–20:30 (목휴 · 소진 마감)',
      tip: '소고기 3꼬치 300–420엔 · 카운터 3+3 분할'
    },
    'food-kurasushi': {
      hours: '평일 11:00 / 주말 10:20–24:00',
      tip: '기본 접시 145엔부터 · 6인 박스 또는 3+3'
    },
    'food-sushiro': {
      hours: '평일 11:00 / 주말 10:30–23:00',
      tip: '황접시 150엔부터 · 236석 앱 접수 4+2'
    },
    'food-daiki-doton': {
      hours: '11:00–23:00 (L.O. 21:30–22:00)',
      tip: '기본 접시 110·187엔 · 테이블석 4+2·3+3'
    },
    'food-kamukura': {
      hours: '11:00–익일 07:30 (연중무휴)',
      tip: '오이시이 라멘 760엔부터 · 카운터 3+3 순차'
    },
    'food-osaka-ohsho': {
      hours: '11:00–22:30 (L.O. 22:00)',
      tip: '원조 교자 330엔 / 마늘무 310엔 · 6인 테이블'
    },
    'food-tenya': {
      hours: '11:00–22:00 (L.O. 21:30)',
      tip: '기본 텐동 약 620엔 / 세트 900–1,150엔 · 4+2'
    },
    'food-yakiniku-like': {
      hours: '11:00–23:00 (L.O. 22:30)',
      tip: '바라갈비 650–1,090엔 / 런치 890–990엔'
    },
    'food-chibo': {
      hours: '11:00–23:00 (L.O. 22:00)',
      tip: '도톤보리야키 2,250엔 · 다인원 예약'
    },
    'food-wanaka': {
      hours: '평일 10:00 / 주말 08:30–23:00',
      tip: '기본 8알 600–700엔 / 오오이리 약 900엔'
    },
    'food-551': {
      hours: '1F 10:00–21:30 / 식당 11:00–21:30 (제1·3화 휴)',
      tip: '부타만 2개 500엔(2026.09 개정) · 현지 취식'
    },
    'food-sbux-tsutaya': {
      hours: '08:00–22:30 (L.O. 22:20)',
      tip: '드립 420·라떼 495엔대 · 2층 에비스바시 뷰'
    },
    'food-marufuku': {
      hours: '08:00–23:00 (L.O. 22:30)',
      tip: '진한 커피·핫케이크 약 880엔 · 리버크루즈 대기'
    },
    'food-sushisay': {
      hours: '11:00–23:00 (L.O. 22:00 · 런치 11:00–16:00)',
      tip: '에도마에 런치 1,540엔 · 다이마루 14F'
    },
    'food-budotei': {
      hours: '월–토 11:00–22:00 / 일 11:00–21:00',
      tip: '함박·새우튀김 A세트 900–1,000엔대 · 밥 리필'
    },
    'food-tajimaya': {
      hours: '11:00–23:00 (런치 L.O. 15:00)',
      tip: '런치 1,373엔·디너 3,848엔부터 · LINKS 8F 6인석'
    },
    'food-hanshin-ikayaki': {
      hours: '10:00–20:00 (스낵파크 22:00까지)',
      tip: '이카야키 187엔·당고 140엔 · 한신 B1 스낵파크'
    },
    'food-touyoutei-harukas': {
      hours: '11:00–22:00 (L.O. 21:00)',
      tip: '호일 함박스테이크 1,610엔 · 17시 이후 예약'
    },
    'food-hokkyokusei': {
      hours: '10:00–22:00 (L.O. 21:30)',
      tip: '치킨 오므라이스 1,180엔 · 타워관 B2 시장식당'
    },
    'food-jin-harukas': {
      hours: '11:00–22:00 (하루카스 휴관 준함)',
      tip: '나미 스시 세트 1,529엔(죠 2,079엔) · 13층 창가석·개실'
    },
    'food-fugetsu-abeno': {
      hours: '11:00–23:00 (L.O. 22:00)',
      tip: '부타타마·이카타마 1,050–1,100엔 · HOOP 뒤 4+2'
    },
    'food-inafuku': {
      hours: '09:00–17:00 (L.O. 16:30 · 화 휴 / 1월 무휴)',
      tip: '키츠네 우동 700엔·이나리즈시 840엔 · 참배길 4+2'
    },
    'food-hisago': {
      hours: '11:30–16:00 (L.O. 15:40 · 월·금 휴)',
      tip: '오야코동 1,100엔 · 니넨자카→야사카 4+2'
    },
    'food-fumiya': {
      hours: '11:00–17:30 (L.O. · 화·수 휴)',
      tip: '후미야나베 935엔 · 니시키 시장 테이블 4+2'
    },
    'food-nomura': {
      hours: '08:00–15:00 (L.O. 14:30)',
      tip: '오반자이 6품 1,100엔 · 6인 사전 예약 가능'
    },
    'food-tokura': {
      hours: '11:00–15:30 / 17:00–21:00 (수휴)',
      tip: '오리지널 함박 1,000엔부터 · 산조 테이블 4+2'
    },
    'food-musashi': {
      hours: '11:00–21:45 (L.O. 21:30)',
      tip: '기본 접시 약 160엔부터 · 6인 분할 또는 테이블'
    },
    'food-katsukura': {
      hours: '11:00–22:00 (L.O. 21:30)',
      tip: '로스카츠 80g 1,300엔 · 교토역 11F 스카이웨이'
    },
    'food-takamatsu': {
      hours: '11:00–22:00 (L.O. 21:30)',
      tip: '닭어패류 츠케멘 약 1,000엔 · 라멘코지 10F'
    },
    'food-konnamonja': {
      hours: '10:00–18:00 (연중무휴)',
      tip: '두유 도넛 8개 400엔 · 가게 앞 시식 필수'
    },
    'food-tokichi': {
      hours: '카페 11:00–22:00 / 매점 11:00–21:00',
      tip: '매점 나마차 젤리 521엔 · 이세탄 3층 포장'
    },
    'food-ganko-nara': {
      hours: '11:00–22:00 (L.O. 21:30)',
      tip: '로스카츠 1,200엔(밥·양배추 리필) · 역 2분'
    },
    'food-kame': {
      hours: '11:00–21:00 (화휴)',
      tip: '오므라이스 980엔 (1.5배 무료) · 히가시무키 2F'
    },
    'food-kamaiki': {
      hours: '11:00–15:00 / 17:00–21:00 (소진 마감)',
      tip: '우메 모치텐 우동 900엔 · 역 도보 2분 4+2'
    },
    'food-mentoan': {
      hours: '토·일 11:00–16:00 (화–목 휴)',
      tip: '유부주머니 우동 1,300엔 · 매장 앞 수기 대기'
    },
    'food-ninaichaya': {
      hours: '10:30–16:30 (L.O. 16:00 · 화휴)',
      tip: '만요가유 1,200엔 · 만요식물원 정문 옆 4+2'
    },
    'food-hiraso': {
      hours: '식당 11:30–14:30 / 17:00–20:00 (월휴)',
      tip: '감잎초밥 모둠 1,650엔 · 사루사와 앞 가옥'
    },
    'food-kanakana': {
      hours: '11:00–19:00 (L.O. 18:30 · 월휴)',
      tip: '카나카나 고항 1,683엔 · 나라마치 100년 고민가'
    },
    'food-nakatanidou': {
      hours: '10:00–18:30 (화휴 · 소진 마감)',
      tip: '요모기모치 1개 200–250엔 · 테이크아웃 전용'
    },
    'food-daibutsu-ichigo': {
      hours: '11:00–18:00 (소진 마감)',
      tip: '고토카 생딸기 다이후쿠 350엔부터 · 현지 취식'
    },
    'food-daibutsu-purin': {
      hours: '평일 11:00–18:00 / 주말 11:00–19:00',
      tip: '다이부츠 푸딩 소 480엔 · 긴테쓰역 B1 포장'
    }
  };

  var state = {
    cur: 0,
    day4Choice: 'A',
    overviewDayFilter: 'all',
    slides: [],
    mapController: null
  };

  /* ========================================================================
   * Safe String & Data Helpers
   * ======================================================================== */

  function cleanStr(val) {
    if (val === null || val === undefined) return '';
    return String(val).replace(/\u007e/g, '–');
  }

  function esc(val) {
    return cleanStr(val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtNum(n) {
    if (typeof n !== 'number' || !Number.isFinite(n)) return esc(n);
    return n.toLocaleString('ko-KR');
  }

  function getData() {
    return global.TRIP_DATA || { meta: {}, days: [], foods: [], guides: {} };
  }

  function getDay(dayId) {
    var days = getData().days || [];
    for (var i = 0; i < days.length; i++) {
      if (days[i].id === dayId) return days[i];
    }
    return null;
  }

  function getResolvedDay4() {
    var day4 = getDay('day4');
    if (!day4 || !Array.isArray(day4.stops)) return day4;
    var choice = state.day4Choice === 'B' ? 'B' : 'A';
    var mStop = null;
    for (var i = 0; i < day4.stops.length; i++) {
      if (day4.stops[i].id === 'd4-morning-ab') {
        mStop = day4.stops[i];
        break;
      }
    }
    var opt = mStop && mStop.day4Options ? (mStop.day4Options[choice] || mStop.day4Options.A) : null;
    if (!opt) return day4;

    var resolvedStops = day4.stops.map(function (st) {
      if (st.id === 'd4-morning-ab') {
        return Object.assign({}, st, {
          shortName: opt.shortName || st.shortName,
          area: opt.area || st.area,
          summary: opt.summary || st.summary,
          highlights: Array.isArray(opt.highlights) ? opt.highlights.slice() : st.highlights,
          transitFromPrev: st.transitFromPrev
            ? Object.assign({}, st.transitFromPrev, {
                line: opt.transitLine || st.transitFromPrev.line,
                duration: opt.duration || st.transitFromPrev.duration
              })
            : null
        });
      }
      if (st.id === 'd4-hotel-pickup') {
        var retLine = choice === 'B'
          ? '미도스지선 난바 → 혼마치 복귀'
          : '미도스지선 우메다 → 혼마치 복귀';
        return Object.assign({}, st, {
          transitFromPrev: st.transitFromPrev
            ? Object.assign({}, st.transitFromPrev, { line: retLine })
            : null
        });
      }
      return st;
    });
    return Object.assign({}, day4, { stops: resolvedStops });
  }

  function buildFoodsMap() {
    var map = new Map();
    var foods = getData().foods || [];
    for (var i = 0; i < foods.length; i++) {
      map.set(foods[i].id, foods[i]);
    }
    return map;
  }

  function paymentCueHtml(paymentStr) {
    var p = cleanStr(paymentStr);
    if (p.indexOf('현금전용') !== -1) {
      return '<span class="pay-cue is-cash">현금전용</span>';
    }
    if (p.indexOf('현금 권장') !== -1) {
      return '<span class="pay-cue is-rec">현금권장</span>';
    }
    if (p.indexOf('식권기') !== -1) {
      return '<span class="pay-cue is-card">식권기·ICOCA</span>';
    }
    if (p.indexOf('카드가능') !== -1) {
      return '<span class="pay-cue is-card">카드·ICOCA</span>';
    }
    if (p.indexOf('QR') !== -1 || p.indexOf('e티켓') !== -1) {
      return '<span class="pay-cue is-qr">' + esc(p) + '</span>';
    }
    if (p.indexOf('무료') !== -1) {
      return '<span class="pay-cue is-free">' + esc(p) + '</span>';
    }
    return '<span class="pay-cue is-card">카드·ICOCA</span>';
  }

  function foodItemHtml(food, sizeCls) {
    if (!food) return '';
    var c = FOOD_CONCISE[food.id] || {};
    var nameStr = cleanStr(food.name || '');
    var jaStr = cleanStr(food.nameJa || '');
    var showJa = jaStr && (nameStr.length + jaStr.length <= 28);
    var line2 = cleanStr(food.price || '') + ' · ' + cleanStr(c.hours || food.hours || '');
    var line3 = cleanStr(c.tip || (Array.isArray(food.menus) && food.menus[0]) || '');
    var cls = 'food-item' + (sizeCls ? ' ' + sizeCls : '');
    var w = sizeCls === 'is-lg' ? 116 : 92;
    var h = sizeCls === 'is-lg' ? 84 : 68;

    return (
      '<article class="' + cls + '" data-food-id="' + esc(food.id) + '">' +
        '<img class="food-thumb" src="' + esc(food.img) + '" alt="' + esc(nameStr) + '" loading="eager" width="' + w + '" height="' + h + '" />' +
        '<div class="food-meta">' +
          '<div class="food-l1">' +
            '<span class="food-name">' + esc(nameStr) + (showJa ? '<small>' + esc(jaStr) + '</small>' : '') + '</span>' +
            paymentCueHtml(food.payment) +
          '</div>' +
          '<div class="food-l2">' + esc(line2) + '</div>' +
          '<div class="food-l3">' + esc(line3) + '</div>' +
        '</div>' +
      '</article>'
    );
  }

  function photoCardHtml(src, caption, badge, extraStyle) {
    var st = extraStyle ? ' style="' + extraStyle + '"' : '';
    var label = badge ? badge + ' · ' + caption : caption;
    return (
      '<figure class="photo-card"' + st + '>' +
        '<img src="./assets/img/' + esc(src) + '" alt="' + esc(label) + '" loading="eager" />' +
        '<figcaption>' + esc(label) + '</figcaption>' +
      '</figure>'
    );
  }

  function slideWrap(slideNum, opts, bodyHtml) {
    var cls = 'slide';
    if (opts.chapterImg) cls += ' is-chapter';
    if (opts.charcoal) cls += ' is-charcoal';
    var pt = PARTS[opts.part] || PARTS[0];
    var h1Block = opts.hideH1 ? '' : ('<h1>' + opts.h1 + '</h1>');
    var bgLayer = opts.chapterImg
      ? (
          '<img class="chapter-bg-img" src="./assets/img/' + esc(opts.chapterImg) + '" alt="' + esc(opts.chapterAlt || opts.topic) + '" loading="eager" />' +
          '<div class="chapter-scrim" aria-hidden="true"></div>'
        )
      : '';

    return (
      '<section id="s' + slideNum + '" class="' + cls + '" data-part="' + opts.part + '" data-id="' + esc(opts.id) + '">' +
        bgLayer +
        '<div class="kicker">' +
          '<span class="pt"><b>PART ' + esc(pt.code) + '</b> ' + esc(pt.name) + '</span>' +
          '<span>' + esc(opts.topic) + '</span>' +
        '</div>' +
        h1Block +
        '<div class="body">' + bodyHtml + '</div>' +
        '<footer class="deck-foot">' +
          '<span class="foot-tag">' + esc(opts.bannerTag) + '</span>' +
          '<span class="foot-text">' + esc(opts.bannerText) + '</span>' +
        '</footer>' +
      '</section>'
    );
  }

  function buildStopTableHtml(dayObj, badgeModClass) {
    var stops = (dayObj && Array.isArray(dayObj.stops)) ? dayObj.stops : [];
    var clsSuffix = badgeModClass ? ' ' + badgeModClass : '';
    var rows = stops.map(function (st, idx) {
      var transit = st.transitFromPrev && st.transitFromPrev.line ? st.transitFromPrev.line : '출발 기점';
      var dur = st.transitFromPrev && st.transitFromPrev.duration ? ' (' + st.transitFromPrev.duration + ')' : '';
      var activeCls = idx === 0 ? ' is-active' : '';
      return (
        '<tr class="stop-row' + activeCls + '" data-focus-stop="' + esc(st.id) + '" tabindex="0" role="button">' +
          '<td><span class="num-badge' + clsSuffix + '">' + esc(st.num || (idx + 1)) + '</span></td>' +
          '<td style="white-space:nowrap;font-weight:800;">' + esc(st.time) + '</td>' +
          '<td>' +
            '<strong>' + esc(st.name) + '</strong>' +
            '<div style="color:#6B665D;font-size:12px;">' + esc(transit + dur) + '</div>' +
          '</td>' +
        '</tr>'
      );
    }).join('');

    return (
      '<table class="stop-table">' +
        '<thead><tr><th>순번</th><th>시각</th><th>스톱 및 철도·도보 구간 (클릭 시 지도 포커스)</th></tr></thead>' +
        '<tbody>' + rows + '</tbody>' +
      '</table>'
    );
  }

  /* ========================================================================
   * 5 Editorial SVG Illustrations & Charts (All <text> effective >= 12px)
   * ======================================================================== */

  function buildKansaiCoverSvg() {
    var W = 560;
    var H = 560;
    var p = [];
    p.push('<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" height="100%" role="img" aria-label="오사카 교토 나라 간사이공항 3박 4일 광역 동선 개념도">');

    // Subtle map grid lines
    p.push('<line x1="60" y1="140" x2="500" y2="140" stroke="#E5DEC9" stroke-width="1" />');
    p.push('<line x1="60" y1="280" x2="500" y2="280" stroke="#E5DEC9" stroke-width="1" />');
    p.push('<line x1="60" y1="420" x2="500" y2="420" stroke="#E5DEC9" stroke-width="1" />');
    p.push('<line x1="170" y1="50" x2="170" y2="510" stroke="#E5DEC9" stroke-width="1" />');
    p.push('<line x1="340" y1="50" x2="340" y2="510" stroke="#E5DEC9" stroke-width="1" />');

    // Osaka Bay & landmass abstract silhouette
    p.push('<path d="M 40 470 Q 110 420 140 340 Q 165 280 135 220 Q 115 170 70 155 L 40 155 Z" fill="#EFEAE0" opacity="0.7" />');
    p.push('<text x="68" y="395" font-size="14.5" font-weight="700" fill="#6B665D">오사카만</text>');

    // Rail lines:
    // KIX (115, 480) -> Honmachi (210, 295) [Day1/4 indigo]
    p.push('<path d="M 115 478 Q 165 405 210 295" fill="none" stroke="#1E3A5F" stroke-width="3.5" stroke-dasharray="6 4" />');
    // Honmachi (210, 295) -> Umeda (218, 228) -> Kyoto (360, 92) [Day2 pine]
    p.push('<path d="M 210 295 L 218 228 Q 275 145 360 92" fill="none" stroke="#1F4E46" stroke-width="3.5" />');
    // Kyoto (360, 92) -> Fushimi (366, 148) -> Kiyomizu (418, 128)
    p.push('<path d="M 360 92 L 366 148 L 418 128" fill="none" stroke="#1F4E46" stroke-width="2.5" stroke-dasharray="4 3" />');
    // Honmachi (210, 295) -> Namba (212, 336) -> Kintetsu Nara (452, 336) [Day3 crimson]
    p.push('<path d="M 210 295 L 212 336 L 452 336" fill="none" stroke="#8C2332" stroke-width="3.5" />');
    // Return: Nara (452, 336) -> Tsuruhashi (296, 336) -> Harukas (242, 386) -> Honmachi
    p.push('<path d="M 296 336 L 242 386 L 210 295" fill="none" stroke="#8C2332" stroke-width="2.5" stroke-dasharray="4 3" />');

    // Hub nodes
    // Honmachi Hub
    p.push('<circle cx="210" cy="295" r="13" fill="#1C1B18" />');
    p.push('<circle cx="210" cy="295" r="5" fill="#FBF9F5" />');
    p.push('<text x="192" y="290" text-anchor="end" font-size="15.5" font-weight="900" fill="#1C1B18">혼마치 거점</text>');
    p.push('<text x="192" y="310" text-anchor="end" font-size="14" font-weight="700" fill="#6B665D">3박 연박</text>');

    // Umeda & Osaka Castle
    p.push('<circle cx="218" cy="228" r="7" fill="#1E3A5F" />');
    p.push('<text x="202" y="224" text-anchor="end" font-size="14.5" font-weight="800" fill="#1E3A5F">우메다</text>');
    p.push('<circle cx="290" cy="272" r="7" fill="#1E3A5F" />');
    p.push('<text x="304" y="277" font-size="14.5" font-weight="800" fill="#1E3A5F">오사카성</text>');

    // Namba / Harukas
    p.push('<circle cx="212" cy="336" r="7" fill="#1E3A5F" />');
    p.push('<text x="196" y="348" text-anchor="end" font-size="14.5" font-weight="800" fill="#1E3A5F">난바·도톤보리</text>');
    p.push('<circle cx="242" cy="386" r="7.5" fill="#8C2332" />');
    p.push('<text x="256" y="394" font-size="14.5" font-weight="800" fill="#8C2332">하루카스 300</text>');

    // KIX T2
    p.push('<circle cx="115" cy="478" r="9" fill="#3D4249" />');
    p.push('<text x="132" y="483" font-size="15" font-weight="900" fill="#3D4249">간사이공항 KIX T2</text>');
    p.push('<text x="132" y="503" font-size="14" font-weight="700" fill="#6B665D">난카이 공항급행 45분</text>');

    // Kyoto
    p.push('<circle cx="360" cy="92" r="9" fill="#1F4E46" />');
    p.push('<text x="360" y="64" text-anchor="middle" font-size="15.5" font-weight="900" fill="#1F4E46">교토역</text>');
    p.push('<text x="342" y="88" text-anchor="end" font-size="14" font-weight="700" fill="#1F4E46">신쾌속 29분</text>');

    p.push('<circle cx="418" cy="128" r="7" fill="#1F4E46" />');
    p.push('<text x="418" y="114" text-anchor="middle" font-size="14.5" font-weight="800" fill="#1F4E46">청수사</text>');
    p.push('<circle cx="366" cy="148" r="7" fill="#1F4E46" />');
    p.push('<text x="366" y="172" text-anchor="middle" font-size="14.5" font-weight="800" fill="#1F4E46">후시미 이나리</text>');

    // Nara
    p.push('<circle cx="452" cy="336" r="9" fill="#8C2332" />');
    p.push('<text x="452" y="314" text-anchor="middle" font-size="15.5" font-weight="900" fill="#8C2332">긴테쓰 나라역</text>');
    p.push('<text x="452" y="362" text-anchor="middle" font-size="14" font-weight="700" fill="#8C2332">도다이지 · 사슴공원</text>');

    // Legend top-left
    p.push('<text x="40" y="54" font-size="15" font-weight="900" fill="#1C1B18">3박 4일 방사형 철도 축</text>');
    p.push('<line x1="40" y1="74" x2="72" y2="74" stroke="#1E3A5F" stroke-width="3" />');
    p.push('<text x="80" y="79" font-size="14" font-weight="700" fill="#4A4740">1·4일차 오사카 · 공항</text>');
    p.push('<line x1="40" y1="98" x2="72" y2="98" stroke="#1F4E46" stroke-width="3" />');
    p.push('<text x="80" y="103" font-size="14" font-weight="700" fill="#4A4740">2일차 교토 (JR·게이한)</text>');
    p.push('<line x1="40" y1="122" x2="72" y2="122" stroke="#8C2332" stroke-width="3" />');
    p.push('<text x="80" y="127" font-size="14" font-weight="700" fill="#4A4740">3일차 나라 (긴테쓰 단일 왕복)</text>');

    p.push('</svg>');
    return p.join('');
  }

  function buildIcocaStackedSvg(budgets) {
    var rows = [
      {
        label: '성인 2명 (패스 미사용)',
        d1: 1970, d2: 2150, d3: 1850, d4: 1540,
        total: 7510, rec: 8000, recNote: '권장 8,000엔'
      },
      {
        label: '성인 2명 (1일차 주유패스)',
        d1: 1160, d2: 2150, d3: 1850, d4: 1540,
        total: 6700, rec: 7000, recNote: '권장 7,000엔'
      },
      {
        label: '어린이 2명 (만 11·9세 반값)',
        d1: 1010, d2: 1080, d3: 930, d4: 790,
        total: 3810, rec: 4000, recNote: '초기1,500+추가2,500'
      }
    ];
    if (Array.isArray(budgets) && budgets.length === 3) {
      rows[0].total = budgets[0].exact4DayTotalJpy || 7510;
      rows[0].rec = budgets[0].recommendedChargeJpy || 8000;
      rows[1].total = budgets[1].exact4DayTotalJpy || 6700;
      rows[1].rec = budgets[1].recommendedChargeJpy || 7000;
      rows[2].total = budgets[2].exact4DayTotalJpy || 3810;
      rows[2].rec = budgets[2].recommendedChargeJpy || 4000;
    }

    var W = 680;
    var H = 266;
    var left = 16;
    var barMaxW = 438;
    var maxVal = 8500;
    var segColors = ['#1E3A5F', '#1F4E46', '#8C2332', '#3D4249'];
    var segLabels = ['1일차', '2일차', '3일차', '4일차'];

    var svgParts = [];
    svgParts.push('<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" height="100%" role="img" aria-label="4일 누적 ICOCA 실교통비 스택 차트">');

    var lx = 16;
    for (var li = 0; li < 4; li++) {
      svgParts.push('<rect x="' + lx + '" y="8" width="13" height="13" rx="2" fill="' + segColors[li] + '" />');
      svgParts.push('<text x="' + (lx + 18) + '" y="20" font-size="13.5" font-weight="700" fill="#4A4740">' + segLabels[li] + '</text>');
      lx += 82;
    }
    svgParts.push('<line x1="360" y1="14" x2="386" y2="14" stroke="#1C1B18" stroke-width="2.5" stroke-dasharray="4 3" />');
    svgParts.push('<text x="392" y="19" font-size="13.5" font-weight="700" fill="#1C1B18">권장 충전 목표선</text>');

    var ticks = [0, 2000, 4000, 6000, 8000];
    for (var ti = 0; ti < ticks.length; ti++) {
      var tx = left + (ticks[ti] / maxVal) * barMaxW;
      svgParts.push('<line x1="' + tx.toFixed(1) + '" y1="36" x2="' + tx.toFixed(1) + '" y2="236" stroke="#DDD6C8" stroke-width="1" />');
      svgParts.push('<text x="' + tx.toFixed(1) + '" y="256" text-anchor="middle" font-size="13.5" font-weight="600" fill="#6B665D">' + fmtNum(ticks[ti]) + '엔</text>');
    }

    for (var ri = 0; ri < rows.length; ri++) {
      var r = rows[ri];
      var yBase = 48 + ri * 64;
      svgParts.push('<text x="' + left + '" y="' + yBase + '" font-size="14" font-weight="800" fill="#1C1B18">' + esc(r.label) + '</text>');

      var vals = [r.d1, r.d2, r.d3, r.d4];
      var curX = left;
      var barY = yBase + 8;
      var barH = 28;
      for (var si = 0; si < vals.length; si++) {
        var sw = (vals[si] / maxVal) * barMaxW;
        svgParts.push('<rect x="' + curX.toFixed(1) + '" y="' + barY + '" width="' + Math.max(2, sw - 1.5).toFixed(1) + '" height="' + barH + '" rx="3" fill="' + segColors[si] + '" />');
        if (sw >= 50) {
          svgParts.push('<text x="' + (curX + sw / 2).toFixed(1) + '" y="' + (barY + 19) + '" text-anchor="middle" font-size="13.5" font-weight="700" fill="#FBF9F5">' + fmtNum(vals[si]) + '</text>');
        }
        curX += sw;
      }

      var recX = left + (r.rec / maxVal) * barMaxW;
      svgParts.push('<line x1="' + recX.toFixed(1) + '" y1="' + (barY - 3) + '" x2="' + recX.toFixed(1) + '" y2="' + (barY + barH + 3) + '" stroke="#1C1B18" stroke-width="2.5" stroke-dasharray="4 3" />');

      var txtX = Math.max(curX, recX) + 10;
      svgParts.push('<text x="' + txtX.toFixed(1) + '" y="' + (barY + 12) + '" font-size="14" font-weight="900" fill="#1E3A5F">' + fmtNum(r.total) + '엔</text>');
      svgParts.push('<text x="' + txtX.toFixed(1) + '" y="' + (barY + 28) + '" font-size="13.5" font-weight="700" fill="#4A4740">' + esc(r.recNote) + '</text>');
    }

    svgParts.push('</svg>');
    return svgParts.join('');
  }

  function buildAmazingPassWaterfallSvg() {
    var items = [
      { label: '메트로 4회(810×2)', val: 1620, color: '#3D4249' },
      { label: '천수각(1,200×2)', val: 2400, color: '#1E3A5F' },
      { label: '고자부네(1,800×2)', val: 3600, color: '#1E3A5F' },
      { label: '츠텐카쿠(1,500×2)', val: 3000, color: '#1F4E46' },
      { label: '슬라이더(1,100×2)', val: 2200, color: '#1F4E46' },
      { label: '리버크루즈(2,000×2)', val: 4000, color: '#1E3A5F' }
    ];
    var W = 680;
    var H = 246;
    var barX = 166;
    var maxW = 390;
    var maxVal = 17500;
    var parts = [];
    parts.push('<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" height="100%" role="img" aria-label="오사카 주유패스 1일권 2인 손익 폭포 차트">');

    var cum = 0;
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var y = 10 + i * 26;
      var x = barX + (cum / maxVal) * maxW;
      var w = (it.val / maxVal) * maxW;
      parts.push('<text x="' + (barX - 10) + '" y="' + (y + 14) + '" text-anchor="end" font-size="13.5" font-weight="700" fill="#4A4740">' + esc(it.label) + '</text>');
      parts.push('<rect x="' + x.toFixed(1) + '" y="' + y + '" width="' + w.toFixed(1) + '" height="18" rx="3" fill="' + it.color + '" />');
      parts.push('<text x="' + (x + w + 6).toFixed(1) + '" y="' + (y + 14) + '" font-size="13.5" font-weight="800" fill="#1C1B18">+' + fmtNum(it.val) + '엔</text>');
      cum += it.val;
    }

    parts.push('<line x1="16" y1="172" x2="664" y2="172" stroke="#DDD6C8" stroke-width="1.5" />');

    var wReg = (16820 / maxVal) * maxW;
    var wPass = (7000 / maxVal) * maxW;
    var wSave = (9820 / maxVal) * maxW;

    parts.push('<text x="' + (barX - 10) + '" y="196" text-anchor="end" font-size="13.5" font-weight="800" fill="#1C1B18">2인 정상가 합계</text>');
    parts.push('<rect x="' + barX + '" y="181" width="' + wReg.toFixed(1) + '" height="20" rx="3" fill="#3D4249" />');
    parts.push('<text x="' + (barX + wReg + 8).toFixed(1) + '" y="196" font-size="14" font-weight="900" fill="#1C1B18">16,820엔</text>');

    parts.push('<text x="' + (barX - 10) + '" y="229" text-anchor="end" font-size="13.5" font-weight="800" fill="#1C1B18">패스 비용 · 순절감</text>');
    parts.push('<rect x="' + barX + '" y="214" width="' + wPass.toFixed(1) + '" height="21" rx="3" fill="#6B665D" />');
    parts.push('<text x="' + (barX + wPass / 2).toFixed(1) + '" y="229" text-anchor="middle" font-size="13.5" font-weight="800" fill="#FBF9F5">7,000엔</text>');
    parts.push('<rect x="' + (barX + wPass + 3).toFixed(1) + '" y="214" width="' + wSave.toFixed(1) + '" height="21" rx="3" fill="#1F4E46" />');
    parts.push('<text x="' + (barX + wPass + 3 + wSave / 2).toFixed(1) + '" y="229" text-anchor="middle" font-size="13.5" font-weight="900" fill="#FBF9F5">+9,820엔 순절감</text>');

    parts.push('</svg>');
    return parts.join('');
  }

  function buildFoodBudgetSvg(foods) {
    var total = foods.length || 48;
    var cardCnt = 0;
    var recCnt = 0;
    var cashOnlyCnt = 0;
    var cityStats = {
      '오사카': { total: 0, card: 0, rec: 0, cash: 0 },
      '교토': { total: 0, card: 0, rec: 0, cash: 0 },
      '나라': { total: 0, card: 0, rec: 0, cash: 0 }
    };

    for (var i = 0; i < foods.length; i++) {
      var f = foods[i];
      var c = cityStats[f.city] || cityStats['오사카'];
      c.total++;
      var p = cleanStr(f.payment || '');
      if (p.indexOf('현금전용') !== -1) {
        cashOnlyCnt++;
        c.cash++;
      } else if (p.indexOf('현금 권장') !== -1) {
        recCnt++;
        c.rec++;
      } else {
        cardCnt++;
        c.card++;
      }
    }

    var W = 640;
    var H = 360;
    var parts = [];
    parts.push('<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" height="100%" role="img" aria-label="48곳 식당 결제수단 및 4일 실속 식비 분포">');

    parts.push('<text x="16" y="24" font-size="14.5" font-weight="900" fill="#1C1B18">6인 3박 4일 실속 식비 범위 (총 65,000–95,000엔)</text>');
    parts.push('<rect x="16" y="38" width="608" height="36" rx="4" fill="#EFEAE0" stroke="#DDD6C8" />');
    parts.push('<rect x="16" y="38" width="380" height="36" rx="4" fill="#1E3A5F" />');
    parts.push('<rect x="386" y="38" width="134" height="36" rx="3" fill="#1F4E46" />');
    parts.push('<text x="206" y="61" text-anchor="middle" font-size="13.5" font-weight="800" fill="#FBF9F5">현금 식비 배분 80,000엔 (1인 600–2,000엔대 중심)</text>');
    parts.push('<text x="453" y="61" text-anchor="middle" font-size="13.5" font-weight="800" fill="#FBF9F5">카드 병행</text>');
    parts.push('<text x="572" y="61" text-anchor="middle" font-size="13.5" font-weight="800" fill="#4A4740">최대 95k</text>');

    parts.push('<text x="16" y="106" font-size="14.5" font-weight="900" fill="#1C1B18">전체 48곳 결제수단 구성 (오사카 28 · 교토 10 · 나라 10)</text>');
    var barW = 608;
    var wCard = (cardCnt / total) * barW;
    var wRec = (recCnt / total) * barW;
    var wCash = (cashOnlyCnt / total) * barW;
    parts.push('<rect x="16" y="120" width="' + wCard.toFixed(1) + '" height="34" rx="4" fill="#1E3A5F" />');
    parts.push('<rect x="' + (16 + wCard + 2).toFixed(1) + '" y="120" width="' + Math.max(4, wRec - 2).toFixed(1) + '" height="34" rx="3" fill="#3D4249" />');
    parts.push('<rect x="' + (16 + wCard + wRec + 2).toFixed(1) + '" y="120" width="' + Math.max(8, wCash - 2).toFixed(1) + '" height="34" rx="3" fill="#8C2332" />');

    parts.push('<text x="' + (16 + wCard / 2).toFixed(1) + '" y="142" text-anchor="middle" font-size="13.5" font-weight="800" fill="#FBF9F5">카드·ICOCA 가능 ' + cardCnt + '곳 (' + Math.round((cardCnt / total) * 100) + '%)</text>');
    parts.push('<text x="' + (16 + wCard + wRec / 2).toFixed(1) + '" y="142" text-anchor="middle" font-size="13.5" font-weight="800" fill="#FBF9F5">권장 ' + recCnt + '</text>');

    parts.push('<rect x="16" y="166" width="13" height="13" rx="2" fill="#1E3A5F" />');
    parts.push('<text x="35" y="177" font-size="13.5" font-weight="700" fill="#4A4740">카드·ICOCA (' + cardCnt + '곳)</text>');
    parts.push('<rect x="190" y="166" width="13" height="13" rx="2" fill="#3D4249" />');
    parts.push('<text x="209" y="177" font-size="13.5" font-weight="700" fill="#4A4740">현금 권장 (' + recCnt + '곳)</text>');
    parts.push('<rect x="352" y="166" width="13" height="13" rx="2" fill="#8C2332" />');
    parts.push('<text x="371" y="177" font-size="13.5" font-weight="700" fill="#8C2332">현금전용 (' + cashOnlyCnt + '곳: 야에카츠·멘토안)</text>');

    parts.push('<text x="16" y="214" font-size="14.5" font-weight="900" fill="#1C1B18">도시별 매장 수 · 결제수단 구성</text>');
    var cities = [
      { key: '오사카', color: '#1E3A5F' },
      { key: '교토', color: '#1F4E46' },
      { key: '나라', color: '#8C2332' }
    ];
    for (var ci = 0; ci < cities.length; ci++) {
      var ck = cities[ci].key;
      var st = cityStats[ck];
      var cy = 230 + ci * 42;
      var cwCard = (st.card / 28) * 280;
      var cwRec = (st.rec / 28) * 280;
      var cwCash = (st.cash / 28) * 280;
      parts.push('<text x="16" y="' + (cy + 19) + '" font-size="14" font-weight="800" fill="#1C1B18">' + ck + ' (' + st.total + '곳)</text>');
      var bx = 128;
      if (cwCard > 0) {
        parts.push('<rect x="' + bx + '" y="' + cy + '" width="' + cwCard.toFixed(1) + '" height="25" rx="3" fill="' + cities[ci].color + '" />');
        bx += cwCard + 2;
      }
      if (cwRec > 0) {
        parts.push('<rect x="' + bx.toFixed(1) + '" y="' + cy + '" width="' + cwRec.toFixed(1) + '" height="25" rx="3" fill="#3D4249" />');
        bx += cwRec + 2;
      }
      if (cwCash > 0) {
        parts.push('<rect x="' + bx.toFixed(1) + '" y="' + cy + '" width="' + Math.max(10, cwCash).toFixed(1) + '" height="25" rx="3" fill="#8C2332" />');
        bx += Math.max(10, cwCash) + 2;
      }
      parts.push('<text x="' + (bx + 8).toFixed(1) + '" y="' + (cy + 17) + '" font-size="13.5" font-weight="700" fill="#4A4740">카드 ' + st.card + ' · 현금권장 ' + st.rec + ' · 현금전용 ' + st.cash + '</text>');
    }

    parts.push('</svg>');
    return parts.join('');
  }

  function buildCashAllocationSvg(cashPlan) {
    var allocs = (cashPlan && Array.isArray(cashPlan.allocations)) ? cashPlan.allocations : [
      { category: '현금전용 필수 입장권 · 사슴 센베이', amountJpy: 8000 },
      { category: 'ICOCA 현금 발급 · 추가 충전', amountJpy: 30000 },
      { category: '오사카부 숙박세 현장 정산', amountJpy: 7000 },
      { category: '현금전용 노포 · 시장 · 세탁기', amountJpy: 35000 },
      { category: '실속 식비 현금 결제분 (4일간)', amountJpy: 80000 },
      { category: '비상 예비비 · 소액 기념품', amountJpy: 40000 }
    ];
    var colors = ['#8C2332', '#1E3A5F', '#3D4249', '#1F4E46', '#1C1B18', '#6B665D'];
    var shortNames = [
      '현금전용 입장·센베이',
      'ICOCA 발급·충전',
      '오사카부 숙박세',
      '노포·시장·코인세탁',
      '실속 식비 (4일간)',
      '비상 예비비·기념품'
    ];
    var W = 640;
    var H = 266;
    var barX = 184;
    var maxW = 305;
    var maxAmt = 85000;
    var parts = [];
    parts.push('<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" height="100%" role="img" aria-label="공동 현금 200,000엔 6대 배분 차트">');

    parts.push('<text x="12" y="20" font-size="14" font-weight="900" fill="#1C1B18">공동 현금 200,000엔 (인천팀 100,000 + 부산팀 100,000엔)</text>');

    for (var i = 0; i < allocs.length; i++) {
      var amt = allocs[i].amountJpy || 0;
      var pct = Math.round((amt / 200000) * 1000) / 10;
      var y = 36 + i * 37;
      var w = (amt / maxAmt) * maxW;
      var col = colors[i % colors.length];
      var lbl = shortNames[i] || allocs[i].category;

      parts.push('<text x="' + (barX - 10) + '" y="' + (y + 17) + '" text-anchor="end" font-size="13.5" font-weight="800" fill="#1C1B18">' + esc(lbl) + '</text>');
      parts.push('<rect x="' + barX + '" y="' + y + '" width="' + w.toFixed(1) + '" height="24" rx="3" fill="' + col + '" />');
      parts.push('<text x="' + (barX + w + 8).toFixed(1) + '" y="' + (y + 16) + '" font-size="13.5" font-weight="900" fill="' + col + '">' + fmtNum(amt) + '엔 (' + pct + '%)</text>');
    }

    parts.push('</svg>');
    return parts.join('');
  }

  /* ========================================================================
   * Individual Slide Builders (S01 – S29)
   * ======================================================================== */

  function buildAllSlides() {
    var d = getData();
    var meta = d.meta || {};
    var guides = d.guides || {};
    var foods = d.foods || [];
    var fMap = buildFoodsMap();
    var qs = meta.quickSummary || {};
    var hotel = meta.hotel || {};
    var flights = meta.flights || [];

    var html = [];

    // S01: Editorial Typographic Cover
    html.push(slideWrap(1, {
      part: 0,
      id: 's01-cover',
      hideH1: true,
      topic: '6인 가족 여행 브리핑',
      h1: '2027 오사카 · 교토 · 나라 6인 가족 여행',
      bannerTag: '3박 4일 기준선',
      bannerText: '2027.01.15(금)–01.18(월) · 성인 4명 + 만 11·9세 어린이 2명 · 오사카 뷰 호텔 혼마치 3박 연박'
    }, (
      '<div class="s01-grid">' +
        '<div class="s01-left">' +
          '<div>' +
            '<div class="s01-eyebrow">2027.01.15 (금) – 01.18 (월) · 3박 4일 가족 브리핑</div>' +
            '<h1 class="s01-title">2027 오사카 · 교토 · 나라<br /><em>6인 가족 여행</em></h1>' +
            '<p class="s01-sub">' + esc(meta.subtitle || '') + '</p>' +
          '</div>' +
          '<div class="s01-ledger">' +
            '<div class="s01-ledger-item">' +
              '<span>일정 · 인원</span>' +
              '<b>3박 4일 · 6인</b>' +
              '<small>성인 4명 + 만 11·9세 (어린이 반값)</small>' +
            '</div>' +
            '<div class="s01-ledger-item">' +
              '<span>공항 철도</span>' +
              '<b>편도 5,820엔</b>' +
              '<small>난카이 공항급행 + 미도스지선</small>' +
            '</div>' +
            '<div class="s01-ledger-item">' +
              '<span>공동 예산</span>' +
              '<b>현금 200,000엔</b>' +
              '<small>인천·부산 각 10만 엔 + 카드 병행</small>' +
            '</div>' +
            '<div class="s01-ledger-item">' +
              '<span>검증 자산</span>' +
              '<b>24 스톱 · 48 맛집</b>' +
              '<small>실사 81장 · 실제 철도·도보 동선</small>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="s01-right">' +
          '<div class="s01-svg-box">' + buildKansaiCoverSvg() + '</div>' +
          '<nav class="s01-index" aria-label="파트 목차 바로가기">' +
            PARTS.map(function (pt) {
              return (
                '<div class="s01-index-item" data-jump-part="' + pt.idx + '" role="button" tabindex="0">' +
                  '<b>' + esc(pt.code) + '</b>' +
                  '<span>' + esc(pt.name) + '</span>' +
                '</div>'
              );
            }).join('') +
          '</nav>' +
        '</div>' +
      '</div>'
    )));

    // S02: Overview Map + Hairline 4-Day Ledger & 3 Must-Checks
    var qsDays = qs.days || [];
    var mustChecks = qs.mustChecks || [];
    html.push(slideWrap(2, {
      part: 0,
      id: 's02-overview',
      topic: '전체 왕복 동선 총괄',
      h1: '혼마치 3박 거점으로 <em>오사카·교토·나라 24스톱</em>을 잇는다',
      bannerTag: '전체 동선',
      bannerText: '지도 상단 일차 필터(전체/1–4일)와 벡터·위성 전환으로 공항·호텔·교토·나라 왕복 실선을 확인합니다'
    }, (
      '<div class="split-map">' +
        '<div class="deck-map-slot" data-map-mode="overview"></div>' +
        '<div class="deck-map-side">' +
          '<div class="ed-col is-day1">' +
            '<div class="sec-hd"><h3 class="sec-title">4일간 핵심 왕복 루트</h3><span class="micro-tag is-indigo">24 스톱</span></div>' +
            '<table class="ed-table">' +
              '<thead><tr><th>일차</th><th>핵심 동선</th></tr></thead>' +
              '<tbody>' +
                qsDays.map(function (qd) {
                  return (
                    '<tr>' +
                      '<td style="white-space:nowrap;"><strong>' + esc(qd.badge) + '</strong><div style="font-size:12px;color:#6B665D;">' + esc(qd.title) + '</div></td>' +
                      '<td>' + esc(qd.route) + '</td>' +
                    '</tr>'
                  );
                }).join('') +
              '</tbody>' +
            '</table>' +
          '</div>' +
          '<div class="ed-band is-crimson" style="flex:1;">' +
            '<div class="sec-hd"><h3 class="sec-title">출발 전 3대 필수 체크</h3><span class="micro-tag is-crimson">절대 준수</span></div>' +
            '<ul class="ed-list is-crimson">' +
              mustChecks.map(function (mc) {
                return '<li><strong>' + esc(mc.title) + '</strong> — ' + esc(mc.detail) + '</li>';
              }).join('') +
            '</ul>' +
          '</div>' +
        '</div>' +
      '</div>'
    )));

    // S03: Flights Ribbon + Asymmetric Hotel Photos & Tax Split
    var accTax = guides.accommodationTax || [];
    html.push(slideWrap(3, {
      part: 1,
      id: 's03-hotel',
      topic: '항공 합류 · 혼마치 숙소',
      h1: 'KIX T2 합류 후 <em>오사카 뷰 호텔 혼마치 3박</em>으로 이동 시간을 줄인다',
      bannerTag: '숙소 거점',
      bannerText: '난바·우메다 각 2정거장(4분) 정중앙 거점 · 캐리어 이동 시 7번/2번 엘리베이터와 아동 실내복 지참 필수'
    }, (
      '<div class="stack-v" style="flex:1;min-height:0;">' +
        '<div class="s03-flights">' +
          flights.map(function (fl) {
            return (
              '<div class="s03-flight-item">' +
                '<div class="s03-flight-head"><b>' + esc(fl.team) + '</b><strong>' + esc(fl.outbound) + '</strong></div>' +
                '<div class="s03-flight-note">귀국: ' + esc(fl.inbound) + ' · ' + esc(fl.note) + '</div>' +
              '</div>'
            );
          }).join('') +
        '</div>' +
        '<div class="s03-main">' +
          '<div class="stack-v">' +
            '<div class="s03-photos">' +
              photoCardHtml('hotel_honmachi_ext.jpg', '오사카 뷰 호텔 혼마치 외관', '3박 거점') +
              photoCardHtml('hotel_honmachi_room.jpg', '마루 바닥 객실 · 115cm 잠옷', '체크인 15:00') +
            '</div>' +
            '<div class="ed-col is-day1" style="flex:1;">' +
              '<ul class="ed-list">' +
                '<li><strong>공항철도 · ELV:</strong> 난카이 공항급행+미도스지선(6인 편도 5,820엔 / 왕복 11,640엔) · 캐리어 7번(가든시티) 또는 2번 ELV(4번 출구 계단)</li>' +
                '<li><strong>잠옷 · 세탁:</strong> 성인 115cm 원피스형만 비치(아동 실내복 지참) · 6F/17F 코인세탁건조기 각 2대</li>' +
                '<li><strong>편의 · 짐보관:</strong> 24시 무료 짐보관 · 5F 전자레인지 · 12F 제빙기/정수기 · 도보 2–4분 편의점</li>' +
              '</ul>' +
            '</div>' +
          '</div>' +
          '<div class="stack-v">' +
            '<div class="ed-col is-day1">' +
              '<div class="sec-hd"><h3 class="sec-title">오사카부 숙박세 (2025.09 개정)</h3><span class="micro-tag is-slate">현장 정산</span></div>' +
              '<table class="ed-table">' +
                '<thead><tr><th>1인 1박 순수 객실요금 구간</th><th class="num">세액</th></tr></thead>' +
                '<tbody>' +
                  accTax.map(function (tx) {
                    return '<tr><td>' + esc(tx.bracket) + '</td><td class="num"><strong>' + esc(tx.tax) + '</strong></td></tr>';
                  }).join('') +
                '</tbody>' +
              '</table>' +
            '</div>' +
            '<div class="ed-band is-indigo" style="flex:1;">' +
              '<div class="sec-hd"><h3 class="sec-title">숙소 운영 체크 (' + esc(hotel.phone || '+81-6-6261-5111') + ')</h3></div>' +
              '<ul class="ed-list">' +
                '<li><strong>장점:</strong> 마루 바닥 객실 청결, 조용한 오피스 구역, 난바·우메다 각 4분 직결</li>' +
                '<li><strong>유의:</strong> 표준 객실(약 15㎡)이므로 침대 하단 수납 활용, 1층 직결 편의점 없음</li>' +
              '</ul>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>'
    )));

    // S04: ICOCA Photo-Top Matrix + Stacked Chart Split
    var icocaCmp = guides.icocaComparison || [];
    var icocaBud = guides.icocaBudgets || [];
    html.push(slideWrap(4, {
      part: 1,
      id: 's04-icoca',
      topic: 'ICOCA 3갈래 & 4일 실교통비',
      h1: '아이폰·안드로이드·어린이 <em>3갈래 발급</em>으로 공항 대기를 줄인다',
      bannerTag: 'ICOCA 기준',
      bannerText: '어린이 ICOCA 대리발급(여권 2개+4,000엔) 후 초기 1,500+추가 2,500엔 충전 · 환불 공식: 잔액 - 220엔 + 보증금 500엔'
    }, (
      '<div class="split-2">' +
        '<div class="stack-v">' +
          '<div class="s04-photos">' +
            photoCardHtml('kix_terminal.jpg', 'KIX T2 → 무료 셔틀(7–10분) → 공항역 2층', '합류') +
            photoCardHtml('nankai_train.jpg', '난카이 공항급행 45분 (특급권 0원)', '전 구간 반값') +
          '</div>' +
          '<div class="ed-col is-day1" style="flex:1;">' +
            '<div class="sec-hd"><h3 class="sec-title">단말기 · 연령별 3갈래 발급 매트릭스</h3><span class="micro-tag is-indigo">전 구간 반값</span></div>' +
            '<table class="ed-table">' +
              '<thead><tr><th>대상</th><th>발급 위치 · 방법</th><th>초기 비용 · 대기</th></tr></thead>' +
              '<tbody>' +
                icocaCmp.map(function (c) {
                  var shortTarget = c.id === 'adult-iphone' ? '성인 · 아이폰' : c.id === 'adult-android' ? '성인 · 안드로이드' : '만 11·9세 어린이 2명';
                  var shortWhere = c.id === 'adult-iphone' ? '한국 Apple 지갑(+) 사전 발급' : c.id === 'adult-android' ? 'KIX 2층 한국어 자동발매기' : 'KIX 2층 JR 미도리노마도구치 대리발급';
                  var shortCost = c.id === 'adult-iphone' ? '보증금 0엔 · 대기 0초' : c.id === 'adult-android' ? '현금 2,000엔 (보증500+잔액1,500)' : '여권2+현금 4,000엔 (대기 5–20분)';
                  return (
                    '<tr>' +
                      '<td><strong>' + esc(shortTarget) + '</strong></td>' +
                      '<td>' + esc(shortWhere) + '</td>' +
                      '<td>' + esc(shortCost) + '</td>' +
                    '</tr>'
                  );
                }).join('') +
              '</tbody>' +
            '</table>' +
            '<p style="font-size:12px;color:#4A4740;margin-top:8px;">대기 30분 초과 시 난카이 자판기 어린이 종이표(490엔×2)로 난바 이동 후 시내 JR역 발급 · 아이폰 현대 VISA 거절 주의(Suica 대안)</p>' +
          '</div>' +
        '</div>' +
        '<div class="ed-col is-day1 stack-v">' +
          '<div class="sec-hd"><h3 class="sec-title">4일간 1인 실교통비 누적 &amp; 권장 충전 목표</h3><span class="micro-tag is-slate">7,510 / 6,700 / 3,810엔</span></div>' +
          '<div class="chart-box" style="flex:none;height:262px;">' + buildIcocaStackedSvg(icocaBud) + '</div>' +
          '<div class="ed-band is-indigo" style="flex:1;">' +
            '<ul class="ed-list">' +
              '<li><strong>성인 2명 (패스 미사용):</strong> 실비 7,510엔 (1,970+2,150+1,850+1,540) → 권장 8,000엔</li>' +
              '<li><strong>성인 2명 (1일차 패스):</strong> 실비 6,700엔 (1,160+2,150+1,850+1,540) → 권장 7,000엔</li>' +
              '<li><strong>어린이 2명 (반값):</strong> 실비 3,810엔 (1,010+1,080+930+790) → 초기 1,500+추가 2,500엔</li>' +
            '</ul>' +
          '</div>' +
        '</div>' +
      '</div>'
    )));

    // S05: Day 1 Full-Bleed Photo Chapter Spread
    html.push(slideWrap(5, {
      part: 2,
      id: 's05-day1-cover',
      chapterImg: 'osaka_castle.jpg',
      chapterAlt: '오사카성 천수각',
      hideH1: true,
      topic: 'DAY 01 (금) · 2027.01.15',
      h1: 'DAY 01 (금) · 오사카 시내 순환',
      bannerTag: '1일차 기준선',
      bannerText: '삼촌·숙모 2인만 주유패스 1일권(3,500엔×2) 사용 · 4인 체험팀과 2인 산책팀의 효율적 분담'
    }, (
      '<div class="chapter-wrap">' +
        '<div>' +
          '<div class="chapter-kicker-num">CHAPTER 01 · FRIDAY IN OSAKA</div>' +
          '<h1 class="chapter-title">1일차 (금)<br />오사카 시내 순환</h1>' +
          '<p class="chapter-lead">간사이공항 합류부터 우츠보 브런치, 오사카성 4인·2인 분담, 금요일 무료 타워 슬라이더, 도톤보리 야경 크루즈까지 시계방향으로 완주합니다.</p>' +
        '</div>' +
        '<div class="chapter-anchors">' +
          '<div class="chapter-anchor"><b>11:20</b><span>혼마치 짐보관</span><small>공항급행 + 미도스지 4분</small></div>' +
          '<div class="chapter-anchor"><b>11:30</b><span>우츠보공원 브런치</span><small>CHALLENGER 88 소파석</small></div>' +
          '<div class="chapter-anchor"><b>13:00</b><span>오사카성 4인 / 2인</span><small>천수각·고자부네 / 정원</small></div>' +
          '<div class="chapter-anchor"><b>15:30</b><span>츠텐카쿠 · 슬라이더</span><small>금요일 주유패스 무료</small></div>' +
          '<div class="chapter-anchor"><b>17:15</b><span>도톤보리 · 신사이바시</span><small>4인 크루즈 / 2인 카페</small></div>' +
        '</div>' +
      '</div>'
    )));

    // S06: Day 1 Map + 7-Stop Interactive Ledger
    var day1 = getDay('day1');
    html.push(slideWrap(6, {
      part: 2,
      id: 's06-day1-map',
      topic: '1일차 (금) 실제 철도·도보 동선',
      h1: '금요일 주유패스로 <em>오사카성·츠텐카쿠·도톤보리</em>를 시계방향 완주한다',
      bannerTag: '1일차 동선',
      bannerText: '각 스톱 행을 클릭하면 지도 위 실제 철도·도보 구간과 베콘 주행을 즉시 확인할 수 있습니다'
    }, (
      '<div class="split-map">' +
        '<div class="deck-map-slot" data-map-mode="day1"></div>' +
        '<div class="deck-map-side">' +
          '<div class="ed-col is-day1" style="flex:1;overflow:hidden;">' + buildStopTableHtml(day1, '') + '</div>' +
          '<div class="ed-band is-indigo">' +
            '<ul class="ed-list">' +
              '<li><strong>QRtto 규칙:</strong> 1분 자동 갱신(스크린샷 불가) · 데이터 및 보조배터리 2개 필수</li>' +
              '<li><strong>당일 교환:</strong> 고자부네 선착장 · 츠텐카쿠 1F · 리버크루즈 매표소 시간권 교환</li>' +
            '</ul>' +
          '</div>' +
        '</div>' +
      '</div>'
    )));

    // S07: Amazing Pass Waterfall SVG + Matrix Left / 1+2 Photo Collage Right
    var passRowsConcise = [
      { stop: '시내 메트로 4회', pass: '패스 무료 (810엔 절감)', child: '어린이 ICOCA 합계 420엔', other: 'ICOCA 810엔' },
      { stop: '오사카성 천수각', pass: '패스 무료 (정상 1,200엔)', child: '여권 제시 무료 (0엔)', other: '정원 300엔 · 매화림 무료' },
      { stop: '고자부네 놀잇배', pass: '패스 무료 (시간권 교환)', child: '선착장 결제 각 900엔', other: '미탑승 (정원 산책)' },
      { stop: '츠텐카쿠 · 슬라이더', pass: '1F 시간권 교환 무료', child: '전망 800 + 슬라이더 600엔', other: '전망 1,500엔 또는 산책' },
      { stop: '톤보리 리버크루즈', pass: '패스 무료 (정상 2,000엔)', child: '매표소 결제 각 500엔', other: '강변 카페 휴식' }
    ];
    html.push(slideWrap(7, {
      part: 2,
      id: 's07-day1-pass',
      topic: '주유패스 손익 & 오전·오사카성 분담',
      h1: '삼촌·숙모 2인만 주유패스 구매 시 <em>+9,820엔 순절감</em>이 발생한다',
      bannerTag: '패스 전략',
      bannerText: '어린이 2인은 천수각 무료(여권 제시)·메트로 4회 420엔으로 패스 미구매가 훨씬 유리합니다'
    }, (
      '<div class="split-2">' +
        '<div class="ed-col is-day1 stack-v">' +
          '<div class="sec-hd"><h3 class="sec-title">삼촌·숙모 2인 주유패스 손익 (7,000 vs 16,820엔)</h3><span class="micro-tag is-pine">+9,820엔</span></div>' +
          '<div class="chart-box" style="flex:none;height:244px;">' + buildAmazingPassWaterfallSvg() + '</div>' +
          '<table class="ed-table">' +
            '<thead><tr><th>시설·이동</th><th>패스 2인</th><th>어린이 2인</th><th>기타 성인 2인</th></tr></thead>' +
            '<tbody>' +
              passRowsConcise.map(function (r) {
                return (
                  '<tr>' +
                    '<td><strong>' + esc(r.stop) + '</strong></td>' +
                    '<td>' + esc(r.pass) + '</td>' +
                    '<td>' + esc(r.child) + '</td>' +
                    '<td>' + esc(r.other) + '</td>' +
                  '</tr>'
                );
              }).join('') +
            '</tbody>' +
          '</table>' +
        '</div>' +
        '<div class="s07-collage">' +
          '<div class="s07-top-photo">' +
            photoCardHtml('utsubo_park.jpg', '우츠보공원 첫 식사 · CAFE CHALLENGER 88', '11:30', 'height:100%;') +
          '</div>' +
          '<div class="s07-bottom-photos">' +
            photoCardHtml('castle_gozabune.jpg', '고자부네 놀잇배 20분', '시간권 교환') +
            photoCardHtml('castle_plum.jpg', '동쪽 매화림 · 정원', '2인 산책') +
          '</div>' +
          '<div class="ed-band is-indigo" style="flex:1;">' +
            '<ul class="ed-list">' +
              '<li><strong>11:30 우츠보공원:</strong> CAFE CHALLENGER 88(6인 소파석) 브런치 후 주오선 5분 이동</li>' +
              '<li><strong>4인 체험팀(삼촌·숙모+아이2):</strong> 고자부네 선착장 시간권 먼저 확보 → 천수각 → 황금 놀잇배</li>' +
              '<li><strong>2인 산책팀:</strong> 금요일 개방 니시노마루 정원(성인 300엔) + 동쪽 매화림(무료) 후 15:00 합류</li>' +
            '</ul>' +
          '</div>' +
        '</div>' +
      '</div>'
    )));

    // S08: Locked 3-Band Panoramic Gallery (Tsutenkaku + Dotonbori + Shinsaibashi)
    html.push(slideWrap(8, {
      part: 2,
      id: 's08-day1-pm',
      topic: '1일차 오후·야간 · 츠텐카쿠 & 도톤보리',
      h1: '금요일 타워 슬라이더 <em>패스 무료</em>와 도톤보리 4인·2인 분담으로 완성한다',
      bannerTag: '1일차 야간',
      bannerText: '551 고기만두는 현지 취식 전용 · 20:30 호텔 복귀 체크인 시 숙박세 정산 및 내일 08:00 준비'
    }, (
      '<div class="s08-stack">' +
        '<div class="s08-top-pano">' +
          photoCardHtml('tsutenkaku.jpg', '츠텐카쿠 · 신세카이', '15:30') +
          photoCardHtml('tsuten_5f.jpg', '5F 황금 전망대 (파노라마)', '시간권') +
          photoCardHtml('tsuten_rf.jpg', '옥상 특별야외전망대 (텐보 파라다이스)', '통합권') +
        '</div>' +
        '<div class="s08-mid-brief">' +
          '<div class="ed-col is-day1">' +
            '<div class="sec-hd"><h3 class="sec-title">15:30 츠텐카쿠 · 타워 슬라이더 · 신세카이</h3><span class="micro-tag is-indigo">패스 무료</span></div>' +
            '<ul class="ed-list">' +
              '<li><strong>금요일 평일 특전:</strong> 삼촌·숙모 전망대(1,500엔) + 슬라이더(1,100엔) 모두 무료</li>' +
              '<li><strong>만 9·11세 어린이:</strong> 전망대 각 800엔 + 슬라이더 각 600엔 (120cm+ · 바지/운동화 필수)</li>' +
              '<li><strong>이용 수칙:</strong> 1F 매표소 당일 시간지정권 교환 필수 · 슬라이더 20:00 마감</li>' +
            '</ul>' +
          '</div>' +
          '<div class="ed-col is-day2">' +
            '<div class="sec-hd"><h3 class="sec-title">17:15 도톤보리 야경 · 신사이바시 북상</h3><span class="micro-tag is-pine">4인 / 2인</span></div>' +
            '<ul class="ed-list is-pine">' +
              '<li><strong>4인 크루즈팀:</strong> 돈키호테 앞 승선권 교환 · 20분 야경 크루즈 (아이 각 500엔)</li>' +
              '<li><strong>2인 강변 카페팀:</strong> TSUTAYA 스타벅스 2F 또는 1934년 노포 마루후쿠 커피 휴식</li>' +
              '<li><strong>저녁 · 복귀:</strong> 쿠라스시 도착 즉시 대기표 발권 → 신사이바시 북상(1.0–1.2km) → 20:30 복귀</li>' +
            '</ul>' +
          '</div>' +
        '</div>' +
        '<div class="s08-bot-strip">' +
          photoCardHtml('dotonbori.jpg', '톤보리 리버크루즈', '4인 탑승') +
          photoCardHtml('dotonbori_cafe.jpg', '도톤보리 강변 카페', '2인 휴식') +
          photoCardHtml('shinsaibashi.jpg', '신사이바시스지 아케이드', '20:30 복귀') +
        '</div>' +
      '</div>'
    )));

    // S09: Day 2 Full-Bleed Photo Chapter Spread
    html.push(slideWrap(9, {
      part: 3,
      id: 's09-day2-cover',
      chapterImg: 'kiyomizu.jpg',
      chapterAlt: '교토 청수사 국보 본당 무대',
      hideH1: true,
      topic: 'DAY 02 (토) · 2027.01.16',
      h1: 'DAY 02 (토) · 교토 핵심 · 우메다',
      bannerTag: '2일차 기준선',
      bannerText: '토요일 08:00 조기 출발로 후시미 이나리 혼잡 전 선점 · 청수사 매표소 6인 2,400엔 현금전용'
    }, (
      '<div class="chapter-wrap">' +
        '<div>' +
          '<div class="chapter-kicker-num">CHAPTER 02 · SATURDAY IN KYOTO &amp; UMEDA</div>' +
          '<h1 class="chapter-title">2일차 (토)<br />교토 핵심 · 우메다</h1>' +
          '<p class="chapter-lead">토요일 08:00 정각 출발로 후시미 이나리를 한산하게 돌고, 게이한 열차로 청수사·산넨자카·니시키 시장·교토역 LED 실내 경로를 거쳐 우메다 대관람차로 마무리합니다.</p>' +
        '</div>' +
        '<div class="chapter-anchors">' +
          '<div class="chapter-anchor"><b>08:00</b><span>호텔 → JR 우메다</span><small>미도스지 4분 + 신쾌속 29분</small></div>' +
          '<div class="chapter-anchor"><b>09:00</b><span>후시미 이나리</span><small>오쿠샤 왕복 · 무료</small></div>' +
          '<div class="chapter-anchor"><b>11:10</b><span>청수사 · 산넨자카</span><small>6인 2,400엔 현금전용</small></div>' +
          '<div class="chapter-anchor"><b>13:15</b><span>니시키 · 교토역</span><small>보행취식 금지 · 10F 스카이웨이</small></div>' +
          '<div class="chapter-anchor"><b>17:30</b><span>우메다 HEP FIVE</span><small>6인 6,000엔 · 대관람차</small></div>' +
        '</div>' +
      '</div>'
    )));

    // S10: Day 2 Map + 7-Stop Interactive Ledger
    var day2 = getDay('day2');
    html.push(slideWrap(10, {
      part: 3,
      id: 's10-day2-map',
      topic: '2일차 (토) 실제 철도·도보 동선',
      h1: '토요일 08시 출발로 <em>후시미·청수사·교토역·우메다</em>를 12시간에 잇는다',
      bannerTag: '2일차 동선',
      bannerText: 'JR 신쾌속(29분) + JR 나라선 보통(5분) + 게이한(240엔) + 가라스마선(3분)으로 추위와 혼잡을 회피합니다'
    }, (
      '<div class="split-map">' +
        '<div class="deck-map-slot" data-map-mode="day2"></div>' +
        '<div class="deck-map-side">' +
          '<div class="ed-col is-day2" style="flex:1;overflow:hidden;">' + buildStopTableHtml(day2, 'd2') + '</div>' +
          '<div class="ed-band is-pine">' +
            '<ul class="ed-list is-pine">' +
              '<li><strong>열차 주의:</strong> JR 교토→이나리는 반드시 보통 열차 이용 (미야코지 쾌속 무정차)</li>' +
              '<li><strong>현금 준비:</strong> 청수사 6인 2,400엔 현금전용 · 게이한 본선 편도 성인 240엔 (2025.10 개정)</li>' +
            '</ul>' +
          '</div>' +
        '</div>' +
      '</div>'
    )));

    // S11: Top 4-Step Flow Ribbon + Bottom 3-Photo L-Triptych & Rules
    html.push(slideWrap(11, {
      part: 3,
      id: 's11-day2-am',
      topic: '2일차 오전 · 후시미 이나리 & 청수사',
      h1: '오전 9시 <em>오쿠샤 왕복</em> 후 게이한으로 청수사 <em>현금 2,400엔</em>을 통과한다',
      bannerTag: '오전 핵심',
      bannerText: '청수사 매표소 100% 현금전용(6인 2,400엔) · 토요일 10시 혼잡 피크 직전 후시미 이나리 선점'
    }, (
      '<div class="stack-v" style="flex:1;min-height:0;">' +
        '<div class="flow-ribbon-4">' +
          '<div class="flow-ribbon-step"><b>01 · 08:00</b><strong>호텔 → JR 우메다</strong><p>미도스지 4분 + 신쾌속 29분</p></div>' +
          '<div class="flow-ribbon-step"><b>02 · 09:00</b><strong>후시미 이나리</strong><p>오쿠샤 왕복 30–45분 · 무료</p></div>' +
          '<div class="flow-ribbon-step"><b>03 · 10:40</b><strong>게이한 → 차완자카</strong><p>후시미이나리→기요미즈고조 240엔</p></div>' +
          '<div class="flow-ribbon-step"><b style="color:#8C2332;">04 · 11:10</b><strong>청수사 · 산넨자카</strong><p>6인 2,400엔 현금전용 · 내리막</p></div>' +
        '</div>' +
        '<div class="s11-bottom">' +
          '<div class="ed-col is-day2 stack-v">' +
            '<div class="sec-hd"><h3 class="sec-title">오전 현장 주의 &amp; 우천·한파 대안</h3><span class="micro-tag is-pine">필수 코스</span></div>' +
            '<ul class="ed-list is-pine" style="gap:10px;">' +
              '<li><strong>후시미 이나리:</strong> 토요일 10시 혼잡 전 오쿠샤(오모카루이시)까지만 산뜻하게 왕복 후 이나후쿠 유부초밥·우동 휴식</li>' +
              '<li><strong>지슈신사 폐문:</strong> 경내 지슈신사는 보존수리 폐문이나 본당 무대·오토와 폭포는 100% 정상 관람</li>' +
              '<li><strong>청수사 현금전용:</strong> 성인 500엔×4 + 만 9·11세 200엔×2 = 6인 2,400엔 (카드·QR 결제 불가)</li>' +
              '<li><strong>실내 대안 · 식사:</strong> 한파·우천 시 산주산겐도(게이한 시치조 도보 7분, 600/300엔) · 산넨자카 내리막 히사고 오야코동</li>' +
            '</ul>' +
            '<div class="ed-band is-pine" style="margin-top:auto;">' +
              '<p style="font-size:12.5px;color:#1C1B18;line-height:1.45;"><strong>이동 팁:</strong> 차완자카 오르막은 경사가 완만하고 상점이 한적해 가족 6인 도보에 적합합니다. 하산 시 산넨자카–니넨자카–야사카 신사로 이어집니다.</p>' +
            '</div>' +
          '</div>' +
          '<div class="s11-triptych">' +
            '<div class="s11-triptych-top">' +
              photoCardHtml('fushimi.jpg', '후시미 이나리 센본토리이', '09:00 무료', 'height:100%;') +
            '</div>' +
            '<div class="s11-triptych-bot">' +
              photoCardHtml('sannenzaka.jpg', '산넨자카 · 니넨자카 돌길', '완만 내리막') +
              photoCardHtml('sanjusangendo.jpg', '산주산겐도 (실내 대안)', '600/300엔') +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>'
    )));

    // S12: Portrait-Left Feature (Nishiki 900x1200) + Rules + 2x2 Landscape Grid
    html.push(slideWrap(12, {
      part: 3,
      id: 's12-day2-pm',
      topic: '2일차 오후 · 니시키 · 교토역 · 우메다',
      h1: '니시키 <em>보행 취식 금지</em>와 교토역 실내 LED를 거쳐 <em>우메다 대관람차</em>에 오른다',
      bannerTag: '야간 체크',
      bannerText: '2일차 밤 숙소 복귀 후 내일 아베노 하루카스 300 전날 웹 e티켓(6인 9,540엔) 구매 완료 확인 필수'
    }, (
      '<div class="s12-grid">' +
        '<div class="s12-portrait">' +
          photoCardHtml('nishiki.jpg', '니시키 시장 (보행 취식 금지 · 가게 앞 시식)', '13:15', 'height:100%;') +
        '</div>' +
        '<div class="stack-v" style="justify-content:center;">' +
          '<div class="ed-col is-day2">' +
            '<div class="sec-hd"><h3 class="sec-title">오후 · 야간 3구간 타임라인</h3><span class="micro-tag is-pine">실내 중심</span></div>' +
            '<ul class="ed-list is-pine" style="gap:9px;">' +
              '<li><strong>13:15 니시키 시장·산조:</strong> 보행 취식(걸으며 먹기) 공식 금지 → 가게 앞 시식 · 시조역 3분</li>' +
              '<li><strong>15:20 교토역 빌딩:</strong> 171단 대계단 LED(15:00–22:00) + 10F 스카이웨이 무료 관람</li>' +
              '<li><strong>17:30 우메다 야경:</strong> JR 신쾌속 29분 복귀 → HEP FIVE 대관람차(6인 6,000엔 · 냉난방)</li>' +
              '<li><strong>저녁 · 무료 휴식:</strong> 루쿠아 11F 카제노히로바 무료 · 제3빌딩 부도테이·LINKS 다지마야</li>' +
            '</ul>' +
          '</div>' +
          '<div class="ed-band is-crimson">' +
            '<div class="sec-hd"><h3 class="sec-title">교토역 공사 &amp; 내일 e티켓 확인</h3><span class="micro-tag is-crimson">자정 전</span></div>' +
            '<ul class="ed-list is-crimson">' +
              '<li><strong>옥상 대공광장 폐쇄:</strong> 2026.11.27–2031년 겨울 공사 폐쇄 (10F 스카이웨이 정상)</li>' +
              '<li><strong>하루카스 e티켓:</strong> 내일 전망대 전날 웹 e티켓(1,980×4+810×2 = 9,540엔) 오늘 밤 완료</li>' +
            '</ul>' +
          '</div>' +
        '</div>' +
        '<div class="s12-quad">' +
          photoCardHtml('kyoto_station.jpg', '교토역 대계단 LED·스카이웨이', '무료 실내') +
          photoCardHtml('kyoto_tower.jpg', '교토 타워', '15:20') +
          photoCardHtml('hepfive.jpg', 'HEP FIVE', '6인 6,000엔') +
          photoCardHtml('umeda.jpg', '우메다 야경', '20:45 복귀') +
        '</div>' +
      '</div>'
    )));

    // S13: Day 3 Full-Bleed Photo Chapter Spread
    html.push(slideWrap(13, {
      part: 4,
      id: 's13-day3-cover',
      chapterImg: 'todaiji.jpg',
      chapterAlt: '나라 도다이지 대불전',
      hideH1: true,
      topic: 'DAY 03 (일) · 2027.01.17',
      h1: 'DAY 03 (일) · 나라 단일 왕복 · 하루카스 300',
      bannerTag: '3일차 기준선',
      bannerText: '긴테쓰 나라역 단일 왕복(39분) + 쓰루하시 5분 JR 환승으로 17:11 하루카스 일몰과 야경을 맞춘다'
    }, (
      '<div class="chapter-wrap">' +
        '<div>' +
          '<div class="chapter-kicker-num">CHAPTER 03 · SUNDAY IN NARA &amp; HARUKAS 300</div>' +
          '<h1 class="chapter-title">3일차 (일)<br />나라 · 하루카스 300</h1>' +
          '<p class="chapter-lead">긴테쓰 나라선 단일 왕복으로 동선을 단순화하고, 도다이지 대불전(현금 4,000엔)·등롱숲·나라마치 산책 뒤 쓰루하시 5분 환승으로 17:11 오사카 일몰을 맞습니다.</p>' +
        '</div>' +
        '<div class="chapter-anchors">' +
          '<div class="chapter-anchor"><b>09:00</b><span>혼마치 → 난바</span><small>긴테쓰 나라선 39분 직통</small></div>' +
          '<div class="chapter-anchor"><b>10:45</b><span>버스터미널 · 사슴</span><small>2F 난방휴게 · 3F 무료전망</small></div>' +
          '<div class="chapter-anchor"><b>11:20</b><span>도다이지 · 니가츠도</span><small>대불전 4,000엔 현금전용</small></div>' +
          '<div class="chapter-anchor"><b>13:20</b><span>등롱숲 · 나라마치</span><small>가스가 · 격자의 집 무료</small></div>' +
          '<div class="chapter-anchor"><b>16:45</b><span>하루카스 300 일몰</span><small>쓰루하시 5분 · 17:11 일몰</small></div>' +
        '</div>' +
      '</div>'
    )));

    // S14: Day 3 Map + 6-Stop Interactive Ledger
    var day3 = getDay('day3');
    html.push(slideWrap(14, {
      part: 4,
      id: 's14-day3-map',
      topic: '3일차 (일) 실제 철도·도보 동선',
      h1: '긴테쓰 나라선 단일 왕복과 <em>쓰루하시 5분 환승</em>으로 하루카스 일몰을 맞춘다',
      bannerTag: '3일차 동선',
      bannerText: '긴테쓰 나라역 단일 왕복 후 쓰루하시역에서 JR 환상선 3정거장(5분) 환승으로 텐노지 하루카스 직결'
    }, (
      '<div class="split-map">' +
        '<div class="deck-map-slot" data-map-mode="day3"></div>' +
        '<div class="deck-map-side">' +
          '<div class="ed-col is-day3" style="flex:1;overflow:hidden;">' + buildStopTableHtml(day3, 'd3') + '</div>' +
          '<div class="ed-band is-crimson">' +
            '<ul class="ed-list is-crimson">' +
              '<li><strong>단일 거점 효율:</strong> 갈 때 난바→긴테쓰 나라 39분 / 올 때 쓰루하시 31–35분+JR 5분</li>' +
              '<li><strong>현금 · 티켓:</strong> 도다이지 대불전 6인 4,000엔 현금전용 + 하루카스 전날 e티켓 9,540엔</li>' +
            '</ul>' +
          '</div>' +
        '</div>' +
      '</div>'
    )));

    // S15: Day 3 AM Editorial Guide Left + Vertical Photo Duo Right
    html.push(slideWrap(15, {
      part: 4,
      id: 's15-day3-am',
      topic: '3일차 오전 · 나라 공원 · 도다이지 · 니가츠도',
      h1: '버스터미널 <em>무료 전망·난방 휴게</em> 후 도다이지 <em>현금 4,000엔</em>을 관람한다',
      bannerTag: '나라 현금 체크',
      bannerText: '도다이지 대불전(6인 4,000엔) · 사슴 센베이(200엔) 모두 100% 현금전용 · 고후쿠지 오층탑 공사 가림막(아수라상 정상)'
    }, (
      '<div class="s15-grid">' +
        '<div class="stack-v">' +
          '<div class="ed-col is-day3" style="flex:1;">' +
            '<div class="sec-hd"><h3 class="sec-title">긴테쓰 나라역 출발 도보 순환 동선</h3><span class="micro-tag is-crimson">단일 왕복</span></div>' +
            '<ul class="ed-list is-crimson" style="gap:10px;">' +
              '<li><strong>09:00 호텔 → 10:00 긴테쓰 나라역:</strong> 히가시무키 상점가 · 나카타니도 쑥떡 · 고토카 생딸기(현지 취식)</li>' +
              '<li><strong>10:45 나라 공원 버스터미널:</strong> 전 구역 무료 · 2F 난방 실내 휴게실 · 3F 옥상 와카쿠사야마 파노라마</li>' +
              '<li><strong>도다이지 대불전 (현금전용):</strong> 성인 800×4 + 어린이 400×2 = 6인 4,000엔 (동절기 08:00–17:00)</li>' +
              '<li><strong>니가츠도 회랑 · 센베이:</strong> 니가츠도 24시간 무료 조망 · 사슴 센베이 1묶음 200엔(다 주면 양손 펴기)</li>' +
            '</ul>' +
          '</div>' +
          '<div class="ed-band is-crimson">' +
            '<div class="sec-hd"><h3 class="sec-title">고후쿠지 오층탑 공사 안내 &amp; 시내버스 팁</h3><span class="micro-tag is-slate">현장 안내</span></div>' +
            '<ul class="ed-list is-crimson">' +
              '<li><strong>고후쿠지 오층탑:</strong> 2033–34년도까지 60m 공사 가림막 설치(경내 산책·국보관 아수라상 정상 관람)</li>' +
              '<li><strong>체력 절약 옵션:</strong> 역 앞 나라교통 버스(성인 250 / 어린이 130엔, ICOCA 가능)로 도다이지 앞 선이동</li>' +
            '</ul>' +
          '</div>' +
        '</div>' +
        '<div class="s15-duo">' +
          photoCardHtml('nara_deer.jpg', '나라 공원 사슴 · 센베이 200엔', '버스터미널 무료전망') +
          photoCardHtml('nigatsudo.jpg', '니가츠도 회랑 무료 전망', '오후 등롱숲 연계') +
        '</div>' +
      '</div>'
    )));

    // S16: Locked 3-Band Sunset & Panorama Spread (Kasuga, Naramachi, Harukas Ext + Obs)
    html.push(slideWrap(16, {
      part: 4,
      id: 's16-day3-pm',
      topic: '3일차 오후 · 등롱숲 · 나라마치 · 하루카스 300',
      h1: '무료 <em>등롱숲·나라마치</em> 산책 후 <em>17:11 오사카 일몰</em>에 맞춰 60층에 오른다',
      bannerTag: '야경 클라이맥스',
      bannerText: '16:45 도착 시 낮·17:11 일몰·야경 3단 전환 감상 · 마지막 밤 사후면세 물품 캐리어 상단 정리'
    }, (
      '<div class="s16-stack">' +
        '<div class="sunset-bar">' +
          '<div class="sunset-slot"><b>13:20 등롱숲 · 나라마치</b><span>가스가타이샤·우키미도·격자의 집 무료</span></div>' +
          '<div class="sunset-slot"><b>16:00 긴테쓰 → 쓰루하시</b><span>31–35분 + JR 환상선 5분 텐노지 직결</span></div>' +
          '<div class="sunset-slot"><b>16:45 · 17:11 오사카 일몰</b><span>하루카스 300 전날 e티켓 9,540엔 QR 직행</span></div>' +
          '<div class="sunset-slot"><b>18:00–20:30 야경 · 복귀</b><span>건물 내 저녁(동양정·호쿄쿠세이·진·후게츠)</span></div>' +
        '</div>' +
        '<div class="s16-mid">' +
          '<div class="ed-col is-day3">' +
            '<div class="sec-hd"><h3 class="sec-title">전날 웹 e티켓 &amp; 건물 내 저녁</h3><span class="micro-tag is-crimson">6인 9,540엔</span></div>' +
            '<ul class="ed-list is-crimson">' +
              '<li><strong>전날 웹 e티켓:</strong> 성인 1,980×4 + 만 9·11세 810×2 = 6인 9,540엔 (16F 매표소 무대기)</li>' +
              '<li><strong>건물 내 실속 저녁:</strong> 동양정 13F(17시 이후 예약) · 호쿄쿠세이 B2(1,180엔) · 회전초밥 진 · 후게츠</li>' +
              '<li><strong>체력 보호:</strong> 17:11 일몰 관람 후 건물 밖 이동 없이 타워 내 식당에서 바로 저녁 식사</li>' +
            '</ul>' +
          '</div>' +
          '<div class="stack-v" style="gap:6px;">' +
            '<div class="s16-mid-photos">' +
              photoCardHtml('kasuga.jpg', '가스가타이샤 석등롱 3,000기', '숲길 무료') +
              photoCardHtml('naramachi.jpg', '나라마치 격자의 집', '일요일 정상') +
              photoCardHtml('harukas_ext.jpg', '아베노 하루카스 300 외관', '16:45 도착') +
            '</div>' +
            '<p style="font-size:12px;color:#6B665D;">가스가타이샤 본전 외곽 석등롱 숲길·우키미도·격자의 집 모두 무료 관람 후 긴테쓰 나라역에서 쓰루하시행 급행 탑승</p>' +
          '</div>' +
        '</div>' +
        '<div class="s16-bot">' +
          photoCardHtml('harukas_obs.jpg', '하루카스 300 60층 · 17:11 일몰·야경 3단 전환', 'e티켓 9,540엔', 'height:210px;') +
          '<div class="ed-band is-crimson" style="display:flex;flex-direction:column;justify-content:center;">' +
            '<div class="sec-hd"><h3 class="sec-title">마지막 밤 짐 정리 &amp; 4일차 결정</h3><span class="micro-tag is-crimson">20:30 복귀</span></div>' +
            '<ul class="ed-list is-crimson">' +
              '<li><strong>사후면세 상단 정리:</strong> 2026.11 밀봉포장 폐지 · 공항 빨간불 검사 대비 면세품을 캐리어 상단에 배치</li>' +
              '<li><strong>가족 최종 합의:</strong> 내일 오전 A안(우메다 쇼핑) vs B안(난바·구로몬) 선택 후 13:45 출발 준비</li>' +
            '</ul>' +
          '</div>' +
        '</div>' +
      '</div>'
    )));

    // S17: Day 4 Map + A/B Switch + 4-Stop Dynamic Table
    var day4Init = getResolvedDay4();
    html.push(slideWrap(17, {
      part: 5,
      id: 's17-day4-map',
      topic: '4일차 (월) 오전 택1 & 공항 출국',
      h1: '체크아웃 후 <em>A안 우메다</em> 또는 <em>B안 난바·구로몬</em> 선택, 13:45 출발을 엄수한다',
      bannerTag: '4일차 동선',
      bannerText: 'A/B안 전환 시 지도 2번·3번 스톱 경로(우메다↔혼마치 vs 난바↔혼마치)와 S18 비교 화면이 실시간 동기화됩니다'
    }, (
      '<div class="split-map">' +
        '<div class="deck-map-slot" data-map-mode="day4"></div>' +
        '<div class="deck-map-side">' +
          '<div class="ab-switch interactive" role="group" aria-label="4일차 오전 코스 선택">' +
            '<button type="button" class="ab-btn is-active" data-day4-choice="A" aria-pressed="true">A안 · 우메다 쇼핑·런치</button>' +
            '<button type="button" class="ab-btn" data-day4-choice="B" aria-pressed="false">B안 · 난바·구로몬 시장</button>' +
          '</div>' +
          '<div class="ed-col is-day4" id="s17StopTableWrap">' + buildStopTableHtml(day4Init, 'd4') + '</div>' +
          '<div class="ed-band is-indigo" id="s17ChoiceSummary" style="flex:1;">' + buildS17ChoiceSummaryHtml(day4Init) + '</div>' +
        '</div>' +
      '</div>'
    )));

    // S18: Day 4 A/B Comparison + 3-Photo Strip + Departure Flow
    var mStop4 = (getDay('day4').stops || [])[1] || {};
    var opts4 = mStop4.day4Options || { A: {}, B: {} };
    html.push(slideWrap(18, {
      part: 5,
      id: 's18-day4-ab',
      topic: '오전 A/B안 상세 비교 & 귀국 타임라인',
      h1: '<em>4분 거점</em>으로 오전 쇼핑을 마치고 <em>15:00 KIX T2</em>에서 사후면세를 스캔한다',
      bannerTag: '출국 엄수',
      bannerText: '13:15 호텔 복귀·패킹 → 13:45 출발(7번/2번 ELV) → 15:00 KIX T2 수하물 위탁 전 세관 키오스크 스캔'
    }, (
      '<div class="stack-v" style="flex:1;min-height:0;">' +
        '<div class="split-2" style="flex:none;">' +
          '<div class="ab-col is-selected" data-day4-panel="A">' +
            '<div class="sec-hd">' +
              '<h3 class="sec-title">A안 · 우메다 (미도스지 4분)</h3>' +
              '<button type="button" class="ab-btn is-active" data-day4-choice="A" aria-pressed="true">A안 선택</button>' +
            '</div>' +
            '<ul class="ed-list">' +
              (opts4.A.highlights || []).map(function (h) { return '<li>' + esc(h) + '</li>'; }).join('') +
            '</ul>' +
          '</div>' +
          '<div class="ab-col" data-day4-panel="B">' +
            '<div class="sec-hd">' +
              '<h3 class="sec-title">B안 · 난바·구로몬 (미도스지 4분)</h3>' +
              '<button type="button" class="ab-btn" data-day4-choice="B" aria-pressed="false">B안 선택</button>' +
            '</div>' +
            '<ul class="ed-list is-pine">' +
              (opts4.B.highlights || []).map(function (h) { return '<li>' + esc(h) + '</li>'; }).join('') +
            '</ul>' +
          '</div>' +
        '</div>' +
        '<div class="s18-photos">' +
          photoCardHtml('pokemon_umeda.jpg', 'A안 · 다이마루 13F 포켓몬센터', '우메다 런치') +
          photoCardHtml('kuromon.jpg', 'B안 · 구로몬 시장 아케이드', '난바 쇼핑') +
          photoCardHtml('namba_parks.jpg', 'B안 · 난바 다카시마야·돈키호테', '13:45 출발') +
        '</div>' +
        '<div class="s18-dep-ribbon">' +
          '<div class="s18-dep-step"><b>09:30 체크아웃</b><span>11:00 전 1층 프런트 무료 짐보관</span></div>' +
          '<div class="s18-dep-step"><b>13:45 호텔 출발 엄수</b><span>7번/2번 ELV · 난카이 공항급행 45분</span></div>' +
          '<div class="s18-dep-step"><b>15:00 KIX T2 면세 스캔</b><span>수하물 위탁 전 세관 키오스크 필수</span></div>' +
          '<div class="s18-dep-step"><b>인천 18:20 / 부산 19:15</b><span>인천 20:10 · 김해 20:40 도착</span></div>' +
        '</div>' +
      '</div>'
    )));

    // S19: Foods Osaka 1 (True Zone-Separated Split: Honmachi 6 vs Shinsekai 2 + Strategy)
    html.push(slideWrap(19, {
      part: 6,
      id: 's19-foods-osaka1',
      topic: '오사카 맛집 ① 혼마치·우츠보(6) + 신세카이(2)',
      h1: '숙소 도보권 <em>혼마치 6곳</em>과 신세카이 <em>쿠시카츠 2곳</em>을 동선대로 고른다',
      bannerTag: '오사카 ① 8곳',
      bannerText: '야에카츠는 100% 현금전용 · CHALLENGER 88은 1일차 11:30 첫 식사 1순위(6인 소파석)'
    }, (
      '<div class="s19-grid">' +
        '<div class="ed-col is-day1">' +
          '<div class="sec-hd"><h3 class="sec-title">혼마치 · 우츠보공원 (6곳)</h3><span class="micro-tag is-indigo">숙소 도보 2–7분</span></div>' +
          '<div>' +
            FOOD_GROUPS.s19_honmachi.map(function (id) { return foodItemHtml(fMap.get(id)); }).join('') +
          '</div>' +
        '</div>' +
        '<div class="stack-v">' +
          '<div class="ed-col is-day3">' +
            '<div class="sec-hd"><h3 class="sec-title">신세카이 · 츠텐카쿠 (2곳)</h3><span class="micro-tag is-crimson">야에카츠 현금전용</span></div>' +
            '<div>' +
              FOOD_GROUPS.s19_shinsekai.map(function (id) { return foodItemHtml(fMap.get(id)); }).join('') +
            '</div>' +
          '</div>' +
          '<div class="ed-band is-indigo" style="flex:1;">' +
            '<div class="sec-hd"><h3 class="sec-title">1일차 식사 운영 전략</h3><span class="micro-tag is-indigo">6인 착석 팁</span></div>' +
            '<ul class="ed-list" style="gap:9px;">' +
              '<li><strong>11:30 첫 브런치:</strong> 짐보관 직후 도보 4분 CHALLENGER 88 6인 소파석에서 체력을 보충하고 오사카성으로 출발합니다.</li>' +
              '<li><strong>아침 해결:</strong> 24시간 나카우(480엔)·야요이켄(도보 5분)·빵과 에스프레소(08:00 개점)로 조식 공백을 메웁니다.</li>' +
              '<li><strong>신세카이 선택:</strong> 6인 일체형 테이블은 다루마 츠텐카쿠점, 소수·현금전용 노포 체험은 야에카츠(3+3 분할)가 알맞습니다.</li>' +
            '</ul>' +
          '</div>' +
        '</div>' +
      '</div>'
    )));

    // S20: Foods Osaka 2 (4-Category Editorial Menu Index)
    html.push(slideWrap(20, {
      part: 6,
      id: 's20-foods-osaka2',
      topic: '오사카 맛집 ② 난바 · 도톤보리 식사 (8곳)',
      h1: '난바·도톤보리 <em>회전초밥·라멘·텐동·오코노미야키</em> 8선을 비교한다',
      bannerTag: '오사카 ② 8곳',
      bannerText: '8곳 모두 카드·전자화폐 가능 · 쿠라스시는 리버크루즈 전 키오스크 대기표 선발권 권장'
    }, (
      '<div class="s20-grid">' +
        '<div class="stack-v">' +
          '<div class="ed-col is-day1">' +
            '<div class="s20-cat-hd"><b>회전초밥 (3곳)</b><span>가족 6인 4+2 / 6인 박스석</span></div>' +
            FOOD_GROUPS.s20_sushi.map(function (id) { return foodItemHtml(fMap.get(id)); }).join('') +
          '</div>' +
          '<div class="ed-col is-day4">' +
            '<div class="s20-cat-hd"><b>오코노미야키 (1곳)</b><span>도톤보리 대표 철판</span></div>' +
            FOOD_GROUPS.s20_okono.map(function (id) { return foodItemHtml(fMap.get(id)); }).join('') +
          '</div>' +
        '</div>' +
        '<div class="stack-v">' +
          '<div class="ed-col is-day2">' +
            '<div class="s20-cat-hd"><b>라멘 · 중화 교자 (2곳)</b><span>회전 빠른 야간 식사</span></div>' +
            FOOD_GROUPS.s20_ramen.map(function (id) { return foodItemHtml(fMap.get(id)); }).join('') +
          '</div>' +
          '<div class="ed-col is-day4">' +
            '<div class="s20-cat-hd"><b>텐동 · 1인 야키니쿠 (2곳)</b><span>실속 정식 · 개인 화로</span></div>' +
            FOOD_GROUPS.s20_don.map(function (id) { return foodItemHtml(fMap.get(id)); }).join('') +
          '</div>' +
        '</div>' +
      '</div>'
    )));

    // S21: Foods Osaka 3 (Top Horizontal Snack Strip 4 + Bottom Umeda 2x2 Grid 4)
    html.push(slideWrap(21, {
      part: 6,
      id: 's21-foods-osaka3',
      topic: '오사카 맛집 ③ 도톤보리 간식(4) + 우메다(4)',
      h1: '도톤보리 <em>간식 4곳</em>과 우메다 <em>실속 런치·야경 식사 4곳</em>을 묶는다',
      bannerTag: '오사카 ③ 8곳',
      bannerText: '551 호라이 돼지고기 만두는 검역 금지로 현지 취식 전용 · 스시세이 1,540엔/부도테이 900엔대'
    }, (
      '<div class="stack-v" style="flex:1;min-height:0;gap:16px;">' +
        '<div class="ed-col is-day3">' +
          '<div class="sec-hd"><h3 class="sec-title">도톤보리 간식 · 2인 카페 휴식 (4곳)</h3><span class="micro-tag is-crimson">551 호라이 현지 취식</span></div>' +
          '<div class="s21-snacks">' +
            FOOD_GROUPS.s21_snacks.map(function (id) {
              var f = fMap.get(id);
              if (!f) return '';
              var c = FOOD_CONCISE[f.id] || {};
              return (
                '<article class="snack-col" data-food-id="' + esc(f.id) + '">' +
                  '<img class="snack-col-img" src="' + esc(f.img) + '" alt="' + esc(f.name) + '" loading="eager" />' +
                  '<div class="food-l1"><span class="food-name">' + esc(f.name) + '</span>' + paymentCueHtml(f.payment) + '</div>' +
                  '<div class="food-l2">' + esc(cleanStr(f.price) + ' · ' + cleanStr(c.hours || f.hours)) + '</div>' +
                  '<div class="food-l3">' + esc(cleanStr(c.tip || '')) + '</div>' +
                '</article>'
              );
            }).join('') +
          '</div>' +
        '</div>' +
        '<div class="ed-col is-day1" style="flex:1;min-height:0;">' +
          '<div class="sec-hd"><h3 class="sec-title">우메다 실속 런치 · 저녁 (4곳 · 2일차 밤 / 4일차 A안)</h3><span class="micro-tag is-indigo">전 매장 카드 가능</span></div>' +
          '<div class="s21-umeda">' +
            FOOD_GROUPS.s21_umeda.map(function (id) { return foodItemHtml(fMap.get(id)); }).join('') +
          '</div>' +
        '</div>' +
      '</div>'
    )));

    // S22: Foods Osaka 4 (Left 4-Item Editorial Stack + Right Food Budget SVG)
    html.push(slideWrap(22, {
      part: 6,
      id: 's22-foods-osaka4',
      topic: '오사카 맛집 ④ 하루카스(4) + 실속 식비 분포',
      h1: '하루카스 <em>건물 내 4곳</em>으로 이동을 줄이고 4일 식비를 <em>65,000–95,000엔</em>에 맞춘다',
      bannerTag: '식비 · 결제 분포',
      bannerText: '48곳 중 카드·ICOCA 38곳(79%) · 현금권장 8곳 · 현금전용 2곳(야에카츠·멘토안)'
    }, (
      '<div class="split-2">' +
        '<div class="ed-col is-day3 stack-v">' +
          '<div class="sec-hd"><h3 class="sec-title">텐노지 · 아베노 하루카스 300 (4곳)</h3><span class="micro-tag is-crimson">3일차 저녁</span></div>' +
          '<div>' +
            FOOD_GROUPS.s22_harukas.map(function (id) { return foodItemHtml(fMap.get(id), 'is-lg'); }).join('') +
          '</div>' +
        '</div>' +
        '<div class="ed-col is-day1 stack-v">' +
          '<div class="sec-hd"><h3 class="sec-title">6인 4일 실속 식비 &amp; 48곳 결제수단 분포</h3><span class="micro-tag is-indigo">1인 600–2,000엔대</span></div>' +
          '<div class="chart-box" style="flex:none;height:368px;">' + buildFoodBudgetSvg(foods) + '</div>' +
          '<div class="ed-band is-indigo" style="flex:1;">' +
            '<p style="font-size:12.5px;color:#1C1B18;line-height:1.5;"><strong>결제 가이드:</strong> 전체 48곳 중 38곳(79%)이 카드·ICOCA 결제를 지원합니다. 현금전용은 신세카이 <strong>야에카츠</strong>와 나라 <strong>멘토안</strong> 2곳뿐입니다.</p>' +
          '</div>' +
        '</div>' +
      '</div>'
    )));

    // S23: Foods Kyoto 1 (3x2 Feature Food Gallery)
    html.push(slideWrap(23, {
      part: 6,
      id: 's23-foods-kyoto1',
      topic: '교토 맛집 ① 후시미·청수사·니시키·산조 (6곳)',
      h1: '후시미 <em>이나후쿠</em>부터 청수사 <em>히사고</em>·산조 정식까지 6곳을 잇는다',
      bannerTag: '교토 ① 6곳',
      bannerText: '이나후쿠·히사고·후미야는 현금 권장 · 노무라(오반자이)·도쿠라·무사시는 카드 결제 가능'
    }, (
      '<div class="ed-col is-day2" style="flex:1;min-height:0;">' +
        '<div class="sec-hd"><h3 class="sec-title">2일차 교토 오전–오후 동선별 6선</h3><span class="micro-tag is-pine">동선 순서 배치</span></div>' +
        '<div class="s23-grid">' +
          FOOD_GROUPS.s23_kyoto1.map(function (id) { return foodItemHtml(fMap.get(id), 'is-lg'); }).join('') +
        '</div>' +
      '</div>'
    )));

    // S24: Foods Kyoto 2 (Left 4-Item Stack + Right 10-Place Hairline Ledger Table)
    var kyotoFoods = foods.filter(function (f) { return f.city === '교토'; });
    html.push(slideWrap(24, {
      part: 6,
      id: 's24-foods-kyoto2',
      topic: '교토 맛집 ② 교토역·니시키 간식(4) + 교토 10곳 일람',
      h1: '교토역 실내 <em>카츠쿠라·타카마츠·토키치</em>와 니시키 도넛으로 추위를 피한다',
      bannerTag: '교토 ② 요약',
      bannerText: '교토역 10F·11F·이세탄 3F에서 대기·식사를 실내 해결 · 나마차 젤리 포장(521엔) 활용'
    }, (
      '<div class="split-2">' +
        '<div class="ed-col is-day2 stack-v">' +
          '<div class="sec-hd"><h3 class="sec-title">교토역(3) · 니시키 간식(1)</h3><span class="micro-tag is-pine">실내 · 포장</span></div>' +
          '<div>' +
            FOOD_GROUPS.s24_kyoto2.map(function (id) { return foodItemHtml(fMap.get(id), 'is-lg'); }).join('') +
          '</div>' +
        '</div>' +
        '<div class="ed-col is-day2 stack-v">' +
          '<div class="sec-hd"><h3 class="sec-title">교토 10곳 구역 · 가격 · 결제수단 일람</h3><span class="micro-tag is-slate">10곳 전체</span></div>' +
          '<table class="ed-table">' +
            '<thead><tr><th>매장</th><th>구역</th><th>가격대</th><th>결제</th></tr></thead>' +
            '<tbody>' +
              kyotoFoods.map(function (kf) {
                return (
                  '<tr>' +
                    '<td><strong>' + esc(kf.name) + '</strong></td>' +
                    '<td>' + esc(kf.area) + '</td>' +
                    '<td>' + esc(kf.price) + '</td>' +
                    '<td>' + paymentCueHtml(kf.payment) + '</td>' +
                  '</tr>'
                );
              }).join('') +
            '</tbody>' +
          '</table>' +
        '</div>' +
      '</div>'
    )));

    // S25: Foods Nara 1 (Top 2-Col Featured Street Bites + Bottom 4-Row Lunch Matrix)
    html.push(slideWrap(25, {
      part: 6,
      id: 's25-foods-nara1',
      topic: '나라 맛집 ① 상점가 · 산조도리 (6곳)',
      h1: '역 앞 <em>간코·카메·우동 2곳</em>과 명물 간식 <em>쑥떡·고토카 딸기</em>를 고른다',
      bannerTag: '나라 ① 6곳',
      bannerText: '멘토안(유부주머니 우동) 100% 현금전용 · 고토카 생딸기 다이후쿠는 검역 금지로 현지 취식 전용'
    }, (
      '<div class="stack-v" style="flex:1;min-height:0;gap:18px;">' +
        '<div class="s25-top">' +
          FOOD_GROUPS.s25_featured.map(function (id) {
            var f = fMap.get(id);
            if (!f) return '';
            var c = FOOD_CONCISE[f.id] || {};
            return (
              '<article class="s25-spot" data-food-id="' + esc(f.id) + '">' +
                '<img src="' + esc(f.img) + '" alt="' + esc(f.name) + '" loading="eager" />' +
                '<div class="food-meta">' +
                  '<div class="food-l1"><span class="food-name">' + esc(f.name) + '</span>' + paymentCueHtml(f.payment) + '</div>' +
                  '<div class="food-l2">' + esc(cleanStr(f.price) + ' · ' + cleanStr(c.hours || f.hours)) + '</div>' +
                  '<div class="food-l3">' + esc(cleanStr(c.tip || '')) + '</div>' +
                '</div>' +
              '</article>'
            );
          }).join('') +
        '</div>' +
        '<div class="ed-col is-day3" style="flex:1;min-height:0;">' +
          '<div class="sec-hd"><h3 class="sec-title">긴테쓰 나라역 · 히가시무키 착석 식사 (4곳)</h3><span class="micro-tag is-crimson">멘토안 현금전용</span></div>' +
          '<div class="s25-bottom">' +
            FOOD_GROUPS.s25_meals.map(function (id) { return foodItemHtml(fMap.get(id), 'is-lg'); }).join('') +
          '</div>' +
        '</div>' +
      '</div>'
    )));

    // S26: Foods Nara 2 (Left 4-Item Stack + Right 200k Cash Allocation SVG & ATM Rules)
    var cashPlan = guides.cashBudgetPlan || {};
    html.push(slideWrap(26, {
      part: 6,
      id: 's26-foods-nara2',
      topic: '나라 맛집 ② 공원·나라마치(4) + 공동 현금 20만 엔',
      h1: '공동 현금 <em>200,000엔(각 10만)</em>을 6개 항목에 배분하고 카드를 병행한다',
      bannerTag: '공동 현금 · ATM',
      bannerText: '세븐은행 ATM 마스터카드 수수료 0원 vs 트래블월렛 VISA 110–220엔 vs 이온은행 해외 VISA 880엔 비추천'
    }, (
      '<div class="split-2">' +
        '<div class="ed-col is-day3 stack-v">' +
          '<div class="sec-hd"><h3 class="sec-title">나라 공원 · 나라마치 · 역 (4곳)</h3><span class="micro-tag is-crimson">3일차 점심·간식</span></div>' +
          '<div>' +
            FOOD_GROUPS.s26_nara2.map(function (id) { return foodItemHtml(fMap.get(id), 'is-lg'); }).join('') +
          '</div>' +
        '</div>' +
        '<div class="ed-col is-day1 stack-v">' +
          '<div class="sec-hd"><h3 class="sec-title">공동 현금 200,000엔 6대 배분 &amp; ATM 수수료</h3><span class="micro-tag is-slate">각 팀 100,000엔</span></div>' +
          '<div class="chart-box" style="flex:none;height:262px;">' + buildCashAllocationSvg(cashPlan) + '</div>' +
          '<div class="ed-band is-indigo" style="flex:1;">' +
            '<ul class="ed-list">' +
              (cashPlan.cardParallel || []).map(function (cp) {
                return '<li>' + esc(cp) + '</li>';
              }).join('') +
            '</ul>' +
          '</div>' +
        '</div>' +
      '</div>'
    )));

    // S27: 2026.11 Tax-Free 4-Step Flow + Full-Width 8-Facility Payment Matrix
    var tfSteps = guides.taxFreeSteps || [];
    var payMtx = guides.paymentMatrix || [];
    html.push(slideWrap(27, {
      part: 7,
      id: 's27-taxfree',
      topic: '2026.11 사후면세 & 8대 시설 결제 매트릭스',
      h1: '수하물 위탁 전 <em>세관 키오스크 스캔</em>이 사후면세 환급의 분기점이다',
      bannerTag: '사후면세 핵심',
      bannerText: '2026.11 개정으로 일반·소모품 구분 및 밀봉포장 폐지 · 캐리어 먼저 위탁 시 실물 검사 불가로 환급 무효'
    }, (
      '<div class="stack-v" style="flex:1;min-height:0;">' +
        '<div class="s27-steps">' +
          tfSteps.map(function (st) {
            return (
              '<div class="s27-step">' +
                '<b>STEP ' + esc(st.step) + '</b>' +
                '<strong>' + esc(st.title) + '</strong>' +
                '<p>' + esc(st.detail) + '</p>' +
              '</div>'
            );
          }).join('') +
        '</div>' +
        '<div class="ed-col is-day1" style="flex:1;overflow:hidden;">' +
          '<div class="sec-hd"><h3 class="sec-title">주요 8대 시설 · 예약 · 결제수단 매트릭스</h3><span class="micro-tag is-slate">8대 시설</span></div>' +
          '<table class="ed-table">' +
            '<thead><tr><th>시설 · 항목</th><th>결제수단</th><th>현장 운영 요약</th></tr></thead>' +
            '<tbody>' +
              payMtx.map(function (pm) {
                var cueCls = pm.kind === 'cash' ? 'is-cash' : pm.kind === 'qr' ? 'is-qr' : pm.kind === 'free' ? 'is-free' : 'is-card';
                return (
                  '<tr>' +
                    '<td style="white-space:nowrap;"><strong>' + esc(pm.place) + '</strong></td>' +
                    '<td style="white-space:nowrap;"><span class="pay-cue ' + cueCls + '">' + esc(pm.method) + '</span></td>' +
                    '<td>' + esc(pm.note) + '</td>' +
                  '</tr>'
                );
              }).join('') +
            '</tbody>' +
          '</table>' +
        '</div>' +
      '</div>'
    )));

    // S28: Two-Column Editorial Advisory (Quarantine 4 Items + 3 Construction Alerts)
    var qList = guides.quarantine || [];
    var cList = guides.constructionAlerts || [];
    html.push(slideWrap(28, {
      part: 7,
      id: 's28-quarantine',
      topic: '귀국 검역 금지 & 3대 공사·폐쇄',
      h1: '<em>검역 금지 4품목</em>은 현지 취식하고, <em>3대 공사 구역</em>은 우회한다',
      bannerTag: '검역 · 현장',
      bannerText: '551 만두와 고토카 생딸기는 일본 현지 취식 전용 · 3대 공사 구역 모두 핵심 관람·대체 동선 정상 개방'
    }, (
      '<div class="split-2">' +
        '<div class="ed-col is-day3 stack-v">' +
          '<div class="sec-hd"><h3 class="sec-title">한국 입국 검역 금지 4대 품목</h3><span class="micro-tag is-crimson">반입 불가</span></div>' +
          '<div>' +
            qList.map(function (q, idx) {
              return (
                '<div class="advisory-row">' +
                  '<div class="advisory-head">' +
                    '<strong>금지 0' + (idx + 1) + ' · ' + esc(q.item) + '</strong>' +
                    '<span class="pay-cue is-cash">' + esc(q.status) + '</span>' +
                  '</div>' +
                  '<p>' + esc(q.detail) + '</p>' +
                '</div>'
              );
            }).join('') +
          '</div>' +
        '</div>' +
        '<div class="ed-col is-day1 stack-v">' +
          '<div class="sec-hd"><h3 class="sec-title">현지 3대 공사 · 장기 폐쇄 안내</h3><span class="micro-tag is-indigo">대체 동선 정상</span></div>' +
          '<div>' +
            cList.map(function (c, idx) {
              return (
                '<div class="advisory-row">' +
                  '<div class="advisory-head">' +
                    '<strong>안내 0' + (idx + 1) + ' · ' + esc(c.place) + '</strong>' +
                    '<span class="pay-cue is-qr">' + esc(c.status) + '</span>' +
                  '</div>' +
                  '<p>' + esc(c.detail) + '</p>' +
                '</div>'
              );
            }).join('') +
          '</div>' +
        '</div>' +
      '</div>'
    )));

    // S29: Warm Charcoal Closing Sheet (#1E1D1A) + Emergency Strip
    var emg = guides.emergency || {};
    html.push(slideWrap(29, {
      part: 7,
      id: 's29-closing',
      charcoal: true,
      topic: '최종 체크리스트 & 비상연락처',
      h1: '출발 전·현지·귀국 <em>3단계 점검</em>으로 6인 가족 여행을 안전하게 마친다',
      bannerTag: '비상 연락망',
      bannerText: '주오사카 총영사관 24시간 긴급 ' + cleanStr(emg.emergency24 || '+81-90-3050-0746') + ' · 호텔 ' + cleanStr(hotel.phone || '+81-6-6261-5111')
    }, (
      '<div class="stack-v" style="flex:1;justify-content:space-between;">' +
        '<div class="s29-cols">' +
          '<div class="s29-col is-c1">' +
            '<h3>01 · 한국 사전 준비 <small>출국 전</small></h3>' +
            '<ul class="s29-list">' +
              '<li><strong>여권 · QR:</strong> 여권 6개 유효기간 확인 및 Visit Japan Web 전원 등록</li>' +
              '<li><strong>모바일 교통:</strong> 아이폰 Apple 지갑 ICOCA 사전 발급(VISA 거절 시 Suica 호환)</li>' +
              '<li><strong>공동 현금:</strong> 총 200,000엔 (인천팀 100,000 + 부산팀 100,000엔)</li>' +
              '<li><strong>필수 지참:</strong> 아동 실내복 · 슬라이더용 바지/운동화 · 보조배터리 2개</li>' +
            '</ul>' +
          '</div>' +
          '<div class="s29-col is-c2">' +
            '<h3>02 · 현지 운영 체크 <small>1–3일차</small></h3>' +
            '<ul class="s29-list">' +
              '<li><strong>어린이 ICOCA:</strong> KIX 2층 JR 창구 2장 대리발급(여권 2+현금 4,000엔)</li>' +
              '<li><strong>주유패스:</strong> QRtto 1분 갱신 데이터 유지 · 당일 시간지정권 교환</li>' +
              '<li><strong>현금전용:</strong> 청수사 2,400엔 · 도다이지 4,000엔 · 센베이 200엔</li>' +
              '<li><strong>2일차 밤:</strong> 하루카스 300 전날 웹 e티켓(6인 9,540엔) 구매 확인</li>' +
            '</ul>' +
          '</div>' +
          '<div class="s29-col is-c3">' +
            '<h3>03 · 귀국 출국 엄수 <small>1월 18일</small></h3>' +
            '<ul class="s29-list">' +
              '<li><strong>13:45 출발:</strong> 혼마치역 7번(가든시티) 또는 2번 엘리베이터 이용</li>' +
              '<li><strong>15:00 T2 스캔:</strong> 수하물 위탁 전 세관 키오스크 여권 스캔 필수</li>' +
              '<li><strong>검역 차단:</strong> 551 만두·생딸기·컵형 젤리·규제 진통제 반입 금지</li>' +
              '<li><strong>소액 소진:</strong> 남은 실물 ICOCA 잔액 공항 편의점·카페 사용</li>' +
            '</ul>' +
          '</div>' +
        '</div>' +
        '<div class="s29-emg">' +
          '<div class="s29-emg-item"><small>' + esc(emg.consulate || '주오사카 대한민국 총영사관') + '</small><b>' + esc(emg.phone || '+81-6-4256-2345') + '</b><span>' + esc(emg.hours || '평일 09:00–16:00') + ' · 니시신사이바시</span></div>' +
          '<div class="s29-emg-item"><small>총영사관 24시간 긴급</small><b>' + esc(emg.emergency24 || '+81-90-3050-0746') + '</b><span>사건·사고·여권 분실 즉시 연락</span></div>' +
          '<div class="s29-emg-item"><small>외교부 영사콜센터</small><b>' + esc(emg.callCenter || '+82-2-3210-0404') + '</b><span>24시간 한국어 상담 연결</span></div>' +
          '<div class="s29-emg-item"><small>일본 경찰 · 구급/화재</small><b>' + esc((emg.police || '110') + ' / ' + (emg.fire || '119')) + '</b><span>분실 신고 110 · 응급 구급 119</span></div>' +
          '<div class="s29-emg-item"><small>오사카 뷰 호텔 혼마치</small><b>' + esc(hotel.phone || '+81-6-6261-5111') + '</b><span>혼마치 4-5-2 · 24시 프런트</span></div>' +
        '</div>' +
      '</div>'
    )));

    var host = document.getElementById('slidesHost');
    if (host) {
      host.innerHTML = html.join('');
    }
    state.slides = Array.prototype.slice.call(document.querySelectorAll('#stage .slide'));
  }

  function buildS17ChoiceSummaryHtml(resolvedDay4) {
    var mStop = (resolvedDay4 && resolvedDay4.stops && resolvedDay4.stops[1]) || {};
    var hls = Array.isArray(mStop.highlights) ? mStop.highlights : [];
    var label = state.day4Choice === 'B' ? '선택됨: B안 · 난바·구로몬 시장' : '선택됨: A안 · 우메다 쇼핑·런치';
    return (
      '<div class="sec-hd"><h3 class="sec-title">' + esc(label) + '</h3><span class="micro-tag is-indigo">실시간 동기화</span></div>' +
      '<ul class="ed-list">' +
        hls.map(function (h) { return '<li>' + esc(h) + '</li>'; }).join('') +
      '</ul>'
    );
  }

  /* ========================================================================
   * Stage Scaling, Navigation, TOC & Map Mounting
   * ======================================================================== */

  function applyScale() {
    var stage = document.getElementById('stage');
    if (!stage) return;
    var k = Math.min(global.innerWidth / 1600, global.innerHeight / 900);
    stage.style.transform = 'translate(-50%, -50%) scale(' + k + ')';
    if (state.mapController && typeof state.mapController.resize === 'function') {
      state.mapController.resize();
    }
  }

  function updateChrome(sl) {
    var chrome = document.getElementById('chrome');
    var pg = document.getElementById('pg');
    var prog = document.getElementById('prog');
    var pul = document.getElementById('pul');
    var bprev = document.getElementById('bprev');
    var bnext = document.getElementById('bnext');
    var total = state.slides.length || 1;
    var isDark = sl.classList.contains('is-chapter') || sl.classList.contains('is-charcoal');

    if (chrome) {
      chrome.classList.toggle('dk', isDark);
    }
    if (pg) {
      pg.textContent = (state.cur + 1) + ' / ' + total;
    }

    var curPart = Number(sl.getAttribute('data-part') || 0);
    var partColors = ['#1E3A5F', '#1E3A5F', '#1E3A5F', '#1F4E46', '#8C2332', '#3D4249', '#1E3A5F', '#1E3A5F'];
    var activeColor = partColors[curPart] || '#1E3A5F';

    if (prog) {
      var pct = total > 1 ? (state.cur / (total - 1)) * 100 : 100;
      prog.style.width = pct.toFixed(2) + '%';
      prog.style.background = activeColor;
    }
    if (bprev) bprev.disabled = state.cur <= 0;
    if (bnext) bnext.disabled = state.cur >= total - 1;

    var navSpans = document.querySelectorAll('#chrome .nav > span');
    var activeSpan = null;
    for (var i = 0; i < navSpans.length; i++) {
      var sp = navSpans[i];
      var pIdx = Number(sp.getAttribute('data-part'));
      sp.classList.toggle('on', pIdx === curPart);
      sp.classList.toggle('dn', pIdx < curPart);
      if (pIdx === curPart) activeSpan = sp;
    }
    if (pul && activeSpan) {
      pul.style.left = activeSpan.offsetLeft + 'px';
      pul.style.width = activeSpan.offsetWidth + 'px';
      pul.style.backgroundColor = isDark ? '#FBF9F5' : activeColor;
    }
  }

  function mountMapForSlide(sl) {
    if (!state.mapController) return;
    var slot = sl ? sl.querySelector('.deck-map-slot[data-map-mode]') : null;
    if (slot) {
      var mode = slot.getAttribute('data-map-mode');
      var ctrlState = typeof state.mapController.getState === 'function' ? state.mapController.getState() : null;
      var activeOvFilter = (ctrlState && ctrlState.overviewFilter) || state.overviewDayFilter || 'all';
      state.overviewDayFilter = activeOvFilter;
      state.mapController.mountTo(slot, mode, {
        day4Choice: state.day4Choice,
        dayFilter: activeOvFilter
      });
    } else if (typeof state.mapController.park === 'function') {
      state.mapController.park();
    }
  }

  function go(idx) {
    var total = state.slides.length;
    if (!total) return;
    var nextIdx = Math.max(0, Math.min(total - 1, Number(idx) || 0));
    state.cur = nextIdx;

    for (var i = 0; i < total; i++) {
      var sl = state.slides[i];
      var isOn = i === nextIdx;
      sl.classList.toggle('on', isOn);
      sl.classList.toggle('in', isOn);
    }

    var activeSlide = state.slides[nextIdx];
    updateChrome(activeSlide);
    highlightToc();
    mountMapForSlide(activeSlide);

    var targetHash = '#s' + (nextIdx + 1);
    if (global.location.hash !== targetHash) {
      try {
        global.history.replaceState(null, '', targetHash);
      } catch (err) {
        global.location.hash = targetHash;
      }
    }
  }

  function next() {
    if (state.cur < state.slides.length - 1) {
      go(state.cur + 1);
    }
  }

  function prev() {
    if (state.cur > 0) {
      go(state.cur - 1);
    }
  }

  function setOverviewFilter(filter) {
    var nextFilter = filter || 'all';
    state.overviewDayFilter = nextFilter;
    if (state.mapController && typeof state.mapController.setOverviewFilter === 'function') {
      state.mapController.setOverviewFilter(nextFilter, { silent: true });
    }
    return nextFilter;
  }

  function setDay4Choice(choice, opts) {
    var normalized = choice === 'B' ? 'B' : 'A';
    state.day4Choice = normalized;

    var btns = document.querySelectorAll('[data-day4-choice]');
    for (var i = 0; i < btns.length; i++) {
      var match = btns[i].getAttribute('data-day4-choice') === normalized;
      btns[i].classList.toggle('is-active', match);
      btns[i].setAttribute('aria-pressed', match ? 'true' : 'false');
    }

    var panels = document.querySelectorAll('[data-day4-panel]');
    for (var j = 0; j < panels.length; j++) {
      var pMatch = panels[j].getAttribute('data-day4-panel') === normalized;
      panels[j].classList.toggle('is-selected', pMatch);
    }

    var resolvedDay4 = getResolvedDay4();
    var tblWrap = document.getElementById('s17StopTableWrap');
    if (tblWrap && resolvedDay4) {
      tblWrap.innerHTML = buildStopTableHtml(resolvedDay4, 'd4');
      bindStopFocusRows(tblWrap);
    }
    var sumWrap = document.getElementById('s17ChoiceSummary');
    if (sumWrap && resolvedDay4) {
      sumWrap.innerHTML = buildS17ChoiceSummaryHtml(resolvedDay4);
    }

    if (!(opts && opts.fromMap) && state.mapController && typeof state.mapController.setDay4Choice === 'function') {
      state.mapController.setDay4Choice(normalized);
    }
  }

  /* ========================================================================
   * Searchable TOC Drawer
   * ======================================================================== */

  function buildToc(query) {
    var listEl = document.getElementById('tocList');
    if (!listEl) return;
    var q = cleanStr(query || '').trim().toLowerCase();
    var partsHtml = [];
    var lastPart = -1;

    for (var i = 0; i < state.slides.length; i++) {
      var sl = state.slides[i];
      var pt = Number(sl.getAttribute('data-part') || 0);
      var h1El = sl.querySelector('h1');
      var kEl = sl.querySelector('.kicker');
      var title = (h1El ? h1El.textContent : '').replace(/\s+/g, ' ').trim();
      var kicker = (kEl ? kEl.textContent : '').replace(/\s+/g, ' ').trim();
      if (q && title.toLowerCase().indexOf(q) === -1 && kicker.toLowerCase().indexOf(q) === -1) {
        continue;
      }
      if (pt !== lastPart) {
        var ptObj = PARTS[pt] || PARTS[0];
        partsHtml.push('<div class="tgrp">' + esc(ptObj.full) + '</div>');
        lastPart = pt;
      }
      var curCls = i === state.cur ? ' cur' : '';
      var numStr = (i + 1) < 10 ? '0' + (i + 1) : String(i + 1);
      partsHtml.push(
        '<button type="button" class="titem' + curCls + '" data-toc-idx="' + i + '">' +
          '<span class="tnum">' + numStr + '</span>' +
          '<span class="ttxt">' + esc(title) + '</span>' +
        '</button>'
      );
    }

    listEl.innerHTML = partsHtml.join('') || '<div style="padding:12px;color:#DDD6C8;font-size:13px;">검색 결과가 없습니다.</div>';
    var items = listEl.querySelectorAll('[data-toc-idx]');
    for (var j = 0; j < items.length; j++) {
      items[j].addEventListener('click', function () {
        var targetIdx = Number(this.getAttribute('data-toc-idx'));
        go(targetIdx);
        closeToc();
      });
    }
  }

  function highlightToc() {
    var listEl = document.getElementById('tocList');
    if (!listEl) return;
    var items = listEl.querySelectorAll('.titem');
    for (var i = 0; i < items.length; i++) {
      items[i].classList.toggle('cur', Number(items[i].getAttribute('data-toc-idx')) === state.cur);
    }
  }

  function openToc() {
    var filterEl = document.getElementById('tocFilter');
    var bg = document.getElementById('tocBg');
    var drawer = document.getElementById('tocDrawer');
    buildToc(filterEl ? filterEl.value : '');
    if (filterEl) filterEl.disabled = false;
    if (bg) bg.classList.add('open');
    if (drawer) drawer.classList.add('open');
    if (filterEl) {
      setTimeout(function () { filterEl.focus(); }, 30);
    }
  }

  function closeToc() {
    var bg = document.getElementById('tocBg');
    var drawer = document.getElementById('tocDrawer');
    var filterEl = document.getElementById('tocFilter');
    if (bg) bg.classList.remove('open');
    if (drawer) drawer.classList.remove('open');
    if (filterEl) filterEl.disabled = true;
    var ae = document.activeElement;
    if (ae && (ae.id === 'btnToc' || (drawer && drawer.contains(ae))) && typeof ae.blur === 'function') {
      ae.blur();
    }
  }

  function isTocOpen() {
    var drawer = document.getElementById('tocDrawer');
    return Boolean(drawer && drawer.classList.contains('open'));
  }

  /* ========================================================================
   * Event Wiring & Global Keydown Guard
   * ======================================================================== */

  function bindStopFocusRows(rootEl) {
    var scope = rootEl || document;
    var rows = scope.querySelectorAll('.stop-row[data-focus-stop]');
    for (var i = 0; i < rows.length; i++) {
      (function (row) {
        function activate(e) {
          e.stopPropagation();
          var stopId = row.getAttribute('data-focus-stop');
          var tbl = row.closest('table');
          if (tbl) {
            var all = tbl.querySelectorAll('.stop-row');
            for (var k = 0; k < all.length; k++) all[k].classList.remove('is-active');
          }
          row.classList.add('is-active');
          if (state.mapController && typeof state.mapController.focusStop === 'function') {
            state.mapController.focusStop(stopId);
          }
        }
        row.addEventListener('click', activate);
        row.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            activate(e);
          }
        });
      })(rows[i]);
    }
  }

  function jumpToPart(partId) {
    for (var s = 0; s < state.slides.length; s++) {
      if (Number(state.slides[s].getAttribute('data-part')) === Number(partId)) {
        go(s);
        break;
      }
    }
  }

  function bindEvents() {
    global.addEventListener('resize', applyScale);

    var chrome = document.getElementById('chrome');
    if (chrome) {
      chrome.addEventListener('click', function (e) {
        e.stopPropagation();
      });
    }

    var navSpans = document.querySelectorAll('#chrome .nav > span');
    for (var i = 0; i < navSpans.length; i++) {
      (function (sp) {
        function handleNav(e) {
          e.stopPropagation();
          jumpToPart(sp.getAttribute('data-part'));
        }
        sp.addEventListener('click', handleNav);
        sp.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            handleNav(e);
          }
        });
      })(navSpans[i]);
    }

    var agendaItems = document.querySelectorAll('[data-jump-part]');
    for (var ai = 0; ai < agendaItems.length; ai++) {
      (function (item) {
        item.addEventListener('click', function (e) {
          e.stopPropagation();
          jumpToPart(item.getAttribute('data-jump-part'));
        });
        item.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            jumpToPart(item.getAttribute('data-jump-part'));
          }
        });
      })(agendaItems[ai]);
    }

    var bprev = document.getElementById('bprev');
    var bnext = document.getElementById('bnext');
    if (bprev) bprev.addEventListener('click', function (e) { e.stopPropagation(); if (e.detail > 0 && this.blur) this.blur(); prev(); });
    if (bnext) bnext.addEventListener('click', function (e) { e.stopPropagation(); if (e.detail > 0 && this.blur) this.blur(); next(); });

    var btnToc = document.getElementById('btnToc');
    var tocClose = document.getElementById('tocClose');
    var tocBg = document.getElementById('tocBg');
    var tocFilter = document.getElementById('tocFilter');
    if (btnToc) btnToc.addEventListener('click', function (e) { e.stopPropagation(); openToc(); });
    if (tocClose) tocClose.addEventListener('click', function (e) { e.stopPropagation(); closeToc(); });
    if (tocBg) tocBg.addEventListener('click', function (e) { e.stopPropagation(); closeToc(); });
    if (tocFilter) {
      tocFilter.addEventListener('input', function () { buildToc(this.value); });
      tocFilter.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
          e.preventDefault();
          closeToc();
        }
      });
    }

    var abBtns = document.querySelectorAll('[data-day4-choice]');
    for (var j = 0; j < abBtns.length; j++) {
      abBtns[j].addEventListener('click', function (e) {
        e.stopPropagation();
        if (e.detail > 0 && this.blur) this.blur();
        setDay4Choice(this.getAttribute('data-day4-choice'));
      });
    }

    bindStopFocusRows(document);

    var stage = document.getElementById('stage');
    if (stage) {
      stage.addEventListener('click', function (e) {
        if (e.target && e.target.closest('button, a, input, select, label, #deckMapFrame, .deck-map-slot, .interactive, #chrome, #tocDrawer, .nb, .stop-row, .ab-switch, [data-focus-stop], [data-day4-choice], [data-jump-part]')) {
          return;
        }
        var rect = stage.getBoundingClientRect();
        if (!rect.width) return;
        var relX = (e.clientX - rect.left) / rect.width;
        if (relX < 0.22) {
          prev();
        } else {
          next();
        }
      });
    }

    global.addEventListener('keydown', function (e) {
      var tgt = e.target;
      if (tgt && (tgt.isContentEditable || (tgt.closest && tgt.closest('input, textarea, select, #deckMapFrame, #tocDrawer')))) {
        if (e.key === 'Escape' && isTocOpen()) {
          e.preventDefault();
          closeToc();
        }
        return;
      }
      if (tgt && tgt.closest && tgt.closest('button, a, [role="button"]')) {
        if (e.key === 'Enter' || e.key === ' ') {
          return;
        }
      }

      if (e.key === 'Escape' && isTocOpen()) {
        e.preventDefault();
        closeToc();
        return;
      }
      if (e.key === 'm' || e.key === 'M' || e.key === 'o' || e.key === 'O') {
        e.preventDefault();
        if (isTocOpen()) closeToc();
        else openToc();
        return;
      }
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        next();
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp' || e.key === 'Backspace') {
        e.preventDefault();
        prev();
      } else if (e.key === 'Home') {
        e.preventDefault();
        go(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        go(state.slides.length - 1);
      }
    });

    global.addEventListener('hashchange', function () {
      var m = global.location.hash.match(/^#s(\d+)$/);
      if (m) {
        var idx = Number(m[1]) - 1;
        if (idx !== state.cur && idx >= 0 && idx < state.slides.length) {
          go(idx);
        }
      }
    });
  }

  /* ========================================================================
   * Bootstrap & Public API
   * ======================================================================== */

  function init() {
    buildAllSlides();
    applyScale();

    if (typeof global.DeckMapController === 'function') {
      try {
        state.mapController = new global.DeckMapController({
          parkingEl: document.getElementById('deckMapParking'),
          onDay4ChoiceChange: function (choice) {
            setDay4Choice(choice, { fromMap: true });
          },
          onOverviewFilterChange: function (filter) {
            state.overviewDayFilter = filter || 'all';
          }
        });
      } catch (err) {
        console.error('DeckMapController init failed:', err);
      }
    }

    bindEvents();
    closeToc();

    var hashMatch = global.location.hash.match(/^#s(\d+)$/);
    var startIdx = hashMatch ? (Number(hashMatch[1]) - 1) : 0;
    if (startIdx < 0 || startIdx >= state.slides.length) startIdx = 0;
    go(startIdx);
  }

  global.DeckNav = {
    go: go,
    next: next,
    prev: prev,
    getCurrentIndex: function () { return state.cur; },
    getTotalSlides: function () { return state.slides.length; },
    openToc: openToc,
    closeToc: closeToc,
    getDay4Choice: function () { return state.day4Choice; },
    setDay4Choice: setDay4Choice,
    setOverviewFilter: setOverviewFilter
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
