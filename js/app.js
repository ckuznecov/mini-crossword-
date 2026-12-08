(function () {
  'use strict';
  window.CROSSLY = window.CROSSLY || {};

  var Platform = window.CROSSLY.Platform;
  var Icons = window.CROSSLY.Icons;
  var Mascot = window.CROSSLY.Mascot;
  var FX = window.CROSSLY.FX;
  var Dict = window.CROSSLY.Dict;
  var State = window.CROSSLY.State;
  var Achievements = window.CROSSLY.Achievements;
  var AudioFX = window.CROSSLY.Audio;
  var Quests = window.CROSSLY.Quests;
  var Vocab = window.CROSSLY.Vocab;

  function Modals() { return window.CROSSLY.Modals; }
  function Game() { return window.CROSSLY.Game; }
  function $(id) { return document.getElementById(id); }

  // Navigation & UI state
  var currentScreen = 'home';
  var returnScreen = 'home';
  var collapsedStages = {};
  var stagesInitDone = false;
  var activeStageChipId = 1;
  var mainTimerId = null;
  var toastTimerId = null;
  var logoTapCount = 0;
  var logoTapResetId = null;
  var lastRenderedDateKey = '';
  var startParamHandled = false;
  var incomingDuelData = null;
  var mascotWinkTimer = null;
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

  function updateCoinDisplays(animateType, flyOrigin) {
    var isInf = State.hasInfiniteCoins();
    var targetVal = State.get().coins;

    if (FX && typeof FX.rollCoinNumbers === 'function') {
      FX.rollCoinNumbers(targetVal, isInf);
    } else {
      var txt = isInf ? '∞' : String(targetVal);
      var vals = [$('home-coin-val'), $('map-coin-val'), $('game-coin-val')];
      for (var v = 0; v < vals.length; v++) {
        if (vals[v]) vals[v].textContent = txt;
      }
    }

    if (flyOrigin && FX && typeof FX.flyCoins === 'function') {
      FX.flyCoins(flyOrigin, 5);
    }

    if (animateType === 'pop' || animateType === 'shake') {
      var pills = [$('home-coin-pill'), $('map-coin-pill'), $('game-coin-pill')];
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
    if (!dot) return;
    var achCount = (Achievements && typeof Achievements.getUnclaimedCount === 'function') ? Achievements.getUnclaimedCount() : 0;
    var topCount = (Vocab && typeof Vocab.getUnclaimedTopicCount === 'function') ? Vocab.getUnclaimedTopicCount() : 0;
    dot.classList.toggle('show', (achCount + topCount) > 0);
  }

  // ==================== SPLASH SCREEN ====================
  var SPLASH_MIN_MS = 720;

  function hideSplash(immediate) {
    var el = $('splash-screen');
    if (!el) {
      document.body.classList.remove('is-splashing');
      return;
    }
    if (el.getAttribute('data-hiding') === '1') return;
    el.setAttribute('data-hiding', '1');

    if (immediate) {
      document.body.classList.remove('is-splashing');
      el.classList.add('hide');
      if (el.parentNode) el.parentNode.removeChild(el);
      return;
    }

    // Stage 1: dissolve logo/tiles cleanly into solid opaque background (no ghosting over mascot)
    el.classList.add('fade-content');
    // Stage 2: reveal lobby cleanly as the blank solid curtain lifts
    setTimeout(function () {
      document.body.classList.remove('is-splashing');
      el.classList.add('hide');
      setTimeout(function () {
        if (el && el.parentNode) el.parentNode.removeChild(el);
      }, 280);
    }, 190);
  }

  // ==================== PLATFORM NAVIGATION (BACK BUTTON + WAGER PROTECTION) ====================
  var MODAL_IDS = [
    'modal-admin',
    'modal-clues',
    'modal-archive',
    'modal-duel',
    'modal-invite',
    'modal-freeplay',
    'modal-daily-gift',
    'modal-quests',
    'modal-daily-puzzle',
    'modal-settings',
    'modal-profile',
    'modal-shop',
    'modal-wager',
    'modal-wager-fail',
    'modal-ceremony',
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

    var onGame = (currentScreen === 'game');
    var onMap = (currentScreen === 'map');
    var protectWager = !!(onGame && Game() && Game().isWagerProtected());
    Platform.setClosingConfirmation(protectWager);

    var openModalId = getTopOpenModalId();
    if (openModalId) {
      Platform.setBackButton(true, function () {
        if (openModalId === 'modal-onboarding') {
          Modals().finishOnboarding();
        } else if (openModalId === 'modal-win' || openModalId === 'modal-wager-fail' || openModalId === 'modal-ceremony') {
          closeModal(openModalId);
          showScreen('home');
        } else {
          closeModal(openModalId);
        }
      });
    } else if (onGame) {
      Platform.setBackButton(true, function () {
        Game().handleGameBack();
      });
    } else if (onMap) {
      Platform.setBackButton(true, function () {
        showScreen('home');
      });
    } else {
      Platform.setBackButton(false, null);
    }
  }

  function openModal(id) {
    var el = $(id);
    if (el) {
      var card = el.querySelector('.modal-card');
      if (card) {
        card.classList.remove('dragging');
        card.style.transform = '';
      }
      el.classList.add('open');
    }
    updatePlatformNavigation();
  }

  function closeModal(id) {
    var el = $(id);
    if (el) {
      el.classList.remove('open');
      var card = el.querySelector('.modal-card');
      if (card) {
        card.classList.remove('dragging');
        card.style.transform = '';
      }
    }
    if ((id === 'modal-win' || id === 'modal-ceremony') && FX) FX.stopConfetti();
    updatePlatformNavigation();
  }

  // ==================== BOTTOM SHEET SWIPE-DOWN TO CLOSE ====================
  function bindSheetSwipeToClose() {
    var sheets = document.querySelectorAll('.modal-backdrop.sheet-modal');
    for (var i = 0; i < sheets.length; i++) {
      (function (backdrop) {
        var card = backdrop.querySelector('.modal-card');
        if (!card) return;
        var startY = 0;
        var deltaY = 0;
        var dragging = false;

        card.addEventListener('touchstart', function (e) {
          if (!backdrop.classList.contains('open')) return;
          if (!e.touches || !e.touches[0]) return;
          var body = card.querySelector('.modal-body');
          var inHandle = !!(e.target.closest('.sheet-handle-zone') || e.target.closest('.modal-head'));
          var atTop = !body || body.scrollTop <= 1;
          if (!inHandle && !atTop) return;
          startY = e.touches[0].clientY;
          deltaY = 0;
          dragging = true;
        }, { passive: true });

        card.addEventListener('touchmove', function (e) {
          if (!dragging || !e.touches || !e.touches[0]) return;
          var dy = e.touches[0].clientY - startY;
          if (dy > 0) {
            deltaY = dy;
            card.classList.add('dragging');
            card.style.transform = 'translateY(' + Math.round(dy) + 'px)';
          } else {
            deltaY = 0;
            card.style.transform = '';
          }
        }, { passive: true });

        function endDrag() {
          if (!dragging) return;
          dragging = false;
          card.classList.remove('dragging');
          if (deltaY > 82) {
            card.style.transform = '';
            closeModal(backdrop.id);
          } else {
            card.style.transform = '';
          }
          deltaY = 0;
        }

        card.addEventListener('touchend', endDrag, { passive: true });
        card.addEventListener('touchcancel', endDrag, { passive: true });
      })(sheets[i]);
    }
  }

  // ==================== START PARAM ROUTER (REF + DUEL) ====================
  function handleIncomingStartParam(overrideParam) {
    if (!overrideParam && startParamHandled) return;
    var parsed = Platform ? Platform.parseStartParam(overrideParam) : null;
    if (!parsed) return;
    startParamHandled = true;

    if (parsed.type === 'ref') {
      var res = State.processStartParam(parsed.raw);
      if (res && res.granted) {
        updateCoinDisplays('pop', $('mascot-btn'));
        triggerMascotWink('Бонус по приглашению: +' + res.bonus + ' монет!');
        playSfx('playCoin');
        haptic('ok');
        setTimeout(function () {
          showToast('Бонус по приглашению друга: +' + res.bonus + ' монет!', 3200);
        }, 500);
      }
    } else if (parsed.type === 'duel') {
      incomingDuelData = parsed;
      setTimeout(function () {
        Modals().renderDuelModal();
        openModal('modal-duel');
      }, 260);
    }
  }

  // ==================== HOME SCREEN SHORTCUT ====================
  function onHomeScreenConfirmed() {
    var res = State.claimHomeScreenBonus();
    renderHomeBanner();
    if (res.rewarded) {
      updateCoinDisplays('pop', $('home-banner'));
      triggerMascotWink('Отлично! Ярлык закреплён!');
      playSfx('playCoin');
      haptic('ok');
      showToast('Ярлык добавлен! Бонус +' + res.bonus + ' монет', 3000);
    }
  }

  function triggerAddToHomeScreen() {
    if (!Platform || !Platform.supportsHomeScreen()) {
      showToast('Добавление ярлыка доступно в приложении Telegram (8.0+)');
      return;
    }
    var called = Platform.addToHomeScreen(onHomeScreenConfirmed);
    if (called) {
      setTimeout(function () {
        Platform.checkHomeScreenStatus(function (status) {
          if (status === 'added') onHomeScreenConfirmed();
        });
      }, 2500);
    }
  }

  function renderHomeBanner() {
    var el = $('home-banner');
    if (!el) return;
    if (!State.shouldPromptHomeScreen()) {
      el.classList.remove('show');
      el.innerHTML = '';
      return;
    }
    el.classList.add('show');
    el.innerHTML =
      '<div class="home-banner-left">' +
        '<div class="home-banner-ico">' + Icons.svgIcon('homeAdd', 18) + '</div>' +
        '<div>' +
          '<div class="home-banner-title">Закрепите CROSSLY на экране</div>' +
          '<div class="home-banner-sub">Быстрый вход + бонус ' + State.ECONOMY.homeScreenBonus + ' монет</div>' +
        '</div>' +
      '</div>' +
      '<div class="home-banner-actions">' +
        '<button type="button" class="btn-mini primary" data-home-add="1">+' + State.ECONOMY.homeScreenBonus + ' ' + Icons.coinSVG(12) + '</button>' +
        '<button type="button" class="icon-btn" data-home-dismiss="1" aria-label="Скрыть">' + Icons.svgIcon('close', 14) + '</button>' +
      '</div>';
  }

  // ==================== MAIN MENU LOBBY (#screen-home) ====================
  function renderMascotHero(keepSpeech, moodOverride) {
    var btn = $('mascot-btn');
    if (btn && Mascot) {
      btn.innerHTML = Mascot.renderPencilSVG({
        size: 164,
        showGround: true,
        mood: moodOverride || 'happy'
      });
    }
    if (!keepSpeech && Mascot) {
      var speech = $('mascot-speech');
      if (speech) {
        var dailySt = State.getDailyStatus();
        var dpSt = State.getDailyPuzzleStatus();
        speech.textContent = Mascot.getGreetingPhrase(dailySt.canClaim, dpSt.done);
      }
    }
  }

  function triggerMascotWink(customPhrase) {
    if (currentScreen !== 'home' || !Mascot) return;
    if (mascotWinkTimer) clearTimeout(mascotWinkTimer);
    renderMascotHero(true, 'wink');
    if (customPhrase) {
      var speech = $('mascot-speech');
      if (speech) speech.textContent = customPhrase;
    }
    mascotWinkTimer = setTimeout(function () {
      mascotWinkTimer = null;
      if (currentScreen === 'home') renderMascotHero(true, 'happy');
    }, 1500);
  }

  function setRailBadge(el, cls, key, htmlOrText, isHtml) {
    if (!el) return;
    if (el.className !== cls) el.className = cls;
    if (el.getAttribute('data-bkey') !== key) {
      el.setAttribute('data-bkey', key);
      if (isHtml) el.innerHTML = htmlOrText;
      else el.textContent = htmlOrText;
    }
  }

  function updateLobbyRailBadges() {
    // 1. Left: Daily Gift
    var dSt = State.getDailyStatus();
    var giftBtn = $('rail-gift');
    var giftBadge = $('rail-gift-badge');
    if (giftBtn && giftBadge) {
      giftBtn.classList.toggle('highlight', dSt.canClaim);
      giftBtn.classList.remove('done');
      if (dSt.canClaim) {
        setRailBadge(giftBadge, 'rail-badge alert', 'g_' + dSt.rewardAmount, '+' + dSt.rewardAmount, false);
      } else {
        setRailBadge(giftBadge, 'rail-badge empty', 'g_empty', '', false);
      }
    }

    // 2. Left: 3 Daily Quests
    var qSt = Quests ? Quests.getTodayQuests() : null;
    var qBtn = $('rail-quests');
    var qBadge = $('rail-quests-badge');
    if (qBtn && qBadge && qSt) {
      qBtn.classList.toggle('highlight', qSt.canClaimChest);
      qBtn.classList.toggle('done', qSt.claimed);
      if (qSt.canClaimChest) {
        setRailBadge(qBadge, 'rail-badge alert', 'q_r_' + qSt.reward, '+' + qSt.reward, false);
      } else if (qSt.claimed) {
        setRailBadge(qBadge, 'rail-badge ok', 'q_done', Icons.svgIcon('check', 10), true);
      } else {
        var qTxt = qSt.doneCount + '/' + qSt.total;
        setRailBadge(qBadge, 'rail-badge', 'q_' + qTxt, qTxt, false);
      }
    }

    // 3. Left: Invite Friends
    var inv = State.getInviteStatus();
    var iBtn = $('rail-invite');
    var iBadge = $('rail-invite-badge');
    if (iBtn && iBadge) {
      iBtn.classList.toggle('highlight', inv.canClaimBonus);
      if (inv.canClaimBonus) {
        setRailBadge(iBadge, 'rail-badge alert', 'i_r_' + inv.reward, '+' + inv.reward, false);
      } else if (inv.left > 0 && inv.cooldownMs > 0) {
        setRailBadge(iBadge, 'rail-badge', 'i_cd', Icons.svgIcon('clock', 10), true);
      } else {
        var iTxt = inv.sent + '/' + inv.max;
        setRailBadge(iBadge, 'rail-badge', 'i_' + iTxt, iTxt, false);
      }
    }

    // 4. Right: Daily Crossword
    var dp = State.getDailyPuzzleStatus();
    lastRenderedDateKey = dp.dateKey;
    var dpBtn = $('rail-daily');
    var dpBadge = $('rail-daily-badge');
    if (dpBtn && dpBadge) {
      dpBtn.classList.toggle('done', dp.done);
      dpBtn.classList.toggle('highlight', !dp.done);
      if (dp.done) {
        setRailBadge(dpBadge, 'rail-badge ok', 'dp_done', Icons.svgIcon('check', 10), true);
      } else {
        setRailBadge(dpBadge, 'rail-badge alert', 'dp_open', '7×7', false);
      }
    }

    // 5. Right: Wager Mode
    var ws = State.getWagerStatus();
    var wBtn = $('rail-wager');
    var wBadge = $('rail-wager-badge');
    if (wBtn && wBadge) {
      wBtn.classList.toggle('highlight', ws.canPlay);
      if (ws.canPlay) {
        var wTxt = ws.leftToday + '/' + ws.maxPerDay;
        setRailBadge(wBadge, 'rail-badge', 'w_' + wTxt, wTxt, false);
      } else if (ws.reason === 'cooldown') {
        setRailBadge(wBadge, 'rail-badge', 'w_cd', Icons.svgIcon('clock', 10), true);
      } else {
        var wZero = '0/' + ws.maxPerDay;
        setRailBadge(wBadge, 'rail-badge', 'w_' + wZero, wZero, false);
      }
    }

    // 6. Right: Duel
    var dBadge = $('rail-duel-badge');
    if (dBadge) {
      var dTxt = '+' + State.ECONOMY.duelWinBonus;
      setRailBadge(dBadge, 'rail-badge', 'd_' + dTxt, dTxt, false);
    }
  }

  function renderHome(keepSpeech) {
    var s = State.get();
    var total = Dict.TOTAL_LEVELS;
    var doneCount = s.completed.length;
    var nextLvl = State.getNextPlayableLevel();
    var nextStage = Dict.getStageForLevel(nextLvl);
    var nextTheme = Dict.getThemeForLevel(nextLvl);

    $('home-progress-text').textContent = doneCount + ' / ' + total;
    $('home-rank-text').textContent = State.getRank(doneCount);
    $('home-progress-fill').style.width = Math.round((doneCount / total) * 100) + '%';
    updateCoinDisplays();
    updateProfileBadge();

    var subLbl = nextTheme
      ? ('Уровень ' + nextLvl + ' · Тема: ' + nextTheme.shortName)
      : ('Уровень ' + nextLvl + ' · ' + nextStage.size + '×' + nextStage.size);
    $('btn-play-sub').textContent = subLbl;
    $('btn-play-main').onclick = function () {
      returnScreen = 'home';
      Game().openCampaignLevel(nextLvl);
    };

    renderMascotHero(!!keepSpeech, 'happy');
    updateLobbyRailBadges();
    renderHomeBanner();
    if (FX) FX.startAmbientBg(false);
  }

  // ==================== SHARE HELPERS (TEXT-ONLY, SPOILER-FREE) ====================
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

  function shareResultText(text, customUrl) {
    var shareLink = customUrl || (State.CONFIG && State.CONFIG.shareUrl) || (Platform ? Platform.BOT_URL : '');
    if (Platform) {
      Platform.shareUrl(shareLink, text, copyResultText);
    } else {
      copyResultText(text + (shareLink ? '\n' + shareLink : ''));
    }
  }

  // ==================== CLEAN LEVELS SCREEN (#screen-map) + STAGE CHIPS ====================
  function renderStageChips() {
    var bar = $('stage-chips-bar');
    if (!bar) return;
    var html = '';
    for (var i = 0; i < Dict.STAGES.length; i++) {
      var st = Dict.STAGES[i];
      var stageDone = 0;
      for (var l = st.start; l <= st.end; l++) {
        if (State.isCompleted(l)) stageDone++;
      }
      var allDone = stageDone >= st.count;
      var cls = 'stage-chip' + (activeStageChipId === st.id ? ' active' : '') + (allDone ? ' done' : '');
      var ico = allDone ? Icons.svgIcon('check', 11) : '';
      html += '<button type="button" class="' + cls + '" data-chip-stage="' + st.id + '">' + ico + st.id + ' · ' + st.name + '</button>';
    }
    bar.innerHTML = html;
  }

  function jumpToStageChip(stId) {
    activeStageChipId = stId;
    collapsedStages[stId] = false;
    renderStageChips();

    var block = document.querySelector('[data-stage-block="' + stId + '"]');
    if (block) {
      block.classList.remove('collapsed');
      var chev = block.querySelector('.stage-chevron');
      if (chev) chev.innerHTML = Icons.svgIcon('chevronDown', 16);
      block.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    var chipEl = document.querySelector('[data-chip-stage="' + stId + '"]');
    if (chipEl) {
      chipEl.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }

  function renderMap() {
    var s = State.get();
    var total = Dict.TOTAL_LEVELS;
    var doneCount = s.completed.length;
    var nextLvl = State.getNextPlayableLevel();
    var nextStage = Dict.getStageForLevel(nextLvl);

    $('map-progress-text').textContent = doneCount + ' / ' + total;
    updateCoinDisplays();

    if (!stagesInitDone) {
      stagesInitDone = true;
      activeStageChipId = nextStage.id;
      for (var si = 0; si < Dict.STAGES.length; si++) {
        var stInit = Dict.STAGES[si];
        var isActiveStage = (nextLvl >= stInit.start && nextLvl <= stInit.end);
        collapsedStages[stInit.id] = !isActiveStage;
      }
    }

    renderStageChips();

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

  // ==================== SCREEN ROUTING WITH SMOOTH ENTER ====================
  function showScreen(name) {
    var prev = currentScreen;
    currentScreen = name;
    var screens = { home: $('screen-home'), map: $('screen-map'), game: $('screen-game') };
    var keys = Object.keys(screens);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var el = screens[k];
      if (!el) continue;
      if (k === name) {
        el.style.display = 'flex';
        if (prev !== name) {
          el.classList.remove('screen-enter');
          void el.offsetWidth;
          el.classList.add('screen-enter');
        }
      } else {
        el.style.display = 'none';
        el.classList.remove('screen-enter');
      }
    }

    if (name === 'home') {
      Game().flushPendingWrongClear();
      Game().stopModeTick();
      if (FX) FX.stopConfetti();
      Game().closeHintMenu();
      renderHome(false);
    } else if (name === 'map') {
      Game().flushPendingWrongClear();
      Game().stopModeTick();
      if (FX) {
        FX.stopConfetti();
        FX.stopAmbientBg();
      }
      Game().closeHintMenu();
      renderMap();
    } else if (name === 'game') {
      if (FX) FX.stopAmbientBg();
    }
    updatePlatformNavigation();
  }

  // ==================== LIVE 1-SECOND TIMER ====================
  function startMainTimer() {
    if (mainTimerId) clearInterval(mainTimerId);
    mainTimerId = setInterval(function () {
      if (currentScreen === 'home') {
        updateLobbyRailBadges();
      }

      var giftModal = $('modal-daily-gift');
      if (giftModal && giftModal.classList.contains('open')) {
        var st = State.getDailyStatus();
        var subEl = $('daily-sub-text');
        if (!st.canClaim && subEl) {
          subEl.textContent = 'Следующий через ' + formatHMS(st.remainingMs);
        } else if (st.canClaim && !$('btn-claim-daily')) {
          Modals().renderDailyCard();
        }
      }

      var dpModal = $('modal-daily-puzzle');
      if (dpModal && dpModal.classList.contains('open')) {
        var dpTimer = $('dp-next-timer');
        if (dpTimer) {
          var dp = State.getDailyPuzzleStatus();
          dpTimer.textContent = formatHMS(dp.msUntilNext);
        }
      }

      var wagerModal = $('modal-wager');
      if (wagerModal && wagerModal.classList.contains('open')) {
        var ws = State.getWagerStatus();
        var modalTimer = $('wager-modal-timer');
        if (modalTimer && !ws.canPlay) {
          modalTimer.textContent = formatHMS(ws.waitMs);
        } else if (modalTimer && ws.canPlay) {
          Modals().renderWagerModal();
        }
      }

      var invModal = $('modal-invite');
      if (invModal && invModal.classList.contains('open')) {
        var invSt = State.getInviteStatus();
        var invTimer = $('invite-modal-timer');
        if (invTimer && !invSt.canClaimBonus && invSt.cooldownMs > 0) {
          invTimer.textContent = formatHMS(invSt.cooldownMs);
        } else if (invTimer && invSt.canClaimBonus) {
          Modals().renderInviteModal();
        }
      }
    }, 1000);
  }

  // ==================== STATIC ICONS & CORE EVENTS ====================
  function bindStaticIcons() {
    $('profile-ico').innerHTML = Icons.svgIcon('award', 18);
    $('btn-open-shop').innerHTML = Icons.svgIcon('palette', 18);
    $('btn-open-settings').innerHTML = Icons.svgIcon('settings', 18);

    // Symmetrical 3+3 Lobby Rails + Center Play, Levels & Free Play icons
    $('rail-gift-ico').innerHTML = Icons.svgIcon('gift', 24);
    $('rail-quests-ico').innerHTML = Icons.svgIcon('chest', 24);
    $('rail-invite-ico').innerHTML = Icons.svgIcon('users', 24);
    $('rail-daily-ico').innerHTML = Icons.svgIcon('calendar', 24);
    $('rail-wager-ico').innerHTML = Icons.svgIcon('flame', 24);
    $('rail-duel-ico').innerHTML = Icons.svgIcon('swords', 24);
    $('btn-play-ico').innerHTML = Icons.svgIcon('play', 17);
    $('btn-levels-ico').innerHTML = Icons.svgIcon('levels', 15);
    $('btn-freeplay-ico').innerHTML = Icons.svgIcon('shuffle', 15);

    // Levels screen & Game screen icons
    $('btn-map-back').innerHTML = Icons.svgIcon('back', 20);
    $('map-coin-ico').innerHTML = Icons.coinSVG(16);
    $('btn-back').innerHTML = Icons.svgIcon('back', 20);
    $('game-coin-ico').innerHTML = Icons.coinSVG(16);
    $('btn-hint-toggle').innerHTML = Icons.svgIcon('bulb', 19);
    $('btn-clue-prev').innerHTML = Icons.svgIcon('prev', 20);
    $('btn-clue-next').innerHTML = Icons.svgIcon('next', 20);
    $('clue-list-hint').innerHTML = Icons.svgIcon('list', 13);

    // Modal title icons
    $('gift-title-ico').innerHTML = Icons.svgIcon('gift', 18);
    $('quests-title-ico').innerHTML = Icons.svgIcon('chest', 18);
    $('dp-title-ico').innerHTML = Icons.svgIcon('calendar', 18);
    $('freeplay-title-ico').innerHTML = Icons.svgIcon('shuffle', 18);
    $('clues-title-ico').innerHTML = Icons.svgIcon('list', 18);
    $('archive-title-ico').innerHTML = Icons.svgIcon('archive', 18);
    $('duel-title-ico').innerHTML = Icons.svgIcon('swords', 18);
    $('invite-title-ico').innerHTML = Icons.svgIcon('users', 18);
    $('settings-title-ico').innerHTML = Icons.svgIcon('settings', 18);
    $('profile-title-ico').innerHTML = Icons.svgIcon('award', 18);
    $('shop-title-ico').innerHTML = Icons.svgIcon('palette', 18);
    $('wager-title-ico').innerHTML = Icons.svgIcon('flame', 18);

    var rotIco = $('rotate-ico');
    if (rotIco) rotIco.innerHTML = Icons.svgIcon('vibrate', 24);

    var closeBtns = document.querySelectorAll('[data-close-modal]');
    for (var i = 0; i < closeBtns.length; i++) {
      closeBtns[i].innerHTML = Icons.svgIcon('close', 18);
    }
  }

  function bindEvents() {
    bindSheetSwipeToClose();

    $('btn-open-profile').onclick = function () {
      Modals().renderProfileModal();
      openModal('modal-profile');
    };
    $('btn-open-shop').onclick = function () {
      Modals().resetShopPreviewToEquipped();
      Modals().renderShopModal();
      openModal('modal-shop');
    };
    $('btn-open-settings').onclick = function () {
      Modals().renderSettingsModal();
      openModal('modal-settings');
    };

    // Interactive Mascot Tap
    $('mascot-btn').onclick = function () {
      var btn = $('mascot-btn');
      btn.classList.remove('pop');
      void btn.offsetWidth;
      btn.classList.add('pop');
      setTimeout(function () { btn.classList.remove('pop'); }, 450);
      haptic('light');
      playSfx('playToggle');
      triggerMascotWink(Mascot ? Mascot.nextPhrase() : '');
    };

    // Left Rail
    $('rail-gift').onclick = function () {
      Modals().renderDailyCard();
      openModal('modal-daily-gift');
    };
    $('rail-quests').onclick = function () {
      Modals().renderQuestsModal();
      openModal('modal-quests');
    };
    $('rail-invite').onclick = function () {
      Modals().renderInviteModal();
      openModal('modal-invite');
    };

    // Center sub buttons
    $('btn-open-levels').onclick = function () {
      showScreen('map');
    };
    $('btn-open-freeplay').onclick = function () {
      Modals().renderFreePlayModal();
      openModal('modal-freeplay');
    };

    // Right Rail
    $('rail-daily').onclick = function () {
      Modals().renderDailyPuzzleCard();
      openModal('modal-daily-puzzle');
    };
    $('rail-wager').onclick = function () {
      Modals().renderWagerModal();
      openModal('modal-wager');
    };
    $('rail-duel').onclick = function () {
      Modals().renderDuelModal();
      openModal('modal-duel');
    };

    // Levels screen back + quick-jump stage chips
    $('btn-map-back').onclick = function () {
      showScreen('home');
    };
    $('stage-chips-bar').addEventListener('click', function (e) {
      var chip = e.target.closest('[data-chip-stage]');
      if (!chip) return;
      haptic('light');
      jumpToStageChip(Number(chip.getAttribute('data-chip-stage')));
    });

    // Home Screen Banner
    $('home-banner').addEventListener('click', function (e) {
      if (e.target.closest('[data-home-add]')) {
        triggerAddToHomeScreen();
      } else if (e.target.closest('[data-home-dismiss]')) {
        State.dismissHomeScreenPrompt();
        renderHomeBanner();
      }
    });

    // Global modal close + hint menu outside click
    document.addEventListener('click', function (e) {
      var closeBtn = e.target.closest('[data-close-modal]');
      if (closeBtn) {
        closeModal(closeBtn.getAttribute('data-close-modal'));
        return;
      }
      if (
        e.target.classList.contains('modal-backdrop') &&
        e.target.id !== 'modal-win' &&
        e.target.id !== 'modal-wager-fail' &&
        e.target.id !== 'modal-ceremony' &&
        e.target.id !== 'modal-onboarding'
      ) {
        closeModal(e.target.id);
        return;
      }

      var hm = $('hint-menu');
      if (hm && hm.classList.contains('open')) {
        if (!e.target.closest('#hint-menu') && !e.target.closest('#btn-hint-toggle')) {
          Game().closeHintMenu();
        }
      }
    });

    // Stages list (on #screen-map)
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
          activeStageChipId = stId;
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
        if (!collapsedStages[id]) {
          activeStageChipId = id;
          renderStageChips();
        }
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
        returnScreen = 'map';
        Game().openCampaignLevel(lvl);
      }
    });

    // Hidden Admin Panel trigger (5 taps on logo)
    $('logo-title').addEventListener('click', function () {
      if (!State.isAdmin()) return;
      logoTapCount++;
      if (logoTapResetId) clearTimeout(logoTapResetId);
      if (logoTapCount >= 5) {
        logoTapCount = 0;
        Modals().renderAdminModal();
        openModal('modal-admin');
      } else {
        logoTapResetId = setTimeout(function () { logoTapCount = 0; }, 2500);
      }
    });

    window.addEventListener('resize', function () {
      Game().updateGridSize();
      if (currentScreen === 'home' && FX) FX.startAmbientBg(true);
    });
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(function () { Game().updateGridSize(); });
      resizeObserver.observe($('grid-wrap'));
    }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        Game().saveDraftNow();
        if (Vocab && typeof Vocab.flushCloudSync === 'function') Vocab.flushCloudSync();
      }
    });
  }

  // ==================== SHARED UI BRIDGE ====================
  window.CROSSLY.UI = {
    $: $,
    formatHMS: formatHMS,
    formatMS: formatMS,
    showToast: showToast,
    haptic: haptic,
    playSfx: playSfx,
    applyVisualStyle: applyVisualStyle,
    updateCoinDisplays: updateCoinDisplays,
    updateProfileBadge: updateProfileBadge,
    openModal: openModal,
    closeModal: closeModal,
    showScreen: showScreen,
    getCurrentScreen: function () { return currentScreen; },
    setReturnScreen: function (scr) { returnScreen = scr; },
    getReturnScreen: function () { return returnScreen; },
    renderHome: renderHome,
    renderMap: renderMap,
    renderHomeBanner: renderHomeBanner,
    renderMascotHero: renderMascotHero,
    triggerMascotWink: triggerMascotWink,
    updateLobbyRailBadges: updateLobbyRailBadges,
    resetStagesInit: function () { stagesInitDone = false; },
    triggerAddToHomeScreen: triggerAddToHomeScreen,
    handleIncomingStartParam: handleIncomingStartParam,
    getIncomingDuelData: function () { return incomingDuelData; },
    setIncomingDuelData: function (d) { incomingDuelData = d; },
    buildDailyShareText: buildDailyShareText,
    copyResultText: copyResultText,
    shareResultText: shareResultText,
    updatePlatformNavigation: updatePlatformNavigation,
    setLastRenderedDateKey: function (dk) { lastRenderedDateKey = dk; }
  };

  // ==================== PLATFORM / TELEGRAM SDK ASYNC INIT ====================
  function initTelegramSDK() {
    if (!Platform) return;
    Platform.init({
      onReady: function () {
        syncPlatformColors();
        updatePlatformNavigation();
        handleIncomingStartParam();
        renderHomeBanner();
        Platform.checkHomeScreenStatus(function (status) {
          if (status === 'added') {
            var hs = State.get().homeScreen;
            if (hs && !hs.added) {
              hs.added = true;
              State.save();
              renderHomeBanner();
            }
          }
        });
        State.mergeWithCloud(function () {
          applyVisualStyle();
          updateProfileBadge();
          if (currentScreen === 'home') renderHome(true);
          else if (currentScreen === 'map') renderMap();
        });
        if (Vocab && typeof Vocab.mergeWithCloud === 'function') {
          Vocab.mergeWithCloud(function () {
            updateProfileBadge();
            var profModal = $('modal-profile');
            if (profModal && profModal.classList.contains('open')) {
              Modals().renderProfileModal();
            }
          });
        }
      },
      onViewport: function () {
        requestAnimationFrame(function () { Game().updateGridSize(); });
      },
      onHomeScreenAdded: onHomeScreenConfirmed
    });
  }

  window.CROSSLY.initTelegramSDK = initTelegramSDK;

  function registerServiceWorker() {
    try {
      if (!('serviceWorker' in navigator)) return;
      var proto = window.location && window.location.protocol;
      var host = window.location && window.location.hostname;
      var allowed = (proto === 'https:') || (host === 'localhost') || (host === '127.0.0.1');
      if (!allowed) return;
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(function () {});
    } catch (e) {}
  }

  // ==================== BOOT ====================
  function boot() {
    try {
      applyVisualStyle();
      bindStaticIcons();
      bindEvents();
      Modals().bindModalEvents();
      Game().bindGameEvents();
      Game().syncGameSoundButton();

      var streakStatus = State.checkDailyStreakExpiry();
      handleIncomingStartParam();
      showScreen('home');
      startMainTimer();

      var startedAt = typeof window.__CROSSLY_SPLASH_TS === 'number' ? window.__CROSSLY_SPLASH_TS : Date.now();
      var elapsed = Date.now() - startedAt;
      var remainingSplash = Math.max(0, SPLASH_MIN_MS - elapsed);

      requestAnimationFrame(function () {
        setTimeout(function () { hideSplash(false); }, remainingSplash);
      });

      var afterSplashDelay = remainingSplash + 320;
      if (streakStatus === 'shield_used') {
        setTimeout(function () {
          showToast('Щит серии сработал и сохранил ваш 7-дневный календарь!', 3200);
        }, afterSplashDelay + 220);
      }

      if (!State.isOnboardingSeen() && State.get().completed.length === 0 && !incomingDuelData) {
        setTimeout(function () { Modals().openOnboarding(0); }, afterSplashDelay);
      }

      if (Platform && typeof Platform.applySafeAreaInsets === 'function') {
        Platform.applySafeAreaInsets();
      }
      initTelegramSDK();
      registerServiceWorker();
    } catch (err) {
      hideSplash(true);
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
