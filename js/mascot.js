(function () {
  'use strict';
  window.CROSSLY = window.CROSSLY || {};

  var HAT_STORAGE_KEY = 'crossly_mascot_santa';

  // По умолчанию зимой карандаш в новогоднем колпаке (как на праздничной иконке).
  // После праздников достаточно поменять DEFAULT_SANTA_HAT на false (или переключить в тест-панели).
  var DEFAULT_SANTA_HAT = true;

  var PHRASES_WINTER = [
    'С наступающим! Разгадаем пару слов?',
    'Жми «Играть» — новый кроссворд ждёт!',
    'Чистая победа дарит золотую звезду!',
    'Загляни в «Кроссворд дня»!',
    'Золотая клетка прячет бонус монет!',
    'Брось другу вызов в «Дуэли»!',
    'Не забудь забрать подарок дня!'
  ];

  var PHRASES_CLASSIC = [
    'Привет! Готов к новым словам?',
    'Жми «Играть» — сетка уже готова!',
    'Чистая победа дарит золотую звезду!',
    'Загляни в «Кроссворд дня»!',
    'Золотая клетка прячет бонус монет!',
    'Брось другу вызов в «Дуэли»!'
  ];

  var phraseIdx = 0;

  function isSantaHatEnabled() {
    try {
      var saved = localStorage.getItem(HAT_STORAGE_KEY);
      if (saved === '0') return false;
      if (saved === '1') return true;
    } catch (e) {}
    return DEFAULT_SANTA_HAT;
  }

  function setSantaHatEnabled(val) {
    try {
      localStorage.setItem(HAT_STORAGE_KEY, val ? '1' : '0');
    } catch (e) {}
  }

  function nextPhrase() {
    var list = isSantaHatEnabled() ? PHRASES_WINTER : PHRASES_CLASSIC;
    var msg = list[phraseIdx % list.length];
    phraseIdx += 1;
    return msg;
  }

  function getGreetingPhrase(canClaimGift, dailyDone) {
    if (canClaimGift) return 'Тебя ждёт ежедневный подарок!';
    if (!dailyDone) return 'Кроссворд дня уже доступен!';
    return isSantaHatEnabled() ? 'С наступающим! Поиграем?' : 'Готов разгадать пару слов?';
  }

  var svgUid = 0;

  function renderPencilSVG(opts) {
    var o = opts || {};
    var santa = typeof o.santaHat === 'boolean' ? o.santaHat : isSantaHatEnabled();
    var size = o.size || 154;
    var showCloud = o.showCloud !== false;
    svgUid += 1;
    var u = 'pm' + svgUid;

    var cloudSvg = showCloud
      ? (
        '<g class="mascot-cloud" opacity="0.96">' +
          '<ellipse cx="102" cy="186" rx="68" ry="15" fill="url(#' + u + '_cloudGlow)" opacity="0.5"/>' +
          '<path d="M40 184 C40 171 53 163 66 166 C73 154 92 152 104 160 C115 151 134 155 139 167 C153 165 164 173 163 184 C162 192 153 196 141 196 L59 196 C47 196 40 191 40 184 Z" fill="url(#' + u + '_cloud)"/>' +
          '<path d="M55 178 C64 172 78 172 86 177" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" opacity="0.7" fill="none"/>' +
          '<path d="M114 172 C123 168 134 170 140 176" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round" opacity="0.6" fill="none"/>' +
        '</g>'
      )
      : '';

    var topCapSvg = santa
      ? (
        // Plush red Santa hat with fluffy white trim & pom-pom (matching uploaded holiday artwork)
        '<g class="mascot-hat">' +
          '<path d="M72 56 C78 24 114 12 146 28 C164 37 173 56 171 76 C165 73 156 67 151 64 C146 53 136 47 123 48 C117 55 113 62 111 66 Z" fill="url(#' + u + '_hatRed)" stroke="#8B111C" stroke-width="1.6" stroke-linejoin="round"/>' +
          '<path d="M90 36 C106 23 130 23 148 35" stroke="#FF8585" stroke-width="3.5" stroke-linecap="round" opacity="0.45" fill="none"/>' +
          // Fluffy white fur cuff
          '<path d="M64 58 C61 50 70 43 79 46 C86 39 99 39 107 45 C116 41 128 45 133 53 C142 54 147 64 141 72 C136 78 125 78 118 74 C109 77 96 76 89 71 C80 73 68 70 65 62 Z" fill="url(#' + u + '_fur)" stroke="#CBD8EA" stroke-width="1.4" stroke-linejoin="round"/>' +
          // Fluffy pom-pom on the right
          '<circle cx="169" cy="80" r="12.5" fill="url(#' + u + '_fur)" stroke="#CBD8EA" stroke-width="1.4"/>' +
          '<circle cx="165" cy="76" r="4.5" fill="#FFFFFF" opacity="0.85"/>' +
        '</g>'
      )
      : (
        // Classic pink eraser + metallic silver ferrule (matching regular artwork)
        '<g class="mascot-eraser">' +
          '<rect x="75" y="26" width="52" height="27" rx="13" fill="url(#' + u + '_pink)" stroke="#B53874" stroke-width="1.5"/>' +
          '<path d="M84 34 C94 30 110 30 119 34" stroke="#FFC7E2" stroke-width="3.2" stroke-linecap="round" opacity="0.65" fill="none"/>' +
          '<rect x="74" y="47" width="54" height="16" rx="4" fill="url(#' + u + '_metal)" stroke="#6F7D94" stroke-width="1.4"/>' +
          '<line x1="77" y1="53" x2="125" y2="53" stroke="#FFFFFF" stroke-width="1.6" opacity="0.6"/>' +
          '<line x1="77" y1="58" x2="125" y2="58" stroke="#64748B" stroke-width="1.2" opacity="0.45"/>' +
        '</g>'
      );

    var sparklesSvg =
      '<g class="mascot-sparkles">' +
        '<path d="M32 62 L34.5 68.5 L41 71 L34.5 73.5 L32 80 L29.5 73.5 L23 71 L29.5 68.5 Z" fill="#FFE380" opacity="0.92"/>' +
        '<path d="M174 128 L176 133 L181 135 L176 137 L174 142 L172 137 L167 135 L172 133 Z" fill="#FFE380" opacity="0.85"/>' +
        '<circle cx="44" cy="134" r="3" fill="#FFF1B8" opacity="0.8"/>' +
        '<circle cx="166" cy="40" r="2.6" fill="#FFFFFF" opacity="0.75"/>' +
      '</g>';

    return (
      '<svg class="mascot-svg" width="' + size + '" height="' + size + '" viewBox="0 0 200 206" aria-hidden="true">' +
        '<defs>' +
          '<linearGradient id="' + u + '_bodyL" x1="0%" y1="0%" x2="100%" y2="0%">' +
            '<stop offset="0%" stop-color="#FFE66D"/>' +
            '<stop offset="100%" stop-color="#FFBE3B"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + u + '_bodyC" x1="0%" y1="0%" x2="100%" y2="0%">' +
            '<stop offset="0%" stop-color="#FFBD2E"/>' +
            '<stop offset="100%" stop-color="#F58D14"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + u + '_bodyR" x1="0%" y1="0%" x2="100%" y2="0%">' +
            '<stop offset="0%" stop-color="#EB7A0D"/>' +
            '<stop offset="100%" stop-color="#CC5D08"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + u + '_wood" x1="0%" y1="0%" x2="100%" y2="100%">' +
            '<stop offset="0%" stop-color="#FFE4BD"/>' +
            '<stop offset="60%" stop-color="#F0BA82"/>' +
            '<stop offset="100%" stop-color="#D48D52"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + u + '_hatRed" x1="15%" y1="0%" x2="90%" y2="100%">' +
            '<stop offset="0%" stop-color="#FF4757"/>' +
            '<stop offset="55%" stop-color="#DC1D2E"/>' +
            '<stop offset="100%" stop-color="#9E0E1B"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + u + '_fur" x1="0%" y1="0%" x2="0%" y2="100%">' +
            '<stop offset="0%" stop-color="#FFFFFF"/>' +
            '<stop offset="100%" stop-color="#DDE8F7"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + u + '_pink" x1="0%" y1="0%" x2="100%" y2="100%">' +
            '<stop offset="0%" stop-color="#FF9CC8"/>' +
            '<stop offset="60%" stop-color="#F263A3"/>' +
            '<stop offset="100%" stop-color="#C93B7D"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + u + '_metal" x1="0%" y1="0%" x2="100%" y2="0%">' +
            '<stop offset="0%" stop-color="#E2E8F0"/>' +
            '<stop offset="45%" stop-color="#F8FAFC"/>' +
            '<stop offset="100%" stop-color="#94A3B8"/>' +
          '</linearGradient>' +
          '<linearGradient id="' + u + '_cloud" x1="0%" y1="0%" x2="0%" y2="100%">' +
            '<stop offset="0%" stop-color="#FFFFFF"/>' +
            '<stop offset="100%" stop-color="#D6E4FA"/>' +
          '</linearGradient>' +
          '<radialGradient id="' + u + '_cloudGlow" cx="50%" cy="50%" r="50%">' +
            '<stop offset="0%" stop-color="#FFE380" stop-opacity="0.9"/>' +
            '<stop offset="100%" stop-color="#FFE380" stop-opacity="0"/>' +
          '</radialGradient>' +
        '</defs>' +

        cloudSvg +
        sparklesSvg +

        // Whole pencil tilted cheerfully (~20 deg) like in the artwork
        '<g transform="rotate(20 100 112)">' +
          // Left waving arm
          '<g class="mascot-arm-left">' +
            '<path d="M74 106 C58 103 49 91 52 77" stroke="#3E2522" stroke-width="7.5" stroke-linecap="round" fill="none"/>' +
            '<circle cx="52" cy="76" r="5.5" fill="#4D2E2A"/>' +
          '</g>' +

          // Right waving arm
          '<g class="mascot-arm-right">' +
            '<path d="M128 112 C144 115 155 107 158 94" stroke="#3E2522" stroke-width="7.5" stroke-linecap="round" fill="none"/>' +
            '<circle cx="158" cy="93" r="5.5" fill="#4D2E2A"/>' +
          '</g>' +

          // Sharpened wooden tip cone
          '<path d="M74 134 L128 134 L101 182 Z" fill="url(#' + u + '_wood)" stroke="#9C561E" stroke-width="1.5" stroke-linejoin="round"/>' +
          // Graphite lead tip
          '<path d="M92.5 166 C96 164 106 164 109.5 166 L101 182 Z" fill="#2A2D36"/>' +
          '<ellipse cx="99.5" cy="172" rx="1.6" ry="3.2" fill="#8C96A8" opacity="0.65" transform="rotate(-12 99.5 172)"/>' +

          // Hexagonal pencil body (3 rich vertical facets + scalloped wood collar)
          '<path d="M74 61 L91 61 L91 137 C86 141 79 141 74 136 Z" fill="url(#' + u + '_bodyL)"/>' +
          '<path d="M91 61 L111 61 L111 137 C105 142 97 142 91 137 Z" fill="url(#' + u + '_bodyC)"/>' +
          '<path d="M111 61 L128 61 L128 136 C123 141 116 141 111 137 Z" fill="url(#' + u + '_bodyR)"/>' +
          '<path d="M74 61 L128 61 L128 136 C123 141 116 141 111 137 C105 142 97 142 91 137 C86 141 79 141 74 136 Z" fill="none" stroke="#9E4B0A" stroke-width="1.6" stroke-linejoin="round"/>' +
          // Gloss highlight strip
          '<rect x="78" y="68" width="5" height="60" rx="2.5" fill="#FFF8C9" opacity="0.5"/>' +

          // Cute eyebrows
          '<path d="M82 81 C85 78 90 78 93 80" stroke="#3B2014" stroke-width="2.8" stroke-linecap="round" fill="none"/>' +
          '<path d="M109 80 C112 78 117 78 120 81" stroke="#3B2014" stroke-width="2.8" stroke-linecap="round" fill="none"/>' +

          // Glossy expressive eyes with blink group
          '<g class="mascot-eyes">' +
            '<circle cx="88" cy="96" r="10.2" fill="#FFFFFF" stroke="#3B2014" stroke-width="1.2"/>' +
            '<circle cx="89" cy="96.5" r="7.2" fill="#231826"/>' +
            '<circle cx="86.2" cy="93.2" r="2.8" fill="#FFFFFF"/>' +
            '<circle cx="92.2" cy="99.5" r="1.3" fill="#FFFFFF" opacity="0.9"/>' +

            '<circle cx="114" cy="96" r="10.2" fill="#FFFFFF" stroke="#3B2014" stroke-width="1.2"/>' +
            '<circle cx="113" cy="96.5" r="7.2" fill="#231826"/>' +
            '<circle cx="110.2" cy="93.2" r="2.8" fill="#FFFFFF"/>' +
            '<circle cx="116.2" cy="99.5" r="1.3" fill="#FFFFFF" opacity="0.9"/>' +
          '</g>' +

          // Rosy cheeks
          '<ellipse cx="81" cy="108" rx="5.2" ry="3.1" fill="#FF7997" opacity="0.65"/>' +
          '<ellipse cx="121" cy="108" rx="5.2" ry="3.1" fill="#FF7997" opacity="0.65"/>' +

          // Happy smile + tongue
          '<path d="M94 108 C97 109.5 105 109.5 108 108 C108 117 104 121 101 121 C98 121 94 117 94 108 Z" fill="#59171B" stroke="#3B2014" stroke-width="1.2" stroke-linejoin="round"/>' +
          '<path d="M96.5 115.5 C99 113.5 103 113.5 105.5 115.5 C104.2 119 102.5 120 101 120 C99.5 120 97.8 119 96.5 115.5 Z" fill="#FF6B7A"/>' +

          topCapSvg +
        '</g>' +
      '</svg>'
    );
  }

  window.CROSSLY.Mascot = {
    isSantaHatEnabled: isSantaHatEnabled,
    setSantaHatEnabled: setSantaHatEnabled,
    renderPencilSVG: renderPencilSVG,
    nextPhrase: nextPhrase,
    getGreetingPhrase: getGreetingPhrase
  };
})();
