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
  var Quests = window.CROSSLY.Quests;
  var Vocab = window.CROSSLY.Vocab;

  function UI() { return window.CROSSLY.UI; }
  function Modals() { return window.CROSSLY.Modals; }
  function $(id) { return document.getElementById(id); }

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
  var wordCombo = 0;
  var maxComboInPuzzle = 0;
  var wagerLives = 3;
  var goldCellClaimed = false;
  var goldCellSpoiled = false;
  var puzzleSolved = false;
  var draftSaveTimer = null;
  var wagerExitArmed = 0;
  var skippedLockedQueue = [];
  var SKIP_TTL_MS = 2500;
  var pendingWrongClear = null;

  // Clue bar swipe state
  var clueTouchX = 0;
  var clueTouchY = 0;
  var clueSwipedRecently = 0;

  // Timer for Daily / Archive / Duel modes
  var modeElapsedSec = 0;
  var modeTickId = null;

  // Multi-touch keyboard state
  var activePointers = new Map();
  var backHoldTimeout = null;
  var backHoldInterval = null;

  function closeHintMenu() {
    var hm = $('hint-menu');
    if (hm) hm.classList.remove('open');
  }

  function syncGameSoundButton() {
    var btn = $('btn-game-sound');
    if (!btn) return;
    var soundOn = State.getSettings().sound !== false;
    btn.innerHTML = Icons.svgIcon(soundOn ? 'volumeOn' : 'volumeOff', 18);
    btn.classList.toggle('muted', !soundOn);
    btn.setAttribute('aria-label', soundOn ? 'Выключить звук' : 'Включить звук');
  }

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
    var ui = UI();
    puzzleSolved = true;
    flushPendingWrongClear();
    closeHintMenu();
    ui.updatePlatformNavigation();
    ui.haptic('err');
    ui.playSfx('playError');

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

    setTimeout(function () { ui.openModal('modal-wager-fail'); }, 220);

    var mapBtn = $('btn-wfail-map');
    if (mapBtn) {
      mapBtn.onclick = function () {
        ui.closeModal('modal-wager-fail');
        ui.showScreen('home');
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

  function showComboFloat(comboCount, bonusCoins) {
    var old = document.querySelector('.combo-float');
    if (old && old.parentNode) old.parentNode.removeChild(old);

    var pop = document.createElement('div');
    pop.className = 'combo-float' + (comboCount >= 4 ? ' hot' : '');
    var bonusHtml = bonusCoins > 0
      ? '<span class="combo-bonus-tag">+' + bonusCoins + ' ' + Icons.coinSVG(12) + '</span>'
      : '';
    pop.innerHTML = Icons.svgIcon('zap', 15) + '<span>Комбо ×' + comboCount + '!</span>' + bonusHtml;
    document.body.appendChild(pop);

    if (bonusCoins > 0) {
      UI().updateCoinDisplays('pop', pop);
    }

    setTimeout(function () {
      if (pop.parentNode) pop.parentNode.removeChild(pop);
    }, 1180);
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
    var ui = UI();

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
    wordCombo = 0;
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

    ui.haptic('err');
    ui.playSfx('playError');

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
      if (UI().getCurrentScreen() !== 'game') return;
      modeElapsedSec += 1;
      var tEl = $('game-mode-timer');
      if (tEl) tEl.textContent = UI().formatMS(modeElapsedSec);
    }, 1000);
  }

  function handleGameBack() {
    var ui = UI();
    if (currentPuzzle && currentPuzzle.isWager && !puzzleSolved && wagerLives > 0) {
      var now = Date.now();
      if (now - wagerExitArmed > 3000) {
        wagerExitArmed = now;
        ui.haptic('medium');
        ui.playSfx('playError');
        ui.showToast('Нажмите ещё раз, чтобы сдаться (ставка сгорит)', 2800);
        return;
      }
    }
    flushPendingWrongClear();
    saveDraftNow();
    ui.showScreen(ui.getReturnScreen() === 'map' ? 'map' : 'home');
  }

  function openCampaignLevel(lvl) {
    startPuzzle(Generator.getLevel(lvl));
  }

  function openDailyPuzzle() {
    var dp = State.getDailyPuzzleStatus();
    if (dp.done) {
      UI().showToast('Сегодняшний кроссворд дня уже пройден');
      return;
    }
    startPuzzle(Generator.buildDailyPuzzle(dp.dateKey, false));
  }

  function openFreePlay(size, diffKey, topicId) {
    startPuzzle(Generator.buildFreePlayPuzzle(size, diffKey, undefined, topicId));
  }

  function startWager(tierId) {
    var ui = UI();
    var ws = State.getWagerStatus();
    if (!ws.canPlay) {
      ui.haptic('err');
      ui.playSfx('playError');
      if (ws.reason === 'cooldown') {
        ui.showToast('Следующий вызов будет доступен через ' + ui.formatHMS(ws.waitMs));
      } else {
        ui.showToast('Лимит 6 вызовов в сутки исчерпан. Возвращайтесь завтра!');
      }
      Modals().renderWagerModal();
      return;
    }

    var tiers = State.ECONOMY.wagerTiers;
    var tier = null;
    for (var i = 0; i < tiers.length; i++) {
      if (tiers[i].id === tierId) { tier = tiers[i]; break; }
    }
    if (!tier) return;
    if (!State.spendCoins(tier.stake)) {
      ui.haptic('err');
      ui.playSfx('playError');
      ui.updateCoinDisplays('shake');
      ui.showToast('Недостаточно монет для ставки (' + tier.stake + ')');
      return;
    }

    State.consumeWagerAttempt();
    ui.haptic('medium');
    ui.playSfx('playToggle');
    ui.updateCoinDisplays('pop');
    ui.updateLobbyRailBadges();
    ui.setReturnScreen('home');
    ui.closeModal('modal-wager');

    startPuzzle(Generator.buildWagerPuzzle(tier));
  }

  function startPuzzle(puzzle) {
    var ui = UI();
    if (pendingWrongClear) {
      if (pendingWrongClear.timer) clearTimeout(pendingWrongClear.timer);
      pendingWrongClear = null;
    }
    currentPuzzle = puzzle;
    puzzleSolved = false;
    usedHint = false;
    levelErrors = 0;
    wordCombo = 0;
    maxComboInPuzzle = 0;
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
    } else if (!puzzle.isWager && !puzzle.isDuel && !puzzle.isFreePlay && puzzle.level > 0) {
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
    var isAccentPill = !!(puzzle.isWager || puzzle.isDaily || puzzle.isArchive || puzzle.isDuel || puzzle.isThematic || puzzle.isFreePlay);
    pill.className = 'level-pill' + (isAccentPill ? ' thematic' : '');
    if (puzzle.isWager) {
      pill.innerHTML = Icons.svgIcon('flame', 14) + ' Ставка ' + puzzle.wagerTier.label + ' · ×2';
    } else if (puzzle.isDuel) {
      var targetPart = puzzle.duelTargetSec > 0 ? (' / ' + ui.formatMS(puzzle.duelTargetSec)) : '';
      pill.innerHTML = Icons.svgIcon('swords', 14) + ' Дуэль · <span id="game-mode-timer">' + ui.formatMS(modeElapsedSec) + '</span>' + targetPart;
    } else if (puzzle.isDaily) {
      pill.innerHTML = Icons.svgIcon('calendar', 14) + ' Дня · <span id="game-mode-timer">' + ui.formatMS(modeElapsedSec) + '</span>';
    } else if (puzzle.isArchive) {
      pill.innerHTML = Icons.svgIcon('archive', 14) + ' ' + State.formatDateShort(puzzle.dailyDate) + ' · <span id="game-mode-timer">' + ui.formatMS(modeElapsedSec) + '</span>';
    } else if (puzzle.isFreePlay) {
      var fpTitle = puzzle.freePlayTopicLabel ? puzzle.freePlayTopicLabel : 'Свободная';
      pill.innerHTML = Icons.svgIcon('shuffle', 14) + ' ' + fpTitle + ' · ' + sz + '×' + sz;
    } else if (puzzle.isThematic && puzzle.theme) {
      pill.innerHTML = Icons.svgIcon(puzzle.theme.icon, 14) + ' Тема: ' + puzzle.theme.fullTitle;
    } else {
      pill.textContent = 'Уровень ' + puzzle.level + ' · ' + sz + '×' + sz;
    }

    $('btn-hint-toggle').style.display = (puzzle.isWager || puzzle.isDuel) ? 'none' : 'inline-flex';
    syncGameSoundButton();
    renderWagerLives(false);

    ui.updateCoinDisplays();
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

    ui.showScreen('game');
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

          if (isGold) {
            var gEl = document.createElement('span');
            gEl.className = 'cell-gold-coin';
            gEl.setAttribute('aria-hidden', 'true');
            gEl.innerHTML = Icons.coinSVG(12);
            cell.appendChild(gEl);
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
    var ui = UI();
    var newlyLockedCells = 0;
    var newlySolvedWords = [];
    var waveWords = [];
    var cleanWaveCount = 0;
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
            ui.updateCoinDisplays('pop', ref ? ref.root : null);
            if (ref) ref.root.classList.add('collected');
            showGoldFloat(lr, lc, gBonus);
            ui.playSfx('playCoin');
          }
        }
        if (animateNew && hadUnlocked) {
          waveWords.push(wObj);
          if (!wErr) cleanWaveCount++;
        }
      }
    }

    if (newlySolvedWords.length > 0) {
      State.recordWordsSolved(newlySolvedWords.length, anyWordHadErr);
      if (Vocab) Vocab.recordWords(newlySolvedWords);
    }

    var comboBonusEarned = 0;
    if (animateNew && waveWords.length > 0) {
      ui.haptic('ok');
      for (var w = 0; w < waveWords.length; w++) {
        triggerWordWave(waveWords[w]);
      }
      if (cleanWaveCount > 0) {
        var allowComboCoins = !currentPuzzle.isWager && !currentPuzzle.isDuel;
        for (var ci = 0; ci < cleanWaveCount; ci++) {
          wordCombo += 1;
          if (wordCombo > maxComboInPuzzle) maxComboInPuzzle = wordCombo;
          if (allowComboCoins && State.ECONOMY.comboMilestones && State.ECONOMY.comboMilestones[wordCombo]) {
            comboBonusEarned += State.recordComboBonus(State.ECONOMY.comboMilestones[wordCombo]);
          }
        }
        if (wordCombo >= 2) {
          showComboFloat(wordCombo, comboBonusEarned);
        }
      } else {
        wordCombo = 0;
      }
    }
    updateLevelProgressBar();
    return {
      lockedCells: newlyLockedCells,
      completedWords: waveWords.length,
      combo: wordCombo,
      comboBonus: comboBonusEarned
    };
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

  function jumpToWord(wIdx) {
    skippedLockedQueue = [];
    selectFirstEditableInWord(wIdx, false);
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
    if (!currentPuzzle || currentPuzzle.isWager || currentPuzzle.isDuel || currentPuzzle.isFreePlay) return;
    if (draftSaveTimer) clearTimeout(draftSaveTimer);
    draftSaveTimer = setTimeout(saveDraftNow, 150);
  }

  function saveDraftNow() {
    if (draftSaveTimer) {
      clearTimeout(draftSaveTimer);
      draftSaveTimer = null;
    }
    if (!currentPuzzle || currentPuzzle.isWager || currentPuzzle.isDuel || currentPuzzle.isFreePlay || puzzleSolved) return;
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
    var ui = UI();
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
      ui.haptic('light');
      ui.playSfx('playKey');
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
    ui.haptic('light');
    ui.playSfx('playKey');

    var lockRes = syncLockedWords(true, true);
    scheduleDraftSave();

    if (checkBoardCompletion(false)) return;
    if (lockRes.completedWords > 0) {
      ui.playSfx('playWordLock', lockRes.combo);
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
    var ui = UI();
    flushPendingWrongClear();
    skippedLockedQueue = [];
    var r = activeCell[0];
    var c = activeCell[1];

    if (!lockedGrid[r][c] && userGrid[r][c]) {
      userGrid[r][c] = '';
      var ref = cellEls[r + ',' + c];
      if (ref) ref.letter.textContent = '';
      ui.haptic('light');
      ui.playSfx('playBackspace');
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
      ui.haptic('light');
      ui.playSfx('playBackspace');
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
      UI().haptic('err');
      UI().playSfx('playError');
      UI().showToast('В сетке есть неточность');
    }
    return false;
  }

  function handleVictory() {
    var ui = UI();
    var modals = Modals();
    puzzleSolved = true;
    stopModeTick();
    closeHintMenu();
    ui.updatePlatformNavigation();
    ui.haptic('ok');

    var isSpecial = !!(currentPuzzle.isThematic || currentPuzzle.isWager || currentPuzzle.isDaily || currentPuzzle.isArchive || currentPuzzle.isDuel);
    triggerBoardWinWave();

    var rowsHtml = '';
    var titleText = '';
    var subText = '';
    var nextBtnHtml = '';
    var shareBlockHtml = '';
    var shareTextToUse = '';
    var shareUrlToUse = '';
    var earnedNow = 0;

    // Campaign level check for Stage/Rank Ceremony
    if (!currentPuzzle.isDuel && !currentPuzzle.isDaily && !currentPuzzle.isArchive && !currentPuzzle.isWager && !currentPuzzle.isFreePlay) {
      State.clearDraft(currentPuzzle.level);
      var res = State.recordLevelWin(currentPuzzle.level, usedHint, levelErrors);
      ui.updateProfileBadge();

      // If player just finished an entire stage OR reached a new rank -> grand Ceremony modal!
      if (res.stageCompletedId > 0 || res.rankUp) {
        var ceremonyData = {
          level: currentPuzzle.level,
          stageCompletedId: res.stageCompletedId,
          stageCompletedName: res.stageCompletedName,
          stageBonus: res.stageBonus,
          nextStage: res.nextStage,
          prevRank: res.prevRank,
          newRank: res.newRank,
          rankUp: res.rankUp,
          baseCoins: res.baseCoins,
          themeBonus: res.themeBonus,
          cleanCoins: res.cleanCoins,
          totalEarned: res.totalEarned
        };
        setTimeout(function () {
          modals.openCeremonyModal(ceremonyData);
        }, 460);
        return;
      }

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
      if (maxComboInPuzzle >= 3) {
        rowsHtml += '<div class="reward-row"><span>Лучшее комбо</span><span class="reward-val">' + Icons.svgIcon('zap', 13) + ' ×' + maxComboInPuzzle + '</span></div>';
      }
      if (res.totalEarned === 0) {
        rowsHtml = '<div class="reward-row"><span>Повторное прохождение</span><span class="reward-val">Выполнено</span></div>';
      }
      if (currentPuzzle.level < Dict.TOTAL_LEVELS) {
        nextBtnHtml = '<button type="button" id="btn-win-next" class="btn-cta">Следующий уровень</button>';
      }
    } else if (currentPuzzle.isFreePlay) {
      var fpRes = State.recordFreePlayWin(currentPuzzle.size, usedHint, levelErrors);
      earnedNow = fpRes.totalEarned;
      titleText = 'Кроссворд решён!';
      subText = currentPuzzle.freePlayTopicLabel
        ? ('Тема: ' + currentPuzzle.freePlayTopicLabel + ' · ' + currentPuzzle.size + '×' + currentPuzzle.size)
        : ('Свободная игра · ' + currentPuzzle.size + '×' + currentPuzzle.size + ' · ' + currentPuzzle.freePlayLabel);

      if (fpRes.totalEarned > 0) {
        rowsHtml += '<div class="reward-row"><span>За прохождение</span><span class="reward-val">+' + fpRes.baseCoins + ' ' + Icons.coinSVG(15) + '</span></div>';
        if (fpRes.cleanCoins > 0) {
          rowsHtml += '<div class="reward-row"><span>Чистая победа ' + Icons.svgIcon('star', 13) + '</span><span class="reward-val">+' + fpRes.cleanCoins + ' ' + Icons.coinSVG(15) + '</span></div>';
        }
      } else {
        rowsHtml += '<div class="reward-row"><span>Режим тренировки</span><span class="reward-val">Отлично!</span></div>';
      }
      if (currentPuzzle.freePlayTopic && Vocab && Vocab.getTopicStatsForSize) {
        var tSt = Vocab.getTopicStatsForSize(currentPuzzle.freePlayTopic, currentPuzzle.size);
        var tVal = tSt.done
          ? (Icons.svgIcon('check', 13) + ' 100% (' + tSt.total + '/' + tSt.total + ')')
          : (tSt.learned + ' / ' + tSt.total);
        rowsHtml += '<div class="reward-row"><span>Словарь · ' + currentPuzzle.freePlayTopicLabel + '</span><span class="reward-val">' + tVal + '</span></div>';
      }
      if (maxComboInPuzzle >= 3) {
        rowsHtml += '<div class="reward-row"><span>Лучшее комбо</span><span class="reward-val">' + Icons.svgIcon('zap', 13) + ' ×' + maxComboInPuzzle + '</span></div>';
      }
      var nextFpSize = currentPuzzle.size;
      if (currentPuzzle.freePlayTopic && Vocab && Vocab.getTopicStatsForSize) {
        var nextTs = Vocab.getTopicStatsForSize(currentPuzzle.freePlayTopic, nextFpSize);
        if (!nextTs.done && nextTs.unlearnedFit === 0 && nextTs.minUnlearnedLen > nextFpSize) {
          nextFpSize = Math.min(10, nextTs.minUnlearnedLen);
        }
      }
      nextBtnHtml = '<button type="button" id="btn-win-fp-again" class="btn-cta" data-next-fp-size="' + nextFpSize + '">' + Icons.svgIcon('shuffle', 15) + ' Ещё кроссворд ' + nextFpSize + '×' + nextFpSize + '</button>';
    } else if (currentPuzzle.isDuel) {
      var mySec = Math.max(1, modeElapsedSec);
      var isIncoming = currentPuzzle.duelTargetSec > 0;
      var beatTarget = isIncoming && (mySec < currentPuzzle.duelTargetSec);
      var dRes = State.recordDuelFinish(currentPuzzle.duelKey, beatTarget, isIncoming);
      earnedNow = dRes.bonus;

      if (isIncoming) {
        titleText = beatTarget ? 'Вы победили в дуэли!' : 'Дуэль завершена!';
        subText = beatTarget
          ? 'Ваше время ' + ui.formatMS(mySec) + ' быстрее цели (' + ui.formatMS(currentPuzzle.duelTargetSec) + ')'
          : 'Ваше время ' + ui.formatMS(mySec) + ' (цель была ' + ui.formatMS(currentPuzzle.duelTargetSec) + ')';
      } else {
        titleText = 'Вызов готов!';
        subText = 'Поле ' + currentPuzzle.size + '×' + currentPuzzle.size + ' · Ваше время: ' + ui.formatMS(mySec);
      }

      if (dRes.bonus > 0) {
        rowsHtml += '<div class="reward-row"><span>' + (beatTarget ? 'Бонус за победу в дуэли' : 'Бонус за создание вызова') + '</span><span class="reward-val">+' + dRes.bonus + ' ' + Icons.coinSVG(15) + '</span></div>';
      }
      rowsHtml += '<div class="reward-row"><span>Ваше время</span><span class="reward-val">' + Icons.svgIcon('clock', 14) + ' ' + ui.formatMS(mySec) + '</span></div>';

      var linkSeed = currentPuzzle.duelSeed;
      shareUrlToUse = Platform ? Platform.buildDuelLink(linkSeed, currentPuzzle.size, mySec) : State.CONFIG.botUrl;
      shareTextToUse = (isIncoming && !beatTarget)
        ? ('Прошёл дуэльный кроссворд CROSSLY (' + currentPuzzle.size + '×' + currentPuzzle.size + ') за ' + ui.formatMS(mySec) + '! Попробуй улучшить этот результат:')
        : ('Бросаю тебе вызов в CROSSLY (' + currentPuzzle.size + '×' + currentPuzzle.size + ')! Я решил этот кроссворд за ' + ui.formatMS(mySec) + '. Сможешь быстрее?');

      var btnLbl = isIncoming ? (beatTarget ? 'Отправить реванш' : 'Поделиться временем') : 'Бросить вызов другу';
      if (isIncoming) {
        nextBtnHtml = '<button type="button" id="btn-win-duel-new" class="btn-cta">' + Icons.svgIcon('swords', 15) + ' Новая дуэль (' + currentPuzzle.size + '×' + currentPuzzle.size + ')</button>';
      }
      shareBlockHtml =
        '<div class="share-row">' +
          '<button type="button" id="btn-win-share" class="btn-share-main">' + Icons.svgIcon('swords', 16) + ' ' + btnLbl + '</button>' +
          '<button type="button" id="btn-win-copy" class="btn-copy-icon" aria-label="Скопировать ссылку дуэли">' + Icons.svgIcon('copy', 17) + '</button>' +
        '</div>';
    } else if (currentPuzzle.isDaily) {
      State.clearDailyDraft();
      var dpRes = State.recordDailyPuzzleWin(currentPuzzle.dailyDate, modeElapsedSec, usedHint, levelErrors);
      earnedNow = dpRes.totalEarned;
      titleText = 'Кроссворд дня пройден!';
      subText = State.formatDateRu(currentPuzzle.dailyDate) + ' · Время ' + ui.formatMS(dpRes.timeSec) + (dpRes.clean ? ' · Чисто' : '');

      rowsHtml += '<div class="reward-row"><span>За кроссворд дня</span><span class="reward-val">+' + dpRes.baseCoins + ' ' + Icons.coinSVG(15) + '</span></div>';
      if (dpRes.cleanCoins > 0) {
        rowsHtml += '<div class="reward-row"><span>Чистая победа ' + Icons.svgIcon('star', 13) + '</span><span class="reward-val">+' + dpRes.cleanCoins + ' ' + Icons.coinSVG(15) + '</span></div>';
      }
      rowsHtml += '<div class="reward-row"><span>Серия дней</span><span class="reward-val">' + Icons.svgIcon('flame', 14) + ' ' + dpRes.streak + '</span></div>';

      shareTextToUse = ui.buildDailyShareText(currentPuzzle, dpRes.timeSec, dpRes.clean, dpRes.streak);
      shareBlockHtml =
        '<div class="share-row">' +
          '<button type="button" id="btn-win-share" class="btn-share-main">' + Icons.svgIcon('share', 16) + ' Поделиться</button>' +
          '<button type="button" id="btn-win-copy" class="btn-copy-icon" aria-label="Скопировать результат">' + Icons.svgIcon('copy', 17) + '</button>' +
        '</div>';
    } else if (currentPuzzle.isArchive) {
      State.clearArchiveDraft(currentPuzzle.dailyDate);
      var archRes = State.recordArchiveWin(currentPuzzle.dailyDate, modeElapsedSec, usedHint, levelErrors);
      earnedNow = archRes.totalEarned;
      titleText = 'Архивный день пройден!';
      subText = State.formatDateRu(currentPuzzle.dailyDate) + ' · Время ' + ui.formatMS(archRes.timeSec);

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
        rowsHtml += '<div class="reward-row"><span>Следующий вызов</span><span class="reward-val">' + Icons.svgIcon('clock', 13) + ' ' + ui.formatHMS(ws.waitMs) + '</span></div>';
      }
    }

    ui.playSfx('playWin', isSpecial);
    ui.updateProfileBadge();

    var alertsHtml = '';
    var qStatus = Quests ? Quests.getTodayQuests() : null;
    if (qStatus && qStatus.canClaimChest) {
      alertsHtml += '<button type="button" id="btn-win-chest" class="win-ach-alert">' + Icons.svgIcon('chest', 15) + ' Все 3 задания дня выполнены! Забрать +' + qStatus.reward + ' ' + Icons.coinSVG(13) + '</button>';
    }
    var unclaimedTopics = (Vocab && Vocab.getUnclaimedTopicCount) ? Vocab.getUnclaimedTopicCount() : 0;
    if (unclaimedTopics > 0) {
      var tRew = (State.ECONOMY && State.ECONOMY.topicMasterReward) || 50;
      alertsHtml += '<button type="button" id="btn-win-topic-rew" class="win-ach-alert">' + Icons.svgIcon('bookOpen', 15) + ' Тема собрана на 100%! Забрать +' + tRew + ' ' + Icons.coinSVG(13) + '</button>';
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

    setTimeout(function () {
      ui.openModal('modal-win');
      if (FX) FX.launchConfetti(isSpecial);
      if (earnedNow > 0) {
        ui.updateCoinDisplays('pop', $('win-body'));
      }
    }, 460);

    var shareBtn = $('btn-win-share');
    if (shareBtn && shareTextToUse) {
      shareBtn.onclick = function () { ui.shareResultText(shareTextToUse, shareUrlToUse); };
    }
    var copyBtn = $('btn-win-copy');
    if (copyBtn && shareTextToUse) {
      copyBtn.onclick = function () {
        var link = shareUrlToUse || ((State.CONFIG && State.CONFIG.shareUrl) ? State.CONFIG.shareUrl : '');
        ui.copyResultText(shareTextToUse + (link ? '\n' + link : ''));
      };
    }
    var chestBtn = $('btn-win-chest');
    if (chestBtn) {
      chestBtn.onclick = function () {
        var cRes = Quests.claimQuestChest();
        if (cRes.ok) {
          ui.haptic('ok');
          ui.playSfx('playCoin');
          ui.updateCoinDisplays('pop', chestBtn);
          chestBtn.remove();
          ui.showToast('Сундук дня открыт: +' + cRes.reward + ' монет!');
        }
      };
    }
    var topicRewBtn = $('btn-win-topic-rew');
    if (topicRewBtn) {
      topicRewBtn.onclick = function () {
        ui.closeModal('modal-win');
        ui.showScreen('home');
        modals.openProfile('vocab', 'topics');
      };
    }
    var achBtn = $('btn-win-ach');
    if (achBtn) {
      achBtn.onclick = function () {
        ui.closeModal('modal-win');
        ui.showScreen('home');
        modals.openProfile('stats');
      };
    }
    var archBtn = $('btn-win-archive');
    if (archBtn) {
      archBtn.onclick = function () {
        ui.closeModal('modal-win');
        ui.showScreen('home');
        modals.renderArchiveModal();
        ui.openModal('modal-archive');
      };
    }
    var nextBtn = $('btn-win-next');
    if (nextBtn) {
      nextBtn.onclick = function () {
        ui.closeModal('modal-win');
        openCampaignLevel(currentPuzzle.level + 1);
      };
    }
    var duelNewBtn = $('btn-win-duel-new');
    if (duelNewBtn) {
      duelNewBtn.onclick = function () {
        var szDuel = currentPuzzle.size === 7 ? 7 : 6;
        ui.closeModal('modal-win');
        startPuzzle(Generator.buildDuelPuzzle(szDuel));
      };
    }
    var fpAgainBtn = $('btn-win-fp-again');
    if (fpAgainBtn) {
      fpAgainBtn.onclick = function () {
        var szAttr = Number(fpAgainBtn.getAttribute('data-next-fp-size'));
        var szNext = (szAttr >= 5 && szAttr <= 10) ? szAttr : currentPuzzle.size;
        var diffNext = currentPuzzle.freePlayDiff || 'mixed';
        var topicNext = currentPuzzle.freePlayTopic || '';
        ui.closeModal('modal-win');
        openFreePlay(szNext, diffNext, topicNext);
      };
    }
    var againBtn = $('btn-win-again');
    if (againBtn) {
      againBtn.onclick = function () {
        ui.closeModal('modal-win');
        ui.showScreen('home');
        modals.renderWagerModal();
        ui.openModal('modal-wager');
      };
    }
    var homeBtn = $('btn-win-home');
    if (homeBtn) {
      homeBtn.onclick = function () {
        ui.closeModal('modal-win');
        ui.showScreen('home');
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
    var ui = UI();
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
        ui.showToast('Это слово уже открыто');
        closeHintMenu();
        return;
      }
    }

    if (targets.length === 0) {
      closeHintMenu();
      return;
    }

    if (!State.spendCoins(cost)) {
      ui.haptic('err');
      ui.playSfx('playError');
      ui.updateCoinDisplays('shake');
      ui.showToast('Недостаточно монет (нужно ' + cost + ')');
      return;
    }

    usedHint = true;
    wordCombo = 0;
    skippedLockedQueue = [];
    closeHintMenu();
    ui.updateCoinDisplays('pop');
    ui.haptic('medium');
    ui.playSfx('playHint');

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

  function clearBackRepeat() {
    if (backHoldTimeout) { clearTimeout(backHoldTimeout); backHoldTimeout = null; }
    if (backHoldInterval) { clearInterval(backHoldInterval); backHoldInterval = null; }
  }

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

      var deferTap = (alt === 'Ъ');
      if (!deferTap) {
        inputLetter(ch);
      }

      var entry = { btn: btn, ch: ch, alt: alt, deferTap: deferTap, longFired: false, longTimer: null };
      if (alt) {
        entry.longTimer = setTimeout(function () {
          entry.longFired = true;
          btn.setAttribute('data-preview', alt);
          UI().haptic('medium');
          if (alt === 'Ъ') {
            inputLetter('Ъ');
          }
        }, 380);
      }
      activePointers.set(e.pointerId, entry);
    });

    function finishPointer(e, isCancel) {
      var entry = activePointers.get(e.pointerId);
      if (!entry) return;
      if (entry.longTimer) clearTimeout(entry.longTimer);
      if (entry.isBack) clearBackRepeat();
      if (!isCancel && entry.deferTap && !entry.longFired && entry.ch) {
        inputLetter(entry.ch);
      }
      entry.btn.classList.remove('pressed');
      if (entry.ch) entry.btn.setAttribute('data-preview', entry.ch);
      activePointers.delete(e.pointerId);
    }

    kb.addEventListener('pointerup', function (e) { finishPointer(e, false); });
    kb.addEventListener('pointercancel', function (e) { finishPointer(e, true); });
  }

  function bindPhysicalKeyboard() {
    window.addEventListener('keydown', function (e) {
      if (UI().getCurrentScreen() !== 'game') return;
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

  function bindGameEvents() {
    var ui = UI();
    renderHintMenu();
    buildKeyboard();
    bindPhysicalKeyboard();

    $('btn-back').onclick = function () {
      handleGameBack();
    };

    $('btn-game-sound').onclick = function () {
      var cur = State.getSettings().sound !== false;
      var nextVal = !cur;
      State.setSetting('sound', nextVal);
      syncGameSoundButton();
      ui.haptic('light');
      if (nextVal) ui.playSfx('playToggle', true);
      ui.showToast(nextVal ? 'Звук включён' : 'Звук выключен', 1400);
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
          ui.haptic('light');
          ui.playSfx('playToggle');
          stepClue(dx < 0 ? 1 : -1);
        }
      }, { passive: true });
    }

    $('clue-text-wrap').onclick = function () {
      if (!currentPuzzle) return;
      if (Date.now() - clueSwipedRecently < 260) return;
      closeHintMenu();
      Modals().renderCluesModal();
      ui.openModal('modal-clues');
    };
  }

  function isWagerProtected() {
    return !!(currentPuzzle && currentPuzzle.isWager && !puzzleSolved && wagerLives > 0);
  }

  function getCluesViewState() {
    return {
      puzzle: currentPuzzle,
      activeWordIdx: activeWordIdx,
      isWordLocked: isWordLocked
    };
  }

  window.CROSSLY.Game = {
    openCampaignLevel: openCampaignLevel,
    openDailyPuzzle: openDailyPuzzle,
    openFreePlay: openFreePlay,
    startWager: startWager,
    startPuzzle: startPuzzle,
    handleGameBack: handleGameBack,
    closeHintMenu: closeHintMenu,
    flushPendingWrongClear: flushPendingWrongClear,
    saveDraftNow: saveDraftNow,
    stopModeTick: stopModeTick,
    updateGridSize: updateGridSize,
    syncGameSoundButton: syncGameSoundButton,
    isWagerProtected: isWagerProtected,
    getCluesViewState: getCluesViewState,
    jumpToWord: jumpToWord,
    bindGameEvents: bindGameEvents
  };
})();
