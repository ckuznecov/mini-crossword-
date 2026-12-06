(function () {
  'use strict';
  window.CROSSLY = window.CROSSLY || {};

  var Platform = window.CROSSLY.Platform;
  var Icons = window.CROSSLY.Icons;
  var Dict = window.CROSSLY.Dict;
  var Generator = window.CROSSLY.Generator;
  var State = window.CROSSLY.State;
  var Achievements = window.CROSSLY.Achievements;
  var AudioFX = window.CROSSLY.Audio;

  function $(id) { return document.getElementById(id); }

  // UI state
  var collapsedStages = {};
  var stagesInitDone = false;
  var activeShopTab = 'palettes';
  var mainTimerId = null;
  var toastTimerId = null;
  var logoTapCount = 0;
  var logoTapResetId = null;
  var adminResetArmed = false;
  var lastRenderedDateKey = '';
  var startParamHandled = false;

  // Onboarding state
  var onboardStep = 0;
  var onboardTouchX = 0;

  // Confetti state
  var confettiRaf = null;
  var confettiParticles = [];

  // Active game state
  var currentPuzzle = null;
  var userGrid = [];
  var lockedGrid = [];
  var countedWords = {};
  var cellEls = {};
  var activeWordIdx = 0;
  var activeCell = [0, 0];
  var usedHint = false;
  var puzzleSolved = false;
  var draftSaveTimer = null;
  var wagerExitArmed = 0;
  var skippedLockedQueue = [];
  var SKIP_TTL_MS = 2500;
  var pendingWrongClear = null;

  // Daily Crossword timer
  var dailyElapsedSec = 0;
  var dailyTickId = null;

  // Multi-touch keyboard state
  var activePointers = new Map();
  var backHoldTimeout = null;
  var backHoldInterval = null;
  var resizeObserver = null;

  function formatHMS(ms) {
    var sec = Math.max(0, Math.ceil(ms / 1000));
    var h = Math.floor(sec / 3600);
    var m = Math.floor((sec % 3600) / 60);
    var s = sec % 60;
    return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  function formatMS(totalSec) {
    var sec = Math.max(0, Math.floor(Number(totalSec) || 0));
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  function showToast(msg, duration) {
    var el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    if (toastTimerId) clearTimeout(toastTimerId);
    toastTimerId = setTimeout(function () {
      el.classList.remove('show');
    }, duration || 2200);
  }

  function haptic(type) {
    if (Platform && typeof Platform.haptic === 'function') {
      Platform.haptic(type);
    }
  }

  function playSfx(method, arg) {
    try {
      if (AudioFX && typeof AudioFX[method] === 'function') {
        AudioFX[method](arg);
      }
    } catch (e) {}
  }

  function applyVisualStyle() {
    var s = State.get();
    var root = document.documentElement;
    root.setAttribute('data-palette', s.palette || 'graphite');
    root.setAttribute('data-tile', s.tileStyle || 'classic');
    root.setAttribute('data-font', s.fontStyle || 'standard');
    syncPlatformColors();
  }

  function syncPlatformColors() {
    if (!Platform) return;
    try {
      var cs = getComputedStyle(document.documentElement);
      var bg = cs.getPropertyValue('--bg').trim() || '#14161b';
      var surf = cs.getPropertyValue('--surface').trim() || '#1d2028';
      Platform.setColors(bg, surf);
    } catch (e) {}
  }

  function updateCoinDisplays(animateType) {
    var txt = State.hasInfiniteCoins() ? '∞' : String(State.get().coins);
    var mapVal = $('map-coin-val');
    var gameVal = $('game-coin-val');
    if (mapVal) mapVal.textContent = txt;
    if (gameVal) gameVal.textContent = txt;

    if (animateType === 'pop' || animateType === 'shake') {
      var pills = [$('map-coin-pill'), $('game-coin-pill')];
      for (var i = 0; i < pills.length; i++) {
        var p = pills[i];
        if (!p) continue;
        p.classList.remove('pop', 'shake');
        void p.offsetWidth;
        p.classList.add(animateType);
        (function (el, cls) {
          setTimeout(function () { el.classList.remove(cls); }, 360);
        })(p, animateType);
      }
    }
  }

  function updateProfileBadge() {
    var dot = $('profile-dot');
    if (!dot || !Achievements) return;
    dot.classList.toggle('show', Achievements.getUnclaimedCount() > 0);
  }

  // ==================== PLATFORM NAVIGATION (BACK BUTTON + WAGER PROTECTION) ====================
  var MODAL_IDS = [
    'modal-admin',
    'modal-invite',
    'modal-settings',
    'modal-profile',
    'modal-shop',
    'modal-wager',
    'modal-win',
    'modal-onboarding'
  ];

  function getTopOpenModalId() {
    for (var i = 0; i < MODAL_IDS.length; i++) {
      var el = $(MODAL_IDS[i]);
      if (el && el.classList.contains('open')) return MODAL_IDS[i];
    }
    return null;
  }

  function updatePlatformNavigation() {
    if (!Platform) return;

    var gameScreen = $('screen-game');
    var onGame = !!(gameScreen && gameScreen.style.display === 'flex');

    // Protect Wager Mode from accidental swipe-down closing
    var protectWager = !!(onGame && currentPuzzle && currentPuzzle.isWager && !puzzleSolved);
    Platform.setClosingConfirmation(protectWager);

    // Native Telegram BackButton routing
    var openModalId = getTopOpenModalId();
    if (openModalId) {
      Platform.setBackButton(true, function () {
        if (openModalId === 'modal-onboarding') {
          finishOnboarding();
        } else if (openModalId === 'modal-win') {
          closeModal('modal-win');
          showScreen('map');
        } else {
          closeModal(openModalId);
        }
      });
    } else if (onGame) {
      Platform.setBackButton(true, function () {
        handleGameBack();
      });
    } else {
      Platform.setBackButton(false, null);
    }
  }

  function openModal(id) {
    var el = $(id);
    if (el) el.classList.add('open');
    updatePlatformNavigation();
  }

  function closeModal(id) {
    var el = $(id);
    if (el) el.classList.remove('open');
    if (id === 'modal-win') stopConfetti();
    updatePlatformNavigation();
  }

  function closeHintMenu() {
    var hm = $('hint-menu');
    if (hm) hm.classList.remove('open');
  }

  // ==================== CONFETTI ENGINE (CANVAS, ZERO DEPS) ====================
  function stopConfetti() {
    if (confettiRaf) {
      cancelAnimationFrame(confettiRaf);
      confettiRaf = null;
    }
    confettiParticles = [];
    var cv = $('confetti-canvas');
    if (cv) {
      var ctx = cv.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, cv.width, cv.height);
      cv.style.display = 'none';
    }
  }

  function launchConfetti(isSpecial) {
    stopConfetti();
    var cv = $('confetti-canvas');
    if (!cv) return;
    var ctx = cv.getContext('2d');
    if (!ctx) return;

    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var w = window.innerWidth || 380;
    var h = window.innerHeight || 720;
    cv.width = Math.floor(w * dpr);
    cv.height = Math.floor(h * dpr);
    cv.style.display = 'block';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var cs = getComputedStyle(document.documentElement);
    var colAccent = cs.getPropertyValue('--accent').trim() || '#e6a84c';
    var colOk = cs.getPropertyValue('--ok').trim() || '#3ea86f';
    var palette = isSpecial
      ? [colAccent, '#FFE380', '#FFF4C6', colOk, '#F59E0B', '#FFFFFF']
      : [colAccent, colOk, '#FFE380', '#FFFFFF'];

    var count = isSpecial ? 92 : 44;
    confettiParticles = [];

    for (var i = 0; i < count; i++) {
      var fromLeft = isSpecial && (i % 2 === 0);
      var x, y, vx, vy;
      if (isSpecial) {
        x = fromLeft ? w * 0.14 : w * 0.86;
        y = h * 0.42 + (Math.random() - 0.5) * 60;
        var angle = fromLeft
          ? (-Math.PI * 0.42 + (Math.random() - 0.5) * 0.72)
          : (-Math.PI * 0.58 + (Math.random() - 0.5) * 0.72);
        var speed = 5.5 + Math.random() * 6.5;
        vx = Math.cos(angle) * speed;
        vy = Math.sin(angle) * speed - 1.5;
      } else {
        x = w * 0.5 + (Math.random() - 0.5) * (w * 0.45);
        y = h * 0.24 + (Math.random() - 0.5) * 40;
        vx = (Math.random() - 0.5) * 5.2;
        vy = -3.2 - Math.random() * 4.5;
      }

      confettiParticles.push({
        x: x,
        y: y,
        vx: vx,
        vy: vy,
        size: (isSpecial ? 5.5 : 4.5) + Math.random() * 4.5,
        aspect: 0.45 + Math.random() * 0.45,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.24,
        wobble: Math.random() * Math.PI * 2,
        vwobble: 0.08 + Math.random() * 0.08,
        color: palette[i % palette.length],
        circle: (i % 5 === 0),
        life: 0,
        maxLife: (isSpecial ? 135 : 95) + Math.floor(Math.random() * 40)
      });
    }

    function frame() {
      ctx.clearRect(0, 0, w, h);
      var alive = 0;
      for (var i = 0; i < confettiParticles.length; i++) {
        var p = confettiParticles[i];
        p.life++;
        if (p.life >= p.maxLife || p.y > h + 30) continue;
        alive++;
        p.vy += 0.16;
        p.vx *= 0.985;
        p.wobble += p.vwobble;
        p.x += p.vx + Math.sin(p.wobble) * 0.55;
        p.y += p.vy;
        p.rot += p.vrot;

        var fade = p.life > p.maxLife * 0.65
          ? Math.max(0, 1 - (p.life - p.maxLife * 0.65) / (p.maxLife * 0.35))
          : 1;

        ctx.save();
        ctx.globalAlpha = fade * 0.92;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        if (p.circle) {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.42, 0, Math.PI * 2);
          ctx.fill();
        } else {
          var rw = p.size;
          var rh = p.size * p.aspect * (0.4 + 0.6 * Math.abs(Math.cos(p.wobble)));
          ctx.fillRect(-rw * 0.5, -rh * 0.5, rw, rh);
        }
        ctx.restore();
      }

      if (alive > 0) {
        confettiRaf = requestAnimationFrame(frame);
      } else {
        stopConfetti();
      }
    }

    confettiRaf = requestAnimationFrame(frame);
  }

  // ==================== INVITE FRIEND (STARTAPP + COIN BONUS) ====================
  function handleIncomingReferral(overrideParam) {
    if (!overrideParam && startParamHandled) return;
    var param = overrideParam || (Platform ? Platform.getStartParam() : '');
    if (!param) return;
    startParamHandled = true;
    var res = State.processStartParam(param);
    if (res && res.granted) {
      updateCoinDisplays('pop');
      playSfx('playCoin');
      haptic('ok');
      setTimeout(function () {
        showToast('Бонус по приглашению друга: +' + res.bonus + ' монет!', 3200);
      }, 500);
    }
  }

  function updateInviteButton() {
    var btn = $('btn-invite');
    if (!btn) return;
    var st = State.getInviteStatus();
    var pillCls = 'wager-pill' + (st.canClaimBonus ? ' ready' : '');
    var pillContent = '';
    if (st.canClaimBonus) {
      pillContent = '+' + st.reward + ' ' + Icons.coinSVG(12);
    } else if (st.left > 0 && st.cooldownMs > 0) {
      pillContent = Icons.svgIcon('clock', 11) + ' ' + formatHMS(st.cooldownMs);
    } else {
      pillContent = st.sent + '/' + st.max;
    }
    btn.innerHTML =
      '<span class="btn-invite-left">' + Icons.svgIcon('users', 16) + ' Пригласить друга</span>' +
      '<span class="' + pillCls + '">' + pillContent + '</span>';
    btn.onclick = function () {
      renderInviteModal();
      openModal('modal-invite');
    };
  }

  function renderInviteModal() {
    var st = State.getInviteStatus();
    var link = Platform ? Platform.buildInviteLink() : State.CONFIG.botUrl;

    var statusRight = '';
    if (st.canClaimBonus) {
      statusRight = '<strong>+' + st.reward + ' ' + Icons.coinSVG(13) + ' доступно</strong>';
    } else if (st.left > 0 && st.cooldownMs > 0) {
      statusRight = '<span>Бонус через <strong id="invite-modal-timer">' + formatHMS(st.cooldownMs) + '</strong></span>';
    } else {
      statusRight = '<strong>Все ' + st.max + ' бонусов получены</strong>';
    }

    $('invite-body').innerHTML =
      '<div class="invite-hero">' +
        '<div class="invite-ico">' + Icons.svgIcon('users', 26) + '</div>' +
        '<h3 class="invite-title">Зовите друзей в CROSSLY</h3>' +
        '<div class="invite-desc">Друг получит <strong>+' + st.welcomeBonus + ' монет</strong> при первом входе по вашей ссылке, а вы — <strong>+' + st.reward + ' монет</strong> за отправку приглашения (до ' + st.max + ' наград, раз в сутки).</div>' +
      '</div>' +
      '<div class="invite-status-row">' +
        '<span>Бонусы за приглашения: ' + st.sent + '/' + st.max + '</span>' +
        statusRight +
      '</div>' +
      '<div class="invite-link-box">' + link + '</div>' +
      '<div class="share-row">' +
        '<button type="button" id="btn-invite-tg" class="btn-share-main">' + Icons.svgIcon('share', 16) + ' Пригласить в Telegram</button>' +
        '<button type="button" id="btn-invite-copy" class="btn-copy-icon" aria-label="Скопировать ссылку">' + Icons.svgIcon('copy', 17) + '</button>' +
      '</div>';

    var inviteText = 'Играю в CROSSLY — классные мини-кроссворды прямо в Telegram! Переходи по моей ссылке и забирай +50 бонусных монет на старт:';

    var tgBtn = $('btn-invite-tg');
    if (tgBtn) {
      tgBtn.onclick = function () {
        var bonusRes = State.claimInviteSendBonus();
        if (bonusRes.rewarded) {
          updateCoinDisplays('pop');
          playSfx('playCoin');
          haptic('ok');
          updateInviteButton();
          renderInviteModal();
          showToast('Бонус за приглашение: +' + bonusRes.bonus + ' монет!', 2600);
        }
        if (Platform) {
          Platform.shareUrl(link, inviteText, copyResultText);
        } else {
          copyResultText(inviteText + '\n' + link);
        }
      };
    }

    var copyBtn = $('btn-invite-copy');
    if (copyBtn) {
      copyBtn.onclick = function () {
        var bonusRes = State.claimInviteSendBonus();
        if (bonusRes.rewarded) {
          updateCoinDisplays('pop');
          playSfx('playCoin');
          haptic('ok');
          updateInviteButton();
          renderInviteModal();
          copyResultText(link, 'Ссылка скопирована! +' + bonusRes.bonus + ' монет');
        } else {
          copyResultText(link, 'Ссылка-приглашение скопирована!');
        }
      };
    }
  }

  // ==================== SETTINGS MODAL ====================
  function renderSettingsModal() {
    var set = State.getSettings();
    var soundOn = set.sound !== false;
    var hapticOn = set.haptic !== false;

    $('settings-body').innerHTML =
      '<div class="settings-row">' +
        '<div class="settings-left">' +
          '<div class="settings-ico">' + Icons.svgIcon(soundOn ? 'volumeOn' : 'volumeOff', 18) + '</div>' +
          '<div>' +
            '<div class="settings-title">Звуковые эффекты</div>' +
            '<div class="settings-sub">Мягкие клики, аккорд слова и победа</div>' +
          '</div>' +
        '</div>' +
        '<button type="button" class="switch-btn' + (soundOn ? ' on' : '') + '" data-toggle-setting="sound" role="switch" aria-checked="' + soundOn + '" aria-label="Звуковые эффекты"></button>' +
      '</div>' +
      '<div class="settings-row">' +
        '<div class="settings-left">' +
          '<div class="settings-ico">' + Icons.svgIcon('vibrate', 18) + '</div>' +
          '<div>' +
            '<div class="settings-title">Вибрация</div>' +
            '<div class="settings-sub">Тактильный отклик клавиш и побед</div>' +
          '</div>' +
        '</div>' +
        '<button type="button" class="switch-btn' + (hapticOn ? ' on' : '') + '" data-toggle-setting="haptic" role="switch" aria-checked="' + hapticOn + '" aria-label="Вибрация"></button>' +
      '</div>' +
      '<button type="button" class="btn-secondary" data-replay-onboard="1">' +
        Icons.svgIcon('help', 16) + ' Показать обучение' +
      '</button>' +
      '<div class="settings-footer">CROSSLY · v4</div>';
  }

  // ==================== ONBOARDING (3 QUICK CARDS) ====================
  function getOnboardingSlides() {
    return [
      {
        title: 'Слова фиксируются сами',
        desc: 'Верное слово сразу вспыхивает зелёным. Если допущена 1 ошибка — стирается только она; если больше — слово очищается для нового ввода.',
        visual:
          '<div class="ob-demo-tiles">' +
            '<div class="ob-tile" style="--ob-d:0ms">И</div>' +
            '<div class="ob-tile" style="--ob-d:70ms">Г</div>' +
            '<div class="ob-tile" style="--ob-d:140ms">Р</div>' +
            '<div class="ob-tile" style="--ob-d:210ms">А</div>' +
          '</div>'
      },
      {
        title: 'Звезда за чистую победу',
        desc: 'Проходите уровни без подсказок, чтобы получать золотую звезду и бонусные монеты для палитр, плиток и шрифтов.',
        visual:
          '<div class="ob-demo-badges">' +
            '<div class="ob-badge-box">' + Icons.svgIcon('star', 18) + ' Чисто</div>' +
            '<div class="ob-badge-box">+Бонус ' + Icons.coinSVG(17) + '</div>' +
          '</div>'
      },
      {
        title: 'Вызовы каждый день',
        desc: 'Решайте общий Кроссворд дня и делитесь временем с друзьями, собирайте 7-дневный календарь и удваивайте монеты на ставках.',
        visual:
          '<div class="ob-demo-badges">' +
            '<div class="ob-badge-box">' + Icons.svgIcon('calendar', 18) + ' 7×7</div>' +
            '<div class="ob-badge-box">' + Icons.svgIcon('flame', 18) + ' Ставка ×2</div>' +
          '</div>'
      }
    ];
  }

  function renderOnboarding() {
    var slides = getOnboardingSlides();
    var idx = Math.max(0, Math.min(slides.length - 1, onboardStep));
    var slide = slides[idx];
    var isLast = idx === slides.length - 1;

    var dotsHtml = '';
    for (var i = 0; i < slides.length; i++) {
      dotsHtml += '<span class="ob-dot' + (i === idx ? ' active' : '') + '"></span>';
    }

    $('onboarding-body').innerHTML =
      '<div class="onboard-card" id="onboard-swipe-zone">' +
        '<div class="onboard-visual">' + slide.visual + '</div>' +
        '<h2 class="ob-title">' + slide.title + '</h2>' +
        '<p class="ob-desc">' + slide.desc + '</p>' +
        '<div class="ob-dots">' + dotsHtml + '</div>' +
        '<div class="ob-actions">' +
          (!isLast ? '<button type="button" class="btn-secondary" data-ob-skip="1">Пропустить</button>' : '') +
          '<button type="button" class="btn-cta" data-ob-next="1">' + (isLast ? 'Начать игру' : 'Далее') + '</button>' +
        '</div>' +
      '</div>';
  }

  function openOnboarding(step) {
    onboardStep = step || 0;
    renderOnboarding();
    openModal('modal-onboarding');
  }

  function finishOnboarding() {
    State.setOnboardingSeen(true);
    closeModal('modal-onboarding');
    playSfx('playToggle', false);
    haptic('light');
  }

  // ==================== SHARE HELPERS (SPOILER-FREE) ====================
  function buildGridSilhouette(puzzle) {
    var lines = [];
    for (var r = 0; r < puzzle.size; r++) {
      var row = [];
      for (var c = 0; c < puzzle.size; c++) {
        row.push(puzzle.grid[r][c] ? '■' : '·');
      }
      lines.push(row.join(' '));
    }
    return lines.join('\n');
  }

  function buildDailyShareText(puzzle, timeSec, clean, streak) {
    var dateDot = State.formatDateDot(puzzle.dailyDate || State.getLocalDateKey());
    var lines = [
      'CROSSLY · Кроссворд дня (' + dateDot + ')',
      'Время: ' + formatMS(timeSec) + ' | ' + (clean ? 'Без подсказок' : 'С подсказками')
    ];
    if (streak > 1) {
      lines.push('Серия дней: ' + streak);
    }
    lines.push('');
    lines.push(buildGridSilhouette(puzzle));
    lines.push('');
    lines.push('Попробуй побить мой результат!');
    return lines.join('\n');
  }

  function copyResultText(text, customToast) {
    var msg = customToast || 'Результат скопирован! Вставьте в любой чат';
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).then(function () {
        haptic('ok');
        playSfx('playToggle');
        showToast(msg);
      }, function () {
        fallbackCopyText(text, msg);
      });
    } else {
      fallbackCopyText(text, msg);
    }
  }

  function fallbackCopyText(text, msg) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      haptic('ok');
      playSfx('playToggle');
      showToast(msg || 'Результат скопирован!');
    } catch (e) {
      showToast('Не удалось скопировать текст');
    }
  }

  function shareResultText(text) {
    var shareLink = (State.CONFIG && State.CONFIG.shareUrl) ? State.CONFIG.shareUrl : (Platform ? Platform.BOT_URL : '');
    if (Platform) {
      Platform.shareUrl(shareLink, text, copyResultText);
    } else {
      copyResultText(text + (shareLink ? '\n' + shareLink : ''));
    }
  }

  // ==================== MAP SCREEN ====================
  function renderDailyCard() {
    var card = $('daily-card');
    if (!card) return;
    var st = State.getDailyStatus();
    var rewards = State.ECONOMY.dailyRewards;
    var shields = st.shields;
    var maxSh = State.ECONOMY.maxShields;

    var daysHtml = '';
    for (var i = 0; i < 7; i++) {
      var isDone = i < st.dayIndex;
      var isCurrent = i === st.dayIndex;
      var cls = 'day-box' + (isDone ? ' done' : '') + (isCurrent ? ' current' : '') + (i === 6 ? ' day7' : '');
      var valHtml = isDone
        ? Icons.svgIcon('check', 13)
        : (i === 6 ? Icons.svgIcon('crown', 11) + ' ' : '') + rewards[i];
      daysHtml +=
        '<div class="' + cls + '">' +
          '<div class="day-label">Д' + (i + 1) + '</div>' +
          '<div class="day-val">' + valHtml + '</div>' +
        '</div>';
    }

    var subText = st.canClaim
      ? 'Доступно: +' + st.rewardAmount + ' монет'
      : 'Следующий через ' + formatHMS(st.remainingMs);

    var claimBtnHtml = st.canClaim
      ? '<button type="button" id="btn-claim-daily" class="btn-mini primary">Забрать +' + st.rewardAmount + ' ' + Icons.coinSVG(13) + '</button>'
      : '';

    var shieldBtnDisabled = shields >= maxSh ? ' disabled' : '';
    var shieldBtnText = shields >= maxSh
      ? 'Макс.'
      : '+' + State.ECONOMY.shieldCost + ' ' + Icons.coinSVG(13);

    card.innerHTML =
      '<div class="daily-top">' +
        '<div class="daily-title-wrap">' +
          '<div class="daily-ico-box">' + Icons.svgIcon('gift', 18) + '</div>' +
          '<div>' +
            '<div class="daily-title">Ежедневный подарок</div>' +
            '<div id="daily-sub-text" class="daily-sub">' + subText + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="week-badge">Неделя ' + st.weekNum + '</div>' +
      '</div>' +
      '<div class="daily-days">' + daysHtml + '</div>' +
      '<div class="daily-bottom">' +
        '<div class="shield-info">' + Icons.svgIcon('shield', 15) + ' Щит серии: <strong>' + shields + '/' + maxSh + '</strong></div>' +
        '<div class="daily-btns">' +
          claimBtnHtml +
          '<button type="button" id="btn-buy-shield" class="btn-mini"' + shieldBtnDisabled + '>' + shieldBtnText + '</button>' +
        '</div>' +
      '</div>';

    var claimBtn = $('btn-claim-daily');
    if (claimBtn) {
      claimBtn.onclick = function () {
        var res = State.claimDailyReward();
        if (!res) return;
        haptic('ok');
        playSfx('playCoin');
        updateCoinDisplays('pop');
        renderDailyCard();
        if (res.finishedWeek) {
          showToast('Неделя завершена! +' + res.reward + ' монет');
        } else {
          showToast('День ' + res.claimedDay + ': +' + res.reward + ' монет');
        }
      };
    }

    var shBtn = $('btn-buy-shield');
    if (shBtn) {
      shBtn.onclick = function () {
        var r = State.buyShield();
        if (r.ok) {
          haptic('ok');
          playSfx('playCoin');
          updateCoinDisplays('pop');
          renderDailyCard();
          showToast('Щит серии куплен! Сохранит календарь при пропуске');
        } else if (r.reason === 'coins') {
          haptic('err');
          playSfx('playError');
          updateCoinDisplays('shake');
          showToast('Недостаточно монет (нужно ' + State.ECONOMY.shieldCost + ')');
        }
      };
    }
  }

  function renderDailyPuzzleCard() {
    var card = $('daily-puzzle-card');
    if (!card) return;
    var dp = State.getDailyPuzzleStatus();
    lastRenderedDateKey = dp.dateKey;

    var streakHtml = dp.streak > 0
      ? '<span class="dp-streak">' + Icons.svgIcon('flame', 12) + ' ' + dp.streak + ' дн.</span>'
      : '<span class="week-badge">Общий 7×7</span>';

    var leftMetaHtml = '';
    var btnHtml = '';

    if (dp.done) {
      var starTag = dp.clean ? ' ' + Icons.svgIcon('star', 13) : '';
      leftMetaHtml =
        '<div class="dp-meta">' +
          '<span class="ok-txt">Пройдено · ' + formatMS(dp.timeSec) + starTag + '</span>' +
          '<span>· Новый через <strong id="dp-next-timer">' + formatHMS(dp.msUntilNext) + '</strong></span>' +
        '</div>';
      btnHtml =
        '<button type="button" id="btn-dp-share" class="btn-mini primary">' +
          Icons.svgIcon('share', 13) + ' Поделиться' +
        '</button>';
    } else {
      leftMetaHtml =
        '<div class="dp-meta">' +
          'Награда: <strong>+' + State.ECONOMY.dailyPuzzleReward + '</strong> ' + Icons.coinSVG(13) +
          ' <span>(+' + State.ECONOMY.dailyPuzzleCleanBonus + ' ' + Icons.svgIcon('star', 11) + ')</span>' +
        '</div>';
      btnHtml =
        '<button type="button" id="btn-dp-play" class="btn-mini primary">' +
          Icons.svgIcon('play', 12) + ' Играть' +
        '</button>';
    }

    card.innerHTML =
      '<div class="dp-top">' +
        '<div class="dp-left">' +
          '<div class="dp-ico' + (dp.done ? ' done' : '') + '">' + Icons.svgIcon(dp.done ? 'check' : 'calendar', 19) + '</div>' +
          '<div>' +
            '<div class="dp-title">Кроссворд дня</div>' +
            '<div class="dp-sub">' + dp.dateRu + ' · один кроссворд для всех игроков</div>' +
          '</div>' +
        '</div>' +
        streakHtml +
      '</div>' +
      '<div class="dp-bottom">' +
        leftMetaHtml +
        btnHtml +
      '</div>';

    var playBtn = $('btn-dp-play');
    if (playBtn) {
      playBtn.onclick = function () { openDailyPuzzle(); };
    }

    var shareBtn = $('btn-dp-share');
    if (shareBtn) {
      shareBtn.onclick = function () {
        var puz = Generator.buildDailyPuzzle(dp.dateKey);
        var txt = buildDailyShareText(puz, dp.timeSec, dp.clean, dp.streak);
        shareResultText(txt);
      };
    }
  }

  function updateWagerButton() {
    var wagerBtn = $('btn-wager');
    if (!wagerBtn) return;
    var ws = State.getWagerStatus();
    var pillCls = 'wager-pill' + (ws.canPlay ? ' ready' : '');
    var pillContent = '';
    if (ws.canPlay) {
      pillContent = ws.leftToday + '/' + ws.maxPerDay;
    } else if (ws.reason === 'cooldown') {
      pillContent = Icons.svgIcon('clock', 11) + ' ' + formatHMS(ws.waitMs);
    } else {
      pillContent = '0/' + ws.maxPerDay + ' · завтра';
    }
    wagerBtn.innerHTML =
      '<span class="wager-btn-left">' + Icons.svgIcon('flame', 16) + ' Вызов на ставку · ×2</span>' +
      '<span id="wager-btn-pill" class="' + pillCls + '">' + pillContent + '</span>';
    wagerBtn.onclick = function () {
      renderWagerModal();
      openModal('modal-wager');
    };
  }

  function startMainTimer() {
    if (mainTimerId) clearInterval(mainTimerId);
    mainTimerId = setInterval(function () {
      var today = State.getLocalDateKey();
      var mapScreen = $('screen-map');
      var mapVisible = mapScreen && mapScreen.style.display !== 'none';

      if (lastRenderedDateKey && today !== lastRenderedDateKey && mapVisible) {
        renderDailyPuzzleCard();
        updateWagerButton();
      }

      if (mapVisible) {
        var st = State.getDailyStatus();
        var subEl = $('daily-sub-text');
        if (!st.canClaim && subEl) {
          subEl.textContent = 'Следующий через ' + formatHMS(st.remainingMs);
        } else if (st.canClaim && !$('btn-claim-daily')) {
          renderDailyCard();
        }

        var dpTimer = $('dp-next-timer');
        if (dpTimer) {
          var dp = State.getDailyPuzzleStatus();
          dpTimer.textContent = formatHMS(dp.msUntilNext);
        }

        updateWagerButton();
        updateInviteButton();
      }

      var wagerModal = $('modal-wager');
      if (wagerModal && wagerModal.classList.contains('open')) {
        var ws = State.getWagerStatus();
        var modalTimer = $('wager-modal-timer');
        if (modalTimer && !ws.canPlay) {
          modalTimer.textContent = formatHMS(ws.waitMs);
        } else if (modalTimer && ws.canPlay) {
          renderWagerModal();
        }
      }

      var invModal = $('modal-invite');
      if (invModal && invModal.classList.contains('open')) {
        var invSt = State.getInviteStatus();
        var invTimer = $('invite-modal-timer');
        if (invTimer && !invSt.canClaimBonus && invSt.cooldownMs > 0) {
          invTimer.textContent = formatHMS(invSt.cooldownMs);
        } else if (invTimer && invSt.canClaimBonus) {
          renderInviteModal();
        }
      }
    }, 1000);
  }

  function renderMap() {
    var s = State.get();
    var total = Dict.TOTAL_LEVELS;
    var doneCount = s.completed.length;
    var nextLvl = State.getNextPlayableLevel();
    var nextStage = Dict.getStageForLevel(nextLvl);

    $('map-progress-text').textContent = doneCount + ' / ' + total;
    $('map-rank-text').textContent = State.getRank(doneCount);
    $('map-progress-fill').style.width = Math.round((doneCount / total) * 100) + '%';
    updateCoinDisplays();
    updateProfileBadge();

    var ctaBtn = $('btn-continue');
    ctaBtn.innerHTML = Icons.svgIcon('play', 15) + ' Продолжить: Уровень ' + nextLvl + ' · ' + nextStage.size + '×' + nextStage.size;
    ctaBtn.onclick = function () {
      openCampaignLevel(nextLvl);
    };

    renderDailyCard();
    renderDailyPuzzleCard();
    updateWagerButton();
    updateInviteButton();

    if (!stagesInitDone) {
      stagesInitDone = true;
      for (var si = 0; si < Dict.STAGES.length; si++) {
        var stInit = Dict.STAGES[si];
        var isActiveStage = (nextLvl >= stInit.start && nextLvl <= stInit.end);
        collapsedStages[stInit.id] = !isActiveStage;
      }
    }

    var listEl = $('stages-list');
    var html = '';
    for (var i = 0; i < Dict.STAGES.length; i++) {
      var st = Dict.STAGES[i];
      var stageDone = 0;
      for (var lvl = st.start; lvl <= st.end; lvl++) {
        if (State.isCompleted(lvl)) stageDone++;
      }
      var allDone = stageDone >= st.count;
      var unlocked = State.isStageUnlocked(st);
      var isCollapsed = !!collapsedStages[st.id];

      var badgeHtml = allDone
        ? '<span class="stage-badge done">' + Icons.svgIcon('check', 12) + ' ' + stageDone + '/' + st.count + '</span>'
        : '<span class="stage-badge">' + st.size + '×' + st.size + ' · ' + stageDone + '/' + st.count + '</span>';

      var keyBtnHtml = (!unlocked && st.unlockCost > 0)
        ? '<button type="button" class="stage-unlock-btn" data-unlock-stage="' + st.id + '">' + Icons.svgIcon('key', 12) + ' ' + st.unlockCost + ' ' + Icons.coinSVG(13) + '</button>'
        : '';

      var cardsHtml = '';
      for (var l = st.start; l <= st.end; l++) {
        var comp = State.isCompleted(l);
        var clean = State.isClean(l);
        var open = State.isLevelUnlocked(l);
        var isCurr = (l === nextLvl && !comp);
        var theme = Dict.getThemeForLevel(l);

        var cCls = 'level-card' +
          (comp ? ' completed' : '') +
          (clean ? ' clean' : '') +
          (isCurr ? ' current' : '') +
          (!open ? ' locked' : '') +
          (theme ? ' thematic' : '');

        var cornerHtml = '';
        if (comp) {
          cornerHtml = '<span class="lvl-corner">' + Icons.svgIcon(clean ? 'star' : 'check', 11) + '</span>';
        } else if (!open) {
          cornerHtml = '<span class="lvl-corner">' + Icons.svgIcon('lock', 10) + '</span>';
        }

        var innerHtml = theme
          ? '<div class="lvl-num-row"><span class="lvl-theme-ico">' + Icons.svgIcon(theme.icon, 13) + '</span><span class="lvl-num">' + l + '</span></div>' +
            '<div class="lvl-theme-lbl">' + theme.shortName + '</div>'
          : '<div class="lvl-num">' + l + '</div>';

        cardsHtml += '<button type="button" class="' + cCls + '" data-level="' + l + '">' + cornerHtml + innerHtml + '</button>';
      }

      html +=
        '<section class="stage-block' + (isCollapsed ? ' collapsed' : '') + '" data-stage-block="' + st.id + '">' +
          '<div class="stage-head" data-toggle-stage="' + st.id + '">' +
            '<div class="stage-head-left">' +
              '<span class="stage-chevron">' + Icons.svgIcon(isCollapsed ? 'chevronRight' : 'chevronDown', 16) + '</span>' +
              '<span class="stage-name">' + st.id + ' · ' + st.name + '</span>' +
            '</div>' +
            '<div class="stage-head-right">' +
              keyBtnHtml +
              badgeHtml +
            '</div>' +
          '</div>' +
          '<div class="stage-body">' +
            '<div class="levels-grid">' + cardsHtml + '</div>' +
          '</div>' +
        '</section>';
    }
    listEl.innerHTML = html;
  }

  // ==================== PROFILE & ACHIEVEMENTS MODAL ====================
  function renderProfileModal() {
    var s = State.get();
    var allAch = Achievements.getAllWithStatus();
    var claimedCount = 0;
    for (var i = 0; i < allAch.length; i++) {
      if (allAch[i].claimed) claimedCount++;
    }

    allAch.sort(function (a, b) {
      var rankA = a.canClaim ? 0 : (a.claimed ? 2 : 1);
      var rankB = b.canClaim ? 0 : (b.claimed ? 2 : 1);
      return rankA - rankB;
    });

    var statsHtml =
      '<div class="stats-grid">' +
        '<div class="stat-box"><div class="stat-val">' + s.completed.length + '/' + Dict.TOTAL_LEVELS + '</div><div class="stat-lbl">Уровни</div></div>' +
        '<div class="stat-box"><div class="stat-val">' + s.stats.wordsSolved + '</div><div class="stat-lbl">Слов отгадано</div></div>' +
        '<div class="stat-box"><div class="stat-val">' + s.cleanLevels.length + '</div><div class="stat-lbl">Чистых побед</div></div>' +
        '<div class="stat-box"><div class="stat-val">' + s.stats.bestCleanStreak + '</div><div class="stat-lbl">Серия чистоты</div></div>' +
        '<div class="stat-box"><div class="stat-val">' + s.stats.dailySolved + '</div><div class="stat-lbl">Кроссворд дня</div></div>' +
        '<div class="stat-box"><div class="stat-val">' + s.stats.wagersWon + '/' + s.stats.wagersPlayed + '</div><div class="stat-lbl">Ставок выиграно</div></div>' +
      '</div>';

    var achHtml = '<div class="section-subhead"><span>Достижения</span><span>' + claimedCount + ' / ' + allAch.length + '</span></div>';

    for (var k = 0; k < allAch.length; k++) {
      var a = allAch[k];
      var pct = Math.min(100, Math.round((a.current / a.target) * 100));
      var cls = 'ach-card' + (a.canClaim ? ' ready' : '') + (a.claimed ? ' claimed' : '');
      var rightHtml = '';
      if (a.canClaim) {
        rightHtml = '<button type="button" class="btn-mini primary" data-claim-ach="' + a.id + '">+' + a.reward + ' ' + Icons.coinSVG(13) + '</button>';
      } else if (a.claimed) {
        rightHtml = '<span class="shop-action active-tag">' + Icons.svgIcon('check', 13) + '</span>';
      } else {
        rightHtml = '<span class="ach-reward-pill">+' + a.reward + ' ' + Icons.coinSVG(13) + '</span>';
      }

      achHtml +=
        '<div class="' + cls + '">' +
          '<div class="ach-ico">' + Icons.svgIcon(a.icon, 17) + '</div>' +
          '<div class="ach-main">' +
            '<div class="ach-title">' + a.title + '</div>' +
            '<div class="ach-desc">' + a.desc + '</div>' +
            '<div class="ach-prog-row">' +
              '<div class="ach-prog-track"><div class="ach-prog-fill" style="width:' + pct + '%"></div></div>' +
              '<div class="ach-prog-txt">' + a.current + '/' + a.target + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="ach-right">' + rightHtml + '</div>' +
        '</div>';
    }

    $('profile-body').innerHTML = statsHtml + achHtml;
  }

  // ==================== SHOP MODAL (3 TABS) ====================
  function renderShopModal() {
    var s = State.get();
    var listEl = $('shop-list');
    var tabs = document.querySelectorAll('[data-shop-tab]');
    for (var t = 0; t < tabs.length; t++) {
      tabs[t].classList.toggle('active', tabs[t].getAttribute('data-shop-tab') === activeShopTab);
    }

    var html = '';
    if (activeShopTab === 'palettes') {
      var pals = State.SHOP.palettes;
      for (var i = 0; i < pals.length; i++) {
        var p = pals[i];
        var owned = s.ownedPalettes.indexOf(p.id) !== -1;
        var active = s.palette === p.id;
        var sw = '';
        for (var k = 0; k < p.swatches.length; k++) {
          sw += '<span class="swatch" style="background:' + p.swatches[k] + '"></span>';
        }
        var btn = active
          ? '<span class="shop-action active-tag">' + Icons.svgIcon('check', 13) + ' Выбрано</span>'
          : (owned
            ? '<button type="button" class="shop-action" data-shop-pick="palette:' + p.id + '">Выбрать</button>'
            : '<button type="button" class="shop-action buy" data-shop-buy="palette:' + p.id + ':' + p.price + '">' + p.price + ' ' + Icons.coinSVG(13) + '</button>');
        html +=
          '<div class="shop-item' + (active ? ' selected' : '') + '">' +
            '<div class="shop-item-info">' +
              '<div class="swatch-row">' + sw + '</div>' +
              '<div class="shop-name">' + p.name + '</div>' +
            '</div>' +
            btn +
          '</div>';
      }
    } else if (activeShopTab === 'tiles') {
      var tiles = State.SHOP.tiles;
      for (var ti = 0; ti < tiles.length; ti++) {
        var tl = tiles[ti];
        var tOwned = s.ownedTiles.indexOf(tl.id) !== -1;
        var tActive = s.tileStyle === tl.id;
        var tBtn = tActive
          ? '<span class="shop-action active-tag">' + Icons.svgIcon('check', 13) + ' Выбрано</span>'
          : (tOwned
            ? '<button type="button" class="shop-action" data-shop-pick="tile:' + tl.id + '">Выбрать</button>'
            : '<button type="button" class="shop-action buy" data-shop-buy="tile:' + tl.id + ':' + tl.price + '">' + tl.price + ' ' + Icons.coinSVG(13) + '</button>');
        html +=
          '<div class="shop-item' + (tActive ? ' selected' : '') + '">' +
            '<div>' +
              '<div class="shop-name">' + tl.name + '</div>' +
              '<div class="shop-desc">' + tl.desc + '</div>' +
            '</div>' +
            tBtn +
          '</div>';
      }
    } else {
      var fonts = State.SHOP.fonts;
      var fontFamilies = {
        standard: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        serif: 'Georgia, "Times New Roman", serif',
        mono: '"SFMono-Regular", Consolas, monospace',
        round: '"Trebuchet MS", sans-serif'
      };
      for (var fi = 0; fi < fonts.length; fi++) {
        var fn = fonts[fi];
        var fOwned = s.ownedFonts.indexOf(fn.id) !== -1;
        var fActive = s.fontStyle === fn.id;
        var fBtn = fActive
          ? '<span class="shop-action active-tag">' + Icons.svgIcon('check', 13) + ' Выбрано</span>'
          : (fOwned
            ? '<button type="button" class="shop-action" data-shop-pick="font:' + fn.id + '">Выбрать</button>'
            : '<button type="button" class="shop-action buy" data-shop-buy="font:' + fn.id + ':' + fn.price + '">' + fn.price + ' ' + Icons.coinSVG(13) + '</button>');
        html +=
          '<div class="shop-item' + (fActive ? ' selected' : '') + '">' +
            '<div class="shop-item-info">' +
              '<div class="font-sample" style="font-family:' + fontFamilies[fn.id] + '">' + fn.sample + '</div>' +
              '<div class="shop-name">' + fn.name + '</div>' +
            '</div>' +
            fBtn +
          '</div>';
      }
    }

    listEl.innerHTML = html;
  }

  // ==================== WAGER MODAL (6/DAY + 2H COOLDOWN) ====================
  function renderWagerModal() {
    var ws = State.getWagerStatus();
    var tiers = State.ECONOMY.wagerTiers;

    var limitSub = '';
    var limitBadge = '';
    if (ws.canPlay) {
      limitSub = 'Интервал между вызовами: 2 часа';
      limitBadge = Icons.svgIcon('check', 13) + ' Доступен';
    } else if (ws.reason === 'cooldown') {
      limitSub = 'Перерыв 2 часа между вызовами';
      limitBadge = Icons.svgIcon('clock', 13) + ' <span id="wager-modal-timer">' + formatHMS(ws.waitMs) + '</span>';
    } else {
      limitSub = 'Лимит на сегодня исчерпан (обновится в 00:00)';
      limitBadge = Icons.svgIcon('clock', 13) + ' <span id="wager-modal-timer">' + formatHMS(ws.waitMs) + '</span>';
    }

    var html =
      '<div class="wager-limit-banner' + (!ws.canPlay ? ' locked' : '') + '">' +
        '<div class="wager-limit-left">' +
          '<div class="wager-limit-title">Осталось сегодня: ' + ws.leftToday + ' из ' + ws.maxPerDay + '</div>' +
          '<div class="wager-limit-sub">' + limitSub + '</div>' +
        '</div>' +
        '<div class="wager-limit-badge">' + limitBadge + '</div>' +
      '</div>' +
      '<div class="wager-note">Случайный кроссворд без подсказок. Решите целиком и заберите удвоенную ставку. Выход до победы сжигает ставку.</div>';

    var disAttr = ws.canPlay ? '' : ' disabled';
    for (var i = 0; i < tiers.length; i++) {
      var t = tiers[i];
      html +=
        '<div class="wager-tier">' +
          '<div>' +
            '<div class="shop-name">Поле ' + t.label + ' · Приз ' + t.prize + ' ' + Icons.coinSVG(13) + '</div>' +
            '<div class="shop-desc">' + t.desc + '</div>' +
          '</div>' +
          '<button type="button" class="shop-action buy" data-start-wager="' + t.id + '"' + disAttr + '>' + t.stake + ' ' + Icons.coinSVG(13) + '</button>' +
        '</div>';
    }
    $('wager-body').innerHTML = html;
  }

  // ==================== GAMEPLAY ====================
  function flushPendingWrongClear() {
    if (!pendingWrongClear) return;
    var p = pendingWrongClear;
    pendingWrongClear = null;
    if (p.timer) clearTimeout(p.timer);
    for (var i = 0; i < p.cells.length; i++) {
      var r = p.cells[i][0];
      var c = p.cells[i][1];
      if (!lockedGrid[r] || !lockedGrid[r][c]) {
        if (userGrid[r]) userGrid[r][c] = '';
        var ref = cellEls[r + ',' + c];
        if (ref) {
          ref.letter.textContent = '';
          ref.root.classList.remove('cell-wrong-flash');
        }
      }
    }
    scheduleDraftSave();
  }

  function handleWrongCompletedWord(wObj) {
    if (!wObj || !wObj.cells) return false;

    var wrongCells = [];
    var unlockedCells = [];
    for (var i = 0; i < wObj.cells.length; i++) {
      var r = wObj.cells[i][0];
      var c = wObj.cells[i][1];
      if (!lockedGrid[r][c]) {
        unlockedCells.push([r, c]);
        if (userGrid[r][c] !== currentPuzzle.grid[r][c]) {
          wrongCells.push([r, c]);
        }
      }
    }

    if (wrongCells.length === 0 || unlockedCells.length === 0) return false;

    var toClear;
    var targetCell;
    skippedLockedQueue = [];

    if (wrongCells.length === 1) {
      // Exactly 1 letter is wrong: remove ONLY that 1 letter and put cursor directly onto it
      toClear = [wrongCells[0]];
      targetCell = wrongCells[0];
    } else {
      // 2+ letters wrong: clear all unlocked letters of the word and restart from the beginning
      toClear = unlockedCells;
      targetCell = unlockedCells[0];
      // Queue any leading green locked letters before targetCell for seamless full-word retyping
      for (var k = 0; k < wObj.cells.length; k++) {
        var lr = wObj.cells[k][0];
        var lc = wObj.cells[k][1];
        if (lr === targetCell[0] && lc === targetCell[1]) break;
        if (lockedGrid[lr][lc]) enqueueSkippedLocked(lr, lc);
      }
    }

    haptic('err');
    playSfx('playError');

    for (var j = 0; j < toClear.length; j++) {
      var cr = toClear[j][0];
      var cc = toClear[j][1];
      var ref = cellEls[cr + ',' + cc];
      if (ref) {
        ref.root.classList.remove('cell-wrong-flash');
        void ref.root.offsetWidth;
        ref.root.classList.add('cell-wrong-flash');
      }
    }

    activeCell = [targetCell[0], targetCell[1]];
    updateHighlightsAndClue();

    // Flash wrong letters briefly (~250ms), then clear; fast typing flushes immediately so zero keystrokes are lost
    pendingWrongClear = {
      cells: toClear,
      timer: setTimeout(function () {
        flushPendingWrongClear();
      }, 250)
    };
    return true;
  }

  function isWordCompletelyFilled(wObj) {
    for (var i = 0; i < wObj.cells.length; i++) {
      var r = wObj.cells[i][0];
      var c = wObj.cells[i][1];
      if (!userGrid[r][c]) return false;
    }
    return true;
  }

  function stopDailyTick() {
    if (dailyTickId) {
      clearInterval(dailyTickId);
      dailyTickId = null;
    }
  }

  function startDailyTick() {
    stopDailyTick();
    if (!currentPuzzle || !currentPuzzle.isDaily || puzzleSolved) return;
    dailyTickId = setInterval(function () {
      if (!currentPuzzle || !currentPuzzle.isDaily || puzzleSolved || document.hidden) return;
      if ($('screen-game').style.display !== 'flex') return;
      dailyElapsedSec += 1;
      var tEl = $('game-daily-timer');
      if (tEl) tEl.textContent = formatMS(dailyElapsedSec);
    }, 1000);
  }

  function showScreen(name) {
    $('screen-map').style.display = name === 'map' ? 'flex' : 'none';
    $('screen-game').style.display = name === 'game' ? 'flex' : 'none';
    if (name === 'map') {
      flushPendingWrongClear();
      stopDailyTick();
      stopConfetti();
      closeHintMenu();
      renderMap();
    }
    updatePlatformNavigation();
  }

  function handleGameBack() {
    if (currentPuzzle && currentPuzzle.isWager && !puzzleSolved) {
      var now = Date.now();
      if (now - wagerExitArmed > 3000) {
        wagerExitArmed = now;
        haptic('medium');
        playSfx('playError');
        showToast('Нажмите ещё раз, чтобы сдаться (ставка сгорит)', 2800);
        return;
      }
    }
    flushPendingWrongClear();
    saveDraftNow();
    showScreen('map');
  }

  function openCampaignLevel(lvl) {
    var puzzle = Generator.getLevel(lvl);
    startPuzzle(puzzle);
  }

  function openDailyPuzzle() {
    var dp = State.getDailyPuzzleStatus();
    if (dp.done) {
      showToast('Сегодняшний кроссворд дня уже пройден');
      return;
    }
    var puzzle = Generator.buildDailyPuzzle(dp.dateKey);
    startPuzzle(puzzle);
  }

  function startWager(tierId) {
    var ws = State.getWagerStatus();
    if (!ws.canPlay) {
      haptic('err');
      playSfx('playError');
      if (ws.reason === 'cooldown') {
        showToast('Следующий вызов будет доступен через ' + formatHMS(ws.waitMs));
      } else {
        showToast('Лимит 6 вызовов в сутки исчерпан. Возвращайтесь завтра!');
      }
      renderWagerModal();
      return;
    }

    var tiers = State.ECONOMY.wagerTiers;
    var tier = null;
    for (var i = 0; i < tiers.length; i++) {
      if (tiers[i].id === tierId) { tier = tiers[i]; break; }
    }
    if (!tier) return;
    if (!State.spendCoins(tier.stake)) {
      haptic('err');
      playSfx('playError');
      updateCoinDisplays('shake');
      showToast('Недостаточно монет для ставки (' + tier.stake + ')');
      return;
    }

    State.consumeWagerAttempt();
    haptic('medium');
    playSfx('playToggle');
    updateCoinDisplays('pop');
    updateWagerButton();
    closeModal('modal-wager');

    var puzzle = Generator.buildWagerPuzzle(tier);
    startPuzzle(puzzle);
  }

  function startPuzzle(puzzle) {
    if (pendingWrongClear) {
      if (pendingWrongClear.timer) clearTimeout(pendingWrongClear.timer);
      pendingWrongClear = null;
    }
    currentPuzzle = puzzle;
    puzzleSolved = false;
    usedHint = false;
    wagerExitArmed = 0;
    skippedLockedQueue = [];
    countedWords = {};
    dailyElapsedSec = 0;
    stopDailyTick();
    stopConfetti();
    closeHintMenu();

    var sz = puzzle.size;
    userGrid = new Array(sz);
    lockedGrid = new Array(sz);
    for (var r = 0; r < sz; r++) {
      userGrid[r] = new Array(sz);
      lockedGrid[r] = new Array(sz);
      for (var c = 0; c < sz; c++) {
        userGrid[r][c] = '';
        lockedGrid[r][c] = false;
      }
    }

    var draft = null;
    if (puzzle.isDaily && puzzle.dailyDate) {
      draft = State.loadDailyDraft(puzzle.dailyDate, puzzle.sig);
    } else if (!puzzle.isWager && puzzle.level > 0) {
      draft = State.loadDraft(puzzle.level, puzzle.sig);
    }

    if (draft && Array.isArray(draft.userGrid)) {
      usedHint = !!draft.usedHint;
      if (typeof draft.elapsedSec === 'number' && draft.elapsedSec > 0) {
        dailyElapsedSec = Math.floor(draft.elapsedSec);
      }
      if (draft.countedWords && typeof draft.countedWords === 'object') {
        countedWords = draft.countedWords;
      }
      for (var dr = 0; dr < sz; dr++) {
        for (var dc = 0; dc < sz; dc++) {
          if (puzzle.grid[dr][dc] && draft.userGrid[dr] && draft.userGrid[dr][dc]) {
            userGrid[dr][dc] = String(draft.userGrid[dr][dc]).toUpperCase().replace(/Ё/g, 'Е');
          }
          if (draft.lockedGrid && draft.lockedGrid[dr] && draft.lockedGrid[dr][dc]) {
            lockedGrid[dr][dc] = true;
          }
        }
      }
    }

    var pill = $('game-level-pill');
    pill.className = 'level-pill' + ((puzzle.isWager || puzzle.isDaily || puzzle.isThematic) ? ' thematic' : '');
    if (puzzle.isWager) {
      pill.innerHTML = Icons.svgIcon('flame', 14) + ' Ставка ' + puzzle.wagerTier.label + ' · ×2';
    } else if (puzzle.isDaily) {
      pill.innerHTML = Icons.svgIcon('calendar', 14) + ' Дня · <span id="game-daily-timer">' + formatMS(dailyElapsedSec) + '</span>';
    } else if (puzzle.isThematic && puzzle.theme) {
      pill.innerHTML = Icons.svgIcon(puzzle.theme.icon, 14) + ' Тема: ' + puzzle.theme.fullTitle;
    } else {
      pill.textContent = 'Уровень ' + puzzle.level + ' · ' + sz + '×' + sz;
    }

    $('btn-hint-toggle').style.display = puzzle.isWager ? 'none' : 'inline-flex';

    updateCoinDisplays();
    buildGridDOM();
    syncLockedWords(false, false);

    for (var ci = 0; ci < puzzle.words.length; ci++) {
      if (isWordLocked(puzzle.words[ci])) {
        countedWords[puzzle.words[ci].id] = true;
      }
    }

    activeWordIdx = 0;
    for (var wi = 0; wi < puzzle.words.length; wi++) {
      if (!isWordLocked(puzzle.words[wi])) {
        activeWordIdx = wi;
        break;
      }
    }
    selectFirstEditableInWord(activeWordIdx, false);

    showScreen('game');
    if (puzzle.isDaily) startDailyTick();
    updateGridSize();
    requestAnimationFrame(updateGridSize);
  }

  function buildGridDOM() {
    var gridEl = $('grid');
    var sz = currentPuzzle.size;
    gridEl.setAttribute('data-grid-size', String(sz));
    gridEl.innerHTML = '';
    cellEls = {};

    var frag = document.createDocumentFragment();
    for (var r = 0; r < sz; r++) {
      for (var c = 0; c < sz; c++) {
        var sol = currentPuzzle.grid[r][c];
        if (!sol) {
          var v = document.createElement('div');
          v.className = 'cell-void';
          v.style.gridRow = String(r + 1);
          v.style.gridColumn = String(c + 1);
          frag.appendChild(v);
        } else {
          var cell = document.createElement('div');
          cell.className = 'cell';
          cell.style.gridRow = String(r + 1);
          cell.style.gridColumn = String(c + 1);
          cell.setAttribute('data-r', String(r));
          cell.setAttribute('data-c', String(c));

          var num = currentPuzzle.cellNums[r + ',' + c];
          if (num) {
            var nEl = document.createElement('span');
            nEl.className = 'cell-num';
            nEl.textContent = String(num);
            cell.appendChild(nEl);
          }

          var lEl = document.createElement('span');
          lEl.className = 'cell-letter';
          lEl.textContent = userGrid[r][c] || '';
          cell.appendChild(lEl);

          cellEls[r + ',' + c] = { root: cell, letter: lEl };
          frag.appendChild(cell);
        }
      }
    }
    gridEl.appendChild(frag);
  }

  function updateGridSize() {
    if (!currentPuzzle) return;
    var wrap = $('grid-wrap');
    var gridEl = $('grid');
    if (!wrap || !gridEl) return;
    var sz = currentPuzzle.size;
    var gap = sz >= 9 ? 2 : (sz === 8 ? 3 : 4);
    var availW = Math.max(160, wrap.clientWidth - 20);
    var availH = Math.max(160, wrap.clientHeight - 16);
    var maxSide = Math.min(availW, availH);
    var cellPx = Math.floor((maxSide - gap * (sz - 1)) / sz);
    cellPx = Math.max(26, Math.min(62, cellPx));
    var totalPx = cellPx * sz + gap * (sz - 1);

    gridEl.style.setProperty('--cell-size', cellPx + 'px');
    gridEl.style.gap = gap + 'px';
    gridEl.style.gridTemplateColumns = 'repeat(' + sz + ', ' + cellPx + 'px)';
    gridEl.style.gridTemplateRows = 'repeat(' + sz + ', ' + cellPx + 'px)';
    gridEl.style.width = totalPx + 'px';
    gridEl.style.height = totalPx + 'px';
  }

  function isWordLocked(wObj) {
    for (var i = 0; i < wObj.cells.length; i++) {
      var rc = wObj.cells[i];
      if (!lockedGrid[rc[0]][rc[1]]) return false;
    }
    return true;
  }

  function triggerWordWave(wObj) {
    if (!wObj || !wObj.cells) return;
    for (var i = 0; i < wObj.cells.length; i++) {
      var rc = wObj.cells[i];
      var ref = cellEls[rc[0] + ',' + rc[1]];
      if (!ref) continue;
      var delay = i * 48;
      (function (el, ms) {
        el.classList.remove('cell-word-wave');
        el.style.setProperty('--wave-delay', ms + 'ms');
        void el.offsetWidth;
        el.classList.add('cell-word-wave');
        setTimeout(function () {
          el.classList.remove('cell-word-wave');
          el.style.removeProperty('--wave-delay');
        }, ms + 520);
      })(ref.root, delay);
    }
  }

  function syncLockedWords(animateNew, recordStats) {
    var newlyLockedCells = 0;
    var newlySolvedWords = 0;
    var waveWords = [];

    for (var i = 0; i < currentPuzzle.words.length; i++) {
      var wObj = currentPuzzle.words[i];
      var wasLockedBefore = isWordLocked(wObj);
      var match = true;
      for (var k = 0; k < wObj.cells.length; k++) {
        var r = wObj.cells[k][0];
        var c = wObj.cells[k][1];
        if (userGrid[r][c] !== currentPuzzle.grid[r][c]) {
          match = false;
          break;
        }
      }
      if (match) {
        if (recordStats && !countedWords[wObj.id]) {
          countedWords[wObj.id] = true;
          newlySolvedWords++;
        }
        var hadUnlocked = !wasLockedBefore;
        for (var j = 0; j < wObj.cells.length; j++) {
          var lr = wObj.cells[j][0];
          var lc = wObj.cells[j][1];
          if (!lockedGrid[lr][lc]) {
            lockedGrid[lr][lc] = true;
            newlyLockedCells++;
          }
          var ref = cellEls[lr + ',' + lc];
          if (ref) ref.root.classList.add('locked');
        }
        if (animateNew && hadUnlocked) {
          waveWords.push(wObj);
        }
      }
    }

    if (newlySolvedWords > 0) {
      State.recordWordsSolved(newlySolvedWords);
    }
    if (animateNew && waveWords.length > 0) {
      haptic('ok');
      for (var w = 0; w < waveWords.length; w++) {
        triggerWordWave(waveWords[w]);
      }
    }
    return { lockedCells: newlyLockedCells, completedWords: waveWords.length };
  }

  function updateHighlightsAndClue() {
    if (!currentPuzzle) return;
    var wObj = currentPuzzle.words[activeWordIdx];
    if (!wObj) return;

    var inWordMap = {};
    for (var i = 0; i < wObj.cells.length; i++) {
      inWordMap[wObj.cells[i][0] + ',' + wObj.cells[i][1]] = true;
    }

    var keys = Object.keys(cellEls);
    for (var k = 0; k < keys.length; k++) {
      var key = keys[k];
      var ref = cellEls[key];
      var isAct = (key === activeCell[0] + ',' + activeCell[1]);
      var isIn = !!inWordMap[key];
      ref.root.classList.toggle('active', isAct);
      ref.root.classList.toggle('in-word', isIn && !isAct);
    }

    var dirLbl = wObj.horiz ? 'По горизонтали' : 'По вертикали';
    $('clue-meta').textContent = wObj.num + ' · ' + dirLbl + ' · ' + wObj.word.length + ' букв';
    $('clue-text').textContent = wObj.clue;
  }

  function enqueueSkippedLocked(r, c) {
    if (!lockedGrid[r] || !lockedGrid[r][c]) return;
    var ch = userGrid[r][c];
    if (!ch) return;
    skippedLockedQueue.push({ r: r, c: c, ch: ch, ts: Date.now() });
    if (skippedLockedQueue.length > 10) skippedLockedQueue.shift();
  }

  function selectFirstEditableInWord(wIdx, recordSkips) {
    var wObj = currentPuzzle.words[wIdx];
    if (!wObj) return;
    activeWordIdx = wIdx;
    var chosen = wObj.cells[0];
    for (var i = 0; i < wObj.cells.length; i++) {
      var r = wObj.cells[i][0];
      var c = wObj.cells[i][1];
      if (!lockedGrid[r][c] && !userGrid[r][c]) {
        chosen = [r, c];
        break;
      }
      if (recordSkips && lockedGrid[r][c]) {
        enqueueSkippedLocked(r, c);
      }
    }
    if (lockedGrid[chosen[0]][chosen[1]]) {
      for (var j = 0; j < wObj.cells.length; j++) {
        var rr = wObj.cells[j][0];
        var cc = wObj.cells[j][1];
        if (!lockedGrid[rr][cc]) {
          chosen = [rr, cc];
          break;
        }
      }
    }
    activeCell = chosen;
    updateHighlightsAndClue();
  }

  function findWordsAtCell(r, c) {
    var out = [];
    for (var i = 0; i < currentPuzzle.words.length; i++) {
      var cells = currentPuzzle.words[i].cells;
      for (var k = 0; k < cells.length; k++) {
        if (cells[k][0] === r && cells[k][1] === c) {
          out.push(i);
          break;
        }
      }
    }
    return out;
  }

  function handleCellClick(r, c) {
    if (!currentPuzzle || puzzleSolved) return;
    flushPendingWrongClear();
    closeHintMenu();
    skippedLockedQueue = [];
    var matching = findWordsAtCell(r, c);
    if (matching.length === 0) return;

    if (activeCell[0] === r && activeCell[1] === c && matching.length > 1) {
      var pos = matching.indexOf(activeWordIdx);
      activeWordIdx = matching[(pos + 1) % matching.length];
    } else if (matching.indexOf(activeWordIdx) === -1) {
      var picked = matching[0];
      for (var i = 0; i < matching.length; i++) {
        if (!isWordLocked(currentPuzzle.words[matching[i]])) {
          picked = matching[i];
          break;
        }
      }
      activeWordIdx = picked;
    }
    activeCell = [r, c];
    updateHighlightsAndClue();
  }

  function stepClue(delta) {
    if (!currentPuzzle) return;
    flushPendingWrongClear();
    closeHintMenu();
    skippedLockedQueue = [];
    var n = currentPuzzle.words.length;
    var nextIdx = ((activeWordIdx + delta) % n + n) % n;
    selectFirstEditableInWord(nextIdx, false);
  }

  function scheduleDraftSave() {
    if (!currentPuzzle || currentPuzzle.isWager) return;
    if (draftSaveTimer) clearTimeout(draftSaveTimer);
    draftSaveTimer = setTimeout(saveDraftNow, 150);
  }

  function saveDraftNow() {
    if (draftSaveTimer) {
      clearTimeout(draftSaveTimer);
      draftSaveTimer = null;
    }
    if (!currentPuzzle || currentPuzzle.isWager || puzzleSolved) return;
    var payload = {
      sig: currentPuzzle.sig,
      userGrid: userGrid,
      lockedGrid: lockedGrid,
      usedHint: usedHint,
      countedWords: countedWords
    };
    if (currentPuzzle.isDaily && currentPuzzle.dailyDate) {
      payload.dateKey = currentPuzzle.dailyDate;
      payload.elapsedSec = dailyElapsedSec;
      State.saveDailyDraft(payload);
    } else if (currentPuzzle.level > 0) {
      State.saveDraft(currentPuzzle.level, payload);
    }
  }

  function advanceCursorAfterInput() {
    var wObj = currentPuzzle.words[activeWordIdx];
    var curIdx = -1;
    for (var i = 0; i < wObj.cells.length; i++) {
      if (wObj.cells[i][0] === activeCell[0] && wObj.cells[i][1] === activeCell[1]) {
        curIdx = i;
        break;
      }
    }

    for (var j = curIdx + 1; j < wObj.cells.length; j++) {
      var r = wObj.cells[j][0];
      var c = wObj.cells[j][1];
      if (lockedGrid[r][c]) {
        enqueueSkippedLocked(r, c);
        continue;
      }
      activeCell = [r, c];
      updateHighlightsAndClue();
      return;
    }

    for (var k = 0; k < curIdx; k++) {
      var kr = wObj.cells[k][0];
      var kc = wObj.cells[k][1];
      if (!lockedGrid[kr][kc] && !userGrid[kr][kc]) {
        activeCell = [kr, kc];
        updateHighlightsAndClue();
        return;
      }
    }

    var totalW = currentPuzzle.words.length;
    for (var offset = 1; offset <= totalW; offset++) {
      var candIdx = (activeWordIdx + offset) % totalW;
      if (!isWordLocked(currentPuzzle.words[candIdx])) {
        selectFirstEditableInWord(candIdx, true);
        return;
      }
    }
    updateHighlightsAndClue();
  }

  function triggerPulseSkip(r, c) {
    var ref = cellEls[r + ',' + c];
    if (!ref) return;
    ref.root.classList.remove('pulse-skip');
    void ref.root.offsetWidth;
    ref.root.classList.add('pulse-skip');
    setTimeout(function () { ref.root.classList.remove('pulse-skip'); }, 260);
  }

  function inputLetter(rawCh) {
    if (!currentPuzzle || puzzleSolved) return;
    flushPendingWrongClear();
    var ch = Dict.normalizeWord(rawCh);
    if (!ch) return;

    var now = Date.now();
    while (skippedLockedQueue.length > 0 && now - skippedLockedQueue[0].ts > SKIP_TTL_MS) {
      skippedLockedQueue.shift();
    }
    if (skippedLockedQueue.length > 0 && skippedLockedQueue[0].ch === ch) {
      var skipped = skippedLockedQueue.shift();
      triggerPulseSkip(skipped.r, skipped.c);
      haptic('light');
      playSfx('playKey');
      return;
    }
    skippedLockedQueue = [];

    var r = activeCell[0];
    var c = activeCell[1];
    if (lockedGrid[r][c]) {
      advanceCursorAfterInput();
      r = activeCell[0];
      c = activeCell[1];
      if (lockedGrid[r][c]) return;
    }

    userGrid[r][c] = ch;
    var ref = cellEls[r + ',' + c];
    if (ref) ref.letter.textContent = ch;
    haptic('light');
    playSfx('playKey');

    var lockRes = syncLockedWords(true, true);
    scheduleDraftSave();

    if (checkBoardCompletion(false)) return;
    if (lockRes.completedWords > 0) {
      playSfx('playWordLock');
    }

    // Check active word: if completely filled and wrong -> clear 1 wrong letter OR entire unlocked word
    var curWord = currentPuzzle.words[activeWordIdx];
    if (curWord && !isWordLocked(curWord) && isWordCompletelyFilled(curWord)) {
      if (handleWrongCompletedWord(curWord)) return;
    }

    // If active word became locked and another crossing word on the board is completely filled & wrong, handle it cleanly
    if (curWord && isWordLocked(curWord)) {
      for (var wi = 0; wi < currentPuzzle.words.length; wi++) {
        var other = currentPuzzle.words[wi];
        if (!isWordLocked(other) && isWordCompletelyFilled(other)) {
          activeWordIdx = wi;
          if (handleWrongCompletedWord(other)) return;
        }
      }
    }

    advanceCursorAfterInput();
  }

  function handleBackspace() {
    if (!currentPuzzle || puzzleSolved) return;
    flushPendingWrongClear();
    skippedLockedQueue = [];
    var r = activeCell[0];
    var c = activeCell[1];

    if (!lockedGrid[r][c] && userGrid[r][c]) {
      userGrid[r][c] = '';
      var ref = cellEls[r + ',' + c];
      if (ref) ref.letter.textContent = '';
      haptic('light');
      playSfx('playBackspace');
      scheduleDraftSave();
      return;
    }

    var wObj = currentPuzzle.words[activeWordIdx];
    var curIdx = -1;
    for (var i = 0; i < wObj.cells.length; i++) {
      if (wObj.cells[i][0] === r && wObj.cells[i][1] === c) {
        curIdx = i;
        break;
      }
    }
    for (var j = curIdx - 1; j >= 0; j--) {
      var pr = wObj.cells[j][0];
      var pc = wObj.cells[j][1];
      if (lockedGrid[pr][pc]) continue;
      activeCell = [pr, pc];
      if (userGrid[pr][pc]) {
        userGrid[pr][pc] = '';
        var pRef = cellEls[pr + ',' + pc];
        if (pRef) pRef.letter.textContent = '';
      }
      haptic('light');
      playSfx('playBackspace');
      updateHighlightsAndClue();
      scheduleDraftSave();
      return;
    }
  }

  function checkBoardCompletion(notifyError) {
    var sz = currentPuzzle.size;
    var allFilled = true;
    var allCorrect = true;
    for (var r = 0; r < sz; r++) {
      for (var c = 0; c < sz; c++) {
        var sol = currentPuzzle.grid[r][c];
        if (!sol) continue;
        if (!userGrid[r][c]) {
          allFilled = false;
          allCorrect = false;
        } else if (userGrid[r][c] !== sol) {
          allCorrect = false;
        }
      }
    }
    if (allCorrect) {
      handleVictory();
      return true;
    }
    if (allFilled && notifyError) {
      haptic('err');
      playSfx('playError');
      showToast('В сетке есть неточность');
    }
    return false;
  }

  function handleVictory() {
    puzzleSolved = true;
    stopDailyTick();
    closeHintMenu();
    updatePlatformNavigation();
    haptic('ok');

    var isSpecial = !!(currentPuzzle.isThematic || currentPuzzle.isWager || currentPuzzle.isDaily);
    playSfx('playWin', isSpecial);

    var rowsHtml = '';
    var titleText = '';
    var subText = '';
    var nextBtnHtml = '';
    var shareBlockHtml = '';
    var shareTextToUse = '';

    if (currentPuzzle.isDaily) {
      State.clearDailyDraft();
      var dpRes = State.recordDailyPuzzleWin(currentPuzzle.dailyDate, dailyElapsedSec, usedHint);
      updateCoinDisplays(dpRes.totalEarned > 0 ? 'pop' : null);
      titleText = 'Кроссворд дня пройден!';
      subText = State.formatDateRu(currentPuzzle.dailyDate) + ' · Время ' + formatMS(dpRes.timeSec) + (dpRes.clean ? ' · Без подсказок' : '');

      rowsHtml += '<div class="reward-row"><span>За кроссворд дня</span><span class="reward-val">+' + dpRes.baseCoins + ' ' + Icons.coinSVG(15) + '</span></div>';
      if (dpRes.cleanCoins > 0) {
        rowsHtml += '<div class="reward-row"><span>Чистая победа ' + Icons.svgIcon('star', 13) + '</span><span class="reward-val">+' + dpRes.cleanCoins + ' ' + Icons.coinSVG(15) + '</span></div>';
      }
      rowsHtml += '<div class="reward-row"><span>Серия дней</span><span class="reward-val">' + Icons.svgIcon('flame', 14) + ' ' + dpRes.streak + '</span></div>';

      shareTextToUse = buildDailyShareText(currentPuzzle, dpRes.timeSec, dpRes.clean, dpRes.streak);
      shareBlockHtml =
        '<div class="share-preview">' + buildGridSilhouette(currentPuzzle) + '</div>' +
        '<div class="share-row">' +
          '<button type="button" id="btn-win-share" class="btn-share-main">' + Icons.svgIcon('share', 16) + ' Поделиться</button>' +
          '<button type="button" id="btn-win-copy" class="btn-copy-icon" aria-label="Скопировать результат">' + Icons.svgIcon('copy', 17) + '</button>' +
        '</div>';
    } else if (currentPuzzle.isWager) {
      var prize = currentPuzzle.wagerTier.prize;
      State.addCoins(prize);
      State.recordWagerWin();
      updateCoinDisplays('pop');
      titleText = 'Ставка сыграла!';
      subText = 'Поле ' + currentPuzzle.wagerTier.label + ' решено без подсказок';
      rowsHtml =
        '<div class="reward-row"><span>Выигрыш ×2</span><span class="reward-val">+' + prize + ' ' + Icons.coinSVG(15) + '</span></div>';
      var ws = State.getWagerStatus();
      if (ws.canPlay) {
        nextBtnHtml = '<button type="button" id="btn-win-again" class="btn-cta">Новая ставка</button>';
      } else {
        rowsHtml += '<div class="reward-row"><span>Следующий вызов</span><span class="reward-val">' + Icons.svgIcon('clock', 13) + ' ' + formatHMS(ws.waitMs) + '</span></div>';
      }
    } else {
      State.clearDraft(currentPuzzle.level);
      var res = State.recordLevelWin(currentPuzzle.level, usedHint);
      updateCoinDisplays(res.totalEarned > 0 ? 'pop' : null);
      titleText = 'Уровень ' + currentPuzzle.level + ' пройден!';
      subText = usedHint ? 'Отличная работа!' : 'Идеально — без единой подсказки';

      if (res.firstClear) {
        rowsHtml += '<div class="reward-row"><span>За прохождение</span><span class="reward-val">+' + res.baseCoins + ' ' + Icons.coinSVG(15) + '</span></div>';
        if (res.themeBonus > 0) {
          rowsHtml += '<div class="reward-row"><span>Тематический бонус ×2</span><span class="reward-val">+' + res.themeBonus + ' ' + Icons.coinSVG(15) + '</span></div>';
        }
      }
      if (res.firstClean) {
        rowsHtml += '<div class="reward-row"><span>Чистая победа ' + Icons.svgIcon('star', 13) + '</span><span class="reward-val">+' + res.cleanCoins + ' ' + Icons.coinSVG(15) + '</span></div>';
      }
      if (res.totalEarned === 0) {
        rowsHtml = '<div class="reward-row"><span>Повторное прохождение</span><span class="reward-val">Выполнено</span></div>';
      }

      if (currentPuzzle.level < Dict.TOTAL_LEVELS) {
        nextBtnHtml = '<button type="button" id="btn-win-next" class="btn-cta">Следующий уровень</button>';
      }
    }

    updateProfileBadge();
    var unclaimedAch = Achievements.getUnclaimedCount();
    var achAlertHtml = unclaimedAch > 0
      ? '<button type="button" id="btn-win-ach" class="win-ach-alert">' + Icons.svgIcon('award', 15) + ' Доступна награда в достижениях (' + unclaimedAch + ')</button>'
      : '';

    $('win-body').innerHTML =
      '<div class="win-hero">' +
        '<div class="win-ico">' + Icons.svgIcon('trophy', 28) + '</div>' +
        '<h2 class="win-title">' + titleText + '</h2>' +
        '<div class="win-sub">' + subText + '</div>' +
      '</div>' +
      '<div class="reward-list">' + rowsHtml + '</div>' +
      achAlertHtml +
      shareBlockHtml +
      '<div class="win-actions">' +
        nextBtnHtml +
        '<button type="button" id="btn-win-map" class="btn-secondary">К карте уровней</button>' +
      '</div>';

    setTimeout(function () {
      openModal('modal-win');
      launchConfetti(isSpecial);
    }, 280);

    var shareBtn = $('btn-win-share');
    if (shareBtn && shareTextToUse) {
      shareBtn.onclick = function () { shareResultText(shareTextToUse); };
    }
    var copyBtn = $('btn-win-copy');
    if (copyBtn && shareTextToUse) {
      copyBtn.onclick = function () {
        var link = (State.CONFIG && State.CONFIG.shareUrl) ? '\n' + State.CONFIG.shareUrl : '';
        copyResultText(shareTextToUse + link);
      };
    }
    var achBtn = $('btn-win-ach');
    if (achBtn) {
      achBtn.onclick = function () {
        closeModal('modal-win');
        showScreen('map');
        renderProfileModal();
        openModal('modal-profile');
      };
    }
    var nextBtn = $('btn-win-next');
    if (nextBtn) {
      nextBtn.onclick = function () {
        closeModal('modal-win');
        openCampaignLevel(currentPuzzle.level + 1);
      };
    }
    var againBtn = $('btn-win-again');
    if (againBtn) {
      againBtn.onclick = function () {
        closeModal('modal-win');
        showScreen('map');
        renderWagerModal();
        openModal('modal-wager');
      };
    }
    var mapBtn = $('btn-win-map');
    if (mapBtn) {
      mapBtn.onclick = function () {
        closeModal('modal-win');
        showScreen('map');
      };
    }
  }

  // ==================== PAID HINTS ====================
  function renderHintMenu() {
    var costs = State.ECONOMY.hints;
    $('hint-menu').innerHTML =
      '<button type="button" class="hint-item" data-hint="letter">' +
        '<span class="hint-item-left">' + Icons.svgIcon('letterHint', 16) + ' Открыть букву</span>' +
        '<span class="hint-price">' + costs.letter + ' ' + Icons.coinSVG(14) + '</span>' +
      '</button>' +
      '<button type="button" class="hint-item" data-hint="three">' +
        '<span class="hint-item-left">' + Icons.svgIcon('sparkles', 16) + ' 3 случайные буквы</span>' +
        '<span class="hint-price">' + costs.three + ' ' + Icons.coinSVG(14) + '</span>' +
      '</button>' +
      '<button type="button" class="hint-item" data-hint="word">' +
        '<span class="hint-item-left">' + Icons.svgIcon('wordHint', 16) + ' Открыть слово</span>' +
        '<span class="hint-price">' + costs.word + ' ' + Icons.coinSVG(14) + '</span>' +
      '</button>';
  }

  function revealCellWithGlow(r, c) {
    var sol = currentPuzzle.grid[r][c];
    if (!sol) return;
    userGrid[r][c] = sol;
    lockedGrid[r][c] = true;
    var ref = cellEls[r + ',' + c];
    if (ref) {
      ref.letter.textContent = sol;
      ref.root.classList.add('locked');
      ref.root.classList.remove('cell-hint-glow');
      void ref.root.offsetWidth;
      ref.root.classList.add('cell-hint-glow');
      setTimeout(function () {
        ref.root.classList.remove('cell-hint-glow');
      }, 550);
    }
  }

  function applyHint(type) {
    if (!currentPuzzle || currentPuzzle.isWager || puzzleSolved) return;
    flushPendingWrongClear();
    var cost = State.ECONOMY.hints[type];
    if (!cost) return;

    var targets = [];
    var sz = currentPuzzle.size;

    if (type === 'letter') {
      var ar = activeCell[0];
      var ac = activeCell[1];
      if (!lockedGrid[ar][ac] && userGrid[ar][ac] !== currentPuzzle.grid[ar][ac]) {
        targets.push([ar, ac]);
      } else {
        var wCells = currentPuzzle.words[activeWordIdx].cells;
        for (var i = 0; i < wCells.length; i++) {
          var wr = wCells[i][0], wc = wCells[i][1];
          if (!lockedGrid[wr][wc]) { targets.push([wr, wc]); break; }
        }
        if (targets.length === 0) {
          for (var r = 0; r < sz && targets.length === 0; r++) {
            for (var c = 0; c < sz; c++) {
              if (currentPuzzle.grid[r][c] && !lockedGrid[r][c]) { targets.push([r, c]); break; }
            }
          }
        }
      }
    } else if (type === 'three') {
      var allOpen = [];
      for (var r2 = 0; r2 < sz; r2++) {
        for (var c2 = 0; c2 < sz; c2++) {
          if (currentPuzzle.grid[r2][c2] && !lockedGrid[r2][c2]) {
            allOpen.push([r2, c2]);
          }
        }
      }
      for (var s = allOpen.length - 1; s > 0; s--) {
        var j = Math.floor(Math.random() * (s + 1));
        var tmp = allOpen[s]; allOpen[s] = allOpen[j]; allOpen[j] = tmp;
      }
      targets = allOpen.slice(0, 3);
    } else if (type === 'word') {
      var curW = currentPuzzle.words[activeWordIdx];
      for (var k = 0; k < curW.cells.length; k++) {
        var cr = curW.cells[k][0], cc = curW.cells[k][1];
        if (!lockedGrid[cr][cc]) targets.push([cr, cc]);
      }
      if (targets.length === 0) {
        showToast('Это слово уже открыто');
        closeHintMenu();
        return;
      }
    }

    if (targets.length === 0) {
      closeHintMenu();
      return;
    }

    if (!State.spendCoins(cost)) {
      haptic('err');
      playSfx('playError');
      updateCoinDisplays('shake');
      showToast('Недостаточно монет (нужно ' + cost + ')');
      return;
    }

    usedHint = true;
    skippedLockedQueue = [];
    closeHintMenu();
    updateCoinDisplays('pop');
    haptic('medium');
    playSfx('playHint');

    for (var t = 0; t < targets.length; t++) {
      revealCellWithGlow(targets[t][0], targets[t][1]);
    }
    syncLockedWords(false, true);
    scheduleDraftSave();

    if (!checkBoardCompletion(false)) {
      advanceCursorAfterInput();
    }
  }

  // ==================== CUSTOM 11x3 MULTI-TOUCH KEYBOARD ====================
  var KB_ROWS = [
    ['Й', 'Ц', 'У', 'К', 'Е', 'Н', 'Г', 'Ш', 'Щ', 'З', 'Х'],
    ['Ф', 'Ы', 'В', 'А', 'П', 'Р', 'О', 'Л', 'Д', 'Ж', 'Э'],
    ['SPACER', 'Я', 'Ч', 'С', 'М', 'И', 'Т', 'Ь', 'Б', 'Ю', 'BACK']
  ];

  function buildKeyboard() {
    var kb = $('keyboard');
    var html = '';
    for (var r = 0; r < KB_ROWS.length; r++) {
      for (var c = 0; c < KB_ROWS[r].length; c++) {
        var k = KB_ROWS[r][c];
        if (k === 'SPACER') {
          html += '<div class="key-spacer" aria-hidden="true"></div>';
        } else if (k === 'BACK') {
          html += '<button type="button" class="key key-back" data-back="1" aria-label="Стереть">' + Icons.svgIcon('backspace', 20) + '</button>';
        } else {
          var sub = k === 'Е' ? '<span class="key-sub">ё</span>' : (k === 'Ь' ? '<span class="key-sub">ъ</span>' : '');
          var alt = k === 'Е' ? 'Ё' : (k === 'Ь' ? 'Ъ' : '');
          html += '<button type="button" class="key" data-key="' + k + '" data-preview="' + k + '"' + (alt ? ' data-alt="' + alt + '"' : '') + '>' + k + sub + '</button>';
        }
      }
    }
    kb.innerHTML = html;

    kb.addEventListener('pointerdown', function (e) {
      var btn = e.target.closest('.key');
      if (!btn) return;
      e.preventDefault();
      try { btn.setPointerCapture(e.pointerId); } catch (err) {}
      btn.classList.add('pressed');

      if (btn.getAttribute('data-back')) {
        handleBackspace();
        clearBackRepeat();
        backHoldTimeout = setTimeout(function () {
          backHoldInterval = setInterval(handleBackspace, 70);
        }, 360);
        activePointers.set(e.pointerId, { btn: btn, isBack: true });
        return;
      }

      var ch = btn.getAttribute('data-key');
      var alt = btn.getAttribute('data-alt');
      if (!ch) return;

      inputLetter(ch);

      var entry = { btn: btn, ch: ch, alt: alt, longTimer: null };
      if (alt) {
        entry.longTimer = setTimeout(function () {
          btn.setAttribute('data-preview', alt);
          if (alt === 'Ъ') {
            handleBackspace();
            inputLetter('Ъ');
          } else {
            haptic('medium');
          }
        }, 380);
      }
      activePointers.set(e.pointerId, entry);
    });

    function releasePointer(e) {
      var entry = activePointers.get(e.pointerId);
      if (!entry) return;
      if (entry.longTimer) clearTimeout(entry.longTimer);
      if (entry.isBack) clearBackRepeat();
      entry.btn.classList.remove('pressed');
      if (entry.ch) entry.btn.setAttribute('data-preview', entry.ch);
      activePointers.delete(e.pointerId);
    }

    kb.addEventListener('pointerup', releasePointer);
    kb.addEventListener('pointercancel', releasePointer);
  }

  function clearBackRepeat() {
    if (backHoldTimeout) { clearTimeout(backHoldTimeout); backHoldTimeout = null; }
    if (backHoldInterval) { clearInterval(backHoldInterval); backHoldInterval = null; }
  }

  function bindPhysicalKeyboard() {
    window.addEventListener('keydown', function (e) {
      if ($('screen-game').style.display !== 'flex') return;
      if (document.querySelector('.modal-backdrop.open')) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Tab') {
        e.preventDefault();
        stepClue(e.shiftKey ? -1 : 1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepClue(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepClue(-1);
      } else if (/^[а-яА-ЯёЁ]$/.test(e.key)) {
        e.preventDefault();
        inputLetter(e.key);
      }
    });
  }

  // ==================== HIDDEN ADMIN / TESTER PANEL (ID 1898038424) ====================
  function renderAdminModal() {
    var s = State.get();
    adminResetArmed = false;
    $('admin-body').innerHTML =
      '<div class="admin-grid">' +
        '<button type="button" class="admin-btn" data-adm="add1000">+1000 ' + Icons.coinSVG(13) + '</button>' +
        '<button type="button" class="admin-btn" data-adm="add100">+100 ' + Icons.coinSVG(13) + '</button>' +
        '<button type="button" class="admin-btn" data-adm="zero">0 монет</button>' +
        '<button type="button" class="admin-btn' + (s.unlimitedCoins ? ' on' : '') + '" data-adm="inf">Безлимит (∞): ' + (s.unlimitedCoins ? 'ВКЛ' : 'ВЫКЛ') + '</button>' +
        '<button type="button" class="admin-btn full' + (s.unlockAll ? ' on' : '') + '" data-adm="unlockAll">Открыть все ' + Dict.TOTAL_LEVELS + ' уровней: ' + (s.unlockAll ? 'ВКЛ' : 'ВЫКЛ') + '</button>' +
        '<button type="button" class="admin-btn" data-adm="resetTimer">Сбросить таймер подарка</button>' +
        '<button type="button" class="admin-btn" data-adm="skip50h">Пропуск 50ч (Щит)</button>' +
        '<button type="button" class="admin-btn" data-adm="addShield">+1 Щит серии</button>' +
        '<button type="button" class="admin-btn" data-adm="resetWeek">Сброс недели</button>' +
        '<button type="button" class="admin-btn" data-adm="resetWager">Сброс лимита ставок</button>' +
        '<button type="button" class="admin-btn" data-adm="resetDailyPuz">Сброс Кроссворда дня</button>' +
        '<button type="button" class="admin-btn" data-adm="resetAch">Сбросить достижения</button>' +
        '<button type="button" class="admin-btn" data-adm="showOnboard">Показать обучение</button>' +
        '<button type="button" class="admin-btn" data-adm="testRef">Тест ref-входа (+50)</button>' +
        '<button type="button" class="admin-btn" data-adm="resetRef">Сброс приглашений</button>' +
        '<button type="button" class="admin-btn full" data-adm="resetShop">Сбросить покупки и ключи</button>' +
        '<button type="button" class="admin-btn full" data-adm="audit">Проверить ' + Dict.TOTAL_LEVELS + ' ур. (повторы/темы/фигуры)</button>' +
        '<button type="button" class="admin-btn full danger" id="btn-adm-fullreset" data-adm="fullReset">Полный сброс прогресса</button>' +
      '</div>' +
      '<div class="admin-jump">' +
        '<input id="adm-jump-input" type="number" min="1" max="' + Dict.TOTAL_LEVELS + '" placeholder="Уровень 1–' + Dict.TOTAL_LEVELS + '">' +
        '<button type="button" class="admin-btn" data-adm="jump">Открыть</button>' +
      '</div>' +
      '<div id="adm-audit-box" class="audit-box"></div>';
  }

  function handleAdminAction(act) {
    var s = State.get();
    if (act === 'add1000') {
      State.addCoins(1000);
      updateCoinDisplays('pop');
      playSfx('playCoin');
      showToast('+1000 монет');
    } else if (act === 'add100') {
      State.addCoins(100);
      updateCoinDisplays('pop');
      playSfx('playCoin');
      showToast('+100 монет');
    } else if (act === 'zero') {
      s.coins = 0;
      s.unlimitedCoins = false;
      State.save();
      updateCoinDisplays();
      renderAdminModal();
      showToast('Баланс обнулён');
    } else if (act === 'inf') {
      s.unlimitedCoins = !s.unlimitedCoins;
      State.save();
      updateCoinDisplays('pop');
      renderAdminModal();
    } else if (act === 'unlockAll') {
      s.unlockAll = !s.unlockAll;
      State.save();
      renderMap();
      renderAdminModal();
    } else if (act === 'resetTimer') {
      s.lastDailyTs = 0;
      State.save();
      renderDailyCard();
      showToast('Таймер подарка сброшен');
    } else if (act === 'skip50h') {
      s.lastDailyTs = Date.now() - (50 * 60 * 60 * 1000);
      State.save();
      var res = State.checkDailyStreakExpiry();
      renderDailyCard();
      if (res === 'shield_used') showToast('Щит серии сработал и спас календарь!');
      else if (res === 'reset') showToast('Щитов не было — серия сброшена на День 1');
      else showToast('Проверка выполнена');
    } else if (act === 'addShield') {
      s.shields = Math.min(State.ECONOMY.maxShields, s.shields + 1);
      State.save();
      renderDailyCard();
      showToast('Щитов: ' + s.shields + '/' + State.ECONOMY.maxShields);
    } else if (act === 'resetWeek') {
      s.dailyDay = 0;
      s.weekNum = 1;
      s.lastDailyTs = 0;
      State.save();
      renderDailyCard();
      showToast('Неделя сброшена');
    } else if (act === 'resetWager') {
      State.resetWagerLimits();
      updateWagerButton();
      showToast('Лимит и кулдаун ставок сброшены (6/6)');
    } else if (act === 'resetDailyPuz') {
      var today = State.getLocalDateKey();
      s.dailyPuzzle.lastDate = '';
      s.dailyPuzzle.lastTimeSec = 0;
      s.dailyPuzzle.lastClean = false;
      s.dailyPuzzle.history = s.dailyPuzzle.history.filter(function (d) { return d !== today; });
      State.clearDailyDraft();
      State.save();
      renderDailyPuzzleCard();
      showToast('Кроссворд дня снова доступен');
    } else if (act === 'resetAch') {
      s.claimedAchievements = [];
      State.save();
      updateProfileBadge();
      showToast('Полученные достижения сброшены');
    } else if (act === 'showOnboard') {
      State.setOnboardingSeen(false);
      closeModal('modal-admin');
      openOnboarding(0);
    } else if (act === 'testRef') {
      s.referral.welcomeClaimed = false;
      s.referral.invitedBy = '';
      State.save();
      handleIncomingReferral('ref_999999');
    } else if (act === 'resetRef') {
      State.resetReferralForTest();
      updateInviteButton();
      showToast('Лимит и статус приглашений сброшены');
    } else if (act === 'resetShop') {
      s.palette = 'graphite';
      s.ownedPalettes = ['graphite', 'paper'];
      s.tileStyle = 'classic';
      s.ownedTiles = ['classic'];
      s.fontStyle = 'standard';
      s.ownedFonts = ['standard'];
      s.unlockedStages = [1];
      State.save();
      applyVisualStyle();
      renderMap();
      showToast('Покупки и ключи сброшены');
    } else if (act === 'jump') {
      var inp = $('adm-jump-input');
      var lvl = Math.min(Dict.TOTAL_LEVELS, Math.max(1, parseInt(inp && inp.value, 10) || 1));
      closeModal('modal-admin');
      openCampaignLevel(lvl);
    } else if (act === 'audit') {
      var box = $('adm-audit-box');
      if (box) {
        box.classList.add('show');
        box.innerHTML = 'Проверяю все ' + Dict.TOTAL_LEVELS + ' уровней...';
      }
      setTimeout(function () {
        var r = Generator.auditAllLevels();
        if (!box) return;
        if (r.duplicates === 0 && r.catConflicts === 0 && r.forbiddenCount === 0) {
          box.innerHTML =
            '<div class="audit-ok">Идеально (' + r.totalLevels + ' ур., ' + r.totalWords + ' уник. слов): 0 повторов · 0 конфликтов тем · 0 запрещённых фигур</div>';
        } else {
          var chips = '';
          for (var i = 0; i < r.issueLevels.length; i++) {
            chips += '<button type="button" class="audit-chip" data-audit-lvl="' + r.issueLevels[i] + '">Ур. ' + r.issueLevels[i] + '</button>';
          }
          box.innerHTML =
            '<div class="audit-warn">Повторы: ' + r.duplicates + ' · Конфликты тем: ' + r.catConflicts + ' · Запрещ. фигуры: ' + r.forbiddenCount + '</div>' +
            '<div class="audit-chips">' + chips + '</div>';
        }
      }, 20);
    } else if (act === 'fullReset') {
      var btn = $('btn-adm-fullreset');
      if (!adminResetArmed) {
        adminResetArmed = true;
        if (btn) btn.textContent = 'Нажмите ещё раз для подтверждения';
        return;
      }
      State.fullReset();
      applyVisualStyle();
      stagesInitDone = false;
      closeModal('modal-admin');
      showScreen('map');
      showToast('Весь прогресс сброшен');
    }
  }

  // ==================== EVENT BINDINGS ====================
  function bindStaticIcons() {
    $('profile-ico').innerHTML = Icons.svgIcon('award', 18);
    $('btn-open-shop').innerHTML = Icons.svgIcon('palette', 18);
    $('btn-open-settings').innerHTML = Icons.svgIcon('settings', 18);
    $('btn-back').innerHTML = Icons.svgIcon('back', 20);
    $('game-coin-ico').innerHTML = Icons.coinSVG(16);
    $('btn-hint-toggle').innerHTML = Icons.svgIcon('bulb', 19);
    $('btn-clue-prev').innerHTML = Icons.svgIcon('prev', 20);
    $('btn-clue-next').innerHTML = Icons.svgIcon('next', 20);
    $('invite-title-ico').innerHTML = Icons.svgIcon('users', 18);
    $('settings-title-ico').innerHTML = Icons.svgIcon('settings', 18);
    $('profile-title-ico').innerHTML = Icons.svgIcon('award', 18);
    $('shop-title-ico').innerHTML = Icons.svgIcon('palette', 18);
    $('wager-title-ico').innerHTML = Icons.svgIcon('flame', 18);

    var closeBtns = document.querySelectorAll('[data-close-modal]');
    for (var i = 0; i < closeBtns.length; i++) {
      closeBtns[i].innerHTML = Icons.svgIcon('close', 18);
    }
    renderHintMenu();
  }

  function bindEvents() {
    $('btn-open-profile').onclick = function () {
      renderProfileModal();
      openModal('modal-profile');
    };

    $('btn-open-shop').onclick = function () {
      renderShopModal();
      openModal('modal-shop');
    };

    $('btn-open-settings').onclick = function () {
      renderSettingsModal();
      openModal('modal-settings');
    };

    $('settings-body').addEventListener('click', function (e) {
      var tog = e.target.closest('[data-toggle-setting]');
      if (tog) {
        var key = tog.getAttribute('data-toggle-setting');
        var cur = State.getSettings()[key] !== false;
        var nextVal = !cur;
        State.setSetting(key, nextVal);
        renderSettingsModal();
        if (key === 'sound' && nextVal) playSfx('playToggle', true);
        if (key === 'haptic' && nextVal) haptic('medium');
        return;
      }
      var rep = e.target.closest('[data-replay-onboard]');
      if (rep) {
        closeModal('modal-settings');
        openOnboarding(0);
      }
    });

    var obBody = $('onboarding-body');
    obBody.addEventListener('click', function (e) {
      if (e.target.closest('[data-ob-skip]')) {
        finishOnboarding();
        return;
      }
      if (e.target.closest('[data-ob-next]')) {
        var total = getOnboardingSlides().length;
        if (onboardStep < total - 1) {
          onboardStep += 1;
          playSfx('playToggle');
          haptic('light');
          renderOnboarding();
        } else {
          finishOnboarding();
        }
      }
    });
    obBody.addEventListener('touchstart', function (e) {
      if (e.touches && e.touches[0]) onboardTouchX = e.touches[0].clientX;
    }, { passive: true });
    obBody.addEventListener('touchend', function (e) {
      if (!e.changedTouches || !e.changedTouches[0]) return;
      var dx = e.changedTouches[0].clientX - onboardTouchX;
      var total = getOnboardingSlides().length;
      if (dx < -45 && onboardStep < total - 1) {
        onboardStep += 1;
        playSfx('playToggle');
        renderOnboarding();
      } else if (dx > 45 && onboardStep > 0) {
        onboardStep -= 1;
        playSfx('playToggle');
        renderOnboarding();
      }
    }, { passive: true });

    $('profile-body').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-claim-ach]');
      if (!btn) return;
      var id = btn.getAttribute('data-claim-ach');
      var res = Achievements.claim(id);
      if (res.ok) {
        haptic('ok');
        playSfx('playCoin');
        updateCoinDisplays('pop');
        updateProfileBadge();
        renderProfileModal();
        showToast('«' + res.title + '»: +' + res.reward + ' монет');
      }
    });

    document.addEventListener('click', function (e) {
      var closeBtn = e.target.closest('[data-close-modal]');
      if (closeBtn) {
        closeModal(closeBtn.getAttribute('data-close-modal'));
        return;
      }
      if (
        e.target.classList.contains('modal-backdrop') &&
        e.target.id !== 'modal-win' &&
        e.target.id !== 'modal-onboarding'
      ) {
        closeModal(e.target.id);
        return;
      }

      var hm = $('hint-menu');
      if (hm && hm.classList.contains('open')) {
        if (!e.target.closest('#hint-menu') && !e.target.closest('#btn-hint-toggle')) {
          closeHintMenu();
        }
      }
    });

    $('stages-list').addEventListener('click', function (e) {
      var unlockBtn = e.target.closest('[data-unlock-stage]');
      if (unlockBtn) {
        e.stopPropagation();
        var stId = Number(unlockBtn.getAttribute('data-unlock-stage'));
        var r = State.unlockStageEarly(stId);
        if (r.ok) {
          haptic('ok');
          playSfx('playCoin');
          collapsedStages[stId] = false;
          updateCoinDisplays('pop');
          renderMap();
          showToast('Этап ' + stId + ' открыт досрочно!');
        } else if (r.reason === 'coins') {
          haptic('err');
          playSfx('playError');
          updateCoinDisplays('shake');
          showToast('Недостаточно монет для открытия этапа');
        }
        return;
      }

      var head = e.target.closest('[data-toggle-stage]');
      if (head) {
        var id = Number(head.getAttribute('data-toggle-stage'));
        collapsedStages[id] = !collapsedStages[id];
        var block = head.closest('.stage-block');
        if (block) {
          block.classList.toggle('collapsed', collapsedStages[id]);
          var chev = head.querySelector('.stage-chevron');
          if (chev) chev.innerHTML = Icons.svgIcon(collapsedStages[id] ? 'chevronRight' : 'chevronDown', 16);
        }
        return;
      }

      var lvlBtn = e.target.closest('[data-level]');
      if (lvlBtn) {
        var lvl = Number(lvlBtn.getAttribute('data-level'));
        if (!State.isLevelUnlocked(lvl)) {
          haptic('err');
          playSfx('playError');
          showToast('Пройдите предыдущий уровень или откройте этап ключом');
          return;
        }
        openCampaignLevel(lvl);
      }
    });

    var shopModal = $('modal-shop');
    shopModal.addEventListener('click', function (e) {
      var tab = e.target.closest('[data-shop-tab]');
      if (tab) {
        activeShopTab = tab.getAttribute('data-shop-tab');
        renderShopModal();
        return;
      }
      var pick = e.target.closest('[data-shop-pick]');
      if (pick) {
        var parts = pick.getAttribute('data-shop-pick').split(':');
        var s = State.get();
        if (parts[0] === 'palette') s.palette = parts[1];
        else if (parts[0] === 'tile') s.tileStyle = parts[1];
        else if (parts[0] === 'font') s.fontStyle = parts[1];
        State.save();
        applyVisualStyle();
        renderShopModal();
        haptic('light');
        playSfx('playToggle');
        return;
      }
      var buy = e.target.closest('[data-shop-buy]');
      if (buy) {
        var bp = buy.getAttribute('data-shop-buy').split(':');
        var kind = bp[0], itemId = bp[1], price = Number(bp[2]);
        if (!State.spendCoins(price)) {
          haptic('err');
          playSfx('playError');
          updateCoinDisplays('shake');
          showToast('Недостаточно монет (нужно ' + price + ')');
          return;
        }
        var st = State.get();
        if (kind === 'palette') {
          st.ownedPalettes.push(itemId);
          st.palette = itemId;
        } else if (kind === 'tile') {
          st.ownedTiles.push(itemId);
          st.tileStyle = itemId;
        } else if (kind === 'font') {
          st.ownedFonts.push(itemId);
          st.fontStyle = itemId;
        }
        State.save();
        applyVisualStyle();
        updateCoinDisplays('pop');
        updateProfileBadge();
        renderShopModal();
        haptic('ok');
        playSfx('playCoin');
        showToast('Куплено и применено!');
      }
    });

    $('wager-body').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-start-wager]');
      if (btn) startWager(btn.getAttribute('data-start-wager'));
    });

    $('btn-back').onclick = function () {
      handleGameBack();
    };

    $('btn-hint-toggle').onclick = function (e) {
      e.stopPropagation();
      if (!currentPuzzle || currentPuzzle.isWager || puzzleSolved) return;
      $('hint-menu').classList.toggle('open');
    };

    $('hint-menu').addEventListener('click', function (e) {
      var item = e.target.closest('[data-hint]');
      if (item) applyHint(item.getAttribute('data-hint'));
    });

    $('grid').addEventListener('click', function (e) {
      var cell = e.target.closest('.cell');
      if (!cell) return;
      handleCellClick(Number(cell.getAttribute('data-r')), Number(cell.getAttribute('data-c')));
    });

    $('btn-clue-prev').onclick = function () { stepClue(-1); };
    $('btn-clue-next').onclick = function () { stepClue(1); };
    $('clue-text-wrap').onclick = function () { stepClue(1); };

    $('logo-title').addEventListener('click', function () {
      if (!State.isAdmin()) return;
      logoTapCount++;
      if (logoTapResetId) clearTimeout(logoTapResetId);
      if (logoTapCount >= 5) {
        logoTapCount = 0;
        renderAdminModal();
        openModal('modal-admin');
      } else {
        logoTapResetId = setTimeout(function () { logoTapCount = 0; }, 2500);
      }
    });

    $('admin-body').addEventListener('click', function (e) {
      var chip = e.target.closest('[data-audit-lvl]');
      if (chip) {
        var lvl = Number(chip.getAttribute('data-audit-lvl'));
        closeModal('modal-admin');
        openCampaignLevel(lvl);
        return;
      }
      var btn = e.target.closest('[data-adm]');
      if (btn) handleAdminAction(btn.getAttribute('data-adm'));
    });

    window.addEventListener('resize', updateGridSize);
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(function () { updateGridSize(); });
      resizeObserver.observe($('grid-wrap'));
    }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) saveDraftNow();
    });
  }

  // ==================== PLATFORM / TELEGRAM SDK ASYNC INIT ====================
  function initTelegramSDK() {
    if (!Platform) return;
    Platform.init({
      onReady: function () {
        syncPlatformColors();
        updatePlatformNavigation();
        handleIncomingReferral();
        State.mergeWithCloud(function () {
          applyVisualStyle();
          renderMap();
        });
      },
      onViewport: function () {
        requestAnimationFrame(updateGridSize);
      }
    });
  }

  window.CROSSLY.initTelegramSDK = initTelegramSDK;

  // ==================== BOOT ====================
  function boot() {
    try {
      applyVisualStyle();
      bindStaticIcons();
      buildKeyboard();
      bindEvents();
      bindPhysicalKeyboard();

      var streakStatus = State.checkDailyStreakExpiry();
      handleIncomingReferral();
      renderMap();
      startMainTimer();
      updatePlatformNavigation();

      if (streakStatus === 'shield_used') {
        setTimeout(function () {
          showToast('Щит серии сработал и сохранил ваш 7-дневный календарь!', 3200);
        }, 450);
      }

      if (!State.isOnboardingSeen() && State.get().completed.length === 0) {
        setTimeout(function () { openOnboarding(0); }, 220);
      }

      initTelegramSDK();
    } catch (err) {
      var el = $('err-banner');
      var txt = $('err-text');
      if (el && txt) {
        txt.textContent = 'Ошибка запуска: ' + (err && err.message ? err.message : String(err));
        el.style.display = 'flex';
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
