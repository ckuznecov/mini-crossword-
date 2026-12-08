(function () {
  'use strict';
  window.CROSSLY = window.CROSSLY || {};

  var VOCAB_KEY = 'crossly_v1_vocab';
  var VOCAB_CLOUD_KEY = 'crossly_v1_vocab_bm';

  var CAT_LABELS = {
    clothes: 'Одежда',
    body: 'Человек',
    plants: 'Растения',
    sea: 'Море',
    tools: 'Инструменты',
    kitchen: 'Кухня',
    transport: 'Транспорт',
    weather: 'Погода',
    minerals: 'Минералы',
    birds: 'Птицы',
    insects: 'Насекомые',
    sweets: 'Сладости',
    fabrics: 'Ткани',
    school: 'Учёба',
    finance: 'Финансы',
    law: 'Право',
    feelings: 'Чувства',
    time: 'Время',
    arch: 'Архитектура',
    materials: 'Материалы',
    furniture: 'Мебель и интерьер',
    food_dish: 'Еда и блюда',
    veggies: 'Овощи и фрукты',
    animals_wild: 'Дикие звери',
    pets_farm: 'Питомцы и ферма',
    family: 'Семья и люди',
    holidays: 'Праздники',
    household: 'Быт и уборка',
    medicine: 'Здоровье',
    dacha: 'Дача и лес',
    hobby: 'Игры и хобби',
    sport: 'Спорт и фитнес',
    music: 'Музыка и сцена',
    cinema: 'Кино и театр',
    jobs: 'Профессии',
    travel: 'Путешествия',
    tech_pc: 'Техника и гаджеты',
    geo_city: 'География и мир',
    media_web: 'Интернет и связь',
    auto_moto: 'Авто и дороги',
    history: 'История и древность',
    science: 'Наука и открытия',
    art_design: 'Искусство и дизайн',
    literature: 'Книги и словесность',
    space_astro: 'Космос и Вселенная',
    myth_fairytale: 'Мифы и сказки',
    culture_world: 'Культура и традиции',
    army_armor: 'Оружие и доспехи',
    fish_reptiles: 'Рыбы и рептилии',
    erudite: 'Эрудиция и кругозор'
  };

  function hashStr(str) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  // 3 rotating daily quest pools (1 from each pool per day -> always distinct and balanced)
  var POOL_A = [
    { id: 'words_12', title: 'Отгадайте 12 слов', target: 12, field: 'words', icon: 'books' },
    { id: 'words_15', title: 'Отгадайте 15 слов', target: 15, field: 'words', icon: 'books' },
    { id: 'words_18', title: 'Отгадайте 18 слов', target: 18, field: 'words', icon: 'books' }
  ];
  var POOL_B = [
    { id: 'streak_5', title: '5 слов подряд без ошибок', target: 5, field: 'bestCleanWordStreak', icon: 'sparkles' },
    { id: 'gold_1',   title: 'Соберите золотую клетку', target: 1, field: 'goldCells', icon: 'star' },
    { id: 'streak_6', title: '6 слов подряд без ошибок', target: 6, field: 'bestCleanWordStreak', icon: 'sparkles' }
  ];
  var POOL_C = [
    { id: 'clean_1',   title: 'Пройдите 1 уровень чисто', target: 1, field: 'cleanLevels', icon: 'award' },
    { id: 'wins_2',    title: 'Пройдите 2 кроссворда', target: 2, field: 'anyWins', icon: 'trophy' },
    { id: 'special_1', title: 'Пройдите Кроссворд дня или Дуэль', target: 1, field: 'specialWins', icon: 'calendar' }
  ];

  function getTodayQuests() {
    var State = window.CROSSLY.State;
    var dq = State.ensureTodayQuests();
    var h = hashStr('QUESTS_' + dq.date);

    var picks = [
      POOL_A[h % POOL_A.length],
      POOL_B[Math.floor(h / 7) % POOL_B.length],
      POOL_C[Math.floor(h / 49) % POOL_C.length]
    ];

    var items = [];
    var doneCount = 0;
    for (var i = 0; i < picks.length; i++) {
      var q = picks[i];
      var cur = Math.min(q.target, Math.max(0, Number(dq[q.field]) || 0));
      var done = cur >= q.target;
      if (done) doneCount++;
      items.push({
        id: q.id,
        title: q.title,
        icon: q.icon,
        current: cur,
        target: q.target,
        done: done
      });
    }

    var allDone = doneCount === items.length;
    var claimed = !!dq.chestClaimed;
    return {
      date: dq.date,
      items: items,
      doneCount: doneCount,
      total: items.length,
      allDone: allDone,
      claimed: claimed,
      canClaimChest: allDone && !claimed,
      reward: State.ECONOMY.questChestReward
    };
  }

  function claimQuestChest() {
    var State = window.CROSSLY.State;
    var status = getTodayQuests();
    if (!status.canClaimChest) return { ok: false };
    var dq = State.ensureTodayQuests();
    dq.chestClaimed = true;
    State.addCoins(status.reward);
    return { ok: true, reward: status.reward };
  }

  // ==================== ERUDITE DICTIONARY (LOCAL + COMPACT BITMASK CLOUD SYNC) ====================
  var learnedMap = null;
  var catalogCache = null;
  var cloudSyncTimer = null;
  var cloudDirty = false;

  function loadVocab() {
    if (learnedMap !== null) return learnedMap;
    learnedMap = {};
    try {
      var raw = localStorage.getItem(VOCAB_KEY);
      if (raw) {
        var arr = JSON.parse(raw);
        if (Array.isArray(arr)) {
          for (var i = 0; i < arr.length; i++) {
            var w = String(arr[i] || '').trim().toUpperCase().replace(/Ё/g, 'Е');
            if (w) learnedMap[w] = true;
          }
        }
      }
    } catch (e) {
      learnedMap = {};
    }
    return learnedMap;
  }

  function saveVocabLocal() {
    if (!learnedMap) return;
    try {
      localStorage.setItem(VOCAB_KEY, JSON.stringify(Object.keys(learnedMap)));
    } catch (e) {}
  }

  // Deterministic codepoint sort for normalized Cyrillic А-Я (identical across iOS, Android, Desktop)
  function getCatalog() {
    if (catalogCache) return catalogCache;
    var Dict = window.CROSSLY.Dict;
    var seen = {};
    var list = [];

    var catIds = Dict.CATEGORY_IDS || [];
    for (var i = 0; i < catIds.length; i++) {
      var cid = catIds[i];
      var arr = Dict.CATEGORIES[cid] || [];
      var label = (Dict.getCategoryLabel ? Dict.getCategoryLabel(cid) : '') || CAT_LABELS[cid] || cid;
      for (var j = 0; j < arr.length; j++) {
        var it = arr[j];
        if (!it || !it.w || seen[it.w]) continue;
        seen[it.w] = true;
        list.push({ w: it.w, c: it.c, tag: label, topicId: cid });
      }
    }

    var themeKeys = Object.keys(Dict.THEMES || {});
    for (var t = 0; t < themeKeys.length; t++) {
      var th = Dict.THEMES[themeKeys[t]];
      if (!th || !th.words) continue;
      for (var k = 0; k < th.words.length; k++) {
        var tw = th.words[k];
        if (!tw || !tw.w || seen[tw.w]) continue;
        seen[tw.w] = true;
        list.push({ w: tw.w, c: tw.c, tag: th.fullTitle || th.shortName, topicId: 'themes_special' });
      }
    }

    list.sort(function (a, b) {
      return a.w < b.w ? -1 : (a.w > b.w ? 1 : 0);
    });
    catalogCache = list;
    return catalogCache;
  }

  // Encodes 4,029 words into ~700 bytes (comfortably inside Telegram CloudStorage 4 KB limit)
  function encodeVocabBitmask(map) {
    try {
      var catalog = getCatalog();
      var n = catalog.length;
      var byteLen = Math.ceil(n / 8);
      var bytes = new Uint8Array(byteLen);
      for (var i = 0; i < n; i++) {
        if (map[catalog[i].w]) {
          bytes[i >> 3] |= (1 << (i & 7));
        }
      }
      var bin = '';
      for (var b = 0; b < byteLen; b++) {
        bin += String.fromCharCode(bytes[b]);
      }
      return JSON.stringify({ v: 1, n: n, b: btoa(bin) });
    } catch (e) {
      return '';
    }
  }

  function decodeVocabBitmask(raw) {
    var out = {};
    try {
      if (!raw || typeof raw !== 'string') return out;
      var parsed = JSON.parse(raw);
      if (!parsed || parsed.v !== 1 || typeof parsed.b !== 'string') return out;
      var catalog = getCatalog();
      if (parsed.n !== catalog.length) return out;
      var bin = atob(parsed.b);
      var byteLen = bin.length;
      for (var i = 0; i < catalog.length; i++) {
        var idx = i >> 3;
        if (idx < byteLen && ((bin.charCodeAt(idx) & (1 << (i & 7))) !== 0)) {
          out[catalog[i].w] = true;
        }
      }
    } catch (e) {}
    return out;
  }

  function pushVocabCloudNow() {
    if (cloudSyncTimer) {
      clearTimeout(cloudSyncTimer);
      cloudSyncTimer = null;
    }
    var pf = window.CROSSLY.Platform;
    if (!pf || !pf.canUseCloud()) return;
    var map = loadVocab();
    var payload = encodeVocabBitmask(map);
    if (payload && payload.length < 4000) {
      cloudDirty = false;
      pf.cloudSet(VOCAB_CLOUD_KEY, payload);
    }
  }

  function scheduleVocabCloudSync() {
    cloudDirty = true;
    if (cloudSyncTimer) clearTimeout(cloudSyncTimer);
    cloudSyncTimer = setTimeout(pushVocabCloudNow, 1200);
  }

  function flushCloudSync() {
    if (cloudDirty) pushVocabCloudNow();
  }

  function mergeWithCloud(onMerged) {
    var pf = window.CROSSLY.Platform;
    if (!pf || !pf.canUseCloud()) return;
    backfillFromCompletedIfEmpty();
    pf.cloudGet(VOCAB_CLOUD_KEY, function (err, val) {
      if (err) return;
      var local = loadVocab();
      if (!val) {
        if (Object.keys(local).length > 0) pushVocabCloudNow();
        return;
      }
      var remote = decodeVocabBitmask(val);
      var remoteKeys = Object.keys(remote);
      var localKeys = Object.keys(local);
      var addedFromCloud = false;
      var hasLocalExtra = false;

      for (var i = 0; i < remoteKeys.length; i++) {
        if (!local[remoteKeys[i]]) {
          local[remoteKeys[i]] = true;
          addedFromCloud = true;
        }
      }
      for (var j = 0; j < localKeys.length; j++) {
        if (!remote[localKeys[j]]) {
          hasLocalExtra = true;
          break;
        }
      }

      if (addedFromCloud) saveVocabLocal();
      if (hasLocalExtra) pushVocabCloudNow();
      if (addedFromCloud && typeof onMerged === 'function') {
        onMerged();
      }
    });
  }

  function recordWords(wordList) {
    if (!Array.isArray(wordList) || wordList.length === 0) return;
    var map = loadVocab();
    var changed = false;
    for (var i = 0; i < wordList.length; i++) {
      var w = String(wordList[i] || '').trim().toUpperCase().replace(/Ё/g, 'Е');
      if (w && !map[w]) {
        map[w] = true;
        changed = true;
      }
    }
    if (changed) {
      saveVocabLocal();
      scheduleVocabCloudSync();
    }
  }

  function backfillFromCompletedIfEmpty() {
    var map = loadVocab();
    if (Object.keys(map).length > 0) return;
    var State = window.CROSSLY.State;
    var Gen = window.CROSSLY.Generator;
    var comp = State.get().completed || [];
    if (comp.length === 0 || !Gen) return;
    var maxLvl = comp[comp.length - 1];
    if (maxLvl > 0) {
      Gen.ensureLevelsUpTo(maxLvl);
      var collected = [];
      for (var i = 0; i < comp.length; i++) {
        var p = Gen.getLevel(comp[i]);
        if (p && p.words) {
          for (var j = 0; j < p.words.length; j++) {
            collected.push(p.words[j].word);
          }
        }
      }
      recordWords(collected);
    }
  }

  function getLearnedMap() {
    backfillFromCompletedIfEmpty();
    return loadVocab();
  }

  function getLearnedCount() {
    return Object.keys(getLearnedMap()).length;
  }

  function isTopicCompleted(topicId) {
    var Dict = window.CROSSLY.Dict;
    if (!Dict || !Dict.CATEGORIES || !Dict.CATEGORIES[topicId]) return false;
    var arr = Dict.CATEGORIES[topicId];
    if (arr.length === 0) return false;
    var map = getLearnedMap();
    for (var i = 0; i < arr.length; i++) {
      if (arr[i] && arr[i].w && !map[arr[i].w]) return false;
    }
    return true;
  }

  function getTopicStatsForSize(topicId, gridSize) {
    var Dict = window.CROSSLY.Dict;
    var sz = Math.max(5, Math.min(10, Math.floor(Number(gridSize) || 7)));
    var arr = (Dict && Dict.CATEGORIES && Dict.CATEGORIES[topicId]) ? Dict.CATEGORIES[topicId] : [];
    var map = getLearnedMap();
    var total = 0;
    var learned = 0;
    var unlearnedTotal = 0;
    var unlearnedFit = 0;
    var minUnlearnedLen = 99;
    var maxUnlearnedLen = 0;
    var seen = {};

    for (var i = 0; i < arr.length; i++) {
      var it = arr[i];
      if (!it || !it.w || seen[it.w]) continue;
      seen[it.w] = true;
      total++;
      if (map[it.w]) {
        learned++;
      } else {
        unlearnedTotal++;
        var L = it.w.length;
        if (L <= sz) unlearnedFit++;
        if (L < minUnlearnedLen) minUnlearnedLen = L;
        if (L > maxUnlearnedLen) maxUnlearnedLen = L;
      }
    }
    if (unlearnedTotal === 0) minUnlearnedLen = 0;
    return {
      total: total,
      learned: learned,
      done: total > 0 && learned >= total,
      unlearnedTotal: unlearnedTotal,
      unlearnedFit: unlearnedFit,
      minUnlearnedLen: minUnlearnedLen,
      maxUnlearnedLen: maxUnlearnedLen
    };
  }

  function getTopicProgress() {
    var map = getLearnedMap();
    var Dict = window.CROSSLY.Dict;
    var State = window.CROSSLY.State;
    var rewardAmt = (State && State.ECONOMY && State.ECONOMY.topicMasterReward) ? State.ECONOMY.topicMasterReward : 50;
    var catIds = Dict.CATEGORY_IDS || [];
    var topics = [];
    var seenWords = {};

    for (var i = 0; i < catIds.length; i++) {
      var cid = catIds[i];
      var arr = Dict.CATEGORIES[cid] || [];
      var label = (Dict.getCategoryLabel ? Dict.getCategoryLabel(cid) : '') || CAT_LABELS[cid] || cid;
      var total = 0;
      var learned = 0;
      var minUnl = 99;
      var maxUnl = 0;
      for (var j = 0; j < arr.length; j++) {
        var it = arr[j];
        if (!it || !it.w || seenWords[it.w]) continue;
        seenWords[it.w] = true;
        total++;
        if (map[it.w]) {
          learned++;
        } else {
          if (it.w.length < minUnl) minUnl = it.w.length;
          if (it.w.length > maxUnl) maxUnl = it.w.length;
        }
      }
      if (total > 0) {
        var done = learned >= total;
        var rewardClaimed = !!(State && State.isTopicRewardClaimed && State.isTopicRewardClaimed(cid));
        topics.push({
          id: cid,
          label: label,
          learned: learned,
          total: total,
          pct: Math.round((learned / total) * 100),
          done: done,
          rewardClaimed: rewardClaimed,
          canClaimReward: done && !rewardClaimed,
          reward: rewardAmt,
          minUnlearnedLen: done ? 0 : minUnl,
          maxUnlearnedLen: done ? 0 : maxUnl,
          isSpecial: false
        });
      }
    }

    // Aggregate 21 thematic levels into one browsable special topic so all 4,029 words are covered
    var thKeys = Object.keys(Dict.THEMES || {});
    var thTotal = 0;
    var thLearned = 0;
    for (var t = 0; t < thKeys.length; t++) {
      var th = Dict.THEMES[thKeys[t]];
      if (!th || !th.words) continue;
      for (var k = 0; k < th.words.length; k++) {
        var tw = th.words[k];
        if (!tw || !tw.w || seenWords[tw.w]) continue;
        seenWords[tw.w] = true;
        thTotal++;
        if (map[tw.w]) thLearned++;
      }
    }
    if (thTotal > 0) {
      topics.push({
        id: 'themes_special',
        label: 'Тематические уровни',
        learned: thLearned,
        total: thTotal,
        pct: Math.round((thLearned / thTotal) * 100),
        done: thLearned >= thTotal,
        rewardClaimed: false,
        canClaimReward: false,
        reward: 0,
        minUnlearnedLen: 0,
        maxUnlearnedLen: 0,
        isSpecial: true
      });
    }

    topics.sort(function (a, b) {
      if (a.canClaimReward !== b.canClaimReward) return a.canClaimReward ? -1 : 1;
      if (a.done !== b.done) return a.done ? -1 : 1;
      if (b.pct !== a.pct) return b.pct - a.pct;
      if (b.learned !== a.learned) return b.learned - a.learned;
      return a.label.localeCompare(b.label, 'ru');
    });

    var completedTopics = 0;
    var unclaimedCount = 0;
    for (var c = 0; c < topics.length; c++) {
      if (!topics[c].isSpecial) {
        if (topics[c].done) completedTopics++;
        if (topics[c].canClaimReward) unclaimedCount++;
      }
    }

    return {
      topics: topics,
      coreCount: catIds.length,
      completedTopics: completedTopics,
      unclaimedCount: unclaimedCount,
      rewardAmount: rewardAmt
    };
  }

  function getUnclaimedTopicCount() {
    var map = getLearnedMap();
    var Dict = window.CROSSLY.Dict;
    var State = window.CROSSLY.State;
    if (!Dict || !Dict.CATEGORY_IDS || !State || !State.isTopicRewardClaimed) return 0;
    var count = 0;
    for (var i = 0; i < Dict.CATEGORY_IDS.length; i++) {
      var cid = Dict.CATEGORY_IDS[i];
      if (State.isTopicRewardClaimed(cid)) continue;
      var arr = Dict.CATEGORIES[cid] || [];
      if (arr.length === 0) continue;
      var allDone = true;
      for (var j = 0; j < arr.length; j++) {
        if (arr[j] && arr[j].w && !map[arr[j].w]) {
          allDone = false;
          break;
        }
      }
      if (allDone) count++;
    }
    return count;
  }

  function getVocabSummary() {
    backfillFromCompletedIfEmpty();
    var map = loadVocab();
    var catalog = getCatalog();
    var learnedCount = 0;
    for (var i = 0; i < catalog.length; i++) {
      if (map[catalog[i].w]) learnedCount++;
    }
    return {
      learnedCount: learnedCount,
      totalCount: catalog.length,
      learnedMap: map,
      catalog: catalog
    };
  }

  function resetVocabCache() {
    learnedMap = {};
    cloudDirty = false;
    if (cloudSyncTimer) {
      clearTimeout(cloudSyncTimer);
      cloudSyncTimer = null;
    }
    try { localStorage.removeItem(VOCAB_KEY); } catch (e) {}
    var pf = window.CROSSLY.Platform;
    if (pf && pf.canUseCloud() && typeof pf.cloudRemove === 'function') {
      pf.cloudRemove(VOCAB_CLOUD_KEY);
    }
  }

  window.CROSSLY.Quests = {
    getTodayQuests: getTodayQuests,
    claimQuestChest: claimQuestChest
  };

  window.CROSSLY.Vocab = {
    recordWords: recordWords,
    getLearnedMap: getLearnedMap,
    getLearnedCount: getLearnedCount,
    isTopicCompleted: isTopicCompleted,
    getTopicStatsForSize: getTopicStatsForSize,
    getTopicProgress: getTopicProgress,
    getUnclaimedTopicCount: getUnclaimedTopicCount,
    getVocabSummary: getVocabSummary,
    mergeWithCloud: mergeWithCloud,
    flushCloudSync: flushCloudSync,
    encodeVocabBitmask: encodeVocabBitmask,
    decodeVocabBitmask: decodeVocabBitmask,
    resetVocabCache: resetVocabCache
  };
})();
