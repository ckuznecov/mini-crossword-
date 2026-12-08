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
  function Game() { return window.CROSSLY.Game; }
  function $(id) { return document.getElementById(id); }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  var activeShopTab = 'mascot';
  var activeWardrobeSlot = 'hats';
  var shopPreview = {
    palette: 'graphite',
    tile: 'classic',
    font: 'standard',
    hat: 'none',
    eyes: 'none',
    outfit: 'none'
  };
  var activeProfileTab = 'stats';
  var vocabFilter = 'learned';
  var vocabQuery = '';
  var vocabTopicId = '';
  var vocabTopicLabel = '';
  var onboardStep = 0;
  var onboardTouchX = 0;
  var adminResetArmed = false;

  // Free Play selection state
  var fpSelectedSize = 7;
  var fpSelectedDiff = 'mixed';
  var fpSelectedTopic = '';
  var fpTopicPickerOpen = false;
  var fpTopicQuery = '';

  // ==================== MODAL: DAILY GIFT (7 DAYS + SHIELD) ====================
  function renderDailyCard() {
    var card = $('daily-card');
    if (!card) return;
    var ui = UI();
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
      : 'Следующий через ' + ui.formatHMS(st.remainingMs);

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
        ui.haptic('ok');
        ui.playSfx('playCoin');
        ui.updateCoinDisplays('pop', origin);
        ui.triggerMascotWink('Монеты в копилке!');
        renderDailyCard();
        ui.updateLobbyRailBadges();
        if (res.finishedWeek) {
          ui.showToast('Неделя завершена! +' + res.reward + ' монет');
        } else {
          ui.showToast('День ' + res.claimedDay + ': +' + res.reward + ' монет');
        }
      };
    }

    var shBtn = $('btn-buy-shield');
    if (shBtn) {
      shBtn.onclick = function () {
        var r = State.buyShield();
        if (r.ok) {
          ui.haptic('ok');
          ui.playSfx('playCoin');
          ui.updateCoinDisplays('pop');
          renderDailyCard();
          ui.showToast('Щит серии куплен! Сохранит календарь при пропуске');
        } else if (r.reason === 'coins') {
          ui.haptic('err');
          ui.playSfx('playError');
          ui.updateCoinDisplays('shake');
          ui.showToast('Недостаточно монет (нужно ' + State.ECONOMY.shieldCost + ')');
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
    var ui = UI();
    var dp = State.getDailyPuzzleStatus();
    ui.setLastRenderedDateKey(dp.dateKey);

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
          '<div class="reward-row"><span>Ваше время</span><span class="reward-val">' + Icons.svgIcon('clock', 14) + ' ' + ui.formatMS(dp.timeSec) + '</span></div>' +
          '<div class="reward-row"><span>Новый кроссворд через</span><span class="reward-val" id="dp-next-timer">' + ui.formatHMS(dp.msUntilNext) + '</span></div>' +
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
        ui.closeModal('modal-daily-puzzle');
        renderArchiveModal();
        ui.openModal('modal-archive');
      };
    }

    var playBtn = $('btn-dp-play');
    if (playBtn) {
      playBtn.onclick = function () {
        ui.closeModal('modal-daily-puzzle');
        ui.setReturnScreen('home');
        Game().openDailyPuzzle();
      };
    }

    var shareBtn = $('btn-dp-share');
    if (shareBtn) {
      shareBtn.onclick = function () {
        var puz = Generator.buildDailyPuzzle(dp.dateKey, false);
        var txt = ui.buildDailyShareText(puz, dp.timeSec, dp.clean, dp.streak);
        ui.shareResultText(txt);
      };
    }
  }

  // ==================== MODAL: FREE PLAY SELECTOR (SIZE + DIFFICULTY + 50 TOPICS) ====================
  function openFreePlayForTopic(topicId) {
    var ui = UI();
    fpSelectedTopic = (topicId && Dict.CATEGORIES[topicId]) ? topicId : '';
    fpTopicPickerOpen = false;
    fpTopicQuery = '';
    if (fpSelectedTopic && Vocab && Vocab.getTopicStatsForSize) {
      var ts = Vocab.getTopicStatsForSize(fpSelectedTopic, fpSelectedSize);
      if (!ts.done && ts.unlearnedFit === 0 && ts.minUnlearnedLen > fpSelectedSize) {
        fpSelectedSize = Math.min(10, Math.max(7, ts.minUnlearnedLen));
      }
    }
    renderFreePlayModal();
    ui.openModal('modal-freeplay');
  }

  function renderFreePlayTopicListOnly() {
    var listEl = $('fp-topic-list');
    if (!listEl || !Vocab || typeof Vocab.getTopicProgress !== 'function') return;
    var tp = Vocab.getTopicProgress();
    var q = fpTopicQuery.trim().toLowerCase().replace(/ё/g, 'е');

    var coreTopics = [];
    for (var i = 0; i < tp.topics.length; i++) {
      var item = tp.topics[i];
      if (item.isSpecial) continue;
      if (q && item.label.toLowerCase().replace(/ё/g, 'е').indexOf(q) === -1) continue;
      coreTopics.push(item);
    }

    var allBtnHtml = !q
      ? '<button type="button" class="fp-topic-all' + (!fpSelectedTopic ? ' active' : '') + '" data-fp-pick-topic="">' +
          '<span>' + Icons.svgIcon('shuffle', 14) + ' Все 50 тем (случайные слова)</span>' +
          '<small>' + (!fpSelectedTopic ? 'Выбрано' : '4 029 слов') + '</small>' +
        '</button>'
      : '';

    if (coreTopics.length === 0) {
      listEl.innerHTML = allBtnHtml + '<div class="vocab-empty">Темы по вашему запросу не найдены.</div>';
      return;
    }

    var cardsHtml = '';
    for (var j = 0; j < coreTopics.length; j++) {
      var t = coreTopics[j];
      var isSel = fpSelectedTopic === t.id;
      var cls = 'vocab-topic-card' + (t.done ? ' done' : '') + (isSel ? ' fp-picked' : '');
      var badge = t.done
        ? Icons.svgIcon('check', 12) + ' 100%'
        : (t.learned + '/' + t.total);
      cardsHtml +=
        '<button type="button" class="' + cls + '" data-fp-pick-topic="' + t.id + '">' +
          '<div class="vocab-topic-top">' +
            '<span class="vocab-topic-name">' + escapeHtml(t.label) + '</span>' +
            '<span class="vocab-topic-stat">' + badge + '</span>' +
          '</div>' +
          '<div class="vocab-topic-track"><div class="vocab-topic-fill" style="width:' + t.pct + '%"></div></div>' +
        '</button>';
    }

    listEl.innerHTML = allBtnHtml + '<div class="vocab-topics-grid">' + cardsHtml + '</div>';
  }

  function renderFreePlayModal() {
    var box = $('freeplay-body');
    if (!box) return;

    if (fpTopicPickerOpen) {
      box.innerHTML =
        '<div class="fp-picker-head">' +
          '<button type="button" class="btn-mini" data-fp-close-topics="1">' + Icons.svgIcon('back', 14) + ' Назад</button>' +
          '<span class="fp-picker-title">Выберите тему слов</span>' +
        '</div>' +
        '<div class="vocab-search-box">' +
          Icons.svgIcon('search', 14) +
          '<input id="fp-topic-search" type="text" placeholder="Поиск среди 50 тем..." value="' + escapeHtml(fpTopicQuery) + '">' +
        '</div>' +
        '<div id="fp-topic-list" class="fp-topic-list"></div>';

      renderFreePlayTopicListOnly();
      var sInp = $('fp-topic-search');
      if (sInp) {
        sInp.oninput = function () {
          fpTopicQuery = sInp.value || '';
          renderFreePlayTopicListOnly();
        };
      }
      return;
    }

    var fpSt = State.getFreePlayStatus();
    var rew = State.ECONOMY.freePlayRewards[fpSelectedSize] || 8;
    var sizes = [
      { sz: 5,  tag: 'Быстрый' },
      { sz: 6,  tag: 'Лёгкий' },
      { sz: 7,  tag: 'Классика' },
      { sz: 8,  tag: 'Средний' },
      { sz: 9,  tag: 'Большой' },
      { sz: 10, tag: 'Максимум' }
    ];
    var diffs = [
      { id: 'easy',   name: 'Лёгкая',    desc: 'Повседневные слова' },
      { id: 'medium', name: 'Средняя',   desc: 'Баланс и эрудиция' },
      { id: 'hard',   name: 'Сложная',   desc: 'Для знатоков слов' },
      { id: 'mixed',  name: 'Смешанная', desc: 'Все слова темы' }
    ];

    var sizesHtml = '';
    for (var i = 0; i < sizes.length; i++) {
      var sItem = sizes[i];
      var active = fpSelectedSize === sItem.sz ? ' active' : '';
      sizesHtml +=
        '<button type="button" class="fp-chip' + active + '" data-fp-size="' + sItem.sz + '">' +
          '<span>' + sItem.sz + '×' + sItem.sz + '</span>' +
          '<small>' + sItem.tag + '</small>' +
        '</button>';
    }

    var diffsHtml = '';
    for (var j = 0; j < diffs.length; j++) {
      var dItem = diffs[j];
      var dAct = fpSelectedDiff === dItem.id ? ' active' : '';
      diffsHtml +=
        '<button type="button" class="fp-diff-card' + dAct + '" data-fp-diff="' + dItem.id + '">' +
          '<strong>' + dItem.name + '</strong>' +
          '<span>' + dItem.desc + '</span>' +
        '</button>';
    }

    var topicName = fpSelectedTopic ? Dict.getCategoryLabel(fpSelectedTopic) : 'Все 50 тем';
    var topicSub = 'Случайные слова из всей базы (4 029 слов)';
    var topicHintHtml = '';
    if (fpSelectedTopic && Vocab && Vocab.getTopicStatsForSize) {
      var ts = Vocab.getTopicStatsForSize(fpSelectedTopic, fpSelectedSize);
      topicSub = ts.done
        ? ('Собрано 100% (' + ts.total + '/' + ts.total + ' слов)')
        : ('Открыто ' + ts.learned + ' из ' + ts.total + ' · Приоритет новым словам');
      if (!ts.done && ts.unlearnedFit === 0 && ts.minUnlearnedLen > fpSelectedSize) {
        topicHintHtml =
          '<div class="fp-topic-warn">' +
            'Все слова ≤' + fpSelectedSize + ' букв в этой теме уже открыты — выберите поле <strong>' + ts.minUnlearnedLen + '×' + ts.minUnlearnedLen + '</strong> или больше!' +
          '</div>';
      }
    }

    var rewInfo = fpSt.rewardsLeft > 0
      ? 'Награда: <strong>+' + rew + ' ' + Icons.coinSVG(12) + '</strong> (+' + State.ECONOMY.freePlayCleanBonus + ' чисто) · С наградой сегодня: <strong>' + fpSt.rewardsLeft + '/' + fpSt.maxPerDay + '</strong>'
      : 'Дневной лимит монет выбран (' + fpSt.maxPerDay + '/' + fpSt.maxPerDay + '), но решать можно без ограничений!';

    var ctaTitle = fpSelectedTopic
      ? ('Играть: ' + escapeHtml(topicName) + ' · ' + fpSelectedSize + '×' + fpSelectedSize)
      : ('Собрать кроссворд ' + fpSelectedSize + '×' + fpSelectedSize);

    box.innerHTML =
      '<div class="fp-section-label">Тема слов</div>' +
      '<button type="button" class="fp-topic-trigger' + (fpSelectedTopic ? ' picked' : '') + '" data-fp-open-topics="1">' +
        '<div class="fp-topic-trigger-left">' +
          '<div class="fp-topic-trigger-name">' + Icons.svgIcon('books', 15) + ' ' + escapeHtml(topicName) + '</div>' +
          '<div class="fp-topic-trigger-sub">' + topicSub + '</div>' +
        '</div>' +
        '<span class="fp-topic-trigger-btn">' + (fpSelectedTopic ? 'Сменить' : 'Выбрать') + '</span>' +
      '</button>' +
      topicHintHtml +
      '<div class="fp-section-label">Размер поля</div>' +
      '<div class="fp-size-grid">' + sizesHtml + '</div>' +
      '<div class="fp-section-label">Сложность слов</div>' +
      '<div class="fp-diff-grid">' + diffsHtml + '</div>' +
      '<div class="wager-note" style="text-align:center">' + rewInfo + '</div>' +
      '<button type="button" class="btn-cta" data-fp-start="1">' +
        Icons.svgIcon('play', 15) + ' ' + ctaTitle +
      '</button>';
  }

  // ==================== MODAL: STAGE & RANK CEREMONY (NEW IN v9.0) ====================
  function openCeremonyModal(info) {
    var ui = UI();
    var box = $('ceremony-body');
    if (!box || !info) return;

    var hasStage = !!(info.stageCompletedId > 0);
    var hasRank = !!info.rankUp;
    var isGrandFinale = info.stageCompletedId === Dict.STAGES.length;

    var badgeText = isGrandFinale
      ? 'Гранд-финал · 105/105'
      : (hasStage ? 'Этап ' + info.stageCompletedId + ' пройден!' : 'Новый ранг!');

    var titleText = isGrandFinale
      ? 'Вы покорили Олимп!'
      : (hasStage ? 'Этап «' + info.stageCompletedName + '» завершён!' : 'Ранг повышен!');

    var subText = '';
    if (isGrandFinale) {
      subText = 'Все 105 уровней кампании CROSSLY пройдены! Впереди — Свободная игра, Кроссворд дня и Дуэли.';
    } else if (hasStage && info.nextStage) {
      subText = 'Открыт Этап ' + info.nextStage.id + ' · «' + info.nextStage.name + '» (' + info.nextStage.size + '×' + info.nextStage.size + ')!';
    } else if (hasRank) {
      subText = 'Ваше мастерство растёт с каждым кроссвордом!';
    }

    var rankHtml = hasRank
      ? '<div class="ceremony-rank-row">' +
          '<span class="ceremony-rank-old">' + info.prevRank + '</span>' +
          Icons.svgIcon('next', 14) +
          '<span class="ceremony-rank-new">' + Icons.svgIcon('crown', 13) + ' ' + info.newRank + '</span>' +
        '</div>'
      : '';

    var chestHtml = info.stageBonus > 0
      ? '<div class="ceremony-chest-box">' +
          '<div class="ceremony-chest-left">' + Icons.svgIcon('chest', 22) + '<span>Сундук за завершение этапа</span></div>' +
          '<div class="ceremony-chest-val">+' + info.stageBonus + ' ' + Icons.coinSVG(16) + '</div>' +
        '</div>'
      : '';

    var rowsHtml = '';
    if (info.baseCoins > 0) {
      rowsHtml += '<div class="reward-row"><span>За уровень ' + info.level + '</span><span class="reward-val">+' + info.baseCoins + ' ' + Icons.coinSVG(14) + '</span></div>';
    }
    if (info.themeBonus > 0) {
      rowsHtml += '<div class="reward-row"><span>Тематический бонус ×2</span><span class="reward-val">+' + info.themeBonus + ' ' + Icons.coinSVG(14) + '</span></div>';
    }
    if (info.cleanCoins > 0) {
      rowsHtml += '<div class="reward-row"><span>Чистая победа ' + Icons.svgIcon('star', 13) + '</span><span class="reward-val">+' + info.cleanCoins + ' ' + Icons.coinSVG(14) + '</span></div>';
    }

    var heroMascot = Mascot
      ? '<div class="win-mascot-wrap">' + Mascot.renderPencilSVG({ size: 96, showCloud: false, mood: 'celebrate' }) + '</div>'
      : '<div class="win-ico">' + Icons.svgIcon('crown', 30) + '</div>';

    var nextActionHtml = (!isGrandFinale && info.level < Dict.TOTAL_LEVELS)
      ? '<button type="button" id="btn-ceremony-next" class="btn-cta">На уровень ' + (info.level + 1) + '</button>'
      : '<button type="button" id="btn-ceremony-freeplay" class="btn-cta">' + Icons.svgIcon('shuffle', 15) + ' Свободная игра</button>';

    var alertsHtml = '';
    var qStatus = Quests ? Quests.getTodayQuests() : null;
    if (qStatus && qStatus.canClaimChest) {
      alertsHtml += '<button type="button" id="btn-ceremony-chest" class="win-ach-alert">' + Icons.svgIcon('chest', 15) + ' Все 3 задания дня выполнены! Забрать +' + qStatus.reward + ' ' + Icons.coinSVG(13) + '</button>';
    }
    var unclaimedTopics = (Vocab && Vocab.getUnclaimedTopicCount) ? Vocab.getUnclaimedTopicCount() : 0;
    if (unclaimedTopics > 0) {
      var tRewC = (State.ECONOMY && State.ECONOMY.topicMasterReward) || 50;
      alertsHtml += '<button type="button" id="btn-ceremony-topic-rew" class="win-ach-alert">' + Icons.svgIcon('bookOpen', 15) + ' Тема собрана на 100%! Забрать +' + tRewC + ' ' + Icons.coinSVG(13) + '</button>';
    }
    var unclaimedAch = Achievements ? Achievements.getUnclaimedCount() : 0;
    if (unclaimedAch > 0) {
      alertsHtml += '<button type="button" id="btn-ceremony-ach" class="win-ach-alert">' + Icons.svgIcon('award', 15) + ' Доступна награда в достижениях (' + unclaimedAch + ')</button>';
    }

    box.innerHTML =
      '<div class="ceremony-halo">' +
        '<div class="ceremony-badge">' + Icons.svgIcon('crown', 13) + ' ' + badgeText + '</div>' +
        heroMascot +
        '<h2 class="win-title">' + titleText + '</h2>' +
        '<div class="win-sub">' + subText + '</div>' +
        rankHtml +
      '</div>' +
      chestHtml +
      (rowsHtml ? '<div class="reward-list">' + rowsHtml + '</div>' : '') +
      alertsHtml +
      '<div class="win-actions">' +
        nextActionHtml +
        '<button type="button" id="btn-ceremony-home" class="btn-secondary">В главное меню</button>' +
      '</div>';

    ui.openModal('modal-ceremony');
    ui.playSfx('playCeremony');
    if (FX) FX.launchConfetti(true);
    if (info.totalEarned > 0) {
      ui.updateCoinDisplays('pop', $('ceremony-body'));
    }

    var cChestBtn = $('btn-ceremony-chest');
    if (cChestBtn) {
      cChestBtn.onclick = function () {
        var cRes = Quests.claimQuestChest();
        if (cRes.ok) {
          ui.haptic('ok');
          ui.playSfx('playCoin');
          ui.updateCoinDisplays('pop', cChestBtn);
          cChestBtn.remove();
          ui.showToast('Сундук дня открыт: +' + cRes.reward + ' монет!');
        }
      };
    }
    var cTopicBtn = $('btn-ceremony-topic-rew');
    if (cTopicBtn) {
      cTopicBtn.onclick = function () {
        ui.closeModal('modal-ceremony');
        ui.showScreen('home');
        openProfile('vocab', 'topics');
      };
    }
    var cAchBtn = $('btn-ceremony-ach');
    if (cAchBtn) {
      cAchBtn.onclick = function () {
        ui.closeModal('modal-ceremony');
        ui.showScreen('home');
        openProfile('stats');
      };
    }

    var nextBtn = $('btn-ceremony-next');
    if (nextBtn) {
      nextBtn.onclick = function () {
        ui.closeModal('modal-ceremony');
        Game().openCampaignLevel(info.level + 1);
      };
    }
    var fpBtn = $('btn-ceremony-freeplay');
    if (fpBtn) {
      fpBtn.onclick = function () {
        ui.closeModal('modal-ceremony');
        ui.showScreen('home');
        renderFreePlayModal();
        ui.openModal('modal-freeplay');
      };
    }
    var homeBtn = $('btn-ceremony-home');
    if (homeBtn) {
      homeBtn.onclick = function () {
        ui.closeModal('modal-ceremony');
        ui.showScreen('home');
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
    var ui = UI();
    if (State.isDailyPuzzleDone(dateKey)) {
      ui.closeModal('modal-archive');
      ui.setReturnScreen('home');
      Game().startPuzzle(Generator.buildDailyPuzzle(dateKey, true));
      return;
    }
    if (!State.isArchiveUnlocked(dateKey)) {
      var r = State.unlockArchiveDay(dateKey);
      if (!r.ok) {
        ui.haptic('err');
        ui.playSfx('playError');
        ui.updateCoinDisplays('shake');
        ui.showToast('Недостаточно монет (нужно ' + State.ECONOMY.archiveUnlockCost + ')');
        return;
      }
      ui.haptic('ok');
      ui.playSfx('playCoin');
      ui.updateCoinDisplays('pop');
      ui.showToast('Кроссворд за ' + State.formatDateRu(dateKey) + ' открыт!');
    }
    ui.closeModal('modal-archive');
    ui.setReturnScreen('home');
    Game().startPuzzle(Generator.buildDailyPuzzle(dateKey, true));
  }

  // ==================== DUEL WITH FRIEND MODAL ====================
  function renderDuelModal() {
    var ui = UI();
    var incoming = ui.getIncomingDuelData();
    var html = '';
    if (incoming) {
      html +=
        '<div class="wager-limit-banner locked">' +
          '<div class="wager-limit-left">' +
            '<div class="wager-limit-title">Вас вызвали на дуэль (' + incoming.size + '×' + incoming.size + ')!</div>' +
            '<div class="wager-limit-sub">Побейте время друга — <strong>' + ui.formatMS(incoming.targetSec) + '</strong> — и заберите +' + State.ECONOMY.duelWinBonus + ' монет.</div>' +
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
    var ui = UI();
    ui.setIncomingDuelData(null);
    ui.setReturnScreen('home');
    ui.closeModal('modal-duel');
    Game().startPuzzle(Generator.buildDuelPuzzle(size));
  }

  function acceptIncomingDuel() {
    var ui = UI();
    var d = ui.getIncomingDuelData();
    if (!d) return;
    ui.setIncomingDuelData(null);
    ui.setReturnScreen('home');
    ui.closeModal('modal-duel');
    Game().startPuzzle(Generator.buildDuelPuzzle(d.size, d.seed, d.targetSec, d.duelKey));
  }

  // ==================== INVITE FRIEND (STARTAPP + COIN BONUS) ====================
  function renderInviteModal() {
    var ui = UI();
    var st = State.getInviteStatus();
    var link = Platform ? Platform.buildInviteLink() : State.CONFIG.botUrl;

    var statusRight = '';
    if (st.canClaimBonus) {
      statusRight = '<strong>+' + st.reward + ' ' + Icons.coinSVG(13) + ' доступно</strong>';
    } else if (st.left > 0 && st.cooldownMs > 0) {
      statusRight = '<span>Бонус через <strong id="invite-modal-timer">' + ui.formatHMS(st.cooldownMs) + '</strong></span>';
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
      '<div class="invite-link-box">' + escapeHtml(link) + '</div>' +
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
          ui.updateCoinDisplays('pop', tgBtn);
          ui.triggerMascotWink('Спасибо за приглашение!');
          ui.playSfx('playCoin');
          ui.haptic('ok');
          ui.updateLobbyRailBadges();
          renderInviteModal();
          ui.showToast('Бонус за приглашение: +' + bonusRes.bonus + ' монет!', 2600);
        }
        if (Platform) {
          Platform.shareUrl(link, inviteText, ui.copyResultText);
        } else {
          ui.copyResultText(inviteText + '\n' + link);
        }
      };
    }

    var copyBtn = $('btn-invite-copy');
    if (copyBtn) {
      copyBtn.onclick = function () {
        var bonusRes = State.claimInviteSendBonus();
        if (bonusRes.rewarded) {
          ui.updateCoinDisplays('pop', copyBtn);
          ui.triggerMascotWink('Ссылка готова — делись!');
          ui.playSfx('playCoin');
          ui.haptic('ok');
          ui.updateLobbyRailBadges();
          renderInviteModal();
          ui.copyResultText(link, 'Ссылка скопирована! +' + bonusRes.bonus + ' монет');
        } else {
          ui.copyResultText(link, 'Ссылка-приглашение скопирована!');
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
    var seasonMode = (Mascot && typeof Mascot.getSeasonMode === 'function') ? Mascot.getSeasonMode() : 'auto';
    var activeSeason = (Mascot && typeof Mascot.getActiveSeason === 'function') ? Mascot.getActiveSeason() : 'winter';
    var seasonName = (Mascot && typeof Mascot.getSeasonLabel === 'function') ? Mascot.getSeasonLabel(activeSeason) : 'Зима';
    var seasonSubMap = {
      winter: 'Снежный островок, хвоя и снежинки',
      spring: 'Весенняя поляна, первоцветы и лепестки',
      summer: 'Летняя лужайка, камушки и звёздочки',
      autumn: 'Осенняя земля, кленовые листья и уют'
    };
    var seasonSub = seasonMode === 'auto'
      ? ('По календарю · сейчас: ' + seasonName)
      : (seasonSubMap[activeSeason] || 'Сезонный островок под ногами маскота');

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
            '<div class="settings-sub">Мягкие клики, комбо-аккорды и победа</div>' +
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
            '<div class="settings-sub">Сезонные частицы в главном меню</div>' +
          '</div>' +
        '</div>' +
        '<button type="button" class="switch-btn' + (effectsOn ? ' on' : '') + '" data-toggle-setting="effects" role="switch" aria-checked="' + effectsOn + '" aria-label="Анимация фона"></button>' +
      '</div>' +
      '<div class="settings-row settings-row-col">' +
        '<div class="settings-left">' +
          '<div class="settings-ico">' + Icons.svgIcon('crown', 18) + '</div>' +
          '<div>' +
            '<div class="settings-title">Сезонный стиль</div>' +
            '<div class="settings-sub">' + seasonSub + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="seg-control seg-5" role="radiogroup" aria-label="Сезон маскота">' +
          '<button type="button" class="seg-btn' + (seasonMode === 'auto' ? ' active' : '') + '" data-season-mode="auto">Авто</button>' +
          '<button type="button" class="seg-btn' + (seasonMode === 'winter' ? ' active' : '') + '" data-season-mode="winter">Зима</button>' +
          '<button type="button" class="seg-btn' + (seasonMode === 'spring' ? ' active' : '') + '" data-season-mode="spring">Весна</button>' +
          '<button type="button" class="seg-btn' + (seasonMode === 'summer' ? ' active' : '') + '" data-season-mode="summer">Лето</button>' +
          '<button type="button" class="seg-btn' + (seasonMode === 'autumn' ? ' active' : '') + '" data-season-mode="autumn">Осень</button>' +
        '</div>' +
      '</div>' +
      homeRowHtml +
      '<button type="button" class="btn-secondary" data-replay-onboard="1">' +
        Icons.svgIcon('help', 16) + ' Показать обучение' +
      '</button>' +
      '<div class="settings-footer">CROSSLY · v9.5</div>';
  }

  // ==================== ONBOARDING (3 QUICK CARDS) ====================
  function getOnboardingSlides() {
    return [
      {
        title: 'Слова фиксируются сами',
        desc: 'Верное слово сразу вспыхивает зелёным. Серии слов без ошибок запускают Комбо с нарастающим звуком и бонусными монетами!',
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
        desc: 'Проходите уровни без подсказок (не более 2 ошибок) ради золотой звезды, а золотая клетка даёт мгновенные монеты с первой попытки.',
        visual:
          '<div class="ob-demo-badges">' +
            '<div class="ob-badge-box">' + Icons.svgIcon('star', 18) + ' Чисто</div>' +
            '<div class="ob-badge-box">+Бонус ' + Icons.coinSVG(17) + '</div>' +
          '</div>'
      },
      {
        title: 'Кроссворд дня, Дуэли и Свободная',
        desc: 'Собирайте 3 задания дня ради сундука, соревнуйтесь с друзьями в Дуэли, удваивайте монеты на Ставке или играйте в Свободную игру.',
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
    UI().openModal('modal-onboarding');
  }

  function finishOnboarding() {
    var ui = UI();
    State.setOnboardingSeen(true);
    ui.closeModal('modal-onboarding');
    ui.playSfx('playToggle', false);
    ui.haptic('light');
  }

  // ==================== PROFILE MODAL (2 TABS: STATS/ACH/SHARE + ERUDITE DICTIONARY & 50 TOPICS) ====================
  function openProfile(tab, subFilter) {
    if (tab) activeProfileTab = tab;
    if (subFilter) {
      vocabFilter = subFilter;
      if (subFilter === 'topics') vocabQuery = '';
    }
    renderProfileModal();
    UI().openModal('modal-profile');
  }

  function buildProfileShareText() {
    var s = State.get();
    var rank = State.getRank(s.completed.length);
    var summary = Vocab ? Vocab.getVocabSummary() : { learnedCount: 0, totalCount: 4029 };
    var vocabPct = summary.totalCount > 0 ? Math.round((summary.learnedCount / summary.totalCount) * 100) : 0;

    var lines = [
      'CROSSLY · Профиль игрока',
      'Ранг: ' + rank,
      'Уровни: ' + s.completed.length + ' / ' + Dict.TOTAL_LEVELS + ' | Чистых побед: ' + s.cleanLevels.length,
      'Словарь эрудита: ' + summary.learnedCount + ' / ' + summary.totalCount + ' (' + vocabPct + '%)',
      'Всего слов отгадано: ' + s.stats.wordsSolved
    ];
    if (s.stats.bestDailyStreak > 1) {
      lines.push('Рекорд серии «Кроссворд дня»: ' + s.stats.bestDailyStreak + ' дн.');
    }
    if (s.duel && s.duel.wins > 0) {
      lines.push('Побед в дуэлях: ' + s.duel.wins);
    }
    lines.push('');
    lines.push('Присоединяйся и забирай +50 монет на старт:');
    return lines.join('\n');
  }

  function renderProfileModal() {
    var unclAchTab = Achievements ? Achievements.getUnclaimedCount() : 0;
    var unclTopTab = (Vocab && Vocab.getUnclaimedTopicCount) ? Vocab.getUnclaimedTopicCount() : 0;
    var tabs = document.querySelectorAll('[data-profile-tab]');
    for (var t = 0; t < tabs.length; t++) {
      var tk = tabs[t].getAttribute('data-profile-tab');
      tabs[t].classList.toggle('active', tk === activeProfileTab);
      if (tk === 'stats') {
        tabs[t].innerHTML = 'Достижения' + (unclAchTab > 0 ? ' <span class="tab-count-pill">' + unclAchTab + '</span>' : '');
      } else if (tk === 'vocab') {
        tabs[t].innerHTML = 'Словарь эрудита' + (unclTopTab > 0 ? ' <span class="tab-count-pill">' + unclTopTab + '</span>' : '');
      }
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
      '</div>' +
      '<div class="profile-share-row">' +
        '<button type="button" class="btn-profile-share" data-share-profile="1">' + Icons.svgIcon('share', 15) + ' Поделиться прогрессом</button>' +
        '<button type="button" class="btn-profile-copy" data-copy-profile="1" aria-label="Скопировать профиль">' + Icons.svgIcon('copy', 16) + '</button>' +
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

    var activeTopicHtml = '';
    if (vocabTopicId && vocabFilter !== 'topics') {
      var canPlayTopic = !!(Dict.CATEGORIES && Dict.CATEGORIES[vocabTopicId]);
      var playTopicBtn = canPlayTopic
        ? '<button type="button" class="vocab-topic-play" data-play-vocab-topic="' + vocabTopicId + '">' + Icons.svgIcon('play', 11) + ' Играть</button>'
        : '';
      activeTopicHtml =
        '<div class="vocab-active-topic">' +
          '<span class="vocab-active-topic-lbl">Тема: <strong>' + escapeHtml(vocabTopicLabel) + '</strong></span>' +
          '<div class="vocab-active-topic-btns">' +
            playTopicBtn +
            '<button type="button" class="vocab-topic-clear" data-clear-vocab-topic="1">' + Icons.svgIcon('close', 13) + '</button>' +
          '</div>' +
        '</div>';
    }
    var unclTopFilter = (Vocab && Vocab.getUnclaimedTopicCount) ? Vocab.getUnclaimedTopicCount() : 0;

    var placeholder = vocabFilter === 'topics' ? 'Поиск среди 50 тем...' : 'Поиск слова или темы...';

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
            '<input id="vocab-search-input" type="text" placeholder="' + placeholder + '" value="' + escapeHtml(vocabQuery) + '">' +
          '</div>' +
          '<div class="vocab-filter-group">' +
            '<button type="button" class="vocab-filter-btn' + (vocabFilter === 'learned' ? ' active' : '') + '" data-vocab-filter="learned">Открытые</button>' +
            '<button type="button" class="vocab-filter-btn' + (vocabFilter === 'topics' ? ' active' : '') + (unclTopFilter > 0 ? ' has-alert' : '') + '" data-vocab-filter="topics">Темы' + (unclTopFilter > 0 ? ' +' + unclTopFilter : '') + '</button>' +
            '<button type="button" class="vocab-filter-btn' + (vocabFilter === 'all' ? ' active' : '') + '" data-vocab-filter="all">Все</button>' +
          '</div>' +
        '</div>' +
        activeTopicHtml +
      '</div>' +
      '<div id="vocab-list" class="vocab-list"></div>';

    if (vocabFilter === 'topics') {
      renderVocabTopicsOnly();
    } else {
      renderVocabListOnly(summary);
    }

    var inp = $('vocab-search-input');
    if (inp) {
      inp.oninput = function () {
        vocabQuery = inp.value || '';
        if (vocabFilter === 'topics') renderVocabTopicsOnly();
        else renderVocabListOnly(summary);
      };
    }
  }

  function renderVocabTopicsOnly() {
    var listEl = $('vocab-list');
    if (!listEl || !Vocab || typeof Vocab.getTopicProgress !== 'function') return;
    var tp = Vocab.getTopicProgress();
    var q = vocabQuery.trim().toLowerCase().replace(/ё/g, 'е');

    var matched = [];
    for (var i = 0; i < tp.topics.length; i++) {
      var item = tp.topics[i];
      if (q && item.label.toLowerCase().replace(/ё/g, 'е').indexOf(q) === -1) continue;
      matched.push(item);
    }

    if (matched.length === 0) {
      listEl.innerHTML = '<div class="vocab-empty">Темы по вашему запросу не найдены.</div>';
      return;
    }

    var headHtml =
      '<div class="vocab-topics-summary">' +
        '<span>Собрано на 100%: <strong>' + tp.completedTopics + ' / ' + tp.coreCount + '</strong></span>' +
        '<span>За тему: <strong>+' + (tp.rewardAmount || 50) + ' ' + Icons.coinSVG(12) + '</strong></span>' +
      '</div>';

    var cardsHtml = '';
    for (var j = 0; j < matched.length; j++) {
      var t = matched[j];
      if (t.canClaimReward) {
        cardsHtml +=
          '<div class="vocab-topic-card ready" data-pick-vocab-topic="' + t.id + '" data-pick-vocab-label="' + escapeHtml(t.label) + '">' +
            '<div class="vocab-topic-ready-left">' +
              '<div class="vocab-topic-top">' +
                '<span class="vocab-topic-name">' + Icons.svgIcon('crown', 13) + ' ' + escapeHtml(t.label) + '</span>' +
                '<span class="vocab-topic-stat">100% (' + t.total + '/' + t.total + ')</span>' +
              '</div>' +
              '<div class="vocab-topic-track"><div class="vocab-topic-fill" style="width:100%"></div></div>' +
            '</div>' +
            '<button type="button" class="btn-mini primary" data-claim-topic-rew="' + t.id + '">+' + t.reward + ' ' + Icons.coinSVG(13) + '</button>' +
          '</div>';
      } else {
        var cls = 'vocab-topic-card' + (t.done ? ' done' : '') + (t.isSpecial ? ' special' : '');
        var badge = t.done
          ? (Icons.svgIcon(t.rewardClaimed ? 'crown' : 'check', 12) + ' 100%')
          : (t.learned + '/' + t.total);
        cardsHtml +=
          '<button type="button" class="' + cls + '" data-pick-vocab-topic="' + t.id + '" data-pick-vocab-label="' + escapeHtml(t.label) + '">' +
            '<div class="vocab-topic-top">' +
              '<span class="vocab-topic-name">' + escapeHtml(t.label) + '</span>' +
              '<span class="vocab-topic-stat">' + badge + '</span>' +
            '</div>' +
            '<div class="vocab-topic-track"><div class="vocab-topic-fill" style="width:' + t.pct + '%"></div></div>' +
          '</button>';
      }
    }

    listEl.innerHTML = headHtml + '<div class="vocab-topics-grid">' + cardsHtml + '</div>';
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
      if (vocabTopicId && it.topicId !== vocabTopicId) continue;
      var isOpen = !!map[it.w];
      if (vocabFilter === 'learned' && !isOpen) continue;
      if (q) {
        var hay = (it.w + ' ' + it.tag + ' ' + (isOpen ? it.c : '')).toLowerCase().replace(/ё/g, 'е');
        if (hay.indexOf(q) === -1) continue;
      }
      matched.push({ item: it, open: isOpen });
      if (matched.length >= 100) break;
    }

    if (matched.length === 0) {
      listEl.innerHTML = '<div class="vocab-empty">' +
        (vocabFilter === 'learned' && !vocabTopicId && summary.learnedCount === 0
          ? 'Отгадайте первые слова в кроссвордах, чтобы пополнить Словарь эрудита.'
          : (vocabFilter === 'learned' && vocabTopicId
            ? 'В этой теме пока нет открытых слов. Нажмите «Все», чтобы посмотреть скрытый список.'
            : 'Ничего не найдено по запросу.')) +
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
    if (matched.length >= 100) {
      html += '<div class="vocab-empty">Показаны первые 100 слов. Уточните запрос в поиске.</div>';
    }
    listEl.innerHTML = html;
  }

  // ==================== SHOP MODAL (4 TABS: MASCOT WARDROBE + PALETTES + TILES + FONTS) ====================
  function resetShopPreviewToEquipped() {
    var s = State.get();
    shopPreview.palette = s.palette || 'graphite';
    shopPreview.tile = s.tileStyle || 'classic';
    shopPreview.font = s.fontStyle || 'standard';
    var look = State.getMascotLook ? State.getMascotLook() : { hat: 'none', eyes: 'none', outfit: 'none' };
    shopPreview.hat = look.hat;
    shopPreview.eyes = look.eyes;
    shopPreview.outfit = look.outfit;
  }

  function renderShopPreview() {
    var wrap = $('shop-preview-wrap');
    if (!wrap) return;
    var s = State.get();

    if (activeShopTab === 'mascot' && Mascot) {
      var prevLook = { hat: shopPreview.hat, eyes: shopPreview.eyes, outfit: shopPreview.outfit };
      var unownedLook =
        !State.isMascotItemOwned('hats', prevLook.hat) ||
        !State.isMascotItemOwned('eyes', prevLook.eyes) ||
        !State.isMascotItemOwned('outfits', prevLook.outfit);
      var eqLook = State.getMascotLook();
      var differsEq = prevLook.hat !== eqLook.hat || prevLook.eyes !== eqLook.eyes || prevLook.outfit !== eqLook.outfit;

      var capPill = unownedLook
        ? '<span class="preview-pill">Примерка</span>'
        : '<span>Ваш образ</span>';
      var resetBtnHtml = differsEq
        ? '<button type="button" class="shop-reset-look" data-shop-reset-look="1">Сбросить</button>'
        : '';

      wrap.innerHTML =
        '<div class="shop-preview-stage shop-mascot-stage">' +
          '<div class="shop-mascot-podium">' +
            Mascot.renderPencilSVG({ size: 126, showGround: true, mood: unownedLook ? 'wink' : 'happy', look: prevLook }) +
          '</div>' +
          '<div class="shop-preview-caption">' +
            capPill +
            '<span>Нажимайте на вещи для живой примерки</span>' +
            resetBtnHtml +
          '</div>' +
        '</div>';
      return;
    }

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
    if (activeShopTab === 'mascot') {
      var look = State.getMascotLook();
      var slotKeyMap = { hats: 'hat', eyes: 'eyes', outfits: 'outfit' };
      var curSlotKey = slotKeyMap[activeWardrobeSlot] || 'hat';
      var items = (State.SHOP.mascot && State.SHOP.mascot[activeWardrobeSlot]) ? State.SHOP.mascot[activeWardrobeSlot] : [];

      html +=
        '<div class="wardrobe-slots" role="tablist">' +
          '<button type="button" class="wardrobe-slot-btn' + (activeWardrobeSlot === 'hats' ? ' active' : '') + '" data-wardrobe-slot="hats">Голова</button>' +
          '<button type="button" class="wardrobe-slot-btn' + (activeWardrobeSlot === 'eyes' ? ' active' : '') + '" data-wardrobe-slot="eyes">Очки</button>' +
          '<button type="button" class="wardrobe-slot-btn' + (activeWardrobeSlot === 'outfits' ? ' active' : '') + '" data-wardrobe-slot="outfits">Одежда</button>' +
        '</div>';

      for (var mi = 0; mi < items.length; mi++) {
        var it = items[mi];
        var mOwned = State.isMascotItemOwned(activeWardrobeSlot, it.id);
        var mActive = look[curSlotKey] === it.id;
        var mPrev = !mActive && shopPreview[curSlotKey] === it.id;
        var mSw = '';
        for (var sk = 0; sk < it.swatches.length; sk++) {
          mSw += '<span class="swatch" style="background:' + it.swatches[sk] + '"></span>';
        }
        var mBtn = mActive
          ? '<span class="shop-action active-tag">' + Icons.svgIcon('check', 13) + ' Надето</span>'
          : (mOwned
            ? '<button type="button" class="shop-action" data-mascot-pick="' + activeWardrobeSlot + ':' + it.id + '">Надеть</button>'
            : '<button type="button" class="shop-action buy" data-mascot-buy="' + activeWardrobeSlot + ':' + it.id + '">' + it.price + ' ' + Icons.coinSVG(13) + '</button>');
        html +=
          '<div class="shop-item' + (mActive ? ' selected' : '') + (mPrev ? ' previewing' : '') + '" data-mascot-preview="' + activeWardrobeSlot + ':' + it.id + '">' +
            '<div class="shop-item-info">' +
              '<div class="swatch-row">' + mSw + '</div>' +
              '<div>' +
                '<div class="shop-name">' + it.name + '</div>' +
                '<div class="shop-desc">' + it.desc + '</div>' +
              '</div>' +
            '</div>' +
            mBtn +
          '</div>';
      }
    } else if (activeShopTab === 'palettes') {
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
    var ui = UI();
    var ws = State.getWagerStatus();
    var tiers = State.ECONOMY.wagerTiers;

    var limitSub = '';
    var limitBadge = '';
    if (ws.canPlay) {
      limitSub = 'Интервал между вызовами: 2 часа';
      limitBadge = Icons.svgIcon('check', 13) + ' Доступен';
    } else if (ws.reason === 'cooldown') {
      limitSub = 'Перерыв 2 часа между вызовами';
      limitBadge = Icons.svgIcon('clock', 13) + ' <span id="wager-modal-timer">' + ui.formatHMS(ws.waitMs) + '</span>';
    } else {
      limitSub = 'Лимит на сегодня исчерпан (обновится в 00:00)';
      limitBadge = Icons.svgIcon('clock', 13) + ' <span id="wager-modal-timer">' + ui.formatHMS(ws.waitMs) + '</span>';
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
    var st = Game().getCluesViewState();
    if (!st || !st.puzzle) return;
    var puzzle = st.puzzle;
    var acrossHtml = '';
    var downHtml = '';
    for (var i = 0; i < puzzle.words.length; i++) {
      var wObj = puzzle.words[i];
      var solved = st.isWordLocked(wObj);
      var isAct = (i === st.activeWordIdx);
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

  // ==================== HIDDEN ADMIN / TESTER PANEL (ID 1898038424) ====================
  function renderAdminModal() {
    var s = State.get();
    var sMode = (Mascot && Mascot.getSeasonMode) ? Mascot.getSeasonMode() : 'auto';
    var actS = (Mascot && Mascot.getActiveSeason) ? Mascot.getActiveSeason() : 'winter';
    var actSLbl = (Mascot && Mascot.getSeasonLabel) ? Mascot.getSeasonLabel(actS) : 'Зима';
    var hatOn = (actS === 'winter');
    var sModeLbl = sMode === 'auto' ? ('Авто (' + actSLbl + ')') : actSLbl;
    adminResetArmed = false;
    $('admin-body').innerHTML =
      '<div class="admin-grid">' +
        '<button type="button" class="admin-btn" data-adm="add1000">+1000 ' + Icons.coinSVG(13) + '</button>' +
        '<button type="button" class="admin-btn" data-adm="add100">+100 ' + Icons.coinSVG(13) + '</button>' +
        '<button type="button" class="admin-btn" data-adm="zero">0 монет</button>' +
        '<button type="button" class="admin-btn' + (s.unlimitedCoins ? ' on' : '') + '" data-adm="inf">Безлимит (∞): ' + (s.unlimitedCoins ? 'ВКЛ' : 'ВЫКЛ') + '</button>' +
        '<button type="button" class="admin-btn full' + (hatOn ? ' on' : '') + '" data-adm="toggleHat">Сезон маскота: ' + sModeLbl + '</button>' +
        '<button type="button" class="admin-btn full' + (s.unlockAll ? ' on' : '') + '" data-adm="unlockAll">Открыть все ' + Dict.TOTAL_LEVELS + ' уровней: ' + (s.unlockAll ? 'ВКЛ' : 'ВЫКЛ') + '</button>' +
        '<button type="button" class="admin-btn" data-adm="resetTimer">Сбросить таймер подарка</button>' +
        '<button type="button" class="admin-btn" data-adm="skip50h">Пропуск 50ч (Щит)</button>' +
        '<button type="button" class="admin-btn" data-adm="addShield">+1 Щит серии</button>' +
        '<button type="button" class="admin-btn" data-adm="resetWeek">Сброс недели</button>' +
        '<button type="button" class="admin-btn" data-adm="resetWager">Сброс лимита ставок</button>' +
        '<button type="button" class="admin-btn" data-adm="resetDailyPuz">Сброс Кроссворда дня</button>' +
        '<button type="button" class="admin-btn" data-adm="resetQuests">Сброс заданий дня</button>' +
        '<button type="button" class="admin-btn" data-adm="testDuel">Тест дуэли (вход)</button>' +
        '<button type="button" class="admin-btn" data-adm="testCeremony">Тест церемонии этапа</button>' +
        '<button type="button" class="admin-btn" data-adm="testTopic100">Тест темы 100%</button>' +
        '<button type="button" class="admin-btn" data-adm="resetHome">Сброс ярлыка</button>' +
        '<button type="button" class="admin-btn" data-adm="resetAch">Сбросить достижения</button>' +
        '<button type="button" class="admin-btn" data-adm="showOnboard">Показать обучение</button>' +
        '<button type="button" class="admin-btn" data-adm="testRef">Тест ref-входа (+50)</button>' +
        '<button type="button" class="admin-btn" data-adm="resetRef">Сброс приглашений</button>' +
        '<button type="button" class="admin-btn" data-adm="resetShop">Сброс покупок/ключей</button>' +
        '<button type="button" class="admin-btn" data-adm="clearSwCache">Очистить кэш SW</button>' +
        '<button type="button" class="admin-btn full" data-adm="audit">Проверить ' + Dict.TOTAL_LEVELS + ' ур. (повторы/наложения/темы)</button>' +
        '<button type="button" class="admin-btn full danger" id="btn-adm-fullreset" data-adm="fullReset">Полный сброс прогресса</button>' +
      '</div>' +
      '<div class="admin-jump">' +
        '<input id="adm-jump-input" type="number" min="1" max="' + Dict.TOTAL_LEVELS + '" placeholder="Уровень 1–' + Dict.TOTAL_LEVELS + '">' +
        '<button type="button" class="admin-btn" data-adm="jump">Открыть</button>' +
      '</div>' +
      '<div id="adm-audit-box" class="audit-box"></div>';
  }

  function handleAdminAction(act) {
    var ui = UI();
    var s = State.get();
    if (act === 'add1000') {
      State.addCoins(1000);
      ui.updateCoinDisplays('pop');
      ui.playSfx('playCoin');
      ui.showToast('+1000 монет');
    } else if (act === 'add100') {
      State.addCoins(100);
      ui.updateCoinDisplays('pop');
      ui.playSfx('playCoin');
      ui.showToast('+100 монет');
    } else if (act === 'zero') {
      s.coins = 0;
      s.unlimitedCoins = false;
      State.save();
      ui.updateCoinDisplays();
      renderAdminModal();
      ui.showToast('Баланс обнулён');
    } else if (act === 'inf') {
      s.unlimitedCoins = !s.unlimitedCoins;
      State.save();
      ui.updateCoinDisplays('pop');
      renderAdminModal();
    } else if (act === 'toggleHat') {
      if (Mascot && Mascot.setSeasonMode) {
        var order = ['auto', 'winter', 'spring', 'summer', 'autumn'];
        var curM = Mascot.getSeasonMode();
        var nextIdx = (order.indexOf(curM) + 1) % order.length;
        Mascot.setSeasonMode(order[nextIdx]);
        ui.renderMascotHero(false, 'happy');
        if (FX && ui.getCurrentScreen() === 'home') FX.startAmbientBg(true);
        renderAdminModal();
      }
    } else if (act === 'unlockAll') {
      s.unlockAll = !s.unlockAll;
      State.save();
      ui.renderMap();
      renderAdminModal();
    } else if (act === 'resetTimer') {
      s.lastDailyTs = 0;
      State.save();
      ui.updateLobbyRailBadges();
      ui.showToast('Таймер подарка сброшен');
    } else if (act === 'skip50h') {
      s.lastDailyTs = Date.now() - (50 * 60 * 60 * 1000);
      State.save();
      var res = State.checkDailyStreakExpiry();
      ui.updateLobbyRailBadges();
      if (res === 'shield_used') ui.showToast('Щит серии сработал и спас календарь!');
      else if (res === 'reset') ui.showToast('Щитов не было — серия сброшена на День 1');
      else ui.showToast('Проверка выполнена');
    } else if (act === 'addShield') {
      s.shields = Math.min(State.ECONOMY.maxShields, s.shields + 1);
      State.save();
      ui.showToast('Щитов: ' + s.shields + '/' + State.ECONOMY.maxShields);
    } else if (act === 'resetWeek') {
      s.dailyDay = 0;
      s.weekNum = 1;
      s.lastDailyTs = 0;
      State.save();
      ui.updateLobbyRailBadges();
      ui.showToast('Неделя сброшена');
    } else if (act === 'resetWager') {
      State.resetWagerLimits();
      ui.updateLobbyRailBadges();
      ui.showToast('Лимит и кулдаун ставок сброшены (6/6)');
    } else if (act === 'resetDailyPuz') {
      var today = State.getLocalDateKey();
      s.dailyPuzzle.lastDate = '';
      s.dailyPuzzle.lastTimeSec = 0;
      s.dailyPuzzle.lastClean = false;
      s.dailyPuzzle.history = s.dailyPuzzle.history.filter(function (d) { return d !== today; });
      State.clearDailyDraft();
      State.save();
      ui.updateLobbyRailBadges();
      ui.showToast('Кроссворд дня снова доступен');
    } else if (act === 'resetQuests') {
      State.resetDailyQuestsForTest();
      ui.updateLobbyRailBadges();
      ui.showToast('Задания дня сброшены');
    } else if (act === 'testDuel') {
      ui.closeModal('modal-admin');
      ui.handleIncomingStartParam('duel_543210_6_95');
    } else if (act === 'testCeremony') {
      ui.closeModal('modal-admin');
      openCeremonyModal({
        level: 5,
        stageCompletedId: 1,
        stageCompletedName: 'Искра',
        stageBonus: 40,
        nextStage: Dict.STAGES[1],
        prevRank: 'Новичок',
        newRank: 'Знаток',
        rankUp: true,
        baseCoins: 8,
        themeBonus: 8,
        cleanCoins: 4,
        totalEarned: 60
      });
    } else if (act === 'resetHome') {
      State.resetHomeScreenForTest();
      ui.renderHomeBanner();
      ui.showToast('Статус ярлыка сброшен');
    } else if (act === 'testTopic100') {
      var testCid = 'insects';
      var arr = (Dict.CATEGORIES && Dict.CATEGORIES[testCid]) ? Dict.CATEGORIES[testCid] : [];
      var wordsToAdd = [];
      for (var ti = 0; ti < arr.length; ti++) {
        if (arr[ti] && arr[ti].w) wordsToAdd.push(arr[ti].w);
      }
      if (Vocab) Vocab.recordWords(wordsToAdd);
      if (State.resetTopicRewardsForTest) State.resetTopicRewardsForTest();
      ui.updateProfileBadge();
      ui.closeModal('modal-admin');
      openProfile('vocab', 'topics');
      ui.showToast('Тема «Насекомые» открыта на 100%! Можно забрать +50', 2600);
    } else if (act === 'resetAch') {
      s.claimedAchievements = [];
      if (State.resetTopicRewardsForTest) State.resetTopicRewardsForTest();
      else State.save();
      ui.updateProfileBadge();
      ui.showToast('Достижения и награды тем сброшены');
    } else if (act === 'showOnboard') {
      State.setOnboardingSeen(false);
      ui.closeModal('modal-admin');
      openOnboarding(0);
    } else if (act === 'testRef') {
      s.referral.welcomeClaimed = false;
      s.referral.invitedBy = '';
      State.save();
      ui.handleIncomingStartParam('ref_999999');
    } else if (act === 'resetRef') {
      State.resetReferralForTest();
      ui.updateLobbyRailBadges();
      ui.showToast('Лимит и статус приглашений сброшены');
    } else if (act === 'resetShop') {
      s.palette = 'graphite';
      s.ownedPalettes = ['graphite', 'paper'];
      s.tileStyle = 'classic';
      s.ownedTiles = ['classic'];
      s.fontStyle = 'standard';
      s.ownedFonts = ['standard'];
      s.unlockedStages = [1];
      if (State.resetMascotShop) State.resetMascotShop();
      else State.save();
      ui.applyVisualStyle();
      ui.renderHome(true);
      ui.showToast('Покупки и ключи сброшены');
    } else if (act === 'clearSwCache') {
      try {
        if ('caches' in window) {
          caches.keys().then(function (keys) {
            for (var i = 0; i < keys.length; i++) caches.delete(keys[i]);
          });
        }
        if ('serviceWorker' in navigator && navigator.serviceWorker.getRegistrations) {
          navigator.serviceWorker.getRegistrations().then(function (regs) {
            for (var j = 0; j < regs.length; j++) regs[j].unregister();
          });
        }
      } catch (e) {}
      ui.showToast('Кэш Service Worker очищен! Перезапустите игру', 2800);
    } else if (act === 'jump') {
      var inp = $('adm-jump-input');
      var lvl = Math.min(Dict.TOTAL_LEVELS, Math.max(1, parseInt(inp && inp.value, 10) || 1));
      ui.setReturnScreen('home');
      ui.closeModal('modal-admin');
      Game().openCampaignLevel(lvl);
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
      ui.applyVisualStyle();
      ui.resetStagesInit();
      ui.closeModal('modal-admin');
      ui.showScreen('home');
      ui.showToast('Весь прогресс сброшен');
    }
  }

  // ==================== MODAL EVENT BINDINGS ====================
  function bindModalEvents() {
    var ui = UI();

    // Quests Modal Chest claim
    $('quests-modal-body').addEventListener('click', function (e) {
      var cBtn = e.target.closest('[data-claim-chest]');
      if (cBtn) {
        var r = Quests.claimQuestChest();
        if (r.ok) {
          ui.haptic('ok');
          ui.playSfx('playCoin');
          ui.updateCoinDisplays('pop', cBtn);
          ui.triggerMascotWink('Сундук дня твой!');
          renderQuestsModal();
          ui.updateLobbyRailBadges();
          ui.showToast('Сундук дня открыт: +' + r.reward + ' монет!');
        }
      }
    });

    // Free Play Modal (Size + Difficulty + 50 Topics Picker)
    $('freeplay-body').addEventListener('click', function (e) {
      if (e.target.closest('[data-fp-open-topics]')) {
        fpTopicPickerOpen = true;
        fpTopicQuery = '';
        ui.haptic('light');
        renderFreePlayModal();
        return;
      }
      if (e.target.closest('[data-fp-close-topics]')) {
        fpTopicPickerOpen = false;
        fpTopicQuery = '';
        ui.haptic('light');
        renderFreePlayModal();
        return;
      }
      var pickTopic = e.target.closest('[data-fp-pick-topic]');
      if (pickTopic) {
        fpSelectedTopic = pickTopic.getAttribute('data-fp-pick-topic') || '';
        fpTopicPickerOpen = false;
        fpTopicQuery = '';
        if (fpSelectedTopic && Vocab && Vocab.getTopicStatsForSize) {
          var tsPick = Vocab.getTopicStatsForSize(fpSelectedTopic, fpSelectedSize);
          if (!tsPick.done && tsPick.unlearnedFit === 0 && tsPick.minUnlearnedLen > fpSelectedSize) {
            fpSelectedSize = Math.min(10, tsPick.minUnlearnedLen);
          }
        }
        ui.haptic('light');
        renderFreePlayModal();
        return;
      }
      var szBtn = e.target.closest('[data-fp-size]');
      if (szBtn) {
        fpSelectedSize = Number(szBtn.getAttribute('data-fp-size')) || 7;
        ui.haptic('light');
        renderFreePlayModal();
        return;
      }
      var dBtn = e.target.closest('[data-fp-diff]');
      if (dBtn) {
        fpSelectedDiff = dBtn.getAttribute('data-fp-diff') || 'mixed';
        ui.haptic('light');
        renderFreePlayModal();
        return;
      }
      if (e.target.closest('[data-fp-start]')) {
        ui.closeModal('modal-freeplay');
        ui.setReturnScreen('home');
        Game().openFreePlay(fpSelectedSize, fpSelectedDiff, fpSelectedTopic);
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
      ui.closeModal('modal-clues');
      Game().jumpToWord(wIdx);
      ui.haptic('light');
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
        if (key === 'sound') {
          Game().syncGameSoundButton();
          if (nextVal) ui.playSfx('playToggle', true);
        }
        if (key === 'haptic' && nextVal) ui.haptic('medium');
        if (key === 'effects' && FX) {
          if (nextVal && ui.getCurrentScreen() === 'home') FX.startAmbientBg(true);
          else FX.stopAmbientBg();
        }
        return;
      }
      var sBtn = e.target.closest('[data-season-mode]');
      if (sBtn && Mascot && Mascot.setSeasonMode) {
        var nextSeason = sBtn.getAttribute('data-season-mode');
        Mascot.setSeasonMode(nextSeason);
        renderSettingsModal();
        ui.renderMascotHero(false, 'happy');
        if (FX && ui.getCurrentScreen() === 'home') FX.startAmbientBg(true);
        ui.haptic('light');
        ui.playSfx('playToggle');
        return;
      }
      if (e.target.closest('[data-settings-home]')) {
        ui.triggerAddToHomeScreen();
        return;
      }
      if (e.target.closest('[data-replay-onboard]')) {
        ui.closeModal('modal-settings');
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
          ui.playSfx('playToggle');
          ui.haptic('light');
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
        ui.playSfx('playToggle');
        renderOnboarding();
      } else if (dx > 45 && onboardStep > 0) {
        onboardStep -= 1;
        ui.playSfx('playToggle');
        renderOnboarding();
      }
    }, { passive: true });

    // Profile Tabs, Profile Share, Achievement Claim, Vocab Filters & 50 Topics
    $('modal-profile').addEventListener('click', function (e) {
      var tab = e.target.closest('[data-profile-tab]');
      if (tab) {
        activeProfileTab = tab.getAttribute('data-profile-tab');
        renderProfileModal();
        return;
      }
      if (e.target.closest('[data-share-profile]')) {
        var link = Platform ? Platform.buildInviteLink() : State.CONFIG.botUrl;
        ui.shareResultText(buildProfileShareText(), link);
        return;
      }
      if (e.target.closest('[data-copy-profile]')) {
        var cLink = Platform ? Platform.buildInviteLink() : State.CONFIG.botUrl;
        ui.copyResultText(buildProfileShareText() + '\n' + cLink, 'Карточка профиля скопирована!');
        return;
      }
      var fBtn = e.target.closest('[data-vocab-filter]');
      if (fBtn) {
        vocabFilter = fBtn.getAttribute('data-vocab-filter');
        if (vocabFilter === 'topics') vocabQuery = '';
        renderVocabTab();
        return;
      }
      var claimTopicBtn = e.target.closest('[data-claim-topic-rew]');
      if (claimTopicBtn) {
        e.stopPropagation();
        var cidClaim = claimTopicBtn.getAttribute('data-claim-topic-rew');
        var tRes = State.claimTopicReward(cidClaim);
        if (tRes.ok) {
          var tLbl = Dict.getCategoryLabel(cidClaim);
          ui.haptic('ok');
          ui.playSfx('playCoin');
          ui.updateCoinDisplays('pop', claimTopicBtn);
          ui.triggerMascotWink('Тема собрана на 100%!');
          ui.updateProfileBadge();
          renderProfileModal();
          ui.showToast('Тема «' + tLbl + '» на 100%: +' + tRes.reward + ' монет!', 2800);
        }
        return;
      }
      var playTopicBtn = e.target.closest('[data-play-vocab-topic]');
      if (playTopicBtn) {
        var cidPlay = playTopicBtn.getAttribute('data-play-vocab-topic');
        ui.closeModal('modal-profile');
        openFreePlayForTopic(cidPlay);
        return;
      }
      var topicBtn = e.target.closest('[data-pick-vocab-topic]');
      if (topicBtn) {
        vocabTopicId = topicBtn.getAttribute('data-pick-vocab-topic') || '';
        vocabTopicLabel = topicBtn.getAttribute('data-pick-vocab-label') || '';
        vocabFilter = 'all';
        vocabQuery = '';
        ui.haptic('light');
        renderVocabTab();
        return;
      }
      if (e.target.closest('[data-clear-vocab-topic]')) {
        vocabTopicId = '';
        vocabTopicLabel = '';
        ui.haptic('light');
        renderVocabTab();
        return;
      }
      var btn = e.target.closest('[data-claim-ach]');
      if (btn) {
        var id = btn.getAttribute('data-claim-ach');
        var res = Achievements.claim(id);
        if (res.ok) {
          ui.haptic('ok');
          ui.playSfx('playCoin');
          ui.updateCoinDisplays('pop', btn);
          ui.triggerMascotWink('Достижение получено!');
          ui.updateProfileBadge();
          renderProfileModal();
          ui.showToast('«' + res.title + '»: +' + res.reward + ' монет');
        }
      }
    });

    // Shop modal (Mascot Wardrobe + Palettes + Tiles + Fonts)
    $('modal-shop').addEventListener('click', function (e) {
      var tab = e.target.closest('[data-shop-tab]');
      if (tab) {
        activeShopTab = tab.getAttribute('data-shop-tab');
        renderShopModal();
        return;
      }
      var wSlot = e.target.closest('[data-wardrobe-slot]');
      if (wSlot) {
        activeWardrobeSlot = wSlot.getAttribute('data-wardrobe-slot') || 'hats';
        ui.haptic('light');
        renderShopModal();
        return;
      }
      if (e.target.closest('[data-shop-reset-look]')) {
        resetShopPreviewToEquipped();
        ui.haptic('light');
        renderShopModal();
        return;
      }
      var mPick = e.target.closest('[data-mascot-pick]');
      if (mPick) {
        var mp = mPick.getAttribute('data-mascot-pick').split(':');
        if (State.equipMascotItem(mp[0], mp[1])) {
          if (mp[0] === 'hats') shopPreview.hat = mp[1];
          else if (mp[0] === 'eyes') shopPreview.eyes = mp[1];
          else if (mp[0] === 'outfits') shopPreview.outfit = mp[1];
          ui.renderMascotHero(true, 'wink');
          renderShopModal();
          ui.haptic('light');
          ui.playSfx('playToggle');
        }
        return;
      }
      var mBuy = e.target.closest('[data-mascot-buy]');
      if (mBuy) {
        var mb = mBuy.getAttribute('data-mascot-buy').split(':');
        var mRes = State.buyMascotItem(mb[0], mb[1]);
        if (!mRes.ok) {
          ui.haptic('err');
          ui.playSfx('playError');
          ui.updateCoinDisplays('shake');
          ui.showToast('Недостаточно монет (нужно ' + (mRes.price || 0) + ')');
          return;
        }
        if (mb[0] === 'hats') shopPreview.hat = mb[1];
        else if (mb[0] === 'eyes') shopPreview.eyes = mb[1];
        else if (mb[0] === 'outfits') shopPreview.outfit = mb[1];
        ui.updateCoinDisplays('pop');
        ui.updateProfileBadge();
        ui.renderMascotHero(true, 'wink');
        renderShopModal();
        ui.haptic('ok');
        ui.playSfx('playCoin');
        ui.showToast('Обновка «' + (mRes.name || '') + '» надета!');
        return;
      }
      var mPrev = e.target.closest('[data-mascot-preview]');
      if (mPrev) {
        var mpp = mPrev.getAttribute('data-mascot-preview').split(':');
        if (mpp[0] === 'hats') shopPreview.hat = mpp[1];
        else if (mpp[0] === 'eyes') shopPreview.eyes = mpp[1];
        else if (mpp[0] === 'outfits') shopPreview.outfit = mpp[1];
        ui.haptic('light');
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
        ui.applyVisualStyle();
        renderShopModal();
        ui.haptic('light');
        ui.playSfx('playToggle');
        return;
      }
      var buy = e.target.closest('[data-shop-buy]');
      if (buy) {
        var bp = buy.getAttribute('data-shop-buy').split(':');
        var kind = bp[0], itemId = bp[1], price = Number(bp[2]);
        if (!State.spendCoins(price)) {
          ui.haptic('err');
          ui.playSfx('playError');
          ui.updateCoinDisplays('shake');
          ui.showToast('Недостаточно монет (нужно ' + price + ')');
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
        ui.applyVisualStyle();
        ui.updateCoinDisplays('pop');
        ui.updateProfileBadge();
        renderShopModal();
        ui.haptic('ok');
        ui.playSfx('playCoin');
        ui.showToast('Куплено и применено!');
        return;
      }
      var prevItem = e.target.closest('[data-shop-preview]');
      if (prevItem) {
        var pp = prevItem.getAttribute('data-shop-preview').split(':');
        if (pp[0] === 'palette') shopPreview.palette = pp[1];
        else if (pp[0] === 'tile') shopPreview.tile = pp[1];
        else if (pp[0] === 'font') shopPreview.font = pp[1];
        ui.haptic('light');
        renderShopModal();
      }
    });

    // Wager modal
    $('wager-body').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-start-wager]');
      if (btn) Game().startWager(btn.getAttribute('data-start-wager'));
    });

    // Admin modal
    $('admin-body').addEventListener('click', function (e) {
      var chip = e.target.closest('[data-audit-lvl]');
      if (chip) {
        var lvl = Number(chip.getAttribute('data-audit-lvl'));
        ui.setReturnScreen('home');
        ui.closeModal('modal-admin');
        Game().openCampaignLevel(lvl);
        return;
      }
      var btn = e.target.closest('[data-adm]');
      if (btn) handleAdminAction(btn.getAttribute('data-adm'));
    });
  }

  window.CROSSLY.Modals = {
    renderDailyCard: renderDailyCard,
    renderQuestsModal: renderQuestsModal,
    renderDailyPuzzleCard: renderDailyPuzzleCard,
    renderFreePlayModal: renderFreePlayModal,
    openFreePlayForTopic: openFreePlayForTopic,
    openCeremonyModal: openCeremonyModal,
    renderArchiveModal: renderArchiveModal,
    renderDuelModal: renderDuelModal,
    renderInviteModal: renderInviteModal,
    renderSettingsModal: renderSettingsModal,
    openOnboarding: openOnboarding,
    finishOnboarding: finishOnboarding,
    openProfile: openProfile,
    renderProfileModal: renderProfileModal,
    resetShopPreviewToEquipped: resetShopPreviewToEquipped,
    renderShopModal: renderShopModal,
    renderWagerModal: renderWagerModal,
    renderCluesModal: renderCluesModal,
    renderAdminModal: renderAdminModal,
    bindModalEvents: bindModalEvents
  };
})();
