(function () {
  'use strict';
  window.CROSSLY = window.CROSSLY || {};

  var Platform = window.CROSSLY.Platform;
  var Icons = window.CROSSLY.Icons;
  var Mascot = window.CROSSLY.Mascot;
  var FX = window.CROSSLY.FX;
  var Dict = window.CROSSLY.Dict;
  var Generator = window.CROSSLY.Generator;
  var State = window.CROSSLY.State;
  var Achievements = window.CROSSLY.Achievements;
  var AudioFX = window.CROSSLY.Audio;
  var Quests = window.CROSSLY.Quests;
  var Vocab = window.CROSSLY.Vocab;

  function $(id) { return document.getElementById(id); }

  // Navigation & UI state
  var currentScreen = 'home';
  var returnScreen = 'home';
  var collapsedStages = {};
  var stagesInitDone = false;
  var activeStageChipId = 1;
  var activeShopTab = 'palettes';
  var shopPreview = { palette: 'graphite', tile: 'classic', font: 'standard' };
  var activeProfileTab = 'stats';
  var vocabFilter = 'learned';
  var vocabQuery = '';
  var mainTimerId = null;
  var toastTimerId = null;
  var logoTapCount = 0;
  var logoTapResetId = null;
  var adminResetArmed = false;
  var lastRenderedDateKey = '';
  var startParamHandled = false;
  var incomingDuelData = null;
  var mascotWinkTimer = null;

  // Onboarding state
  var onboardStep = 0;
  var onboardTouchX = 0;

  // Clue bar swipe state
  var clueTouchX = 0;
  var clueTouchY = 0;
  var clueSwipedRecently = 0;

  // Active game state
  var currentPuzzle = null;
  var userGrid = [];
  var lockedGrid = [];
  var countedWords = {};
  var wordHadErrorMap = {};
  var cellEls = {};
  var activeWordIdx = 0;
  var activeCell = [0, 0];
  var usedHint = false;
  var levelErrors = 0;
  var wagerLives = 3;
  var goldCellClaimed = false;
  var goldCellSpoiled = false;
  var puzzleSolved = false;
  var draftSaveTimer = null;
  var wagerExitArmed = 0;
  var skippedLockedQueue = [];
  var SKIP_TTL_MS = 2500;
  var pendingWrongClear = null;

  // Timer for Daily / Archive / Duel modes
  var modeElapsedSec = 0;
  var modeTickId = null;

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
    if (!dot || !Achievements) return;
    dot.classList.toggle('show', Achievements.getUnclaimedCount() > 0);
  }

  // ==================== PLATFORM NAVIGATION (BACK BUTTON + WAGER PROTECTION) ====================
  var MODAL_IDS = [
    'modal-admin',
    'modal-clues',
    'modal-archive',
    'modal-duel',
    'modal-invite',
    'modal-daily-gift',
    'modal-quests',
    'modal-daily-puzzle',
    'modal-settings',
    'modal-profile',
    'modal-shop',
    'modal-wager',
    'modal-wager-fail',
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

    var protectWager = !!(onGame && currentPuzzle && currentPuzzle.isWager && !puzzleSolved && wagerLives > 0);
    Platform.setClosingConfirmation(protectWager);

    var openModalId = getTopOpenModalId();
    if (openModalId) {
      Platform.setBackButton(true, function () {
        if (openModalId === 'modal-onboarding') {
          finishOnboarding();
        } else if (openModalId === 'modal-win' || openModalId === 'modal-wager-fail') {
          closeModal(openModalId);
          showScreen('home');
        } else {
          closeModal(openModalId);
        }
      });
    } else if (onGame) {
      Platform.setBackButton(true, function () {
        handleGameBack();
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
    if (id === 'modal-win' && FX) FX.stopConfetti();
    updatePlatformNavigation();
  }

  function closeHintMenu() {
    var hm = $('hint-menu');
    if (hm) hm.classList.remove('open');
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
        renderDuelModal();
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
        size: 158,
        showCloud: true,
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

  function updateLobbyRailBadges() {
    var s = State.get();
    var total = Dict.TOTAL_LEVELS;
    var doneCount = s.completed.length;

    // 1. Left: Daily Gift
    var dSt = State.getDailyStatus();
    var giftBtn = $('rail-gift');
    var giftBadge = $('rail-gift-badge');
    if (giftBtn && giftBadge) {
      giftBtn.classList.toggle('highlight', dSt.canClaim);
      giftBtn.classList.remove('done');
      if (dSt.canClaim) {
        giftBadge.className = 'rail-badge alert';
        giftBadge.textContent = '+' + dSt.rewardAmount;
      } else {
        giftBadge.className = 'rail-badge empty';
        giftBadge.textContent = '';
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
        qBadge.className = 'rail-badge alert';
        qBadge.textContent = '+' + qSt.reward;
      } else if (qSt.claimed) {
        qBadge.className = 'rail-badge ok';
        qBadge.innerHTML = Icons.svgIcon('check', 10);
      } else {
        qBadge.className = 'rail-badge';
        qBadge.textContent = qSt.doneCount + '/' + qSt.total;
      }
    }

    // 3. Left: Invite Friends
    var inv = State.getInviteStatus();
    var iBtn = $('rail-invite');
    var iBadge = $('rail-invite-badge');
    if (iBtn && iBadge) {
      iBtn.classList.toggle('highlight', inv.canClaimBonus);
      if (inv.canClaimBonus) {
        iBadge.className = 'rail-badge alert';
        iBadge.textContent = '+' + inv.reward;
      } else if (inv.left > 0 && inv.cooldownMs > 0) {
        iBadge.className = 'rail-badge';
        iBadge.innerHTML = Icons.svgIcon('clock', 10);
      } else {
        iBadge.className = 'rail-badge';
        iBadge.textContent = inv.sent + '/' + inv.max;
      }
    }

    // Center compact "Уровни" badge
    var lvlCount = $('btn-levels-count');
    if (lvlCount) {
      lvlCount.textContent = doneCount + '/' + total;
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
        dpBadge.className = 'rail-badge ok';
        dpBadge.innerHTML = Icons.svgIcon('check', 10);
      } else {
        dpBadge.className = 'rail-badge alert';
        dpBadge.textContent = '7×7';
      }
    }

    // 5. Right: Wager Mode
    var ws = State.getWagerStatus();
    var wBtn = $('rail-wager');
    var wBadge = $('rail-wager-badge');
    if (wBtn && wBadge) {
      wBtn.classList.toggle('highlight', ws.canPlay);
      if (ws.canPlay) {
        wBadge.className = 'rail-badge';
        wBadge.textContent = ws.leftToday + '/' + ws.maxPerDay;
      } else if (ws.reason === 'cooldown') {
        wBadge.className = 'rail-badge';
        wBadge.innerHTML = Icons.svgIcon('clock', 10);
      } else {
        wBadge.className = 'rail-badge';
        wBadge.textContent = '0/' + ws.maxPerDay;
      }
    }

    // 6. Right: Duel
    var dBadge = $('rail-duel-badge');
    if (dBadge) {
      dBadge.className = 'rail-badge';
      dBadge.textContent = '+' + State.ECONOMY.duelWinBonus;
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
      openCampaignLevel(nextLvl);
    };

    renderMascotHero(!!keepSpeech, 'happy');
    updateLobbyRailBadges();
    renderHomeBanner();
    if (FX) FX.startAmbientBg(false);
  }

  // ==================== MODAL: DAILY GIFT (7 DAYS + SHIELD) ====================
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
      ? '<button type="button" id="btn-claim-daily" class="btn-cta" style="height:42px;font-size:14px">Забрать +' + st.rewardAmount + ' ' + Icons.coinSVG(14) + '</button>'
      : '';

    var shieldBtnDisabled = shields >= maxSh ? ' disabled' : '';
    var shieldBtnText = shields >= maxSh
      ? 'Макс.'
      : 'Купить ' + State.ECONOMY.shieldCost + ' ' + Icons.coinSVG(13);

    card.innerHTML =
      '<div class="daily-top">' +
        '<div class="daily-title-wrap">' +
          '<div class="daily-ico-box">' + Icons.svgIcon('gift', 18) + '</div>' +
          '<div>' +
            '<div class="daily-title">Календарь наград</div>' +
            '<div id="daily-sub-text" class="daily-sub">' + subText + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="week-badge">Неделя ' + st.weekNum + '</div>' +
      '</div>' +
      '<div class="daily-days">' + daysHtml + '</div>' +
      claimBtnHtml +
      '<div class="daily-bottom">' +
        '<div class="shield-info">' + Icons.svgIcon('shield', 15) + ' Щит серии: <strong>' + shields + '/' + maxSh + '</strong></div>' +
        '<div class="daily-btns">' +
          '<button type="button" id="btn-buy-shield" class="btn-mini"' + shieldBtnDisabled + '>' + shieldBtnText + '</button>' +
        '</div>' +
      '</div>';

    var claimBtn = $('btn-claim-daily');
    if (claimBtn) {
      claimBtn.onclick = function () {
        var origin = claimBtn;
        var res = State.claimDailyReward();
        if (!res) return;
        haptic('ok');
        playSfx('playCoin');
        updateCoinDisplays('pop', origin);
        triggerMascotWink('Монеты в копилке!');
        renderDailyCard();
        updateLobbyRailBadges();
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

  // ==================== MODAL: 3 DAILY QUESTS + CHEST (+35) ====================
  function renderQuestsModal() {
    var box = $('quests-modal-body');
    if (!box || !Quests) return;
    var q = Quests.getTodayQuests();
    var pct = Math.round((q.doneCount / q.total) * 100);

    var rowsHtml = '';
    for (var i = 0; i < q.items.length; i++) {
      var it = q.items[i];
      rowsHtml +=
        '<div class="quest-row' + (it.done ? ' done' : '') + '">' +
          '<div class="quest-row-left">' +
            Icons.svgIcon(it.done ? 'check' : it.icon, 16) +
            '<span class="quest-row-title">' + it.title + '</span>' +
          '</div>' +
          '<span class="quest-row-prog">' + it.current + '/' + it.target + '</span>' +
        '</div>';
    }

    var chestBlock = '';
    if (q.canClaimChest) {
      chestBlock =
        '<button type="button" class="btn-cta" data-claim-chest="1">' +
          Icons.svgIcon('chest', 16) + ' Открыть сундук дня (+' + q.reward + ' ' + Icons.coinSVG(14) + ')' +
        '</button>';
    } else if (q.claimed) {
      chestBlock =
        '<div class="wager-note" style="text-align:center;color:var(--ok);font-weight:700">' +
          Icons.svgIcon('check', 14) + ' Сундук дня уже собран! Новые задания появятся в 00:00.' +
        '</div>';
    } else {
      chestBlock =
        '<div class="wager-note">Выполните все 3 задания за сегодня, чтобы открыть <strong>Сундук дня на +' + q.reward + ' ' + Icons.coinSVG(12) + '</strong>.</div>';
    }

    box.innerHTML =
      '<div class="vocab-bar-wrap">' +
        '<span>Прогресс дня: <strong>' + q.doneCount + ' / ' + q.total + '</strong></span>' +
        '<span>' + pct + '%</span>' +
      '</div>' +
      '<div class="progress-track" style="margin-top:0"><div class="progress-fill" style="width:' + pct + '%"></div></div>' +
      rowsHtml +
      chestBlock;
  }

  // ==================== MODAL: DAILY CROSSWORD + ARCHIVE ====================
  function renderDailyPuzzleCard() {
    var card = $('daily-puzzle-card');
    if (!card) return;
    var dp = State.getDailyPuzzleStatus();
    lastRenderedDateKey = dp.dateKey;

    var streakHtml = dp.streak > 0
      ? '<span class="dp-streak">' + Icons.svgIcon('flame', 12) + ' Серия: ' + dp.streak + ' дн.</span>'
      : '<span class="week-badge">Общий 7×7</span>';

    var statusHtml = '';
    var primaryBtnHtml = '';

    if (dp.done) {
      var starTag = dp.clean ? ' ' + Icons.svgIcon('star', 13) : '';
      statusHtml =
        '<div class="reward-list">' +
          '<div class="reward-row"><span>Статус</span><span class="reward-val" style="color:var(--ok)">Пройдено' + starTag + '</span></div>' +
          '<div class="reward-row"><span>Ваше время</span><span class="reward-val">' + Icons.svgIcon('clock', 14) + ' ' + formatMS(dp.timeSec) + '</span></div>' +
          '<div class="reward-row"><span>Новый кроссворд через</span><span class="reward-val" id="dp-next-timer">' + formatHMS(dp.msUntilNext) + '</span></div>' +
        '</div>';
      primaryBtnHtml =
        '<button type="button" id="btn-dp-share" class="btn-cta">' +
          Icons.svgIcon('share', 16) + ' Поделиться результатом' +
        '</button>';
    } else {
      statusHtml =
        '<div class="reward-list">' +
          '<div class="reward-row"><span>За прохождение</span><span class="reward-val">+' + State.ECONOMY.dailyPuzzleReward + ' ' + Icons.coinSVG(14) + '</span></div>' +
          '<div class="reward-row"><span>Чистая победа ' + Icons.svgIcon('star', 13) + '</span><span class="reward-val">+' + State.ECONOMY.dailyPuzzleCleanBonus + ' ' + Icons.coinSVG(14) + '</span></div>' +
        '</div>';
      primaryBtnHtml =
        '<button type="button" id="btn-dp-play" class="btn-cta">' +
          Icons.svgIcon('play', 15) + ' Играть сегодня' +
        '</button>';
    }

    card.innerHTML =
      '<div class="dp-top">' +
        '<div class="dp-left">' +
          '<div class="dp-ico' + (dp.done ? ' done' : '') + '">' + Icons.svgIcon(dp.done ? 'check' : 'calendar', 19) + '</div>' +
          '<div>' +
            '<div class="dp-title">' + dp.dateRu + '</div>' +
            '<div class="dp-sub">Один кроссворд для всех игроков</div>' +
          '</div>' +
        '</div>' +
        streakHtml +
      '</div>' +
      statusHtml +
      '<div class="dp-modal-actions">' +
        primaryBtnHtml +
        '<button type="button" id="btn-open-archive" class="btn-secondary">' +
          Icons.svgIcon('archive', 15) + ' Архив прошлых дней (' + State.ECONOMY.archiveDays + ' дн.)' +
        '</button>' +
      '</div>';

    var archBtn = $('btn-open-archive');
    if (archBtn) {
      archBtn.onclick = function () {
        closeModal('modal-daily-puzzle');
        renderArchiveModal();
        openModal('modal-archive');
      };
    }

    var playBtn = $('btn-dp-play');
    if (playBtn) {
      playBtn.onclick = function () {
        closeModal('modal-daily-puzzle');
        returnScreen = 'home';
        openDailyPuzzle();
      };
    }

    var shareBtn = $('btn-dp-share');
    if (shareBtn) {
      shareBtn.onclick = function () {
        var puz = Generator.buildDailyPuzzle(dp.dateKey, false);
        var txt = buildDailyShareText(puz, dp.timeSec, dp.clean, dp.streak);
        shareResultText(txt);
      };
    }
  }

  // ==================== ARCHIVE MODAL (21 PAST DAILY CROSSWORDS) ====================
  function renderArchiveModal() {
    var days = State.getPastDateKeys(State.ECONOMY.archiveDays);
    var cost = State.ECONOMY.archiveUnlockCost;
    var rew = State.ECONOMY.archiveReward;

    var gridHtml = '';
    for (var i = 0; i < days.length; i++) {
      var dk = days[i];
      var done = State.isDailyPuzzleDone(dk);
      var open = State.isArchiveUnlocked(dk);
      var cls = 'arch-card' + (done ? ' done' : (open ? ' open' : ''));
      var stateHtml = done
        ? Icons.svgIcon('check', 12) + ' Пройден'
        : (open
          ? Icons.svgIcon('play', 11) + ' Играть'
          : Icons.svgIcon('lock', 11) + ' ' + cost + ' ' + Icons.coinSVG(11));

      gridHtml +=
        '<button type="button" class="' + cls + '" data-arch-day="' + dk + '">' +
          '<div class="arch-date">' + State.formatDateShort(dk) + '</div>' +
          '<div class="arch-state">' + stateHtml + '</div>' +
        '</button>';
    }

    $('archive-body').innerHTML =
      '<div class="wager-note">Пропущенные «Кроссворды дня» за последние ' + days.length + ' дней. Открытие стоит <strong>' + cost + ' ' + Icons.coinSVG(12) + '</strong>, а прохождение приносит <strong>+' + rew + ' ' + Icons.coinSVG(12) + '</strong> (+' + State.ECONOMY.archiveCleanBonus + ' за чистую победу).</div>' +
      '<div class="archive-grid">' + gridHtml + '</div>';
  }

  function handleArchiveDayClick(dateKey) {
    if (State.isDailyPuzzleDone(dateKey)) {
      closeModal('modal-archive');
      returnScreen = 'home';
      var pDone = Generator.buildDailyPuzzle(dateKey, true);
      startPuzzle(pDone);
      return;
    }
    if (!State.isArchiveUnlocked(dateKey)) {
      var r = State.unlockArchiveDay(dateKey);
      if (!r.ok) {
        haptic('err');
        playSfx('playError');
        updateCoinDisplays('shake');
        showToast('Недостаточно монет (нужно ' + State.ECONOMY.archiveUnlockCost + ')');
        return;
      }
      haptic('ok');
      playSfx('playCoin');
      updateCoinDisplays('pop');
      showToast('Кроссворд за ' + State.formatDateRu(dateKey) + ' открыт!');
    }
    closeModal('modal-archive');
    returnScreen = 'home';
    var puz = Generator.buildDailyPuzzle(dateKey, true);
    startPuzzle(puz);
  }

  // ==================== DUEL WITH FRIEND MODAL ====================
  function renderDuelModal() {
    var html = '';
    if (incomingDuelData) {
      var d = incomingDuelData;
      html +=
        '<div class="wager-limit-banner locked">' +
          '<div class="wager-limit-left">' +
            '<div class="wager-limit-title">Вас вызвали на дуэль (' + d.size + '×' + d.size + ')!</div>' +
            '<div class="wager-limit-sub">Побейте время друга — <strong>' + formatMS(d.targetSec) + '</strong> — и заберите +' + State.ECONOMY.duelWinBonus + ' монет.</div>' +
          '</div>' +
          '<button type="button" class="btn-mini primary" data-accept-duel="1">Принять</button>' +
        '</div>';
    }

    html +=
      '<div class="wager-note">Решите случайный кроссворд на время без подсказок и отправьте ссылку другу. У него откроется <strong>точно такая же сетка</strong> с вашим временем как целью!</div>' +
      '<div class="wager-tier">' +
        '<div>' +
          '<div class="shop-name">Блиц-дуэль · 6×6</div>' +
          '<div class="shop-desc">Быстрый раунд на скорость (1–2 мин)</div>' +
        '</div>' +
        '<button type="button" class="shop-action buy" data-create-duel="6">' + Icons.svgIcon('play', 12) + ' Старт</button>' +
      '</div>' +
      '<div class="wager-tier">' +
        '<div>' +
          '<div class="shop-name">Классическая дуэль · 7×7</div>' +
          '<div class="shop-desc">Плотная сетка для серьёзного вызова</div>' +
        '</div>' +
        '<button type="button" class="shop-action buy" data-create-duel="7">' + Icons.svgIcon('play', 12) + ' Старт</button>' +
      '</div>';

    $('duel-body').innerHTML = html;
  }

  function startNewDuel(size) {
    incomingDuelData = null;
    returnScreen = 'home';
    closeModal('modal-duel');
    var puz = Generator.buildDuelPuzzle(size);
    startPuzzle(puz);
  }

  function acceptIncomingDuel() {
    if (!incomingDuelData) return;
    var d = incomingDuelData;
    incomingDuelData = null;
    returnScreen = 'home';
    closeModal('modal-duel');
    var puz = Generator.buildDuelPuzzle(d.size, d.seed, d.targetSec, d.duelKey);
    startPuzzle(puz);
  }

  // ==================== INVITE FRIEND (STARTAPP + COIN BONUS) ====================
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
          updateCoinDisplays('pop', tgBtn);
          triggerMascotWink('Спасибо за приглашение!');
          playSfx('playCoin');
          haptic('ok');
          updateLobbyRailBadges();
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
          updateCoinDisplays('pop', copyBtn);
          triggerMascotWink('Ссылка готова — делись!');
          playSfx('playCoin');
          haptic('ok');
          updateLobbyRailBadges();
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
    var effectsOn = set.effects !== false;
    var hs = State.get().homeScreen || {};
    var canHome = Platform && Platform.supportsHomeScreen();

    var homeRowHtml = '';
    if (canHome) {
      var hsAction = hs.bonusClaimed
        ? '<span class="shop-action active-tag">' + Icons.svgIcon('check', 13) + ' Добавлено</span>'
        : '<button type="button" class="btn-mini primary" data-settings-home="1">+' + State.ECONOMY.homeScreenBonus + ' ' + Icons.coinSVG(12) + '</button>';
      homeRowHtml =
        '<div class="settings-row">' +
          '<div class="settings-left">' +
            '<div class="settings-ico">' + Icons.svgIcon('homeAdd', 18) + '</div>' +
            '<div>' +
              '<div class="settings-title">Ярлык на экран</div>' +
              '<div class="settings-sub">Быстрый запуск CROSSLY с телефона</div>' +
            '</div>' +
          '</div>' +
          hsAction +
        '</div>';
    }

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
      '<div class="settings-row">' +
        '<div class="settings-left">' +
          '<div class="settings-ico">' + Icons.svgIcon('sparkles', 18) + '</div>' +
          '<div>' +
            '<div class="settings-title">Анимация фона</div>' +
            '<div class="settings-sub">Снежинки и звёзды в главном меню</div>' +
          '</div>' +
        '</div>' +
        '<button type="button" class="switch-btn' + (effectsOn ? ' on' : '') + '" data-toggle-setting="effects" role="switch" aria-checked="' + effectsOn + '" aria-label="Анимация фона"></button>' +
      '</div>' +
      homeRowHtml +
      '<button type="button" class="btn-secondary" data-replay-onboard="1">' +
        Icons.svgIcon('help', 16) + ' Показать обучение' +
      '</button>' +
      '<div class="settings-footer">CROSSLY · v8.3.1</div>';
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
        title: 'Звезда и золотые клетки',
        desc: 'Проходите уровни без подсказок (и не более 2 ошибок) ради золотой звезды, а золотая клетка даёт мгновенные монеты при решении с первой попытки.',
        visual:
          '<div class="ob-demo-badges">' +
            '<div class="ob-badge-box">' + Icons.svgIcon('star', 18) + ' Чисто</div>' +
            '<div class="ob-badge-box">+Бонус ' + Icons.coinSVG(17) + '</div>' +
          '</div>'
      },
      {
        title: 'Кроссворд дня и Дуэли',
        desc: 'Выполняйте 3 задания дня ради сундука, бросайте друзьям вызов на скорость в Дуэли и удваивайте монеты в «Вызове на ставку».',
        visual:
          '<div class="ob-demo-badges">' +
            '<div class="ob-badge-box">' + Icons.svgIcon('swords', 18) + ' Дуэль</div>' +
            '<div class="ob-badge-box">' + Icons.svgIcon('chest', 18) + ' +35 ' + Icons.coinSVG(15) + '</div>' +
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

  // ==================== LIVE 1-SECOND TIMER ====================
  function startMainTimer() {
    if (mainTimerId) clearInterval(mainTimerId);
    mainTimerId = setInterval(function () {
      var today = State.getLocalDateKey();

      if (lastRenderedDateKey && today !== lastRenderedDateKey) {
        if (currentScreen === 'home') updateLobbyRailBadges();
      }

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
          renderDailyCard();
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

  // ==================== PROFILE MODAL (2 TABS: STATS/ACH + ERUDITE DICTIONARY) ====================
  function renderProfileModal() {
    var tabs = document.querySelectorAll('[data-profile-tab]');
    for (var t = 0; t < tabs.length; t++) {
      tabs[t].classList.toggle('active', tabs[t].getAttribute('data-profile-tab') === activeProfileTab);
    }

    if (activeProfileTab === 'vocab') {
      renderVocabTab();
      return;
    }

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

  function renderVocabTab() {
    var summary = Vocab ? Vocab.getVocabSummary() : { learnedCount: 0, totalCount: 0, learnedMap: {}, catalog: [] };
    var pct = summary.totalCount > 0 ? Math.round((summary.learnedCount / summary.totalCount) * 100) : 0;

    $('profile-body').innerHTML =
      '<div class="vocab-head">' +
        '<div class="vocab-bar-wrap">' +
          '<span>Собрано слов: <strong>' + summary.learnedCount + ' / ' + summary.totalCount + '</strong></span>' +
          '<span>' + pct + '%</span>' +
        '</div>' +
        '<div class="progress-track" style="margin-top:0"><div class="progress-fill" style="width:' + pct + '%"></div></div>' +
        '<div class="vocab-search-row">' +
          '<div class="vocab-search-box">' +
            Icons.svgIcon('search', 14) +
            '<input id="vocab-search-input" type="text" placeholder="Поиск слова или темы..." value="' + vocabQuery.replace(/"/g, '&quot;') + '">' +
          '</div>' +
          '<button type="button" class="vocab-filter-btn' + (vocabFilter === 'learned' ? ' active' : '') + '" data-vocab-filter="learned">Открытые</button>' +
          '<button type="button" class="vocab-filter-btn' + (vocabFilter === 'all' ? ' active' : '') + '" data-vocab-filter="all">Все</button>' +
        '</div>' +
      '</div>' +
      '<div id="vocab-list" class="vocab-list"></div>';

    renderVocabListOnly(summary);

    var inp = $('vocab-search-input');
    if (inp) {
      inp.oninput = function () {
        vocabQuery = inp.value || '';
        renderVocabListOnly(summary);
      };
    }
  }

  function renderVocabListOnly(summary) {
    var listEl = $('vocab-list');
    if (!listEl) return;
    var q = vocabQuery.trim().toLowerCase().replace(/ё/g, 'е');
    var cat = summary.catalog;
    var map = summary.learnedMap;
    var matched = [];

    for (var i = 0; i < cat.length; i++) {
      var it = cat[i];
      var isOpen = !!map[it.w];
      if (vocabFilter === 'learned' && !isOpen) continue;
      if (q) {
        var hay = (it.w + ' ' + it.tag + ' ' + (isOpen ? it.c : '')).toLowerCase().replace(/ё/g, 'е');
        if (hay.indexOf(q) === -1) continue;
      }
      matched.push({ item: it, open: isOpen });
      if (matched.length >= 80) break;
    }

    if (matched.length === 0) {
      listEl.innerHTML = '<div class="vocab-empty">' +
        (vocabFilter === 'learned' && summary.learnedCount === 0
          ? 'Отгадайте первые слова в кроссвордах, чтобы пополнить Словарь эрудита.'
          : 'Ничего не найдено по запросу.') +
        '</div>';
      return;
    }

    var html = '';
    for (var j = 0; j < matched.length; j++) {
      var m = matched[j];
      if (m.open) {
        html +=
          '<div class="vocab-item">' +
            '<div class="vocab-item-top">' +
              '<span class="vocab-word">' + m.item.w + '</span>' +
              '<span class="vocab-tag">' + m.item.tag + '</span>' +
            '</div>' +
            '<div class="vocab-clue">' + m.item.c + '</div>' +
          '</div>';
      } else {
        var masked = m.item.w.charAt(0) + ' • '.repeat(Math.max(1, m.item.w.length - 1)).trim();
        html +=
          '<div class="vocab-item locked">' +
            '<div class="vocab-item-top">' +
              '<span class="vocab-word">' + masked + ' (' + m.item.w.length + ')</span>' +
              '<span class="vocab-tag">' + m.item.tag + '</span>' +
            '</div>' +
            '<div class="vocab-clue">Слово ещё не отгадано</div>' +
          '</div>';
      }
    }
    if (matched.length >= 80) {
      html += '<div class="vocab-empty">Показаны первые 80 слов. Уточните запрос в поиске.</div>';
    }
    listEl.innerHTML = html;
  }

  // ==================== SHOP MODAL (3 TABS + LIVE TRY-ON PREVIEW) ====================
  function resetShopPreviewToEquipped() {
    var s = State.get();
    shopPreview.palette = s.palette || 'graphite';
    shopPreview.tile = s.tileStyle || 'classic';
    shopPreview.font = s.fontStyle || 'standard';
  }

  function renderShopPreview() {
    var wrap = $('shop-preview-wrap');
    if (!wrap) return;
    var s = State.get();
    var isPreviewUnowned =
      s.ownedPalettes.indexOf(shopPreview.palette) === -1 ||
      s.ownedTiles.indexOf(shopPreview.tile) === -1 ||
      s.ownedFonts.indexOf(shopPreview.font) === -1;

    var pillHtml = isPreviewUnowned
      ? '<span class="preview-pill">Примерка</span>'
      : '<span>Ваш текущий стиль</span>';

    wrap.innerHTML =
      '<div class="shop-preview-stage" data-palette="' + shopPreview.palette + '" data-tile="' + shopPreview.tile + '" data-font="' + shopPreview.font + '">' +
        '<div class="shop-preview-grid">' +
          '<div class="cell locked"><span class="cell-num">1</span><span class="cell-letter">С</span></div>' +
          '<div class="cell locked"><span class="cell-letter">Л</span></div>' +
          '<div class="cell active dir-h"><span class="cell-letter">О</span></div>' +
          '<div class="cell in-word"><span class="cell-letter">В</span></div>' +
          '<div class="cell in-word"><span class="cell-letter">О</span></div>' +
        '</div>' +
        '<div class="shop-preview-caption">' +
          pillHtml +
          '<span>Нажмите на стиль ниже для примерки</span>' +
        '</div>' +
      '</div>';
  }

  function renderShopModal() {
    var s = State.get();
    renderShopPreview();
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
        var isPrev = !active && shopPreview.palette === p.id;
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
          '<div class="shop-item' + (active ? ' selected' : '') + (isPrev ? ' previewing' : '') + '" data-shop-preview="palette:' + p.id + '">' +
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
        var tPrev = !tActive && shopPreview.tile === tl.id;
        var tBtn = tActive
          ? '<span class="shop-action active-tag">' + Icons.svgIcon('check', 13) + ' Выбрано</span>'
          : (tOwned
            ? '<button type="button" class="shop-action" data-shop-pick="tile:' + tl.id + '">Выбрать</button>'
            : '<button type="button" class="shop-action buy" data-shop-buy="tile:' + tl.id + ':' + tl.price + '">' + tl.price + ' ' + Icons.coinSVG(13) + '</button>');
        html +=
          '<div class="shop-item' + (tActive ? ' selected' : '') + (tPrev ? ' previewing' : '') + '" data-shop-preview="tile:' + tl.id + '">' +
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
        var fPrev = !fActive && shopPreview.font === fn.id;
        var fBtn = fActive
          ? '<span class="shop-action active-tag">' + Icons.svgIcon('check', 13) + ' Выбрано</span>'
          : (fOwned
            ? '<button type="button" class="shop-action" data-shop-pick="font:' + fn.id + '">Выбрать</button>'
            : '<button type="button" class="shop-action buy" data-shop-buy="font:' + fn.id + ':' + fn.price + '">' + fn.price + ' ' + Icons.coinSVG(13) + '</button>');
        html +=
          '<div class="shop-item' + (fActive ? ' selected' : '') + (fPrev ? ' previewing' : '') + '" data-shop-preview="font:' + fn.id + '">' +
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

  // ==================== WAGER MODAL (6/DAY + 2H COOLDOWN + 3 LIVES + FOCUSED MASCOT) ====================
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

    var focusedMascot = Mascot
      ? Mascot.renderPencilSVG({ size: 58, showCloud: false, mood: 'focused' })
      : '';

    var html =
      '<div class="wager-mascot-banner">' +
        focusedMascot +
        '<div class="wager-mascot-txt">Случайный кроссворд без подсказок и с <strong>3 правами на ошибку</strong>. На 3-й ошибке или при выходе до победы ставка сгорает.</div>' +
      '</div>' +
      '<div class="wager-limit-banner' + (!ws.canPlay ? ' locked' : '') + '">' +
        '<div class="wager-limit-left">' +
          '<div class="wager-limit-title">Осталось сегодня: ' + ws.leftToday + ' из ' + ws.maxPerDay + '</div>' +
          '<div class="wager-limit-sub">' + limitSub + '</div>' +
        '</div>' +
        '<div class="wager-limit-badge">' + limitBadge + '</div>' +
      '</div>';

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

  // ==================== ALL-CLUES DRAWER MODAL ====================
  function renderCluesModal() {
    if (!currentPuzzle) return;
    var acrossHtml = '';
    var downHtml = '';
    for (var i = 0; i < currentPuzzle.words.length; i++) {
      var wObj = currentPuzzle.words[i];
      var solved = isWordLocked(wObj);
      var isAct = (i === activeWordIdx);
      var cls = 'clue-row' + (isAct ? ' active' : '') + (solved ? ' solved' : '');
      var rightHtml = solved
        ? Icons.svgIcon('check', 14) + ' ' + wObj.word.length
        : wObj.word.length + ' б.';

      var rowHtml =
        '<button type="button" class="' + cls + '" data-jump-word="' + i + '">' +
          '<div class="clue-row-left">' +
            '<div class="clue-row-num">№' + wObj.num + '</div>' +
            '<div class="clue-row-txt">' + wObj.clue + '</div>' +
          '</div>' +
          '<div class="clue-row-right">' + rightHtml + '</div>' +
        '</button>';

      if (wObj.horiz) acrossHtml += rowHtml;
      else downHtml += rowHtml;
    }

    $('clues-body').innerHTML =
      (acrossHtml ? '<div class="clue-section-title">По горизонтали</div>' + acrossHtml : '') +
      (downHtml ? '<div class="clue-section-title">По вертикали</div>' + downHtml : '');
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
      flushPendingWrongClear();
      stopModeTick();
      if (FX) FX.stopConfetti();
      closeHintMenu();
      renderHome(false);
    } else if (name === 'map') {
      flushPendingWrongClear();
      stopModeTick();
      if (FX) {
        FX.stopConfetti();
        FX.stopAmbientBg();
      }
      closeHintMenu();
      renderMap();
    } else if (name === 'game') {
      if (FX) FX.stopAmbientBg();
    }
    updatePlatformNavigation();
  }

  // ==================== GAMEPLAY ====================
  function updateLevelProgressBar() {
    var fill = $('game-progress-fill');
    if (!fill || !currentPuzzle) return;
    var total = currentPuzzle.words.length || 1;
    var solved = 0;
    for (var i = 0; i < total; i++) {
      if (isWordLocked(currentPuzzle.words[i])) solved++;
    }
    fill.style.width = Math.round((solved / total) * 100) + '%';
  }

  function renderWagerLives(hurt) {
    var el = $('wager-lives');
    if (!el) return;
    if (!currentPuzzle || !currentPuzzle.isWager) {
      el.classList.remove('show');
      return;
    }
    el.classList.add('show');
    var maxL = State.ECONOMY.wagerMaxLives;
    var html = '';
    for (var i = 0; i < maxL; i++) {
      var alive = i < wagerLives;
      html += Icons.svgIcon(alive ? 'heart' : 'heartEmpty', 14, alive ? 'heart-on' : 'heart-off');
    }
    el.innerHTML = html;
    if (hurt) {
      el.classList.remove('hurt');
      void el.offsetWidth;
      el.classList.add('hurt');
      setTimeout(function () { el.classList.remove('hurt'); }, 380);
    }
  }

  function triggerWagerLost() {
    puzzleSolved = true;
    flushPendingWrongClear();
    closeHintMenu();
    updatePlatformNavigation();
    haptic('err');
    playSfx('playError');

    var sadMascot = Mascot
      ? '<div class="win-mascot-wrap">' + Mascot.renderPencilSVG({ size: 88, showCloud: false, mood: 'sad' }) + '</div>'
      : '<div class="win-ico" style="color:var(--danger);background:rgba(224,90,90,0.14)">' + Icons.svgIcon('heartEmpty', 28) + '</div>';

    $('wager-fail-body').innerHTML =
      '<div class="win-hero">' +
        sadMascot +
        '<h2 class="win-title">Жизни закончились</h2>' +
        '<div class="win-sub">Допущено 3 ошибки в режиме ставок — ставка ' + currentPuzzle.wagerTier.stake + ' монет сгорела.</div>' +
      '</div>' +
      '<div class="win-actions">' +
        '<button type="button" id="btn-wfail-map" class="btn-cta">В главное меню</button>' +
      '</div>';

    setTimeout(function () { openModal('modal-wager-fail'); }, 220);

    var mapBtn = $('btn-wfail-map');
    if (mapBtn) {
      mapBtn.onclick = function () {
        closeModal('modal-wager-fail');
        showScreen('home');
      };
    }
  }

  function showGoldFloat(r, c, amount) {
    var ref = cellEls[r + ',' + c];
    if (!ref) return;
    var rect = ref.root.getBoundingClientRect();
    var pop = document.createElement('div');
    pop.className = 'gold-float';
    pop.style.left = Math.round(rect.left + rect.width / 2) + 'px';
    pop.style.top = Math.round(rect.top) + 'px';
    pop.innerHTML = '+' + amount + ' ' + Icons.coinSVG(13);
    document.body.appendChild(pop);
    setTimeout(function () {
      if (pop.parentNode) pop.parentNode.removeChild(pop);
    }, 980);
  }

  function triggerBoardWinWave() {
    if (!currentPuzzle) return;
    var sz = currentPuzzle.size;
    for (var r = 0; r < sz; r++) {
      for (var c = 0; c < sz; c++) {
        var ref = cellEls[r + ',' + c];
        if (!ref) continue;
        var delay = (r + c) * 32;
        (function (el, ms) {
          el.classList.remove('cell-win-wave');
          el.style.setProperty('--win-delay', ms + 'ms');
          void el.offsetWidth;
          el.classList.add('cell-win-wave');
          setTimeout(function () {
            el.classList.remove('cell-win-wave');
            el.style.removeProperty('--win-delay');
          }, ms + 560);
        })(ref.root, delay);
      }
    }
  }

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

    levelErrors += 1;
    wordHadErrorMap[wObj.id] = true;
    State.breakCleanWordStreak();

    if (currentPuzzle.goldenCell && !goldCellClaimed && !goldCellSpoiled) {
      var gr = currentPuzzle.goldenCell[0], gc = currentPuzzle.goldenCell[1];
      for (var gi = 0; gi < wObj.cells.length; gi++) {
        if (wObj.cells[gi][0] === gr && wObj.cells[gi][1] === gc) {
          goldCellSpoiled = true;
          var gRef = cellEls[gr + ',' + gc];
          if (gRef) gRef.root.classList.add('collected');
          break;
        }
      }
    }

    if (currentPuzzle.isWager) {
      wagerLives = Math.max(0, wagerLives - 1);
      renderWagerLives(true);
      if (wagerLives <= 0) {
        triggerWagerLost();
        return true;
      }
    }

    var toClear;
    var targetCell;
    skippedLockedQueue = [];

    if (wrongCells.length === 1) {
      toClear = [wrongCells[0]];
      targetCell = wrongCells[0];
    } else {
      toClear = unlockedCells;
      targetCell = unlockedCells[0];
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

  function stopModeTick() {
    if (modeTickId) {
      clearInterval(modeTickId);
      modeTickId = null;
    }
  }

  function startModeTick() {
    stopModeTick();
    if (!currentPuzzle || puzzleSolved) return;
    if (!currentPuzzle.isDaily && !currentPuzzle.isArchive && !currentPuzzle.isDuel) return;
    modeTickId = setInterval(function () {
      if (!currentPuzzle || puzzleSolved || document.hidden) return;
      if (currentScreen !== 'game') return;
      modeElapsedSec += 1;
      var tEl = $('game-mode-timer');
      if (tEl) tEl.textContent = formatMS(modeElapsedSec);
    }, 1000);
  }

  function handleGameBack() {
    if (currentPuzzle && currentPuzzle.isWager && !puzzleSolved && wagerLives > 0) {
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
    showScreen(returnScreen === 'map' ? 'map' : 'home');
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
    var puzzle = Generator.buildDailyPuzzle(dp.dateKey, false);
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
    updateLobbyRailBadges();
    returnScreen = 'home';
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
    levelErrors = 0;
    wagerLives = State.ECONOMY.wagerMaxLives;
    goldCellClaimed = false;
    goldCellSpoiled = false;
    wagerExitArmed = 0;
    skippedLockedQueue = [];
    countedWords = {};
    wordHadErrorMap = {};
    modeElapsedSec = 0;
    stopModeTick();
    if (FX) FX.stopConfetti();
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
    } else if (puzzle.isArchive && puzzle.dailyDate) {
      draft = State.loadArchiveDraft(puzzle.dailyDate, puzzle.sig);
    } else if (!puzzle.isWager && !puzzle.isDuel && puzzle.level > 0) {
      draft = State.loadDraft(puzzle.level, puzzle.sig);
    }

    if (draft && Array.isArray(draft.userGrid)) {
      usedHint = !!draft.usedHint;
      levelErrors = Math.max(0, Math.floor(Number(draft.levelErrors) || 0));
      goldCellClaimed = !!draft.goldCellClaimed;
      goldCellSpoiled = !!draft.goldCellSpoiled;
      if (typeof draft.elapsedSec === 'number' && draft.elapsedSec > 0) {
        modeElapsedSec = Math.floor(draft.elapsedSec);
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
    var isAccentPill = !!(puzzle.isWager || puzzle.isDaily || puzzle.isArchive || puzzle.isDuel || puzzle.isThematic);
    pill.className = 'level-pill' + (isAccentPill ? ' thematic' : '');
    if (puzzle.isWager) {
      pill.innerHTML = Icons.svgIcon('flame', 14) + ' Ставка ' + puzzle.wagerTier.label + ' · ×2';
    } else if (puzzle.isDuel) {
      var targetPart = puzzle.duelTargetSec > 0 ? (' / ' + formatMS(puzzle.duelTargetSec)) : '';
      pill.innerHTML = Icons.svgIcon('swords', 14) + ' Дуэль · <span id="game-mode-timer">' + formatMS(modeElapsedSec) + '</span>' + targetPart;
    } else if (puzzle.isDaily) {
      pill.innerHTML = Icons.svgIcon('calendar', 14) + ' Дня · <span id="game-mode-timer">' + formatMS(modeElapsedSec) + '</span>';
    } else if (puzzle.isArchive) {
      pill.innerHTML = Icons.svgIcon('archive', 14) + ' ' + State.formatDateShort(puzzle.dailyDate) + ' · <span id="game-mode-timer">' + formatMS(modeElapsedSec) + '</span>';
    } else if (puzzle.isThematic && puzzle.theme) {
      pill.innerHTML = Icons.svgIcon(puzzle.theme.icon, 14) + ' Тема: ' + puzzle.theme.fullTitle;
    } else {
      pill.textContent = 'Уровень ' + puzzle.level + ' · ' + sz + '×' + sz;
    }

    $('btn-hint-toggle').style.display = (puzzle.isWager || puzzle.isDuel) ? 'none' : 'inline-flex';
    renderWagerLives(false);

    updateCoinDisplays();
    buildGridDOM();
    syncLockedWords(false, false);

    for (var ci = 0; ci < puzzle.words.length; ci++) {
      if (isWordLocked(puzzle.words[ci])) {
        countedWords[puzzle.words[ci].id] = true;
      }
    }
    updateLevelProgressBar();

    activeWordIdx = 0;
    for (var wi = 0; wi < puzzle.words.length; wi++) {
      if (!isWordLocked(puzzle.words[wi])) {
        activeWordIdx = wi;
        break;
      }
    }
    selectFirstEditableInWord(activeWordIdx, false);

    showScreen('game');
    startModeTick();
    updateGridSize();
    requestAnimationFrame(updateGridSize);
  }

  function buildGridDOM() {
    var gridEl = $('grid');
    var sz = currentPuzzle.size;
    gridEl.setAttribute('data-grid-size', String(sz));
    gridEl.innerHTML = '';
    cellEls = {};

    var gCell = currentPuzzle.goldenCell;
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
          var isGold = !!(gCell && gCell[0] === r && gCell[1] === c);
          cell.className = 'cell' + (isGold ? ' golden' + ((goldCellClaimed || goldCellSpoiled) ? ' collected' : '') : '');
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
    var newlySolvedWords = [];
    var waveWords = [];
    var anyWordHadErr = false;
    var gCell = currentPuzzle.goldenCell;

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
        var wErr = !!wordHadErrorMap[wObj.id];
        if (recordStats && !countedWords[wObj.id]) {
          countedWords[wObj.id] = true;
          newlySolvedWords.push(wObj.word);
          if (wErr) anyWordHadErr = true;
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

          if (recordStats && gCell && !goldCellClaimed && !goldCellSpoiled && lr === gCell[0] && lc === gCell[1] && !wErr) {
            goldCellClaimed = true;
            var gBonus = State.getGoldCellReward(currentPuzzle.size);
            State.recordGoldCellCollected(gBonus);
            updateCoinDisplays('pop', ref ? ref.root : null);
            if (ref) ref.root.classList.add('collected');
            showGoldFloat(lr, lc, gBonus);
            playSfx('playCoin');
          }
        }
        if (animateNew && hadUnlocked) {
          waveWords.push(wObj);
        }
      }
    }

    if (newlySolvedWords.length > 0) {
      State.recordWordsSolved(newlySolvedWords.length, anyWordHadErr);
      if (Vocab) Vocab.recordWords(newlySolvedWords);
    }
    if (animateNew && waveWords.length > 0) {
      haptic('ok');
      for (var w = 0; w < waveWords.length; w++) {
        triggerWordWave(waveWords[w]);
      }
    }
    updateLevelProgressBar();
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
      ref.root.classList.toggle('dir-h', isAct && !!wObj.horiz);
      ref.root.classList.toggle('dir-v', isAct && !wObj.horiz);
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
    if (!currentPuzzle || currentPuzzle.isWager || currentPuzzle.isDuel) return;
    if (draftSaveTimer) clearTimeout(draftSaveTimer);
    draftSaveTimer = setTimeout(saveDraftNow, 150);
  }

  function saveDraftNow() {
    if (draftSaveTimer) {
      clearTimeout(draftSaveTimer);
      draftSaveTimer = null;
    }
    if (!currentPuzzle || currentPuzzle.isWager || currentPuzzle.isDuel || puzzleSolved) return;
    var payload = {
      sig: currentPuzzle.sig,
      userGrid: userGrid,
      lockedGrid: lockedGrid,
      usedHint: usedHint,
      levelErrors: levelErrors,
      goldCellClaimed: goldCellClaimed,
      goldCellSpoiled: goldCellSpoiled,
      countedWords: countedWords
    };
    if (currentPuzzle.isDaily && currentPuzzle.dailyDate) {
      payload.dateKey = currentPuzzle.dailyDate;
      payload.elapsedSec = modeElapsedSec;
      State.saveDailyDraft(payload);
    } else if (currentPuzzle.isArchive && currentPuzzle.dailyDate) {
      payload.elapsedSec = modeElapsedSec;
      State.saveArchiveDraft(currentPuzzle.dailyDate, payload);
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

    var curWord = currentPuzzle.words[activeWordIdx];
    if (curWord && !isWordLocked(curWord) && isWordCompletelyFilled(curWord)) {
      if (handleWrongCompletedWord(curWord)) return;
    }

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
    stopModeTick();
    closeHintMenu();
    updatePlatformNavigation();
    haptic('ok');

    var isSpecial = !!(currentPuzzle.isThematic || currentPuzzle.isWager || currentPuzzle.isDaily || currentPuzzle.isArchive || currentPuzzle.isDuel);
    playSfx('playWin', isSpecial);
    triggerBoardWinWave();

    var rowsHtml = '';
    var titleText = '';
    var subText = '';
    var nextBtnHtml = '';
    var shareBlockHtml = '';
    var shareTextToUse = '';
    var shareUrlToUse = '';
    var earnedNow = 0;

    if (currentPuzzle.isDuel) {
      var mySec = Math.max(1, modeElapsedSec);
      var isIncoming = currentPuzzle.duelTargetSec > 0;
      var beatTarget = isIncoming && (mySec < currentPuzzle.duelTargetSec);
      var dRes = State.recordDuelFinish(currentPuzzle.duelKey, beatTarget, isIncoming);
      earnedNow = dRes.bonus;

      if (isIncoming) {
        titleText = beatTarget ? 'Вы победили в дуэли!' : 'Дуэль завершена!';
        subText = beatTarget
          ? 'Ваше время ' + formatMS(mySec) + ' быстрее цели (' + formatMS(currentPuzzle.duelTargetSec) + ')'
          : 'Ваше время ' + formatMS(mySec) + ' (цель была ' + formatMS(currentPuzzle.duelTargetSec) + ')';
      } else {
        titleText = 'Вызов готов!';
        subText = 'Поле ' + currentPuzzle.size + '×' + currentPuzzle.size + ' · Ваше время: ' + formatMS(mySec);
      }

      if (dRes.bonus > 0) {
        rowsHtml += '<div class="reward-row"><span>' + (beatTarget ? 'Бонус за победу в дуэли' : 'Бонус за создание вызова') + '</span><span class="reward-val">+' + dRes.bonus + ' ' + Icons.coinSVG(15) + '</span></div>';
      }
      rowsHtml += '<div class="reward-row"><span>Ваше время</span><span class="reward-val">' + Icons.svgIcon('clock', 14) + ' ' + formatMS(mySec) + '</span></div>';

      var challengeSeed = isIncoming ? ((((Date.now() & 0xFFFFFF) ^ Math.floor(Math.random() * 899999)) >>> 0) % 899999 + 100000) : currentPuzzle.duelSeed;
      var linkSeed = isIncoming ? (beatTarget ? currentPuzzle.duelSeed : challengeSeed) : currentPuzzle.duelSeed;
      shareUrlToUse = Platform ? Platform.buildDuelLink(linkSeed, currentPuzzle.size, mySec) : State.CONFIG.botUrl;
      shareTextToUse = 'Бросаю тебе вызов в CROSSLY (' + currentPuzzle.size + '×' + currentPuzzle.size + ')! Я решил этот кроссворд за ' + formatMS(mySec) + '. Сможешь быстрее?';

      var btnLbl = isIncoming ? 'Отправить реванш' : 'Бросить вызов другу';
      shareBlockHtml =
        '<div class="share-preview">' + buildGridSilhouette(currentPuzzle) + '</div>' +
        '<div class="share-row">' +
          '<button type="button" id="btn-win-share" class="btn-share-main">' + Icons.svgIcon('swords', 16) + ' ' + btnLbl + '</button>' +
          '<button type="button" id="btn-win-copy" class="btn-copy-icon" aria-label="Скопировать ссылку дуэли">' + Icons.svgIcon('copy', 17) + '</button>' +
        '</div>';
    } else if (currentPuzzle.isDaily) {
      State.clearDailyDraft();
      var dpRes = State.recordDailyPuzzleWin(currentPuzzle.dailyDate, modeElapsedSec, usedHint, levelErrors);
      earnedNow = dpRes.totalEarned;
      titleText = 'Кроссворд дня пройден!';
      subText = State.formatDateRu(currentPuzzle.dailyDate) + ' · Время ' + formatMS(dpRes.timeSec) + (dpRes.clean ? ' · Чисто' : '');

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
    } else if (currentPuzzle.isArchive) {
      State.clearArchiveDraft(currentPuzzle.dailyDate);
      var archRes = State.recordArchiveWin(currentPuzzle.dailyDate, modeElapsedSec, usedHint, levelErrors);
      earnedNow = archRes.totalEarned;
      titleText = 'Архивный день пройден!';
      subText = State.formatDateRu(currentPuzzle.dailyDate) + ' · Время ' + formatMS(archRes.timeSec);

      if (!archRes.already) {
        rowsHtml += '<div class="reward-row"><span>За архивный кроссворд</span><span class="reward-val">+' + archRes.baseCoins + ' ' + Icons.coinSVG(15) + '</span></div>';
        if (archRes.cleanCoins > 0) {
          rowsHtml += '<div class="reward-row"><span>Чистая победа ' + Icons.svgIcon('star', 13) + '</span><span class="reward-val">+' + archRes.cleanCoins + ' ' + Icons.coinSVG(15) + '</span></div>';
        }
      } else {
        rowsHtml = '<div class="reward-row"><span>Повторное прохождение</span><span class="reward-val">Выполнено</span></div>';
      }
      nextBtnHtml = '<button type="button" id="btn-win-archive" class="btn-cta">Открыть архив</button>';
    } else if (currentPuzzle.isWager) {
      var prize = currentPuzzle.wagerTier.prize;
      State.addCoins(prize);
      State.recordWagerWin();
      earnedNow = prize;
      titleText = 'Ставка сыграла!';
      subText = 'Поле ' + currentPuzzle.wagerTier.label + ' · Осталось жизней: ' + wagerLives + '/' + State.ECONOMY.wagerMaxLives;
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
      var res = State.recordLevelWin(currentPuzzle.level, usedHint, levelErrors);
      earnedNow = res.totalEarned;
      titleText = 'Уровень ' + currentPuzzle.level + ' пройден!';
      if (res.qualifiedClean) {
        subText = 'Идеально — чистая победа';
      } else if (usedHint) {
        subText = 'Отличная работа! (использованы подсказки)';
      } else {
        subText = 'Ошибок: ' + levelErrors + ' (для звезды нужно не более ' + State.ECONOMY.cleanMaxErrors + ')';
      }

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
    var alertsHtml = '';
    var qStatus = Quests ? Quests.getTodayQuests() : null;
    if (qStatus && qStatus.canClaimChest) {
      alertsHtml += '<button type="button" id="btn-win-chest" class="win-ach-alert">' + Icons.svgIcon('chest', 15) + ' Все 3 задания дня выполнены! Забрать +' + qStatus.reward + ' ' + Icons.coinSVG(13) + '</button>';
    }
    var unclaimedAch = Achievements.getUnclaimedCount();
    if (unclaimedAch > 0) {
      alertsHtml += '<button type="button" id="btn-win-ach" class="win-ach-alert">' + Icons.svgIcon('award', 15) + ' Доступна награда в достижениях (' + unclaimedAch + ')</button>';
    }

    var heroVisual = Mascot
      ? '<div class="win-mascot-wrap">' + Mascot.renderPencilSVG({ size: 88, showCloud: false, mood: 'celebrate' }) + '</div>'
      : '<div class="win-ico">' + Icons.svgIcon('trophy', 28) + '</div>';

    $('win-body').innerHTML =
      '<div class="win-hero">' +
        heroVisual +
        '<h2 class="win-title">' + titleText + '</h2>' +
        '<div class="win-sub">' + subText + '</div>' +
      '</div>' +
      '<div class="reward-list">' + rowsHtml + '</div>' +
      alertsHtml +
      shareBlockHtml +
      '<div class="win-actions">' +
        nextBtnHtml +
        '<button type="button" id="btn-win-home" class="btn-secondary">В главное меню</button>' +
      '</div>';

    // Let the diagonal board wave sweep across the grid before revealing Victory + flying coins + confetti
    setTimeout(function () {
      openModal('modal-win');
      if (FX) FX.launchConfetti(isSpecial);
      if (earnedNow > 0) {
        updateCoinDisplays('pop', $('win-body'));
      }
    }, 460);

    var shareBtn = $('btn-win-share');
    if (shareBtn && shareTextToUse) {
      shareBtn.onclick = function () { shareResultText(shareTextToUse, shareUrlToUse); };
    }
    var copyBtn = $('btn-win-copy');
    if (copyBtn && shareTextToUse) {
      copyBtn.onclick = function () {
        var link = shareUrlToUse || ((State.CONFIG && State.CONFIG.shareUrl) ? State.CONFIG.shareUrl : '');
        copyResultText(shareTextToUse + (link ? '\n' + link : ''));
      };
    }
    var chestBtn = $('btn-win-chest');
    if (chestBtn) {
      chestBtn.onclick = function () {
        var cRes = Quests.claimQuestChest();
        if (cRes.ok) {
          haptic('ok');
          playSfx('playCoin');
          updateCoinDisplays('pop', chestBtn);
          chestBtn.remove();
          showToast('Сундук дня открыт: +' + cRes.reward + ' монет!');
        }
      };
    }
    var achBtn = $('btn-win-ach');
    if (achBtn) {
      achBtn.onclick = function () {
        closeModal('modal-win');
        showScreen('home');
        activeProfileTab = 'stats';
        renderProfileModal();
        openModal('modal-profile');
      };
    }
    var archBtn = $('btn-win-archive');
    if (archBtn) {
      archBtn.onclick = function () {
        closeModal('modal-win');
        showScreen('home');
        renderArchiveModal();
        openModal('modal-archive');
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
        showScreen('home');
        renderWagerModal();
        openModal('modal-wager');
      };
    }
    var homeBtn = $('btn-win-home');
    if (homeBtn) {
      homeBtn.onclick = function () {
        closeModal('modal-win');
        showScreen('home');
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

    if (currentPuzzle.goldenCell && !goldCellClaimed && r === currentPuzzle.goldenCell[0] && c === currentPuzzle.goldenCell[1]) {
      goldCellSpoiled = true;
    }

    var ref = cellEls[r + ',' + c];
    if (ref) {
      ref.letter.textContent = sol;
      ref.root.classList.add('locked');
      if (goldCellSpoiled && currentPuzzle.goldenCell && r === currentPuzzle.goldenCell[0] && c === currentPuzzle.goldenCell[1]) {
        ref.root.classList.add('collected');
      }
      ref.root.classList.remove('cell-hint-glow');
      void ref.root.offsetWidth;
      ref.root.classList.add('cell-hint-glow');
      setTimeout(function () {
        ref.root.classList.remove('cell-hint-glow');
      }, 550);
    }
  }

  function applyHint(type) {
    if (!currentPuzzle || currentPuzzle.isWager || currentPuzzle.isDuel || puzzleSolved) return;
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
      if (currentScreen !== 'game') return;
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
    var hatOn = Mascot ? Mascot.isSantaHatEnabled() : true;
    adminResetArmed = false;
    $('admin-body').innerHTML =
      '<div class="admin-grid">' +
        '<button type="button" class="admin-btn" data-adm="add1000">+1000 ' + Icons.coinSVG(13) + '</button>' +
        '<button type="button" class="admin-btn" data-adm="add100">+100 ' + Icons.coinSVG(13) + '</button>' +
        '<button type="button" class="admin-btn" data-adm="zero">0 монет</button>' +
        '<button type="button" class="admin-btn' + (s.unlimitedCoins ? ' on' : '') + '" data-adm="inf">Безлимит (∞): ' + (s.unlimitedCoins ? 'ВКЛ' : 'ВЫКЛ') + '</button>' +
        '<button type="button" class="admin-btn full' + (hatOn ? ' on' : '') + '" data-adm="toggleHat">Колпак и снег: ' + (hatOn ? 'Новогодний' : 'Классика') + '</button>' +
        '<button type="button" class="admin-btn full' + (s.unlockAll ? ' on' : '') + '" data-adm="unlockAll">Открыть все ' + Dict.TOTAL_LEVELS + ' уровней: ' + (s.unlockAll ? 'ВКЛ' : 'ВЫКЛ') + '</button>' +
        '<button type="button" class="admin-btn" data-adm="resetTimer">Сбросить таймер подарка</button>' +
        '<button type="button" class="admin-btn" data-adm="skip50h">Пропуск 50ч (Щит)</button>' +
        '<button type="button" class="admin-btn" data-adm="addShield">+1 Щит серии</button>' +
        '<button type="button" class="admin-btn" data-adm="resetWeek">Сброс недели</button>' +
        '<button type="button" class="admin-btn" data-adm="resetWager">Сброс лимита ставок</button>' +
        '<button type="button" class="admin-btn" data-adm="resetDailyPuz">Сброс Кроссворда дня</button>' +
        '<button type="button" class="admin-btn" data-adm="resetQuests">Сброс заданий дня</button>' +
        '<button type="button" class="admin-btn" data-adm="testDuel">Тест дуэли (вход)</button>' +
        '<button type="button" class="admin-btn" data-adm="resetHome">Сброс ярлыка</button>' +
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
    } else if (act === 'toggleHat') {
      if (Mascot) {
        Mascot.setSantaHatEnabled(!Mascot.isSantaHatEnabled());
        renderMascotHero(false, 'happy');
        if (FX && currentScreen === 'home') FX.startAmbientBg(true);
        renderAdminModal();
      }
    } else if (act === 'unlockAll') {
      s.unlockAll = !s.unlockAll;
      State.save();
      renderMap();
      renderAdminModal();
    } else if (act === 'resetTimer') {
      s.lastDailyTs = 0;
      State.save();
      updateLobbyRailBadges();
      showToast('Таймер подарка сброшен');
    } else if (act === 'skip50h') {
      s.lastDailyTs = Date.now() - (50 * 60 * 60 * 1000);
      State.save();
      var res = State.checkDailyStreakExpiry();
      updateLobbyRailBadges();
      if (res === 'shield_used') showToast('Щит серии сработал и спас календарь!');
      else if (res === 'reset') showToast('Щитов не было — серия сброшена на День 1');
      else showToast('Проверка выполнена');
    } else if (act === 'addShield') {
      s.shields = Math.min(State.ECONOMY.maxShields, s.shields + 1);
      State.save();
      showToast('Щитов: ' + s.shields + '/' + State.ECONOMY.maxShields);
    } else if (act === 'resetWeek') {
      s.dailyDay = 0;
      s.weekNum = 1;
      s.lastDailyTs = 0;
      State.save();
      updateLobbyRailBadges();
      showToast('Неделя сброшена');
    } else if (act === 'resetWager') {
      State.resetWagerLimits();
      updateLobbyRailBadges();
      showToast('Лимит и кулдаун ставок сброшены (6/6)');
    } else if (act === 'resetDailyPuz') {
      var today = State.getLocalDateKey();
      s.dailyPuzzle.lastDate = '';
      s.dailyPuzzle.lastTimeSec = 0;
      s.dailyPuzzle.lastClean = false;
      s.dailyPuzzle.history = s.dailyPuzzle.history.filter(function (d) { return d !== today; });
      State.clearDailyDraft();
      State.save();
      updateLobbyRailBadges();
      showToast('Кроссворд дня снова доступен');
    } else if (act === 'resetQuests') {
      State.resetDailyQuestsForTest();
      updateLobbyRailBadges();
      showToast('Задания дня сброшены');
    } else if (act === 'testDuel') {
      closeModal('modal-admin');
      handleIncomingStartParam('duel_543210_6_95');
    } else if (act === 'resetHome') {
      State.resetHomeScreenForTest();
      renderHomeBanner();
      showToast('Статус ярлыка сброшен');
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
      handleIncomingStartParam('ref_999999');
    } else if (act === 'resetRef') {
      State.resetReferralForTest();
      updateLobbyRailBadges();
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
      renderHome(true);
      showToast('Покупки и ключи сброшены');
    } else if (act === 'jump') {
      var inp = $('adm-jump-input');
      var lvl = Math.min(Dict.TOTAL_LEVELS, Math.max(1, parseInt(inp && inp.value, 10) || 1));
      returnScreen = 'home';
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
        if (r.duplicates === 0 && r.catConflicts === 0 && r.forbiddenCount === 0 && !r.overlapConflicts) {
          box.innerHTML =
            '<div class="audit-ok">Идеально (' + r.totalLevels + ' ур., ' + r.totalWords + ' уник. слов): 0 повторов · 0 наложений · 0 конфликтов тем · 0 запрещённых фигур</div>';
        } else {
          var chips = '';
          for (var i = 0; i < r.issueLevels.length; i++) {
            chips += '<button type="button" class="audit-chip" data-audit-lvl="' + r.issueLevels[i] + '">Ур. ' + r.issueLevels[i] + '</button>';
          }
          box.innerHTML =
            '<div class="audit-warn">Повторы: ' + r.duplicates + ' · Наложения: ' + (r.overlapConflicts || 0) + ' · Конфликты тем: ' + r.catConflicts + ' · Запрещ. фигуры: ' + r.forbiddenCount + '</div>' +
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
      if (Vocab) Vocab.resetVocabCache();
      applyVisualStyle();
      stagesInitDone = false;
      closeModal('modal-admin');
      showScreen('home');
      showToast('Весь прогресс сброшен');
    }
  }

  // ==================== EVENT BINDINGS ====================
  function bindStaticIcons() {
    $('profile-ico').innerHTML = Icons.svgIcon('award', 18);
    $('btn-open-shop').innerHTML = Icons.svgIcon('palette', 18);
    $('btn-open-settings').innerHTML = Icons.svgIcon('settings', 18);

    // Symmetrical 3+3 Lobby Rails + Center Play & Levels icons
    $('rail-gift-ico').innerHTML = Icons.svgIcon('gift', 24);
    $('rail-quests-ico').innerHTML = Icons.svgIcon('chest', 24);
    $('rail-invite-ico').innerHTML = Icons.svgIcon('users', 24);
    $('rail-daily-ico').innerHTML = Icons.svgIcon('calendar', 24);
    $('rail-wager-ico').innerHTML = Icons.svgIcon('flame', 24);
    $('rail-duel-ico').innerHTML = Icons.svgIcon('swords', 24);
    $('btn-play-ico').innerHTML = Icons.svgIcon('play', 17);
    $('btn-levels-ico').innerHTML = Icons.svgIcon('levels', 16);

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
    $('clues-title-ico').innerHTML = Icons.svgIcon('list', 18);
    $('archive-title-ico').innerHTML = Icons.svgIcon('archive', 18);
    $('duel-title-ico').innerHTML = Icons.svgIcon('swords', 18);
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
    bindSheetSwipeToClose();

    $('btn-open-profile').onclick = function () {
      renderProfileModal();
      openModal('modal-profile');
    };
    $('btn-open-shop').onclick = function () {
      resetShopPreviewToEquipped();
      renderShopModal();
      openModal('modal-shop');
    };
    $('btn-open-settings').onclick = function () {
      renderSettingsModal();
      openModal('modal-settings');
    };

    // Interactive Mascot Tap (bounce + wink + new phrase)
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

    // Left Rail buttons
    $('rail-gift').onclick = function () {
      renderDailyCard();
      openModal('modal-daily-gift');
    };
    $('rail-quests').onclick = function () {
      renderQuestsModal();
      openModal('modal-quests');
    };
    $('rail-invite').onclick = function () {
      renderInviteModal();
      openModal('modal-invite');
    };

    // Center compact Levels button
    $('btn-open-levels').onclick = function () {
      showScreen('map');
    };

    // Right Rail buttons
    $('rail-daily').onclick = function () {
      renderDailyPuzzleCard();
      openModal('modal-daily-puzzle');
    };
    $('rail-wager').onclick = function () {
      renderWagerModal();
      openModal('modal-wager');
    };
    $('rail-duel').onclick = function () {
      renderDuelModal();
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

    // Quests Modal Chest claim
    $('quests-modal-body').addEventListener('click', function (e) {
      var cBtn = e.target.closest('[data-claim-chest]');
      if (cBtn) {
        var r = Quests.claimQuestChest();
        if (r.ok) {
          haptic('ok');
          playSfx('playCoin');
          updateCoinDisplays('pop', cBtn);
          triggerMascotWink('Сундук дня твой!');
          renderQuestsModal();
          updateLobbyRailBadges();
          showToast('Сундук дня открыт: +' + r.reward + ' монет!');
        }
      }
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

    // Archive Modal
    $('archive-body').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-arch-day]');
      if (btn) handleArchiveDayClick(btn.getAttribute('data-arch-day'));
    });

    // Duel Modal
    $('duel-body').addEventListener('click', function (e) {
      if (e.target.closest('[data-accept-duel]')) {
        acceptIncomingDuel();
        return;
      }
      var createBtn = e.target.closest('[data-create-duel]');
      if (createBtn) {
        startNewDuel(Number(createBtn.getAttribute('data-create-duel')));
      }
    });

    // All-Clues Drawer Modal
    $('clues-body').addEventListener('click', function (e) {
      var row = e.target.closest('[data-jump-word]');
      if (!row) return;
      var wIdx = Number(row.getAttribute('data-jump-word'));
      closeModal('modal-clues');
      skippedLockedQueue = [];
      selectFirstEditableInWord(wIdx, false);
      haptic('light');
    });

    // Settings toggles, Ambient FX, Home Screen & replay onboarding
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
        if (key === 'effects' && FX) {
          if (nextVal && currentScreen === 'home') FX.startAmbientBg(true);
          else FX.stopAmbientBg();
        }
        return;
      }
      if (e.target.closest('[data-settings-home]')) {
        triggerAddToHomeScreen();
        return;
      }
      if (e.target.closest('[data-replay-onboard]')) {
        closeModal('modal-settings');
        openOnboarding(0);
      }
    });

    // Onboarding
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

    // Profile Tabs, Achievement Claim & Vocab Filter
    $('modal-profile').addEventListener('click', function (e) {
      var tab = e.target.closest('[data-profile-tab]');
      if (tab) {
        activeProfileTab = tab.getAttribute('data-profile-tab');
        renderProfileModal();
        return;
      }
      var fBtn = e.target.closest('[data-vocab-filter]');
      if (fBtn) {
        vocabFilter = fBtn.getAttribute('data-vocab-filter');
        renderVocabTab();
        return;
      }
      var btn = e.target.closest('[data-claim-ach]');
      if (btn) {
        var id = btn.getAttribute('data-claim-ach');
        var res = Achievements.claim(id);
        if (res.ok) {
          haptic('ok');
          playSfx('playCoin');
          updateCoinDisplays('pop', btn);
          triggerMascotWink('Достижение получено!');
          updateProfileBadge();
          renderProfileModal();
          showToast('«' + res.title + '»: +' + res.reward + ' монет');
        }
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
        e.target.id !== 'modal-wager-fail' &&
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

    // Stages list (on clean #screen-map)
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
        openCampaignLevel(lvl);
      }
    });

    // Shop modal (tabs + live try-on preview + pick + buy)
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
        if (parts[0] === 'palette') { s.palette = parts[1]; shopPreview.palette = parts[1]; }
        else if (parts[0] === 'tile') { s.tileStyle = parts[1]; shopPreview.tile = parts[1]; }
        else if (parts[0] === 'font') { s.fontStyle = parts[1]; shopPreview.font = parts[1]; }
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
          shopPreview.palette = itemId;
        } else if (kind === 'tile') {
          st.ownedTiles.push(itemId);
          st.tileStyle = itemId;
          shopPreview.tile = itemId;
        } else if (kind === 'font') {
          st.ownedFonts.push(itemId);
          st.fontStyle = itemId;
          shopPreview.font = itemId;
        }
        State.save();
        applyVisualStyle();
        updateCoinDisplays('pop');
        updateProfileBadge();
        renderShopModal();
        haptic('ok');
        playSfx('playCoin');
        showToast('Куплено и применено!');
        return;
      }
      // Clicking any item row previews it live in #shop-preview-wrap
      var prevItem = e.target.closest('[data-shop-preview]');
      if (prevItem) {
        var pp = prevItem.getAttribute('data-shop-preview').split(':');
        if (pp[0] === 'palette') shopPreview.palette = pp[1];
        else if (pp[0] === 'tile') shopPreview.tile = pp[1];
        else if (pp[0] === 'font') shopPreview.font = pp[1];
        haptic('light');
        renderShopModal();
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
      if (!currentPuzzle || currentPuzzle.isWager || currentPuzzle.isDuel || puzzleSolved) return;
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

    // Horizontal swipe on clue bar to switch words one-handed
    var clueBar = $('clue-bar');
    if (clueBar) {
      clueBar.addEventListener('touchstart', function (e) {
        if (e.touches && e.touches[0]) {
          clueTouchX = e.touches[0].clientX;
          clueTouchY = e.touches[0].clientY;
        }
      }, { passive: true });
      clueBar.addEventListener('touchend', function (e) {
        if (!e.changedTouches || !e.changedTouches[0]) return;
        var dx = e.changedTouches[0].clientX - clueTouchX;
        var dy = e.changedTouches[0].clientY - clueTouchY;
        if (Math.abs(dx) > 38 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          clueSwipedRecently = Date.now();
          haptic('light');
          playSfx('playToggle');
          stepClue(dx < 0 ? 1 : -1);
        }
      }, { passive: true });
    }

    $('clue-text-wrap').onclick = function () {
      if (!currentPuzzle) return;
      if (Date.now() - clueSwipedRecently < 260) return;
      closeHintMenu();
      renderCluesModal();
      openModal('modal-clues');
    };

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
        returnScreen = 'home';
        closeModal('modal-admin');
        openCampaignLevel(lvl);
        return;
      }
      var btn = e.target.closest('[data-adm]');
      if (btn) handleAdminAction(btn.getAttribute('data-adm'));
    });

    window.addEventListener('resize', function () {
      updateGridSize();
      if (currentScreen === 'home' && FX) FX.startAmbientBg(true);
    });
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
          if (currentScreen === 'home') renderHome(true);
          else if (currentScreen === 'map') renderMap();
        });
      },
      onViewport: function () {
        requestAnimationFrame(updateGridSize);
      },
      onHomeScreenAdded: onHomeScreenConfirmed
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
      handleIncomingStartParam();
      showScreen('home');
      startMainTimer();

      if (streakStatus === 'shield_used') {
        setTimeout(function () {
          showToast('Щит серии сработал и сохранил ваш 7-дневный календарь!', 3200);
        }, 450);
      }

      if (!State.isOnboardingSeen() && State.get().completed.length === 0 && !incomingDuelData) {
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
