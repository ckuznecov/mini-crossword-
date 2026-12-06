(function () {
  'use strict';
  window.CROSSLY = window.CROSSLY || {};

  var Icons = window.CROSSLY.Icons;
  var Dict = window.CROSSLY.Dict;
  var Generator = window.CROSSLY.Generator;
  var State = window.CROSSLY.State;

  // DOM helpers
  function $(id) { return document.getElementById(id); }

  // UI state
  var collapsedStages = {};
  var stagesInitDone = false;
  var activeShopTab = 'palettes';
  var dailyTimerId = null;
  var toastTimerId = null;
  var logoTapCount = 0;
  var logoTapResetId = null;
  var adminResetArmed = false;

  // Active game state
  var currentPuzzle = null;
  var userGrid = [];
  var lockedGrid = [];
  var cellEls = {};
  var activeWordIdx = 0;
  var activeCell = [0, 0];
  var usedHint = false;
  var puzzleSolved = false;
  var draftSaveTimer = null;
  var wagerExitArmed = 0;
  var skippedLockedQueue = [];
  var SKIP_TTL_MS = 2500;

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
    try {
      var tg = window.Telegram && window.Telegram.WebApp;
      if (!tg || !tg.HapticFeedback) return;
      if (type === 'light') tg.HapticFeedback.impactOccurred('light');
      else if (type === 'medium') tg.HapticFeedback.impactOccurred('medium');
      else if (type === 'ok') tg.HapticFeedback.notificationOccurred('success');
      else if (type === 'err') tg.HapticFeedback.notificationOccurred('error');
    } catch (e) {}
  }

  function applyVisualStyle() {
    var s = State.get();
    var root = document.documentElement;
    root.setAttribute('data-palette', s.palette || 'graphite');
    root.setAttribute('data-tile', s.tileStyle || 'classic');
    root.setAttribute('data-font', s.fontStyle || 'standard');
    syncTelegramColors();
  }

  function syncTelegramColors() {
    try {
      var tg = window.Telegram && window.Telegram.WebApp;
      if (!tg) return;
      var cs = getComputedStyle(document.documentElement);
      var bg = cs.getPropertyValue('--bg').trim() || '#14161b';
      var surf = cs.getPropertyValue('--surface').trim() || '#1d2028';
      if (typeof tg.setBackgroundColor === 'function') tg.setBackgroundColor(bg);
      if (typeof tg.setHeaderColor === 'function') tg.setHeaderColor(surf);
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

  function openModal(id) {
    var el = $(id);
    if (el) el.classList.add('open');
  }

  function closeModal(id) {
    var el = $(id);
    if (el) el.classList.remove('open');
  }

  function closeHintMenu() {
    var hm = $('hint-menu');
    if (hm) hm.classList.remove('open');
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
          updateCoinDisplays('pop');
          renderDailyCard();
          showToast('Щит серии куплен! Сохранит календарь при пропуске');
        } else if (r.reason === 'coins') {
          haptic('err');
          updateCoinDisplays('shake');
          showToast('Недостаточно монет (нужно ' + State.ECONOMY.shieldCost + ')');
        }
      };
    }
  }

  function startDailyTimer() {
    if (dailyTimerId) clearInterval(dailyTimerId);
    dailyTimerId = setInterval(function () {
      var mapScreen = $('screen-map');
      if (!mapScreen || mapScreen.style.display === 'none') return;
      var st = State.getDailyStatus();
      var subEl = $('daily-sub-text');
      if (!st.canClaim && subEl) {
        subEl.textContent = 'Следующий через ' + formatHMS(st.remainingMs);
      } else if (st.canClaim && !$('btn-claim-daily')) {
        renderDailyCard();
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

    var ctaBtn = $('btn-continue');
    ctaBtn.innerHTML = Icons.svgIcon('play', 15) + ' Продолжить: Уровень ' + nextLvl + ' · ' + nextStage.size + '×' + nextStage.size;
    ctaBtn.onclick = function () {
      openCampaignLevel(nextLvl);
    };

    var wagerBtn = $('btn-wager');
    wagerBtn.innerHTML = Icons.svgIcon('flame', 16) + ' Вызов на ставку · ×2';
    wagerBtn.onclick = function () {
      renderWagerModal();
      openModal('modal-wager');
    };

    renderDailyCard();

    // Initialize default collapsed state once: completed stages collapsed, current stage open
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

  // ==================== WAGER MODAL ====================
  function renderWagerModal() {
    var tiers = State.ECONOMY.wagerTiers;
    var html = '<div class="wager-note">Случайный кроссворд без подсказок. Решите целиком и заберите удвоенную ставку. Выход до победы сжигает ставку.</div>';
    for (var i = 0; i < tiers.length; i++) {
      var t = tiers[i];
      html +=
        '<div class="wager-tier">' +
          '<div>' +
            '<div class="shop-name">Поле ' + t.label + ' · Приз ' + t.prize + ' ' + Icons.coinSVG(13) + '</div>' +
            '<div class="shop-desc">' + t.desc + '</div>' +
          '</div>' +
          '<button type="button" class="shop-action buy" data-start-wager="' + t.id + '">' + t.stake + ' ' + Icons.coinSVG(13) + '</button>' +
        '</div>';
    }
    $('wager-body').innerHTML = html;
  }

  // ==================== GAMEPLAY ====================
  function showScreen(name) {
    $('screen-map').style.display = name === 'map' ? 'flex' : 'none';
    $('screen-game').style.display = name === 'game' ? 'flex' : 'none';
    if (name === 'map') {
      closeHintMenu();
      renderMap();
    }
  }

  function openCampaignLevel(lvl) {
    var puzzle = Generator.getLevel(lvl);
    startPuzzle(puzzle);
  }

  function startWager(tierId) {
    var tiers = State.ECONOMY.wagerTiers;
    var tier = null;
    for (var i = 0; i < tiers.length; i++) {
      if (tiers[i].id === tierId) { tier = tiers[i]; break; }
    }
    if (!tier) return;
    if (!State.spendCoins(tier.stake)) {
      haptic('err');
      updateCoinDisplays('shake');
      showToast('Недостаточно монет для ставки (' + tier.stake + ')');
      return;
    }
    haptic('medium');
    updateCoinDisplays('pop');
    closeModal('modal-wager');
    var puzzle = Generator.buildWagerPuzzle(tier);
    startPuzzle(puzzle);
  }

  function startPuzzle(puzzle) {
    currentPuzzle = puzzle;
    puzzleSolved = false;
    usedHint = false;
    wagerExitArmed = 0;
    skippedLockedQueue = [];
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

    // Load saved draft for campaign levels if signature matches
    if (!puzzle.isWager && puzzle.level > 0) {
      var draft = State.loadDraft(puzzle.level, puzzle.sig);
      if (draft && Array.isArray(draft.userGrid)) {
        usedHint = !!draft.usedHint;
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
    }

    // Header badge
    var pill = $('game-level-pill');
    pill.className = 'level-pill' + (puzzle.isWager ? ' wager' : (puzzle.isThematic ? ' thematic' : ''));
    if (puzzle.isWager) {
      pill.innerHTML = Icons.svgIcon('flame', 14) + ' Ставка ' + puzzle.wagerTier.label + ' · ×2';
    } else if (puzzle.isThematic && puzzle.theme) {
      pill.innerHTML = Icons.svgIcon(puzzle.theme.icon, 14) + ' Тема: ' + puzzle.theme.fullTitle;
    } else {
      pill.textContent = 'Уровень ' + puzzle.level + ' · ' + sz + '×' + sz;
    }

    // Hide hint button in Wager mode
    $('btn-hint-toggle').style.display = puzzle.isWager ? 'none' : 'inline-flex';

    updateCoinDisplays();
    buildGridDOM();
    syncLockedWords(false);

    // Select first unsolved word & cell
    activeWordIdx = 0;
    for (var wi = 0; wi < puzzle.words.length; wi++) {
      if (!isWordLocked(puzzle.words[wi])) {
        activeWordIdx = wi;
        break;
      }
    }
    selectFirstEditableInWord(activeWordIdx, false);

    showScreen('game');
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

  function syncLockedWords(animateNew) {
    var newlyLocked = 0;
    for (var i = 0; i < currentPuzzle.words.length; i++) {
      var wObj = currentPuzzle.words[i];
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
        for (var j = 0; j < wObj.cells.length; j++) {
          var lr = wObj.cells[j][0];
          var lc = wObj.cells[j][1];
          if (!lockedGrid[lr][lc]) {
            lockedGrid[lr][lc] = true;
            newlyLocked++;
          }
          var ref = cellEls[lr + ',' + lc];
          if (ref) ref.root.classList.add('locked');
        }
      }
    }
    if (animateNew && newlyLocked > 0) haptic('ok');
    return newlyLocked;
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
    // If all filled (but maybe some wrong & unlocked), pick first unlocked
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
    closeHintMenu();
    skippedLockedQueue = [];
    var matching = findWordsAtCell(r, c);
    if (matching.length === 0) return;

    if (activeCell[0] === r && activeCell[1] === c && matching.length > 1) {
      var pos = matching.indexOf(activeWordIdx);
      activeWordIdx = matching[(pos + 1) % matching.length];
    } else if (matching.indexOf(activeWordIdx) === -1) {
      // Prefer unsolved word if crossing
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
    closeHintMenu();
    skippedLockedQueue = [];
    var n = currentPuzzle.words.length;
    var nextIdx = ((activeWordIdx + delta) % n + n) % n;
    selectFirstEditableInWord(nextIdx, false);
  }

  function scheduleDraftSave() {
    if (!currentPuzzle || currentPuzzle.isWager || !currentPuzzle.level) return;
    if (draftSaveTimer) clearTimeout(draftSaveTimer);
    draftSaveTimer = setTimeout(saveDraftNow, 150);
  }

  function saveDraftNow() {
    if (draftSaveTimer) {
      clearTimeout(draftSaveTimer);
      draftSaveTimer = null;
    }
    if (!currentPuzzle || currentPuzzle.isWager || !currentPuzzle.level || puzzleSolved) return;
    State.saveDraft(currentPuzzle.level, {
      sig: currentPuzzle.sig,
      userGrid: userGrid,
      lockedGrid: lockedGrid,
      usedHint: usedHint
    });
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

    // Look ahead in current word, queueing skipped locked cells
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

    // Reached end of current word: look for any remaining empty unlocked cell in this word
    for (var k = 0; k < curIdx; k++) {
      var kr = wObj.cells[k][0];
      var kc = wObj.cells[k][1];
      if (!lockedGrid[kr][kc] && !userGrid[kr][kc]) {
        activeCell = [kr, kc];
        updateHighlightsAndClue();
        return;
      }
    }

    // Jump to next unsolved word (recording leading locked cells in skippedLockedQueue)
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
    var ch = Dict.normalizeWord(rawCh);
    if (!ch) return;

    // Smart locked-letter skip check (2500ms TTL)
    var now = Date.now();
    while (skippedLockedQueue.length > 0 && now - skippedLockedQueue[0].ts > SKIP_TTL_MS) {
      skippedLockedQueue.shift();
    }
    if (skippedLockedQueue.length > 0 && skippedLockedQueue[0].ch === ch) {
      var skipped = skippedLockedQueue.shift();
      triggerPulseSkip(skipped.r, skipped.c);
      haptic('light');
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

    syncLockedWords(true);
    scheduleDraftSave();

    if (checkBoardCompletion(true)) return;
    advanceCursorAfterInput();
  }

  function handleBackspace() {
    if (!currentPuzzle || puzzleSolved) return;
    skippedLockedQueue = [];
    var r = activeCell[0];
    var c = activeCell[1];

    if (!lockedGrid[r][c] && userGrid[r][c]) {
      userGrid[r][c] = '';
      var ref = cellEls[r + ',' + c];
      if (ref) ref.letter.textContent = '';
      haptic('light');
      scheduleDraftSave();
      return;
    }

    // Move backward in current word to previous unlocked cell and erase it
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
      showToast('В сетке есть неточность');
    }
    return false;
  }

  function handleVictory() {
    puzzleSolved = true;
    closeHintMenu();
    haptic('ok');

    var rowsHtml = '';
    var titleText = '';
    var subText = '';
    var nextBtnHtml = '';

    if (currentPuzzle.isWager) {
      var prize = currentPuzzle.wagerTier.prize;
      State.addCoins(prize);
      updateCoinDisplays('pop');
      titleText = 'Ставка сыграла!';
      subText = 'Поле ' + currentPuzzle.wagerTier.label + ' решено без подсказок';
      rowsHtml =
        '<div class="reward-row"><span>Выигрыш ×2</span><span class="reward-val">+' + prize + ' ' + Icons.coinSVG(15) + '</span></div>';
      nextBtnHtml = '<button type="button" id="btn-win-again" class="btn-cta">Новая ставка</button>';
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

    $('win-body').innerHTML =
      '<div class="win-hero">' +
        '<div class="win-ico">' + Icons.svgIcon('trophy', 28) + '</div>' +
        '<h2 class="win-title">' + titleText + '</h2>' +
        '<div class="win-sub">' + subText + '</div>' +
      '</div>' +
      '<div class="reward-list">' + rowsHtml + '</div>' +
      '<div class="win-actions">' +
        nextBtnHtml +
        '<button type="button" id="btn-win-map" class="btn-secondary">К карте уровней</button>' +
      '</div>';

    openModal('modal-win');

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
      updateCoinDisplays('shake');
      showToast('Недостаточно монет (нужно ' + cost + ')');
      return;
    }

    usedHint = true;
    skippedLockedQueue = [];
    closeHintMenu();
    updateCoinDisplays('pop');
    haptic('medium');

    for (var t = 0; t < targets.length; t++) {
      revealCellWithGlow(targets[t][0], targets[t][1]);
    }
    syncLockedWords(false);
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

      // Instant input on pointerdown for zero lag!
      inputLetter(ch);

      var entry = { btn: btn, ch: ch, alt: alt, longTimer: null };
      if (alt) {
        entry.longTimer = setTimeout(function () {
          // Replace the just-typed base letter with alt (Ь -> Ъ; Е -> Ё normalized to Е)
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

  // Physical desktop keyboard support for easy testing on PC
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
      showToast('+1000 монет');
    } else if (act === 'add100') {
      State.addCoins(100);
      updateCoinDisplays('pop');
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
    $('btn-open-shop').innerHTML = Icons.svgIcon('palette', 19);
    $('btn-back').innerHTML = Icons.svgIcon('back', 20);
    $('game-coin-ico').innerHTML = Icons.coinSVG(16);
    $('btn-hint-toggle').innerHTML = Icons.svgIcon('bulb', 19);
    $('btn-clue-prev').innerHTML = Icons.svgIcon('prev', 20);
    $('btn-clue-next').innerHTML = Icons.svgIcon('next', 20);
    $('shop-title-ico').innerHTML = Icons.svgIcon('palette', 18);
    $('wager-title-ico').innerHTML = Icons.svgIcon('flame', 18);

    var closeBtns = document.querySelectorAll('[data-close-modal]');
    for (var i = 0; i < closeBtns.length; i++) {
      closeBtns[i].innerHTML = Icons.svgIcon('close', 18);
    }
    renderHintMenu();
  }

  function bindEvents() {
    // Open shop
    $('btn-open-shop').onclick = function () {
      renderShopModal();
      openModal('modal-shop');
    };

    // Close modals by button or backdrop click
    document.addEventListener('click', function (e) {
      var closeBtn = e.target.closest('[data-close-modal]');
      if (closeBtn) {
        closeModal(closeBtn.getAttribute('data-close-modal'));
        return;
      }
      if (e.target.classList.contains('modal-backdrop') && e.target.id !== 'modal-win') {
        e.target.classList.remove('open');
        return;
      }

      // Close hint menu if tapping outside
      var hm = $('hint-menu');
      if (hm && hm.classList.contains('open')) {
        if (!e.target.closest('#hint-menu') && !e.target.closest('#btn-hint-toggle')) {
          closeHintMenu();
        }
      }
    });

    // Stages list delegation (toggle stage, unlock early key, open level)
    $('stages-list').addEventListener('click', function (e) {
      var unlockBtn = e.target.closest('[data-unlock-stage]');
      if (unlockBtn) {
        e.stopPropagation();
        var stId = Number(unlockBtn.getAttribute('data-unlock-stage'));
        var r = State.unlockStageEarly(stId);
        if (r.ok) {
          haptic('ok');
          collapsedStages[stId] = false;
          updateCoinDisplays('pop');
          renderMap();
          showToast('Этап ' + stId + ' открыт досрочно!');
        } else if (r.reason === 'coins') {
          haptic('err');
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
          showToast('Пройдите предыдущий уровень или откройте этап ключом');
          return;
        }
        openCampaignLevel(lvl);
      }
    });

    // Shop tabs & purchases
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
        return;
      }
      var buy = e.target.closest('[data-shop-buy]');
      if (buy) {
        var bp = buy.getAttribute('data-shop-buy').split(':');
        var kind = bp[0], itemId = bp[1], price = Number(bp[2]);
        if (!State.spendCoins(price)) {
          haptic('err');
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
        renderShopModal();
        haptic('ok');
        showToast('Куплено и применено!');
      }
    });

    // Wager modal start
    $('wager-body').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-start-wager]');
      if (btn) startWager(btn.getAttribute('data-start-wager'));
    });

    // Game controls
    $('btn-back').onclick = function () {
      if (currentPuzzle && currentPuzzle.isWager && !puzzleSolved) {
        var now = Date.now();
        if (now - wagerExitArmed > 3000) {
          wagerExitArmed = now;
          haptic('medium');
          showToast('Нажмите ещё раз, чтобы сдаться (ставка сгорит)', 2800);
          return;
        }
      }
      saveDraftNow();
      showScreen('map');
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

    // Hidden 5-tap logo admin trigger (ID 1898038424 only)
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

    // Resize & visibility listeners
    window.addEventListener('resize', updateGridSize);
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(function () { updateGridSize(); });
      resizeObserver.observe($('grid-wrap'));
    }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) saveDraftNow();
    });
  }

  // ==================== TELEGRAM SDK ASYNC INIT ====================
  function initTelegramSDK() {
    try {
      var tg = window.Telegram && window.Telegram.WebApp;
      if (!tg) return;
      if (typeof tg.ready === 'function') tg.ready();
      if (typeof tg.expand === 'function') tg.expand();
      syncTelegramColors();
      if (typeof tg.onEvent === 'function') {
        tg.onEvent('viewportChanged', function () {
          requestAnimationFrame(updateGridSize);
        });
      }
      State.mergeWithCloud(function () {
        applyVisualStyle();
        renderMap();
      });
    } catch (e) {}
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
      renderMap();
      startDailyTimer();

      if (streakStatus === 'shield_used') {
        setTimeout(function () {
          showToast('Щит серии сработал и сохранил ваш 7-дневный календарь!', 3200);
        }, 450);
      }

      if (window.Telegram && window.Telegram.WebApp) {
        initTelegramSDK();
      }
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
