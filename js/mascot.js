(function () {
  'use strict';
  window.CROSSLY = window.CROSSLY || {};

  var SEASON_STORAGE_KEY = 'crossly_mascot_season';
  var VALID_SEASONS = ['winter', 'spring', 'summer', 'autumn'];
  var svgUidCounter = 0;

  var SEASON_LABELS = {
    winter: 'Зима',
    spring: 'Весна',
    summer: 'Лето',
    autumn: 'Осень'
  };

  var PHRASES_BY_SEASON = {
    winter: [
      'Снежок идёт — самое время для кроссворда!',
      'Соберём пару тёплых слов сегодня?',
      'Загляни в Кроссворд дня — там свежая сетка!',
      'Проверь «Магазин стиля» — там обновки для меня!',
      'Вызови друга на Дуэль — проверим, кто быстрее!',
      'Свободная игра ждёт — выбирай любую из 50 тем!'
    ],
    spring: [
      'Весна пришла — разбудим словарный запас!',
      'Расцветаем вместе с новыми словами!',
      'Попробуй пройти уровень на золотую звезду!',
      'Загляни в «Магазин стиля» — подберём весенний образ?',
      'Три задания дня уже ждут свой сундук!',
      'Выбирай любимую тему в Свободной игре!'
    ],
    summer: [
      'Солнечный день для ярких слов!',
      'Жаркая дуэль с другом или спокойная разминка?',
      'Соберём тему в Словаре эрудита на 100%?',
      'Мне бы пригодились солнечные очки в магазине!',
      'Нажми на подсказку, если застрял на сложном слове.',
      'Вперёд к новому рангу эрудита!'
    ],
    autumn: [
      'Уютная осень — идеальна для кроссвордов!',
      'Пора утеплиться — загляни в мой гардероб!',
      'Соберём золотой урожай новых слов?',
      'Загляни в Кроссворд дня — сохраним серию!',
      'Ставка ×2 удваивает монеты за 3 права на ошибку.',
      'Какую тему сегодня закроем в словаре?'
    ]
  };

  var phraseIdx = 0;

  function detectCalendarSeason() {
    var m = (new Date()).getMonth(); // 0=Jan .. 11=Dec
    if (m === 11 || m <= 1) return 'winter';
    if (m >= 2 && m <= 4) return 'spring';
    if (m >= 5 && m <= 7) return 'summer';
    return 'autumn';
  }

  function getSeasonMode() {
    try {
      var saved = localStorage.getItem(SEASON_STORAGE_KEY);
      if (saved === 'auto' || VALID_SEASONS.indexOf(saved) !== -1) return saved;
      if (saved === 'classic') return 'summer';
    } catch (e) {}
    return 'auto';
  }

  function setSeasonMode(mode) {
    var v = (mode === 'auto' || VALID_SEASONS.indexOf(mode) !== -1) ? mode : 'auto';
    try { localStorage.setItem(SEASON_STORAGE_KEY, v); } catch (e) {}
    return v;
  }

  function getActiveSeason() {
    var mode = getSeasonMode();
    return mode === 'auto' ? detectCalendarSeason() : mode;
  }

  function getSeasonLabel(season) {
    return SEASON_LABELS[season || getActiveSeason()] || 'Зима';
  }

  // Backward-compatible helper used by FX and older call sites
  function isSantaHatEnabled() {
    return getActiveSeason() === 'winter';
  }

  function setSantaHatEnabled(val) {
    setSeasonMode(val ? 'winter' : 'summer');
    return isSantaHatEnabled();
  }

  function nextPhrase() {
    var season = getActiveSeason();
    var list = PHRASES_BY_SEASON[season] || PHRASES_BY_SEASON.summer;
    phraseIdx = (phraseIdx + 1) % list.length;
    return list[phraseIdx];
  }

  function getGreetingPhrase(canClaimDaily, dailyPuzzleDone) {
    if (canClaimDaily) return 'Тебя ждёт ежедневный подарок!';
    if (!dailyPuzzleDone) return 'Кроссворд дня готов — сыграем?';
    var season = getActiveSeason();
    if (season === 'winter') return 'Снежный день — самое время для слов!';
    if (season === 'spring') return 'Свежие слова на весенней поляне!';
    if (season === 'autumn') return 'Уютный вечер для кроссворда!';
    return 'Готов разгадать пару слов?';
  }

  function resolveLook(customLook) {
    var look = { hat: 'none', eyes: 'none', outfit: 'none' };
    try {
      var State = window.CROSSLY.State;
      if (State && typeof State.getMascotLook === 'function') {
        var eq = State.getMascotLook();
        if (eq) {
          look.hat = eq.hat || 'none';
          look.eyes = eq.eyes || 'none';
          look.outfit = eq.outfit || 'none';
        }
      }
    } catch (e) {}
    if (customLook && typeof customLook === 'object') {
      if (typeof customLook.hat === 'string') look.hat = customLook.hat;
      if (typeof customLook.eyes === 'string') look.eyes = customLook.eyes;
      if (typeof customLook.outfit === 'string') look.outfit = customLook.outfit;
    }
    return look;
  }

  // ==================== SEASONAL GROUND DIORAMA (4 SEASONS) ====================
  function renderGroundDiorama(season, p) {
    if (season === 'winter') {
      return (
        '<g class="mascot-ground">' +
          // Ambient drop shadow
          '<ellipse cx="110" cy="212" rx="78" ry="13" fill="#0A1628" opacity="0.26"/>' +
          // 3D icy base rim
          '<path d="M36 188 C36 206 68 214 110 214 C152 214 184 206 184 188 L184 180 C184 196 152 204 110 204 C68 204 36 196 36 180 Z" fill="url(#' + p + 'wRim)"/>' +
          // Soft snowy mound top
          '<ellipse cx="110" cy="182" rx="74" ry="20" fill="url(#' + p + 'wTop)"/>' +
          '<ellipse cx="104" cy="176" rx="52" ry="11" fill="#FFFFFF" opacity="0.72"/>' +
          // Cozy snow-dusted mini pine tree (left)
          '<g transform="translate(46, 152)">' +
            '<rect x="7.5" y="21" width="5" height="9" rx="2" fill="#7C4D33"/>' +
            '<path d="M10 3 L20 17 L0 17 Z" fill="url(#' + p + 'pine)"/>' +
            '<path d="M10 10 L22 24 L-2 24 Z" fill="url(#' + p + 'pine)"/>' +
            '<path d="M10 3 L14.5 9.5 C12 11 8 11 5.5 9.5 Z" fill="#F8FAFC"/>' +
            '<path d="M10 11 L15.5 16.5 C12.5 17.8 7.5 17.8 4.5 16.5 Z" fill="#EFF6FF" opacity="0.9"/>' +
          '</g>' +
          // Snowdrift & tiny ice crystal (right)
          '<ellipse cx="163" cy="179" rx="13" ry="6" fill="#E0F2FE"/>' +
          '<ellipse cx="160" cy="177" rx="8" ry="3.5" fill="#FFFFFF" opacity="0.88"/>' +
          '<path d="M167 166 L168.6 170.2 L172.8 171.8 L168.6 173.4 L167 177.6 L165.4 173.4 L161.2 171.8 L165.4 170.2 Z" fill="#BAE6FD"/>' +
          // Contact shadow under sneakers
          '<ellipse cx="94" cy="187" rx="16" ry="4.5" fill="#6488B4" opacity="0.34"/>' +
          '<ellipse cx="127" cy="187" rx="16" ry="4.5" fill="#6488B4" opacity="0.34"/>' +
        '</g>'
      );
    }

    if (season === 'spring') {
      return (
        '<g class="mascot-ground">' +
          '<ellipse cx="110" cy="212" rx="78" ry="13" fill="#0B1E13" opacity="0.24"/>' +
          // Warm terracotta earth rim
          '<path d="M36 188 C36 206 68 214 110 214 C152 214 184 206 184 188 L184 180 C184 196 152 204 110 204 C68 204 36 196 36 180 Z" fill="url(#' + p + 'eRim)"/>' +
          // Fresh spring mint-green grass top
          '<ellipse cx="110" cy="182" rx="74" ry="20" fill="url(#' + p + 'spTop)"/>' +
          '<ellipse cx="105" cy="176" rx="50" ry="10" fill="#B7F4C4" opacity="0.45"/>' +
          // Sprouting blades & spring daisies (left)
          '<path d="M51 180 Q47 170 43 166 Q50 169 54 178 Z" fill="#2F9E44"/>' +
          '<path d="M56 179 Q58 168 63 164 Q60 172 59 179 Z" fill="#40C057"/>' +
          '<g transform="translate(55, 169)">' +
            '<circle cx="0" cy="-4.5" r="3" fill="#FFFFFF"/>' +
            '<circle cx="4.3" cy="-1.2" r="3" fill="#FFF0F6"/>' +
            '<circle cx="2.6" cy="3.8" r="3" fill="#FFFFFF"/>' +
            '<circle cx="-2.6" cy="3.8" r="3" fill="#FFF0F6"/>' +
            '<circle cx="-4.3" cy="-1.2" r="3" fill="#FFFFFF"/>' +
            '<circle cx="0" cy="0" r="2.7" fill="#FFD43B"/>' +
          '</g>' +
          // Little pink blossom & clover (right)
          '<path d="M161 180 Q165 170 170 167 Q166 173 164 180 Z" fill="#2F9E44"/>' +
          '<g transform="translate(165, 173)">' +
            '<circle cx="0" cy="-3.6" r="2.5" fill="#FFDEEB"/>' +
            '<circle cx="3.5" cy="0" r="2.5" fill="#FCC2D7"/>' +
            '<circle cx="0" cy="3.6" r="2.5" fill="#FFDEEB"/>' +
            '<circle cx="-3.5" cy="0" r="2.5" fill="#FCC2D7"/>' +
            '<circle cx="0" cy="0" r="2.1" fill="#FFE066"/>' +
          '</g>' +
          '<ellipse cx="94" cy="187" rx="16" ry="4.5" fill="#1B5E32" opacity="0.34"/>' +
          '<ellipse cx="127" cy="187" rx="16" ry="4.5" fill="#1B5E32" opacity="0.34"/>' +
        '</g>'
      );
    }

    if (season === 'autumn') {
      return (
        '<g class="mascot-ground">' +
          '<ellipse cx="110" cy="212" rx="78" ry="13" fill="#1E0F05" opacity="0.28"/>' +
          // Rich chestnut soil rim
          '<path d="M36 188 C36 206 68 214 110 214 C152 214 184 206 184 188 L184 180 C184 196 152 204 110 204 C68 204 36 196 36 180 Z" fill="url(#' + p + 'auRim)"/>' +
          // Golden-amber autumn ground top
          '<ellipse cx="110" cy="182" rx="74" ry="20" fill="url(#' + p + 'auTop)"/>' +
          '<ellipse cx="105" cy="176" rx="50" ry="10" fill="#FDE68A" opacity="0.32"/>' +
          // Fallen crimson & amber maple leaves (left)
          '<g transform="translate(54, 177) rotate(-18)">' +
            '<path d="M0 -8 L2.5 -3 L8 -4 L4 0 L7 5 L2 3 L0 7 L-2 3 L-7 5 L-4 0 L-8 -4 L-2.5 -3 Z" fill="#E8590C"/>' +
            '<path d="M0 -5 L0 6" stroke="#9C3608" stroke-width="1" stroke-linecap="round"/>' +
          '</g>' +
          '<ellipse cx="68" cy="186" rx="6" ry="3.2" fill="#F59F00" transform="rotate(14 68 186)"/>' +
          // Cute acorn + golden leaf (right)
          '<g transform="translate(162, 177) rotate(16)">' +
            '<path d="M0 -7 L2 -2.5 L7 -3 L3.5 0 L6 4.5 L1.8 2.5 L0 6 L-1.8 2.5 L-6 4.5 L-3.5 0 L-7 -3 L-2 -2.5 Z" fill="#D9480F"/>' +
          '</g>' +
          '<g transform="translate(150, 185) rotate(-15)">' +
            '<ellipse cx="0" cy="2" rx="4.2" ry="5" fill="#B45309"/>' +
            '<path d="M-4.6 -0.5 C-4.6 -4.5 4.6 -4.5 4.6 -0.5 Z" fill="#78350F"/>' +
            '<path d="M0 -4 L0.8 -6.5" stroke="#78350F" stroke-width="1.3" stroke-linecap="round"/>' +
          '</g>' +
          '<ellipse cx="94" cy="187" rx="16" ry="4.5" fill="#5C2D0C" opacity="0.38"/>' +
          '<ellipse cx="127" cy="187" rx="16" ry="4.5" fill="#5C2D0C" opacity="0.38"/>' +
        '</g>'
      );
    }

    // Default: Summer sunlit meadow
    return (
      '<g class="mascot-ground">' +
        '<ellipse cx="110" cy="212" rx="78" ry="13" fill="#0B1E10" opacity="0.25"/>' +
        '<path d="M36 188 C36 206 68 214 110 214 C152 214 184 206 184 188 L184 180 C184 196 152 204 110 204 C68 204 36 196 36 180 Z" fill="url(#' + p + 'suRim)"/>' +
        '<ellipse cx="110" cy="182" rx="74" ry="20" fill="url(#' + p + 'suTop)"/>' +
        '<ellipse cx="105" cy="176" rx="52" ry="10" fill="#C7F970" opacity="0.38"/>' +
        // Smooth warm pebbles & sunlit grass (left)
        '<ellipse cx="56" cy="182" rx="8.5" ry="4.5" fill="#CBD5E1"/>' +
        '<ellipse cx="54" cy="180.5" rx="5" ry="2.2" fill="#F1F5F9" opacity="0.8"/>' +
        '<ellipse cx="66" cy="185" rx="5" ry="2.8" fill="#94A3B8"/>' +
        '<path d="M47 179 Q44 168 41 164 Q48 168 50 177 Z" fill="#2B8A3E"/>' +
        // Sun-dandelion & grass blades (right)
        '<path d="M161 180 Q164 169 169 165 Q165 173 164 180 Z" fill="#2B8A3E"/>' +
        '<circle cx="168" cy="172" r="4.5" fill="#FFD43B"/>' +
        '<circle cx="168" cy="172" r="2.2" fill="#F59F00"/>' +
        '<ellipse cx="155" cy="184" rx="5.5" ry="3" fill="#CBD5E1"/>' +
        '<ellipse cx="94" cy="187" rx="16" ry="4.5" fill="#185A28" opacity="0.36"/>' +
        '<ellipse cx="127" cy="187" rx="16" ry="4.5" fill="#185A28" opacity="0.36"/>' +
      '</g>'
    );
  }

  // ==================== BACK LAYER: CAPE ====================
  function renderBackOutfit(outfit, p) {
    if (outfit !== 'cape') return '';
    return (
      '<g class="mascot-cape-back">' +
        '<path d="M77 122 C58 134 51 162 57 180 C76 184 93 176 110 178 C127 176 144 184 163 180 C169 162 162 134 143 122 Z" fill="url(#' + p + 'cape)"/>' +
        '<path d="M58 176 C77 181 94 173 110 175 C126 173 143 181 162 176" fill="none" stroke="#FCD34D" stroke-width="2.6" stroke-linecap="round" opacity="0.88"/>' +
      '</g>'
    );
  }

  // ==================== LEGS & STYLISH 2.5D SNEAKERS ====================
  function renderLegsAndSneakers(outfit, p) {
    var shoeGrad = (outfit === 'hoodie') ? (p + 'shoeTeal')
      : (outfit === 'cape') ? (p + 'shoePurple')
      : (p + 'shoeBlue');
    return (
      '<g class="mascot-legs">' +
        // Left leg
        '<path d="M96 152 L93 172" stroke="#D97706" stroke-width="9" stroke-linecap="round"/>' +
        '<path d="M95 152 L92 171" stroke="#FBBF24" stroke-width="4.5" stroke-linecap="round" opacity="0.75"/>' +
        // Right leg
        '<path d="M124 152 L127 172" stroke="#D97706" stroke-width="9" stroke-linecap="round"/>' +
        '<path d="M123 152 L126 171" stroke="#FBBF24" stroke-width="4.5" stroke-linecap="round" opacity="0.75"/>' +
        // Left chunky 2.5D sneaker
        '<g transform="translate(76, 169)">' +
          '<path d="M5 13 C3 6 9 1 18 1 C24 1 28 5 28 11 L28 15 C28 17 26 18 23 18 L7 18 C3 18 2 16 5 13 Z" fill="url(#' + shoeGrad + ')"/>' +
          '<path d="M3 14 C3 17.5 6 19 10 19 L24 19 C27.5 19 29 17.5 29 14.5 L29 13.2 C25 14.8 9 14.8 3 13.2 Z" fill="#F8FAFC"/>' +
          '<path d="M8 7 C11 5.2 15 5.2 18 7" fill="none" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" opacity="0.85"/>' +
          '<ellipse cx="10" cy="9.5" rx="3.5" ry="1.8" fill="#FFFFFF" opacity="0.32" transform="rotate(-18 10 9.5)"/>' +
        '</g>' +
        // Right chunky 2.5D sneaker
        '<g transform="translate(116, 169)">' +
          '<path d="M25 13 C27 6 21 1 12 1 C6 1 2 5 2 11 L2 15 C2 17 4 18 7 18 L23 18 C27 18 28 16 25 13 Z" fill="url(#' + shoeGrad + ')"/>' +
          '<path d="M27 14 C27 17.5 24 19 20 19 L6 19 C2.5 19 1 17.5 1 14.5 L1 13.2 C5 14.8 21 14.8 27 13.2 Z" fill="#F8FAFC"/>' +
          '<path d="M12 7 C15 5.2 19 5.2 22 7" fill="none" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" opacity="0.85"/>' +
          '<ellipse cx="20" cy="9.5" rx="3.5" ry="1.8" fill="#FFFFFF" opacity="0.32" transform="rotate(18 20 9.5)"/>' +
        '</g>' +
      '</g>'
    );
  }

  // ==================== 2.5D ARMS BY MOOD & OUTFIT ====================
  function renderArms(mood, outfit, p) {
    var sleeveCol = (outfit === 'hoodie') ? '#2563EB'
      : (outfit === 'vest') ? '#F1F5F9'
      : '#F59E0B';
    var sleeveHi = (outfit === 'hoodie') ? '#60A5FA'
      : (outfit === 'vest') ? '#FFFFFF'
      : '#FDE047';
    var handFill = 'url(#' + p + 'hand)';

    if (mood === 'celebrate') {
      return (
        '<g class="mascot-arm-left">' +
          '<path d="M77 121 C62 110 53 96 50 82" fill="none" stroke="' + sleeveCol + '" stroke-width="10.5" stroke-linecap="round"/>' +
          '<path d="M76 119 C63 109 54 96 51 83" fill="none" stroke="' + sleeveHi + '" stroke-width="3.6" stroke-linecap="round" opacity="0.62"/>' +
          '<circle cx="49" cy="79" r="7.5" fill="' + handFill + '"/>' +
          '<circle cx="46.5" cy="76.5" r="2.2" fill="#FFFFFF" opacity="0.55"/>' +
        '</g>' +
        '<g class="mascot-arm-right">' +
          '<path d="M143 121 C158 110 167 96 170 82" fill="none" stroke="' + sleeveCol + '" stroke-width="10.5" stroke-linecap="round"/>' +
          '<path d="M144 119 C157 109 166 96 169 83" fill="none" stroke="' + sleeveHi + '" stroke-width="3.6" stroke-linecap="round" opacity="0.55"/>' +
          '<circle cx="171" cy="79" r="7.5" fill="' + handFill + '"/>' +
          '<circle cx="168.5" cy="76.5" r="2.2" fill="#FFFFFF" opacity="0.55"/>' +
        '</g>'
      );
    }

    if (mood === 'focused') {
      return (
        '<g class="mascot-arm-left">' +
          '<path d="M77 122 C63 127 62 141 74 146" fill="none" stroke="' + sleeveCol + '" stroke-width="10.5" stroke-linecap="round"/>' +
          '<path d="M76 121 C65 126 64 139 74 144" fill="none" stroke="' + sleeveHi + '" stroke-width="3.5" stroke-linecap="round" opacity="0.55"/>' +
          '<circle cx="76" cy="146" r="7" fill="' + handFill + '"/>' +
        '</g>' +
        '<g class="mascot-arm-right">' +
          '<path d="M143 122 C157 127 158 141 146 146" fill="none" stroke="' + sleeveCol + '" stroke-width="10.5" stroke-linecap="round"/>' +
          '<path d="M144 121 C155 126 156 139 146 144" fill="none" stroke="' + sleeveHi + '" stroke-width="3.5" stroke-linecap="round" opacity="0.5"/>' +
          '<circle cx="144" cy="146" r="7" fill="' + handFill + '"/>' +
        '</g>'
      );
    }

    if (mood === 'sad') {
      return (
        '<g class="mascot-arm-left">' +
          '<path d="M77 124 C67 134 65 147 68 157" fill="none" stroke="' + sleeveCol + '" stroke-width="10" stroke-linecap="round"/>' +
          '<circle cx="68" cy="159" r="6.8" fill="' + handFill + '"/>' +
        '</g>' +
        '<g class="mascot-arm-right">' +
          '<path d="M143 124 C153 134 155 147 152 157" fill="none" stroke="' + sleeveCol + '" stroke-width="10" stroke-linecap="round"/>' +
          '<circle cx="152" cy="159" r="6.8" fill="' + handFill + '"/>' +
        '</g>'
      );
    }

    // Happy & Wink: friendly left wave + confident right hand
    return (
      '<g class="mascot-arm-left">' +
        '<path d="M77 123 C62 117 55 106 53 94" fill="none" stroke="' + sleeveCol + '" stroke-width="10.5" stroke-linecap="round"/>' +
        '<path d="M76 121 C63 116 56 105 54 95" fill="none" stroke="' + sleeveHi + '" stroke-width="3.6" stroke-linecap="round" opacity="0.62"/>' +
        '<circle cx="52" cy="91" r="7.5" fill="' + handFill + '"/>' +
        '<circle cx="49.5" cy="88.5" r="2.2" fill="#FFFFFF" opacity="0.55"/>' +
      '</g>' +
      '<g class="mascot-arm-right">' +
        '<path d="M143 124 C155 130 160 140 157 150" fill="none" stroke="' + sleeveCol + '" stroke-width="10.5" stroke-linecap="round"/>' +
        '<path d="M144 123 C154 129 158 138 156 148" fill="none" stroke="' + sleeveHi + '" stroke-width="3.5" stroke-linecap="round" opacity="0.52"/>' +
        '<circle cx="156" cy="152" r="7.2" fill="' + handFill + '"/>' +
        '<circle cx="154" cy="150" r="2" fill="#FFFFFF" opacity="0.5"/>' +
      '</g>'
    );
  }

  // ==================== 2.5D VOLUMETRIC PENCIL BODY ====================
  function renderPencilCore(p) {
    return (
      '<g class="mascot-pencil-core">' +
        // Sharpened wooden cone + graphite nib tucked cleanly between legs
        '<path d="M77 137 L107 167 C108.8 168.8 111.2 168.8 113 167 L143 137 Z" fill="url(#' + p + 'wood)"/>' +
        '<path d="M97 157 L107 167 C108.8 168.8 111.2 168.8 113 167 L123 157 C116 155.5 104 155.5 97 157 Z" fill="url(#' + p + 'lead)"/>' +
        '<ellipse cx="107" cy="161" rx="2.6" ry="1.2" fill="#94A3B8" opacity="0.45" transform="rotate(-35 107 161)"/>' +

        // 3-Faceted Hexagonal Pencil Barrel (Zero harsh black strokes — soft 2.5D shading!)
        // Left sunlit facet
        '<path d="M76 66 L96 66 L96 141 C91 144 82 143 76 138 Z" fill="url(#' + p + 'facL)"/>' +
        // Center main amber facet
        '<path d="M96 66 L124 66 L124 141 C116 145 104 145 96 141 Z" fill="url(#' + p + 'facM)"/>' +
        // Right warm shaded facet
        '<path d="M124 66 L144 66 L144 138 C138 143 129 144 124 141 Z" fill="url(#' + p + 'facR)"/>' +

        // Soft glossy specular rim highlight on left edge
        '<rect x="81" y="71" width="5.5" height="63" rx="2.75" fill="#FFFFFF" opacity="0.34"/>' +
        // Subtle facet divider glow lines
        '<line x1="96" y1="67" x2="96" y2="140" stroke="#FFFBEB" stroke-width="1" opacity="0.45"/>' +
        '<line x1="124" y1="67" x2="124" y2="140" stroke="#B45309" stroke-width="1" opacity="0.28"/>' +

        // Soft Pink 2.5D Eraser Top
        '<path d="M77 56 C77 39 89 32 110 32 C131 32 143 39 143 56 L143 60 L77 60 Z" fill="url(#' + p + 'eraser)"/>' +
        '<path d="M84 51 C85 41 94 37 104 37" fill="none" stroke="#FFFFFF" stroke-width="4.2" stroke-linecap="round" opacity="0.52"/>' +
        '<circle cx="83" cy="54" r="2" fill="#FFFFFF" opacity="0.48"/>' +

        // Brushed Metallic Silver Ferrule (with realistic 2.5D grooves)
        '<rect x="75" y="55" width="70" height="14" rx="5" fill="url(#' + p + 'ferrule)"/>' +
        '<line x1="78" y1="59.5" x2="142" y2="59.5" stroke="#FFFFFF" stroke-width="1.4" stroke-linecap="round" opacity="0.65"/>' +
        '<line x1="78" y1="64.5" x2="142" y2="64.5" stroke="#64748B" stroke-width="1.2" stroke-linecap="round" opacity="0.45"/>' +
        // Subtle shadow cast by ferrule onto yellow barrel
        '<rect x="76" y="69" width="68" height="3.5" fill="#92400E" opacity="0.14"/>' +
      '</g>'
    );
  }

  // ==================== FRONT OUTFIT LAYER ====================
  function renderFrontOutfit(outfit, p) {
    if (outfit === 'scarf') {
      return (
        '<g class="mascot-outfit">' +
          // Fluttering tail on right
          '<path d="M126 130 C138 134 146 146 142 162 L129 160 C131 148 128 139 121 134 Z" fill="url(#' + p + 'scarfTail)"/>' +
          '<path d="M132 153 L141 155" stroke="#FDE68A" stroke-width="2.2" stroke-linecap="round" opacity="0.85"/>' +
          // Cozy wrapped neck band
          '<path d="M73 123 C86 131 134 131 147 123 C149 130 148 138 145 141 C130 148 90 148 75 141 C72 138 71 130 73 123 Z" fill="url(#' + p + 'scarf)"/>' +
          // Soft knitted stripes & highlight
          '<path d="M79 131 C96 137 124 137 141 131" fill="none" stroke="#FDE68A" stroke-width="2.2" stroke-linecap="round" opacity="0.72"/>' +
          '<path d="M84 127 C98 131 112 131 122 129" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" opacity="0.28"/>' +
        '</g>'
      );
    }

    if (outfit === 'hoodie') {
      return (
        '<g class="mascot-outfit">' +
          // Main cozy hoodie torso
          '<path d="M75 121 C88 128 132 128 145 121 L147 146 C147 151 142 154 136 154 L84 154 C78 154 73 151 73 146 Z" fill="url(#' + p + 'hoodie)"/>' +
          // Soft collar fold
          '<path d="M75 121 C89 131 131 131 145 121 C143 116 134 119 110 123 C86 119 77 116 75 121 Z" fill="#1D4ED8" opacity="0.85"/>' +
          // Kangaroo front pocket
          '<path d="M90 137 L130 137 L133 150 C120 152 100 152 87 150 Z" fill="#1E40AF" opacity="0.52"/>' +
          '<path d="M91 137.5 L129 137.5" stroke="#93C5FD" stroke-width="1.2" stroke-linecap="round" opacity="0.5"/>' +
          // Cream hoodie drawstrings
          '<path d="M101 127 C100 134 100 139 99 144" fill="none" stroke="#F8FAFC" stroke-width="2.2" stroke-linecap="round"/>' +
          '<path d="M119 127 C120 134 120 139 121 144" fill="none" stroke="#F8FAFC" stroke-width="2.2" stroke-linecap="round"/>' +
          '<circle cx="99" cy="144.5" r="1.6" fill="#FCD34D"/>' +
          '<circle cx="121" cy="144.5" r="1.6" fill="#FCD34D"/>' +
          // Soft specular sheen on left shoulder
          '<path d="M80 129 L80 147" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" opacity="0.22"/>' +
        '</g>'
      );
    }

    if (outfit === 'vest') {
      return (
        '<g class="mascot-outfit">' +
          // Crisp white shirt base
          '<path d="M75 122 L145 122 L145 147 C132 153 88 153 75 147 Z" fill="#F8FAFC"/>' +
          // Emerald-navy erudite waistcoat panels
          '<path d="M75 122 L99 122 L110 137 L121 122 L145 122 L146 146 C146 151 141 154 135 154 L110 151 L85 154 C79 154 74 151 74 146 Z" fill="url(#' + p + 'vest)"/>' +
          // Gold buttons
          '<circle cx="110" cy="141" r="2.1" fill="#FCD34D"/>' +
          '<circle cx="110" cy="147.5" r="2.1" fill="#FCD34D"/>' +
          // Crisp white shirt collar wings
          '<path d="M97 122 L110 131 L104 121 Z" fill="#FFFFFF"/>' +
          '<path d="M123 122 L110 131 L116 121 Z" fill="#FFFFFF"/>' +
          // Crimson 2.5D bowtie
          '<g transform="translate(110, 127)">' +
            '<path d="M0 0 L-11 -5.5 C-13 -2 -13 2 -11 5.5 Z" fill="#E11D48"/>' +
            '<path d="M0 0 L11 -5.5 C13 -2 13 2 11 5.5 Z" fill="#BE123C"/>' +
            '<rect x="-2.6" y="-2.8" width="5.2" height="5.6" rx="2.2" fill="#FB7185"/>' +
          '</g>' +
        '</g>'
      );
    }

    if (outfit === 'cape') {
      return (
        '<g class="mascot-outfit">' +
          // Royal golden collar clasp + star brooch
          '<path d="M76 122 C90 131 130 131 144 122 C145 127 143 132 139 134 C126 139 94 139 81 134 C77 132 75 127 76 122 Z" fill="url(#' + p + 'cape)"/>' +
          '<path d="M79 125 C94 132 126 132 141 125" fill="none" stroke="#FCD34D" stroke-width="2" stroke-linecap="round" opacity="0.88"/>' +
          '<circle cx="110" cy="132" r="6.5" fill="url(#' + p + 'gold)"/>' +
          '<path d="M110 127.6 L111.3 130.6 L114.6 131 L112.1 133.1 L112.8 136.3 L110 134.6 L107.2 136.3 L107.9 133.1 L105.4 131 L108.7 130.6 Z" fill="#FFFBEB"/>' +
        '</g>'
      );
    }

    return '';
  }

  // ==================== EXPRESSIVE TELEGRAM-STICKER 2.5D FACE ====================
  function renderFace(mood, p) {
    // Soft radial cheeks
    var cheeks =
      '<ellipse cx="86.5" cy="109.5" rx="7" ry="4.2" fill="url(#' + p + 'blush)"/>' +
      '<ellipse cx="133.5" cy="109.5" rx="7" ry="4.2" fill="url(#' + p + 'blush)"/>';

    if (mood === 'celebrate') {
      return (
        '<g class="mascot-face">' +
          cheeks +
          // Joyful curved laughing eyes
          '<g class="mascot-eyes">' +
            '<path d="M88 99 C91 91 101 91 104 99" fill="none" stroke="#2D1B4E" stroke-width="4" stroke-linecap="round"/>' +
            '<path d="M116 99 C119 91 129 91 132 99" fill="none" stroke="#2D1B4E" stroke-width="4" stroke-linecap="round"/>' +
          '</g>' +
          // Raised happy brows
          '<path d="M89 87 C93 83.5 99 83.5 103 86.5" fill="none" stroke="#9A3412" stroke-width="2.6" stroke-linecap="round"/>' +
          '<path d="M117 86.5 C121 83.5 127 83.5 131 87" fill="none" stroke="#9A3412" stroke-width="2.6" stroke-linecap="round"/>' +
          // Big joyful open smile with cute tongue
          '<path d="M97 107 C103 108.5 117 108.5 123 107 C122.5 119 116.5 123.5 110 123.5 C103.5 123.5 97.5 119 97 107 Z" fill="#5B1932"/>' +
          '<path d="M99.5 107.6 C104 108.8 116 108.8 120.5 107.6 C119 111.2 101 111.2 99.5 107.6 Z" fill="#FFFFFF"/>' +
          '<ellipse cx="110" cy="119.5" rx="6.5" ry="3.4" fill="#FB7185"/>' +
        '</g>'
      );
    }

    if (mood === 'wink') {
      return (
        '<g class="mascot-face">' +
          cheeks +
          '<g class="mascot-eyes">' +
            // Left glossy 2.5D eye
            '<ellipse cx="96" cy="98" rx="7.2" ry="8.4" fill="#1E1B3A"/>' +
            '<ellipse cx="96" cy="101.5" rx="4.4" ry="2.8" fill="#6366F1" opacity="0.55"/>' +
            '<circle cx="93.2" cy="94.5" r="2.9" fill="#FFFFFF"/>' +
            '<circle cx="98.8" cy="100.5" r="1.2" fill="#FFFFFF" opacity="0.85"/>' +
            // Right playful wink
            '<path d="M116 98 C120 92.5 128 92.5 132 98" fill="none" stroke="#2D1B4E" stroke-width="3.8" stroke-linecap="round"/>' +
          '</g>' +
          '<path d="M89 86.5 C93 83.5 99 83.5 103 86.5" fill="none" stroke="#9A3412" stroke-width="2.5" stroke-linecap="round"/>' +
          '<path d="M117 87 C121 84.5 127 84.5 131 87.5" fill="none" stroke="#9A3412" stroke-width="2.5" stroke-linecap="round"/>' +
          // Warm cheeky grin
          '<path d="M99 109 C104 115 117 115 122 108.5" fill="none" stroke="#5B1932" stroke-width="3.4" stroke-linecap="round"/>' +
        '</g>'
      );
    }

    if (mood === 'focused') {
      return (
        '<g class="mascot-face">' +
          cheeks +
          '<g class="mascot-eyes">' +
            '<ellipse cx="96" cy="99" rx="6.6" ry="7.2" fill="#1E1B3A"/>' +
            '<ellipse cx="96" cy="102" rx="4" ry="2.3" fill="#6366F1" opacity="0.5"/>' +
            '<circle cx="93.6" cy="96.2" r="2.5" fill="#FFFFFF"/>' +
            '<ellipse cx="124" cy="99" rx="6.6" ry="7.2" fill="#1E1B3A"/>' +
            '<ellipse cx="124" cy="102" rx="4" ry="2.3" fill="#6366F1" opacity="0.5"/>' +
            '<circle cx="121.6" cy="96.2" r="2.5" fill="#FFFFFF"/>' +
          '</g>' +
          // Determined slanted brows
          '<path d="M88 86.5 L103.5 90.5" fill="none" stroke="#7C2D12" stroke-width="3" stroke-linecap="round"/>' +
          '<path d="M132 86.5 L116.5 90.5" fill="none" stroke="#7C2D12" stroke-width="3" stroke-linecap="round"/>' +
          // Confident smirk
          '<path d="M101 112 C107 114.5 114 114 120 110.5" fill="none" stroke="#5B1932" stroke-width="3.2" stroke-linecap="round"/>' +
        '</g>'
      );
    }

    if (mood === 'sad') {
      return (
        '<g class="mascot-face">' +
          '<g class="mascot-eyes">' +
            '<ellipse cx="96" cy="100" rx="6.6" ry="7.4" fill="#1E1B3A"/>' +
            '<circle cx="93.8" cy="97.2" r="2.8" fill="#FFFFFF"/>' +
            '<circle cx="98.2" cy="102.5" r="1.4" fill="#BAE6FD"/>' +
            '<ellipse cx="124" cy="100" rx="6.6" ry="7.4" fill="#1E1B3A"/>' +
            '<circle cx="121.8" cy="97.2" r="2.8" fill="#FFFFFF"/>' +
            '<circle cx="126.2" cy="102.5" r="1.4" fill="#BAE6FD"/>' +
          '</g>' +
          '<path d="M89 90.5 L102 86.5" fill="none" stroke="#9A3412" stroke-width="2.6" stroke-linecap="round"/>' +
          '<path d="M131 90.5 L118 86.5" fill="none" stroke="#9A3412" stroke-width="2.6" stroke-linecap="round"/>' +
          '<path d="M101 115 C106 110 114 110 119 115" fill="none" stroke="#5B1932" stroke-width="3" stroke-linecap="round"/>' +
        '</g>'
      );
    }

    // Default happy glossy sticker face
    return (
      '<g class="mascot-face">' +
        cheeks +
        '<g class="mascot-eyes">' +
          '<ellipse cx="96" cy="98" rx="7.2" ry="8.4" fill="#1E1B3A"/>' +
          '<ellipse cx="96" cy="101.5" rx="4.4" ry="2.8" fill="#6366F1" opacity="0.55"/>' +
          '<circle cx="93.2" cy="94.5" r="2.9" fill="#FFFFFF"/>' +
          '<circle cx="98.8" cy="100.5" r="1.2" fill="#FFFFFF" opacity="0.85"/>' +
          '<ellipse cx="124" cy="98" rx="7.2" ry="8.4" fill="#1E1B3A"/>' +
          '<ellipse cx="124" cy="101.5" rx="4.4" ry="2.8" fill="#6366F1" opacity="0.55"/>' +
          '<circle cx="121.2" cy="94.5" r="2.9" fill="#FFFFFF"/>' +
          '<circle cx="126.8" cy="100.5" r="1.2" fill="#FFFFFF" opacity="0.85"/>' +
        '</g>' +
        '<path d="M89 86.5 C93 83.5 99 83.5 103 86.5" fill="none" stroke="#9A3412" stroke-width="2.5" stroke-linecap="round"/>' +
        '<path d="M117 86.5 C121 83.5 127 83.5 131 86.5" fill="none" stroke="#9A3412" stroke-width="2.5" stroke-linecap="round"/>' +
        '<path d="M98.5 108.5 C104 117 116 117 121.5 108.5 C117 110.2 103 110.2 98.5 108.5 Z" fill="#5B1932"/>' +
        '<ellipse cx="110" cy="113.8" rx="4.6" ry="2.1" fill="#FB7185"/>' +
      '</g>'
    );
  }

  // ==================== EYES / GLASSES ACCESSORY LAYER ====================
  function renderEyesAccessory(eyes, p) {
    if (eyes === 'round') {
      return (
        '<g class="mascot-glasses">' +
          '<circle cx="96" cy="98" r="11.5" fill="url(#' + p + 'lens)" stroke="#3B2F2F" stroke-width="2.6"/>' +
          '<circle cx="124" cy="98" r="11.5" fill="url(#' + p + 'lens)" stroke="#3B2F2F" stroke-width="2.6"/>' +
          '<path d="M107.5 97.5 Q110 95.5 112.5 97.5" fill="none" stroke="#3B2F2F" stroke-width="2.5" stroke-linecap="round"/>' +
          '<line x1="76" y1="95" x2="84.5" y2="97" stroke="#3B2F2F" stroke-width="2.4" stroke-linecap="round"/>' +
          '<line x1="135.5" y1="97" x2="144" y2="95" stroke="#3B2F2F" stroke-width="2.4" stroke-linecap="round"/>' +
          '<path d="M89.5 93 L94 89.5" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" opacity="0.72"/>' +
          '<path d="M117.5 93 L122 89.5" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" opacity="0.72"/>' +
        '</g>'
      );
    }

    if (eyes === 'shades') {
      return (
        '<g class="mascot-glasses">' +
          '<path d="M76 93.5 L83 94.5" stroke="#1E293B" stroke-width="2.8" stroke-linecap="round"/>' +
          '<path d="M137 94.5 L144 93.5" stroke="#1E293B" stroke-width="2.8" stroke-linecap="round"/>' +
          // Sleek dark 2.5D wayfarer/cool shades
          '<path d="M82 91 C82 88.5 85 88 95.5 88 C104.5 88 107.5 89.5 107.5 94 C107.5 102.5 102.5 107.5 94.5 107.5 C86 107.5 82 102 82 91 Z" fill="url(#' + p + 'shades)" stroke="#0F172A" stroke-width="2"/>' +
          '<path d="M112.5 94 C112.5 89.5 115.5 88 124.5 88 C135 88 138 88.5 138 91 C138 102 134 107.5 125.5 107.5 C117.5 107.5 112.5 102.5 112.5 94 Z" fill="url(#' + p + 'shades)" stroke="#0F172A" stroke-width="2"/>' +
          '<path d="M106.5 92.5 Q110 90.5 113.5 92.5" fill="none" stroke="#FCD34D" stroke-width="2.6" stroke-linecap="round"/>' +
          // Glossy diagonal reflections
          '<path d="M87 101 L95 90.5" stroke="#38BDF8" stroke-width="2.6" stroke-linecap="round" opacity="0.55"/>' +
          '<path d="M93 103 L99 95" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" opacity="0.65"/>' +
          '<path d="M117 101 L125 90.5" stroke="#38BDF8" stroke-width="2.6" stroke-linecap="round" opacity="0.55"/>' +
          '<path d="M123 103 L129 95" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round" opacity="0.65"/>' +
        '</g>'
      );
    }

    if (eyes === 'monocle') {
      return (
        '<g class="mascot-glasses">' +
          '<circle cx="124" cy="98" r="11.5" fill="url(#' + p + 'lens)" stroke="url(#' + p + 'gold)" stroke-width="2.8"/>' +
          '<path d="M118 93 L122.5 89.5" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" opacity="0.8"/>' +
          '<path d="M135.5 101 C141 110 142 121 139 131" fill="none" stroke="#F59E0B" stroke-width="1.6" stroke-dasharray="2.4 2.2" stroke-linecap="round"/>' +
          '<circle cx="135.5" cy="100.5" r="2.2" fill="#FDE047"/>' +
        '</g>'
      );
    }

    return '';
  }

  // ==================== HAT LAYER (SITS CLEANLY ON TOP OF ERASER HEAD) ====================
  function renderHat(hat, p) {
    if (hat === 'cap') {
      return (
        '<g class="mascot-hat">' +
          // Soft shadow cast onto head
          '<ellipse cx="112" cy="54" rx="35" ry="6" fill="#0F172A" opacity="0.22"/>' +
          // Rounded cap dome
          '<path d="M74 52 C74 30 90 21 110 21 C130 21 146 30 146 52 Z" fill="url(#' + p + 'cap)"/>' +
          // Accent side panel & top button
          '<path d="M98 22 C105 21 115 21 122 22 L126 51 L94 51 Z" fill="#60A5FA" opacity="0.28"/>' +
          '<circle cx="110" cy="21" r="4.2" fill="#FCD34D"/>' +
          // Stylized golden emblem dot on front
          '<circle cx="110" cy="37" r="5" fill="#FCD34D"/>' +
          '<path d="M110 33.8 L111 36.2 L113.5 36.5 L111.6 38.2 L112.1 40.6 L110 39.3 L107.9 40.6 L108.4 38.2 L106.5 36.5 L109 36.2 Z" fill="#1E3A8A"/>' +
          // Curved volumetric visor sweeping slightly right
          '<path d="M73 50 C92 43 136 43 158 53 C161 54.5 160 58.5 155 59 C132 54 94 54 74 56 C71.5 55.5 71 51.5 73 50 Z" fill="url(#' + p + 'capVisor)"/>' +
          '<path d="M84 49 C106 46 130 46.5 150 53" fill="none" stroke="#93C5FD" stroke-width="1.6" stroke-linecap="round" opacity="0.65"/>' +
        '</g>'
      );
    }

    if (hat === 'beanie') {
      return (
        '<g class="mascot-hat">' +
          // Fluffy knit pom-pom
          '<circle cx="110" cy="17" r="9.5" fill="url(#' + p + 'beaniePom)"/>' +
          '<circle cx="107" cy="14" r="3" fill="#FFFFFF" opacity="0.38"/>' +
          // Warm coral-terracotta dome
          '<path d="M74 51 C74 28 90 20 110 20 C130 20 146 28 146 51 Z" fill="url(#' + p + 'beanie)"/>' +
          // Knit rib lines
          '<path d="M90 26 C88 34 87 42 87 48" fill="none" stroke="#9A3412" stroke-width="1.6" opacity="0.28" stroke-linecap="round"/>' +
          '<path d="M110 22 L110 48" fill="none" stroke="#9A3412" stroke-width="1.6" opacity="0.26" stroke-linecap="round"/>' +
          '<path d="M130 26 C132 34 133 42 133 48" fill="none" stroke="#9A3412" stroke-width="1.6" opacity="0.28" stroke-linecap="round"/>' +
          // Folded cozy ribbed cuff
          '<rect x="70" y="44" width="80" height="15" rx="7.5" fill="url(#' + p + 'beanieCuff)"/>' +
          '<line x1="84" y1="46.5" x2="84" y2="56.5" stroke="#9A3412" stroke-width="1.4" opacity="0.24" stroke-linecap="round"/>' +
          '<line x1="97" y1="46.5" x2="97" y2="56.5" stroke="#9A3412" stroke-width="1.4" opacity="0.24" stroke-linecap="round"/>' +
          '<line x1="110" y1="46.5" x2="110" y2="56.5" stroke="#9A3412" stroke-width="1.4" opacity="0.24" stroke-linecap="round"/>' +
          '<line x1="123" y1="46.5" x2="123" y2="56.5" stroke="#9A3412" stroke-width="1.4" opacity="0.24" stroke-linecap="round"/>' +
          '<line x1="136" y1="46.5" x2="136" y2="56.5" stroke="#9A3412" stroke-width="1.4" opacity="0.24" stroke-linecap="round"/>' +
          // Highlight sheen
          '<path d="M84 36 C87 29 94 25 101 24" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" opacity="0.32"/>' +
        '</g>'
      );
    }

    if (hat === 'headphones') {
      return (
        '<g class="mascot-hat">' +
          // Sleek arched headband over the pink eraser
          '<path d="M68 88 C66 36 82 22 110 22 C138 22 154 36 152 88" fill="none" stroke="url(#' + p + 'hpBand)" stroke-width="9" stroke-linecap="round"/>' +
          '<path d="M84 28 C94 23.5 126 23.5 136 28" fill="none" stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round" opacity="0.4"/>' +
          // Left plush earcup
          '<rect x="61" y="79" width="15" height="29" rx="7.5" fill="url(#' + p + 'hpCup)"/>' +
          '<rect x="71" y="81" width="6.5" height="25" rx="3.2" fill="#1E293B"/>' +
          '<rect x="64" y="86" width="3" height="14" rx="1.5" fill="#38BDF8"/>' +
          // Right plush earcup
          '<rect x="144" y="79" width="15" height="29" rx="7.5" fill="url(#' + p + 'hpCup)"/>' +
          '<rect x="142.5" y="81" width="6.5" height="25" rx="3.2" fill="#1E293B"/>' +
          '<rect x="153" y="86" width="3" height="14" rx="1.5" fill="#38BDF8"/>' +
        '</g>'
      );
    }

    if (hat === 'santa') {
      return (
        '<g class="mascot-hat">' +
          // Plush drooping crimson holiday hat
          '<path d="M74 51 C76 23 102 14 128 21 C146 26 156 38 158 51 C150 48 144 43 139 40 C138 44 139 48 141 51 Z" fill="url(#' + p + 'santa)"/>' +
          '<path d="M85 40 C91 26 105 21 120 23" fill="none" stroke="#FFFFFF" stroke-width="3.2" stroke-linecap="round" opacity="0.32"/>' +
          // Fluffy layered snow-white fur trim
          '<rect x="69" y="45" width="82" height="15" rx="7.5" fill="url(#' + p + 'fur)"/>' +
          '<circle cx="77" cy="51" r="6" fill="#FFFFFF"/>' +
          '<circle cx="94" cy="50" r="6.5" fill="#FFFFFF"/>' +
          '<circle cx="112" cy="50" r="6.5" fill="#FFFFFF"/>' +
          '<circle cx="130" cy="50.5" r="6.2" fill="#FFFFFF"/>' +
          '<circle cx="144" cy="52" r="5.8" fill="#F1F5F9"/>' +
          // Soft bouncing pom-pom
          '<circle cx="158" cy="54" r="9.5" fill="url(#' + p + 'fur)"/>' +
          '<circle cx="155" cy="51" r="3.2" fill="#FFFFFF"/>' +
        '</g>'
      );
    }

    if (hat === 'crown') {
      return (
        '<g class="mascot-hat">' +
          // Majestic 2.5D golden crown with jewels
          '<path d="M80 51 L75 26 L94 37 L110 18 L126 37 L145 26 L140 51 Z" fill="url(#' + p + 'gold)"/>' +
          '<path d="M78 46 C96 43 124 43 142 46 L140 53 C124 56 96 56 80 53 Z" fill="url(#' + p + 'goldDark)"/>' +
          // Crown peak orbs
          '<circle cx="75" cy="25" r="3.8" fill="#FEF08A"/>' +
          '<circle cx="110" cy="17" r="4.6" fill="#FEF08A"/>' +
          '<circle cx="145" cy="25" r="3.8" fill="#FEF08A"/>' +
          // Sparkling gems
          '<circle cx="110" cy="48.5" r="3.8" fill="#F43F5E"/>' +
          '<circle cx="109" cy="47.4" r="1.2" fill="#FFFFFF" opacity="0.85"/>' +
          '<circle cx="93" cy="49" r="2.7" fill="#10B981"/>' +
          '<circle cx="127" cy="49" r="2.7" fill="#3B82F6"/>' +
        '</g>'
      );
    }

    return '';
  }

  // ==================== SPARKLES / SEASONAL ACCENT PARTICLES ====================
  function renderSparkles(mood, season) {
    var col = (season === 'winter') ? '#BAE6FD'
      : (season === 'spring') ? '#F9A8D4'
      : (season === 'autumn') ? '#FDBA74'
      : '#FDE047';
    if (mood === 'celebrate') {
      return (
        '<g class="mascot-sparkles">' +
          '<path d="M36 52 L38.5 58.5 L45 61 L38.5 63.5 L36 70 L33.5 63.5 L27 61 L33.5 58.5 Z" fill="#FDE047"/>' +
          '<path d="M182 46 L184 51.5 L189.5 53.5 L184 55.5 L182 61 L180 55.5 L174.5 53.5 L180 51.5 Z" fill="#6EE7B7"/>' +
          '<circle cx="176" cy="108" r="3.2" fill="#F9A8D4"/>' +
          '<circle cx="44" cy="112" r="2.8" fill="#7DD3FC"/>' +
        '</g>'
      );
    }
    return (
      '<g class="mascot-sparkles">' +
        '<path d="M40 58 L41.8 63 L46.8 64.8 L41.8 66.6 L40 71.6 L38.2 66.6 L33.2 64.8 L38.2 63 Z" fill="' + col + '"/>' +
        '<circle cx="176" cy="64" r="3" fill="' + col + '" opacity="0.85"/>' +
        '<circle cx="171" cy="116" r="2.2" fill="#FDE047" opacity="0.72"/>' +
      '</g>'
    );
  }

  function renderPencilSVG(opts) {
    var o = opts || {};
    var size = o.size || 168;
    var mood = o.mood || 'happy';
    var showGround = (typeof o.showGround === 'boolean')
      ? o.showGround
      : (o.showCloud !== false);
    var season = (o.season && VALID_SEASONS.indexOf(o.season) !== -1) ? o.season : getActiveSeason();
    var look = resolveLook(o.look);

    svgUidCounter += 1;
    var p = 'm25_' + svgUidCounter + '_';
    var moodCls = 'mascot-svg mood-' + mood + (showGround ? ' has-ground' : ' compact');
    var vb = showGround ? '0 0 220 226' : '18 10 184 188';

    return (
      '<svg class="' + moodCls + '" width="' + size + '" height="' + size + '" viewBox="' + vb + '" aria-hidden="true">' +
        '<defs>' +
          // Pencil 3 facets (soft 2.5D Telegram-sticker volume)
          '<linearGradient id="' + p + 'facL" x1="0%" y1="0%" x2="100%" y2="100%">' +
            '<stop offset="0%" stop-color="#FFF08A"/><stop offset="100%" stop-color="#FBBF24"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + p + 'facM" x1="0%" y1="0%" x2="0%" y2="100%">' +
            '<stop offset="0%" stop-color="#FDE047"/><stop offset="55%" stop-color="#F59E0B"/><stop offset="100%" stop-color="#EA850C"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + p + 'facR" x1="0%" y1="0%" x2="100%" y2="100%">' +
            '<stop offset="0%" stop-color="#F59E0B"/><stop offset="100%" stop-color="#C2590A"/>' +
          '</linearGradient>' +
          // Eraser, ferrule, wood, lead, hand
          '<linearGradient id="' + p + 'eraser" x1="15%" y1="0%" x2="85%" y2="100%">' +
            '<stop offset="0%" stop-color="#FBCFE8"/><stop offset="45%" stop-color="#F472B6"/><stop offset="100%" stop-color="#DB2777"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + p + 'ferrule" x1="0%" y1="0%" x2="100%" y2="0%">' +
            '<stop offset="0%" stop-color="#CBD5E1"/><stop offset="28%" stop-color="#F8FAFC"/><stop offset="68%" stop-color="#94A3B8"/><stop offset="100%" stop-color="#64748B"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + p + 'wood" x1="15%" y1="0%" x2="85%" y2="100%">' +
            '<stop offset="0%" stop-color="#FDE6B8"/><stop offset="60%" stop-color="#E7B57E"/><stop offset="100%" stop-color="#BA7D45"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + p + 'lead" x1="0%" y1="0%" x2="100%" y2="100%">' +
            '<stop offset="0%" stop-color="#475569"/><stop offset="100%" stop-color="#0F172A"/>' +
          '</linearGradient>' +
          '<radialGradient id="' + p + 'hand" cx="35%" cy="30%" r="70%">' +
            '<stop offset="0%" stop-color="#FEF08A"/><stop offset="100%" stop-color="#F59E0B"/>' +
          '</radialGradient>' +
          '<radialGradient id="' + p + 'blush" cx="50%" cy="50%" r="50%">' +
            '<stop offset="0%" stop-color="#FB7185" stop-opacity="0.65"/><stop offset="100%" stop-color="#FB7185" stop-opacity="0"/>' +
          '</radialGradient>' +
          // Sneakers
          '<linearGradient id="' + p + 'shoeBlue" x1="0%" y1="0%" x2="100%" y2="100%">' +
            '<stop offset="0%" stop-color="#60A5FA"/><stop offset="100%" stop-color="#1D4ED8"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + p + 'shoeTeal" x1="0%" y1="0%" x2="100%" y2="100%">' +
            '<stop offset="0%" stop-color="#38BDF8"/><stop offset="100%" stop-color="#0284C7"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + p + 'shoePurple" x1="0%" y1="0%" x2="100%" y2="100%">' +
            '<stop offset="0%" stop-color="#A78BFA"/><stop offset="100%" stop-color="#5B21B6"/>' +
          '</linearGradient>' +
          // Seasonal Ground Gradients
          '<linearGradient id="' + p + 'wTop" x1="0%" y1="0%" x2="0%" y2="100%">' +
            '<stop offset="0%" stop-color="#FFFFFF"/><stop offset="100%" stop-color="#CFE6FF"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + p + 'wRim" x1="0%" y1="0%" x2="0%" y2="100%">' +
            '<stop offset="0%" stop-color="#93C5FD"/><stop offset="100%" stop-color="#608FC8"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + p + 'pine" x1="0%" y1="0%" x2="100%" y2="100%">' +
            '<stop offset="0%" stop-color="#34D399"/><stop offset="100%" stop-color="#0F766E"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + p + 'spTop" x1="0%" y1="0%" x2="0%" y2="100%">' +
            '<stop offset="0%" stop-color="#86EFAC"/><stop offset="100%" stop-color="#22C55E"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + p + 'eRim" x1="0%" y1="0%" x2="0%" y2="100%">' +
            '<stop offset="0%" stop-color="#A47148"/><stop offset="100%" stop-color="#6F452B"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + p + 'suTop" x1="0%" y1="0%" x2="0%" y2="100%">' +
            '<stop offset="0%" stop-color="#A3E635"/><stop offset="100%" stop-color="#16A34A"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + p + 'suRim" x1="0%" y1="0%" x2="0%" y2="100%">' +
            '<stop offset="0%" stop-color="#C08A54"/><stop offset="100%" stop-color="#7C522E"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + p + 'auTop" x1="0%" y1="0%" x2="0%" y2="100%">' +
            '<stop offset="0%" stop-color="#F59E0B"/><stop offset="100%" stop-color="#B45309"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + p + 'auRim" x1="0%" y1="0%" x2="0%" y2="100%">' +
            '<stop offset="0%" stop-color="#92400E"/><stop offset="100%" stop-color="#52220B"/>' +
          '</linearGradient>' +
          // Wardrobe Gradients
          '<linearGradient id="' + p + 'cap" x1="0%" y1="0%" x2="100%" y2="100%">' +
            '<stop offset="0%" stop-color="#3B82F6"/><stop offset="100%" stop-color="#1D4ED8"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + p + 'capVisor" x1="0%" y1="0%" x2="100%" y2="100%">' +
            '<stop offset="0%" stop-color="#2563EB"/><stop offset="100%" stop-color="#1E3A8A"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + p + 'beanie" x1="0%" y1="0%" x2="100%" y2="100%">' +
            '<stop offset="0%" stop-color="#FB7185"/><stop offset="100%" stop-color="#E11D48"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + p + 'beanieCuff" x1="0%" y1="0%" x2="0%" y2="100%">' +
            '<stop offset="0%" stop-color="#F43F5E"/><stop offset="100%" stop-color="#BE123C"/>' +
          '</linearGradient>' +
          '<radialGradient id="' + p + 'beaniePom" cx="35%" cy="30%" r="70%">' +
            '<stop offset="0%" stop-color="#FDA4AF"/><stop offset="100%" stop-color="#E11D48"/>' +
          '</radialGradient>' +
          '<linearGradient id="' + p + 'hpBand" x1="0%" y1="0%" x2="100%" y2="0%">' +
            '<stop offset="0%" stop-color="#475569"/><stop offset="50%" stop-color="#94A3B8"/><stop offset="100%" stop-color="#334155"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + p + 'hpCup" x1="0%" y1="0%" x2="100%" y2="100%">' +
            '<stop offset="0%" stop-color="#64748B"/><stop offset="100%" stop-color="#1E293B"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + p + 'santa" x1="15%" y1="0%" x2="85%" y2="100%">' +
            '<stop offset="0%" stop-color="#FB7185"/><stop offset="48%" stop-color="#E11D48"/><stop offset="100%" stop-color="#9F1239"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + p + 'fur" x1="0%" y1="0%" x2="0%" y2="100%">' +
            '<stop offset="0%" stop-color="#FFFFFF"/><stop offset="100%" stop-color="#DCE6F5"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + p + 'gold" x1="0%" y1="0%" x2="100%" y2="100%">' +
            '<stop offset="0%" stop-color="#FEF08A"/><stop offset="50%" stop-color="#F59E0B"/><stop offset="100%" stop-color="#B45309"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + p + 'goldDark" x1="0%" y1="0%" x2="0%" y2="100%">' +
            '<stop offset="0%" stop-color="#F59E0B"/><stop offset="100%" stop-color="#92400E"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + p + 'lens" x1="0%" y1="0%" x2="100%" y2="100%">' +
            '<stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.48"/><stop offset="100%" stop-color="#BAE6FD" stop-opacity="0.14"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + p + 'shades" x1="0%" y1="0%" x2="100%" y2="100%">' +
            '<stop offset="0%" stop-color="#334155"/><stop offset="55%" stop-color="#0F172A"/><stop offset="100%" stop-color="#020617"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + p + 'scarf" x1="0%" y1="0%" x2="100%" y2="100%">' +
            '<stop offset="0%" stop-color="#F43F5E"/><stop offset="100%" stop-color="#BE123C"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + p + 'scarfTail" x1="0%" y1="0%" x2="100%" y2="100%">' +
            '<stop offset="0%" stop-color="#E11D48"/><stop offset="100%" stop-color="#881337"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + p + 'hoodie" x1="0%" y1="0%" x2="100%" y2="100%">' +
            '<stop offset="0%" stop-color="#3B82F6"/><stop offset="100%" stop-color="#1D4ED8"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + p + 'vest" x1="0%" y1="0%" x2="100%" y2="100%">' +
            '<stop offset="0%" stop-color="#10B981"/><stop offset="100%" stop-color="#065F46"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + p + 'cape" x1="0%" y1="0%" x2="100%" y2="100%">' +
            '<stop offset="0%" stop-color="#7C3AED"/><stop offset="100%" stop-color="#4C1D95"/>' +
          '</linearGradient>' +
        '</defs>' +
        (showGround ? renderGroundDiorama(season, p) : '<ellipse cx="110" cy="188" rx="44" ry="8" fill="#000000" opacity="0.22"/>') +
        renderSparkles(mood, season) +
        '<g class="mascot-char-wrap">' +
          renderBackOutfit(look.outfit, p) +
          renderLegsAndSneakers(look.outfit, p) +
          '<g class="mascot-body-group">' +
            renderArms(mood, look.outfit, p) +
            renderPencilCore(p) +
            renderFrontOutfit(look.outfit, p) +
            renderFace(mood, p) +
            renderEyesAccessory(look.eyes, p) +
            renderHat(look.hat, p) +
          '</g>' +
        '</g>' +
      '</svg>'
    );
  }

  window.CROSSLY.Mascot = {
    renderPencilSVG: renderPencilSVG,
    nextPhrase: nextPhrase,
    getGreetingPhrase: getGreetingPhrase,
    getSeasonMode: getSeasonMode,
    setSeasonMode: setSeasonMode,
    getActiveSeason: getActiveSeason,
    getSeasonLabel: getSeasonLabel,
    isSantaHatEnabled: isSantaHatEnabled,
    setSantaHatEnabled: setSantaHatEnabled
  };
})();
