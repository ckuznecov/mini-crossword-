(function () {
  'use strict';
  window.CROSSLY = window.CROSSLY || {};

  var VOCAB_KEY = 'crossly_v1_vocab';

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

  // ==================== ERUDITE DICTIONARY (VOCABULARY COLLECTION) ====================
  var learnedMap = null;
  var catalogCache = null;

  function loadVocab() {
    if (learnedMap !== null) return learnedMap;
    learnedMap = {};
    try {
      var raw = localStorage.getItem(VOCAB_KEY);
      if (raw) {
        var arr = JSON.parse(raw);
        if (Array.isArray(arr)) {
          for (var i = 0; i < arr.length; i++) {
            var w = String(arr[i] || '').trim().toUpperCase();
            if (w) learnedMap[w] = true;
          }
        }
      }
    } catch (e) {
      learnedMap = {};
    }
    return learnedMap;
  }

  function saveVocab() {
    if (!learnedMap) return;
    try {
      localStorage.setItem(VOCAB_KEY, JSON.stringify(Object.keys(learnedMap)));
    } catch (e) {}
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
    if (changed) saveVocab();
  }

  function backfillFromCompletedIfEmpty() {
    var map = loadVocab();
    if (Object.keys(map).length > 0) return;
    var State = window.CROSSLY.State;
    var Gen = window.CROSSLY.Generator;
    var comp = State.get().completed || [];
    if (comp.length === 0 || !Gen) return;
    var maxLvl = comp[comp.length - 1];
    // Safe backfill for players upgrading from v1-v4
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
        list.push({ w: it.w, c: it.c, tag: label });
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
        list.push({ w: tw.w, c: tw.c, tag: th.fullTitle || th.shortName });
      }
    }

    list.sort(function (a, b) { return a.w.localeCompare(b.w, 'ru'); });
    catalogCache = list;
    return catalogCache;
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
    try { localStorage.removeItem(VOCAB_KEY); } catch (e) {}
  }

  window.CROSSLY.Quests = {
    getTodayQuests: getTodayQuests,
    claimQuestChest: claimQuestChest
  };

  window.CROSSLY.Vocab = {
    recordWords: recordWords,
    getVocabSummary: getVocabSummary,
    resetVocabCache: resetVocabCache
  };
})();
