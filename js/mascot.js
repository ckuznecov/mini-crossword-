(function () {
  'use strict';
  window.CROSSLY = window.CROSSLY || {};

  var HAT_STORAGE_KEY = 'crossly_mascot_santa';
  var SEASON_STORAGE_KEY = 'crossly_mascot_season';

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

  // Auto winter season: December (11) and January (0)
  function isWinterSeasonDate() {
    var m = new Date().getMonth();
    return m === 11 || m === 0;
  }

  function getSeasonMode() {
    try {
      var mode = localStorage.getItem(SEASON_STORAGE_KEY);
      if (mode === 'auto' || mode === 'winter' || mode === 'classic') return mode;
      var legacy = localStorage.getItem(HAT_STORAGE_KEY);
      if (legacy === '0') return 'classic';
      if (legacy === '1') return 'winter';
    } catch (e) {}
    return 'auto';
  }

  function setSeasonMode(mode) {
    var m = (mode === 'winter' || mode === 'classic') ? mode : 'auto';
    try {
      localStorage.setItem(SEASON_STORAGE_KEY, m);
      if (m === 'auto') localStorage.removeItem(HAT_STORAGE_KEY);
      else localStorage.setItem(HAT_STORAGE_KEY, m === 'winter' ? '1' : '0');
    } catch (e) {}
  }

  function isSantaHatEnabled() {
    var mode = getSeasonMode();
    if (mode === 'winter') return true;
    if (mode === 'classic') return false;
    return isWinterSeasonDate();
  }

  function setSantaHatEnabled(val) {
    setSeasonMode(val ? 'winter' : 'classic');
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

  function buildArms(mood) {
    if (mood === 'celebrate') {
      return (
        '<g class="mascot-arm-left">' +
          '<path d="M74 102 C54 90 48 70 55 56" stroke="#3E2522" stroke-width="7.5" stroke-linecap="round" fill="none"/>' +
          '<circle cx="55" cy="55" r="5.5" fill="#4D2E2A"/>' +
        '</g>' +
        '<g class="mascot-arm-right">' +
          '<path d="M128 104 C148 92 156 72 149 58" stroke="#3E2522" stroke-width="7.5" stroke-linecap="round" fill="none"/>' +
          '<circle cx="149" cy="57" r="5.5" fill="#4D2E2A"/>' +
        '</g>'
      );
    }
    if (mood === 'sad') {
      return (
        '<g>' +
          '<path d="M74 108 C60 118 55 130 58 140" stroke="#3E2522" stroke-width="7.5" stroke-linecap="round" fill="none"/>' +
          '<circle cx="58" cy="141" r="5.2" fill="#4D2E2A"/>' +
        '</g>' +
        '<g>' +
          '<path d="M128 110 C142 120 147 132 144 142" stroke="#3E2522" stroke-width="7.5" stroke-linecap="round" fill="none"/>' +
          '<circle cx="144" cy="143" r="5.2" fill="#4D2E2A"/>' +
        '</g>'
      );
    }
    if (mood === 'focused') {
      return (
        '<g>' +
          '<path d="M74 108 C59 112 54 103 58 92" stroke="#3E2522" stroke-width="7.5" stroke-linecap="round" fill="none"/>' +
          '<circle cx="58" cy="91" r="5.3" fill="#4D2E2A"/>' +
        '</g>' +
        '<g>' +
          '<path d="M128 110 C143 114 148 105 144 94" stroke="#3E2522" stroke-width="7.5" stroke-linecap="round" fill="none"/>' +
          '<circle cx="144" cy="93" r="5.3" fill="#4D2E2A"/>' +
        '</g>'
      );
    }
    // happy & wink
    return (
      '<g class="mascot-arm-left">' +
        '<path d="M74 106 C58 103 49 91 52 77" stroke="#3E2522" stroke-width="7.5" stroke-linecap="round" fill="none"/>' +
        '<circle cx="52" cy="76" r="5.5" fill="#4D2E2A"/>' +
      '</g>' +
      '<g class="mascot-arm-right">' +
        '<path d="M128 112 C144 115 155 107 158 94" stroke="#3E2522" stroke-width="7.5" stroke-linecap="round" fill="none"/>' +
        '<circle cx="158" cy="93" r="5.5" fill="#4D2E2A"/>' +
      '</g>'
    );
  }

  function buildFace(mood) {
    if (mood === 'celebrate') {
      return (
        // Raised happy brows
        '<path d="M81 78 C85 74 91 74 94 77" stroke="#3B2014" stroke-width="2.8" stroke-linecap="round" fill="none"/>' +
        '<path d="M108 77 C111 74 117 74 121 78" stroke="#3B2014" stroke-width="2.8" stroke-linecap="round" fill="none"/>' +
        // Joyful curved eyes (^ ^)
        '<path d="M80 98 C83 89 93 89 96 98" stroke="#231826" stroke-width="3.8" stroke-linecap="round" fill="none"/>' +
        '<path d="M106 98 C109 89 119 89 122 98" stroke="#231826" stroke-width="3.8" stroke-linecap="round" fill="none"/>' +
        // Rosy cheeks
        '<ellipse cx="80" cy="107" rx="5.8" ry="3.4" fill="#FF7997" opacity="0.78"/>' +
        '<ellipse cx="122" cy="107" rx="5.8" ry="3.4" fill="#FF7997" opacity="0.78"/>' +
        // Big happy smile
        '<path d="M91 107 C96 109.5 106 109.5 111 107 C111 119 105.5 124 101 124 C96.5 124 91 119 91 107 Z" fill="#59171B" stroke="#3B2014" stroke-width="1.2" stroke-linejoin="round"/>' +
        '<path d="M95 117 C98.5 114.5 103.5 114.5 107 117 C105.2 121.5 103 122.8 101 122.8 C99 122.8 96.8 121.5 95 117 Z" fill="#FF6B7A"/>'
      );
    }

    if (mood === 'wink') {
      return (
        '<path d="M82 81 C85 78 90 78 93 80" stroke="#3B2014" stroke-width="2.8" stroke-linecap="round" fill="none"/>' +
        '<path d="M109 79 C113 76 118 77 121 80" stroke="#3B2014" stroke-width="2.8" stroke-linecap="round" fill="none"/>' +
        // Left glossy eye open
        '<circle cx="88" cy="96" r="10.2" fill="#FFFFFF" stroke="#3B2014" stroke-width="1.2"/>' +
        '<circle cx="89" cy="96.5" r="7.2" fill="#231826"/>' +
        '<circle cx="86.2" cy="93.2" r="2.8" fill="#FFFFFF"/>' +
        '<circle cx="92.2" cy="99.5" r="1.3" fill="#FFFFFF" opacity="0.9"/>' +
        // Right eye winking happily
        '<path d="M106 97 C110 90 118 90 122 97" stroke="#231826" stroke-width="3.8" stroke-linecap="round" fill="none"/>' +
        '<ellipse cx="81" cy="108" rx="5.2" ry="3.1" fill="#FF7997" opacity="0.68"/>' +
        '<ellipse cx="121" cy="108" rx="5.5" ry="3.2" fill="#FF7997" opacity="0.72"/>' +
        '<path d="M93 108 C97 110 105 110 109 107 C109 117 104.5 121.5 101 121.5 C97.5 121.5 93 117 93 108 Z" fill="#59171B" stroke="#3B2014" stroke-width="1.2" stroke-linejoin="round"/>' +
        '<path d="M96.5 115.5 C99 113.5 103 113.5 105.5 115.5 C104.2 119 102.5 120 101 120 C99.5 120 97.8 119 96.5 115.5 Z" fill="#FF6B7A"/>'
      );
    }

    if (mood === 'focused') {
      return (
        // Determined angled brows
        '<path d="M81 80 L95 85" stroke="#3B2014" stroke-width="3.2" stroke-linecap="round"/>' +
        '<path d="M121 80 L107 85" stroke="#3B2014" stroke-width="3.2" stroke-linecap="round"/>' +
        '<g class="mascot-eyes">' +
          '<circle cx="88" cy="97" r="9.6" fill="#FFFFFF" stroke="#3B2014" stroke-width="1.2"/>' +
          '<circle cx="89.5" cy="97" r="6.6" fill="#231826"/>' +
          '<circle cx="86.8" cy="94.2" r="2.4" fill="#FFFFFF"/>' +
          '<circle cx="114" cy="97" r="9.6" fill="#FFFFFF" stroke="#3B2014" stroke-width="1.2"/>' +
          '<circle cx="112.5" cy="97" r="6.6" fill="#231826"/>' +
          '<circle cx="109.8" cy="94.2" r="2.4" fill="#FFFFFF"/>' +
        '</g>' +
        '<ellipse cx="81" cy="109" rx="4.5" ry="2.6" fill="#FF7997" opacity="0.45"/>' +
        '<ellipse cx="121" cy="109" rx="4.5" ry="2.6" fill="#FF7997" opacity="0.45"/>' +
        // Confident smirk
        '<path d="M94 114 C99 116 105 115 110 111.5" stroke="#3B2014" stroke-width="3" stroke-linecap="round" fill="none"/>'
      );
    }

    if (mood === 'sad') {
      return (
        // Worried drooping brows
        '<path d="M80 86 C85 83 90 80 94 79" stroke="#3B2014" stroke-width="2.8" stroke-linecap="round" fill="none"/>' +
        '<path d="M122 86 C117 83 112 80 108 79" stroke="#3B2014" stroke-width="2.8" stroke-linecap="round" fill="none"/>' +
        // Glossy sad eyes
        '<circle cx="88" cy="97" r="9.6" fill="#FFFFFF" stroke="#3B2014" stroke-width="1.2"/>' +
        '<circle cx="89" cy="98.5" r="6.6" fill="#231826"/>' +
        '<circle cx="86.5" cy="95" r="2.8" fill="#FFFFFF"/>' +
        '<circle cx="114" cy="97" r="9.6" fill="#FFFFFF" stroke="#3B2014" stroke-width="1.2"/>' +
        '<circle cx="113" cy="98.5" r="6.6" fill="#231826"/>' +
        '<circle cx="110.5" cy="95" r="2.8" fill="#FFFFFF"/>' +
        // Tiny teardrop
        '<path d="M122 103 C124 106.5 124 109.5 122 109.5 C120 109.5 120 106.5 122 103 Z" fill="#7DD3FC" opacity="0.9"/>' +
        // Small sad mouth
        '<path d="M94 117 C98 112.5 104 112.5 108 117" stroke="#3B2014" stroke-width="3" stroke-linecap="round" fill="none"/>'
      );
    }

    // Default: happy
    return (
      '<path d="M82 81 C85 78 90 78 93 80" stroke="#3B2014" stroke-width="2.8" stroke-linecap="round" fill="none"/>' +
      '<path d="M109 80 C112 78 117 78 120 81" stroke="#3B2014" stroke-width="2.8" stroke-linecap="round" fill="none"/>' +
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
      '<ellipse cx="81" cy="108" rx="5.2" ry="3.1" fill="#FF7997" opacity="0.65"/>' +
      '<ellipse cx="121" cy="108" rx="5.2" ry="3.1" fill="#FF7997" opacity="0.65"/>' +
      '<path d="M94 108 C97 109.5 105 109.5 108 108 C108 117 104 121 101 121 C98 121 94 117 94 108 Z" fill="#59171B" stroke="#3B2014" stroke-width="1.2" stroke-linejoin="round"/>' +
      '<path d="M96.5 115.5 C99 113.5 103 113.5 105.5 115.5 C104.2 119 102.5 120 101 120 C99.5 120 97.8 119 96.5 115.5 Z" fill="#FF6B7A"/>'
    );
  }

  function renderPencilSVG(opts) {
    var o = opts || {};
    var santa = typeof o.santaHat === 'boolean' ? o.santaHat : isSantaHatEnabled();
    var size = o.size || 154;
    var showCloud = o.showCloud !== false;
    var mood = o.mood || 'happy';
    var tilt = mood === 'sad' ? 10 : (mood === 'focused' ? 14 : (mood === 'celebrate' ? 16 : 20));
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
        '<g class="mascot-hat">' +
          '<path d="M72 56 C78 24 114 12 146 28 C164 37 173 56 171 76 C165 73 156 67 151 64 C146 53 136 47 123 48 C117 55 113 62 111 66 Z" fill="url(#' + u + '_hatRed)" stroke="#8B111C" stroke-width="1.6" stroke-linejoin="round"/>' +
          '<path d="M90 36 C106 23 130 23 148 35" stroke="#FF8585" stroke-width="3.5" stroke-linecap="round" opacity="0.45" fill="none"/>' +
          '<path d="M64 58 C61 50 70 43 79 46 C86 39 99 39 107 45 C116 41 128 45 133 53 C142 54 147 64 141 72 C136 78 125 78 118 74 C109 77 96 76 89 71 C80 73 68 70 65 62 Z" fill="url(#' + u + '_fur)" stroke="#CBD8EA" stroke-width="1.4" stroke-linejoin="round"/>' +
          '<circle cx="169" cy="80" r="12.5" fill="url(#' + u + '_fur)" stroke="#CBD8EA" stroke-width="1.4"/>' +
          '<circle cx="165" cy="76" r="4.5" fill="#FFFFFF" opacity="0.85"/>' +
        '</g>'
      )
      : (
        '<g class="mascot-eraser">' +
          '<rect x="75" y="26" width="52" height="27" rx="13" fill="url(#' + u + '_pink)" stroke="#B53874" stroke-width="1.5"/>' +
          '<path d="M84 34 C94 30 110 30 119 34" stroke="#FFC7E2" stroke-width="3.2" stroke-linecap="round" opacity="0.65" fill="none"/>' +
          '<rect x="74" y="47" width="54" height="16" rx="4" fill="url(#' + u + '_metal)" stroke="#6F7D94" stroke-width="1.4"/>' +
          '<line x1="77" y1="53" x2="125" y2="53" stroke="#FFFFFF" stroke-width="1.6" opacity="0.6"/>' +
          '<line x1="77" y1="58" x2="125" y2="58" stroke="#64748B" stroke-width="1.2" opacity="0.45"/>' +
        '</g>'
      );

    var sparklesSvg = mood === 'sad'
      ? ''
      : (
        '<g class="mascot-sparkles">' +
          '<path d="M32 62 L34.5 68.5 L41 71 L34.5 73.5 L32 80 L29.5 73.5 L23 71 L29.5 68.5 Z" fill="#FFE380" opacity="0.92"/>' +
          '<path d="M174 128 L176 133 L181 135 L176 137 L174 142 L172 137 L167 135 L172 133 Z" fill="#FFE380" opacity="0.85"/>' +
          '<circle cx="44" cy="134" r="3" fill="#FFF1B8" opacity="0.8"/>' +
          '<circle cx="166" cy="40" r="2.6" fill="#FFFFFF" opacity="0.75"/>' +
        '</g>'
      );

    var moodCls = 'mascot-svg mood-' + mood;

    return (
      '<svg class="' + moodCls + '" width="' + size + '" height="' + size + '" viewBox="0 0 200 206" aria-hidden="true">' +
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

        '<g transform="rotate(' + tilt + ' 100 112)">' +
          buildArms(mood) +
          '<path d="M74 134 L128 134 L101 182 Z" fill="url(#' + u + '_wood)" stroke="#9C561E" stroke-width="1.5" stroke-linejoin="round"/>' +
          '<path d="M92.5 166 C96 164 106 164 109.5 166 L101 182 Z" fill="#2A2D36"/>' +
          '<ellipse cx="99.5" cy="172" rx="1.6" ry="3.2" fill="#8C96A8" opacity="0.65" transform="rotate(-12 99.5 172)"/>' +

          '<path d="M74 61 L91 61 L91 137 C86 141 79 141 74 136 Z" fill="url(#' + u + '_bodyL)"/>' +
          '<path d="M91 61 L111 61 L111 137 C105 142 97 142 91 137 Z" fill="url(#' + u + '_bodyC)"/>' +
          '<path d="M111 61 L128 61 L128 136 C123 141 116 141 111 137 Z" fill="url(#' + u + '_bodyR)"/>' +
          '<path d="M74 61 L128 61 L128 136 C123 141 116 141 111 137 C105 142 97 142 91 137 C86 141 79 141 74 136 Z" fill="none" stroke="#9E4B0A" stroke-width="1.6" stroke-linejoin="round"/>' +
          '<rect x="78" y="68" width="5" height="60" rx="2.5" fill="#FFF8C9" opacity="0.5"/>' +

          buildFace(mood) +
          topCapSvg +
        '</g>' +
      '</svg>'
    );
  }

  window.CROSSLY.Mascot = {
    isWinterSeasonDate: isWinterSeasonDate,
    getSeasonMode: getSeasonMode,
    setSeasonMode: setSeasonMode,
    isSantaHatEnabled: isSantaHatEnabled,
    setSantaHatEnabled: setSantaHatEnabled,
    renderPencilSVG: renderPencilSVG,
    nextPhrase: nextPhrase,
    getGreetingPhrase: getGreetingPhrase
  };
})();
