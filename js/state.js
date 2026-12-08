(function () {
  'use strict';
  window.CROSSLY = window.CROSSLY || {};

  var ADMIN_IDS = [1898038424];
  var STORAGE_KEY = 'crossly_v1_state';
  var LEGACY_KEY = 'crossly_state';
  var DRAFT_PREFIX = 'crossly_draft_';
  var DAILY_DRAFT_KEY = 'crossly_daily_draft';
  var ARCHIVE_DRAFT_PREFIX = 'crossly_arch_';

  var DAY_MS = 24 * 60 * 60 * 1000;
  var EXPIRE_MS = 48 * 60 * 60 * 1000;

  var CONFIG = {
    botUrl: 'https://t.me/mini_crossword_play_bot',
    shareUrl: 'https://t.me/mini_crossword_play_bot'
  };

  var ECONOMY = {
    startCoins: 30,
    hints: { letter: 25, three: 60, word: 90 },
    dailyRewards: [10, 15, 20, 25, 30, 40, 75],
    shieldCost: 75,
    maxShields: 2,
    dailyPuzzleReward: 25,
    dailyPuzzleCleanBonus: 10,
    archiveDays: 21,
    archiveUnlockCost: 15,
    archiveReward: 20,
    archiveCleanBonus: 5,
    duelWinBonus: 20,
    duelCreateBonus: 10,
    duelMaxRewardsPerDay: 3,
    questChestReward: 35,
    homeScreenBonus: 25,
    homeScreenMinLevels: 3,
    wagerMaxPerDay: 6,
    wagerCooldownMs: 2 * 60 * 60 * 1000,
    wagerMaxLives: 3,
    cleanMaxErrors: 2,
    inviteReward: 50,
    inviteWelcomeBonus: 50,
    inviteMaxRewards: 5,
    inviteCooldownMs: 24 * 60 * 60 * 1000,
    wagerTiers: [
      { id: 'w6', size: 6, label: '6×6', desc: 'Средняя сетка', stake: 25, prize: 50 },
      { id: 'w7', size: 7, label: '7×7', desc: 'Плотная сетка', stake: 40, prize: 80 },
      { id: 'w8', size: 8, label: '8×8', desc: 'Сложный вызов', stake: 60, prize: 120 },
      { id: 'w9', size: 9, label: '9×9', desc: 'Для мастеров',  stake: 80, prize: 160 }
    ],
    stageClearBonuses: { 1: 40, 2: 60, 3: 85, 4: 120, 5: 160, 6: 250 },
    comboMilestones: { 3: 3, 5: 5, 7: 8, 10: 12 },
    freePlayRewards: { 5: 5, 6: 7, 7: 9, 8: 12, 9: 15, 10: 18 },
    freePlayCleanBonus: 4,
    freePlayMaxRewardsPerDay: 8,
    topicMasterReward: 50
  };

  var SHOP = {
    palettes: [
      { id: 'graphite', name: 'Графит',      price: 0,   swatches: ['#15171c', '#e6a84c', '#3c8d62'] },
      { id: 'paper',    name: 'Бумага',      price: 0,   swatches: ['#f5f1e8', '#c87d20', '#2e7d52'] },
      { id: 'emerald',  name: 'Изумруд',     price: 150, swatches: ['#0f1c18', '#56c28f', '#d9a441'] },
      { id: 'midnight', name: 'Полуночный',  price: 220, swatches: ['#0e1424', '#60a5fa', '#34d399'] },
      { id: 'amethyst', name: 'Аметист',     price: 300, swatches: ['#1a1324', '#c084fc', '#4ade80'] },
      { id: 'obsidian', name: 'Обсидиан',    price: 450, swatches: ['#0b0b0d', '#f472b6', '#34d399'] },
      { id: 'gold',     name: 'Золотой век', price: 600, swatches: ['#17130d', '#f5c451', '#52b788'] }
    ],
    tiles: [
      { id: 'classic',  name: 'Классика', price: 0,   desc: 'Строгие ровные грани' },
      { id: 'soft',     name: 'Мягкие',   price: 120, desc: 'Скругленные уютные клетки' },
      { id: 'glass',    name: 'Стекло',   price: 250, desc: 'Легкий глянец и глубина' },
      { id: 'scrabble', name: 'Фишки',    price: 400, desc: 'Объемные костяшки с тенью' },
      { id: 'neon',     name: 'Неон',     price: 550, desc: 'Светящийся акцентный контур' }
    ],
    fonts: [
      { id: 'standard', name: 'Стандарт',  price: 0,   sample: 'АБВ' },
      { id: 'serif',    name: 'Газетный',  price: 150, sample: 'АБВ' },
      { id: 'mono',     name: 'Машинка',   price: 250, sample: 'АБВ' },
      { id: 'round',    name: 'Округлый',  price: 350, sample: 'АБВ' }
    ],
    mascot: {
      hats: [
        { id: 'none',       bit: -1, name: 'Без убора',       price: 0,   desc: 'Классический розовый ластик',     swatches: ['#F472B6', '#CBD5E1'] },
        { id: 'cap',        bit: 0,  name: 'Кепка',           price: 120, desc: 'Спортивная синяя кепка со звездой', swatches: ['#3B82F6', '#FCD34D'] },
        { id: 'beanie',     bit: 1,  name: 'Шапка-бини',      price: 160, desc: 'Уютная вязаная шапка с помпоном', swatches: ['#FB7185', '#BE123C'] },
        { id: 'santa',      bit: 2,  name: 'Зимний колпак',   price: 180, desc: 'Плюшевый новогодний колпак',      swatches: ['#E11D48', '#FFFFFF'] },
        { id: 'headphones', bit: 3,  name: 'Наушники',        price: 240, desc: 'Студийные наушники с подсветкой', swatches: ['#475569', '#38BDF8'] },
        { id: 'crown',      bit: 4,  name: 'Корона эрудита',  price: 450, desc: 'Золотая корона с самоцветами',    swatches: ['#F59E0B', '#F43F5E'] }
      ],
      eyes: [
        { id: 'none',    bit: -1, name: 'Без очков',     price: 0,   desc: 'Открытый взгляд маскота',         swatches: ['#1E1B3A', '#FDE047'] },
        { id: 'round',   bit: 5,  name: 'Умные очки',    price: 140, desc: 'Круглая классическая оправа',     swatches: ['#3B2F2F', '#BAE6FD'] },
        { id: 'shades',  bit: 6,  name: 'Солнечные',     price: 220, desc: 'Стильные тёмные очки с бликом',   swatches: ['#0F172A', '#38BDF8'] },
        { id: 'monocle', bit: 7,  name: 'Монокль',       price: 320, desc: 'Золотой монокль на цепочке',      swatches: ['#F59E0B', '#FEF08A'] }
      ],
      outfits: [
        { id: 'none',   bit: -1, name: 'Классика',       price: 0,   desc: 'Фирменный золотой корпус',        swatches: ['#FDE047', '#EA850C'] },
        { id: 'scarf',  bit: 8,  name: 'Уютный шарф',    price: 150, desc: 'Тёплый вязаный шарф в полоску',   swatches: ['#F43F5E', '#FDE68A'] },
        { id: 'hoodie', bit: 9,  name: 'Худи',           price: 260, desc: 'Уличное худи с карманом и шнурками', swatches: ['#3B82F6', '#F8FAFC'] },
        { id: 'vest',   bit: 10, name: 'Жилет и бабочка',price: 340, desc: 'Изумрудный жилет джентльмена',    swatches: ['#10B981', '#E11D48'] },
        { id: 'cape',   bit: 11, name: 'Плащ эрудита',   price: 480, desc: 'Пурпурный плащ с золотой брошью', swatches: ['#7C3AED', '#FCD34D'] }
      ]
    }
  };

  var RANKS = [
    { min: 0,  title: 'Новичок' },
    { min: 5,  title: 'Знаток' },
    { min: 15, title: 'Эрудит' },
    { min: 35, title: 'Мастер слов' },
    { min: 60, title: 'Гроссмейстер' },
    { min: 90, title: 'Легенда слов' }
  ];

  var MONTHS_GEN = [
    'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
    'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'
  ];

  var MONTHS_SHORT = [
    'янв', 'фев', 'мар', 'апр', 'мая', 'июн',
    'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'
  ];

  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  function getLocalDateKey(ts) {
    var d = typeof ts === 'number' ? new Date(ts) : new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function getDateKeyOffset(daysBack) {
    var d = new Date();
    d.setDate(d.getDate() - (daysBack || 0));
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function getPastDateKeys(count) {
    var n = Math.max(1, Math.min(30, count || ECONOMY.archiveDays));
    var out = [];
    for (var i = 1; i <= n; i++) {
      out.push(getDateKeyOffset(i));
    }
    return out;
  }

  function getMsUntilMidnight() {
    var now = new Date();
    var next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
    return Math.max(0, next.getTime() - now.getTime());
  }

  function formatDateRu(dateKey) {
    var parts = String(dateKey || '').split('-');
    if (parts.length !== 3) return dateKey;
    var mIdx = Math.max(0, Math.min(11, parseInt(parts[1], 10) - 1));
    var day = parseInt(parts[2], 10) || 1;
    return day + ' ' + MONTHS_GEN[mIdx];
  }

  function formatDateShort(dateKey) {
    var parts = String(dateKey || '').split('-');
    if (parts.length !== 3) return dateKey;
    var mIdx = Math.max(0, Math.min(11, parseInt(parts[1], 10) - 1));
    var day = parseInt(parts[2], 10) || 1;
    return day + ' ' + MONTHS_SHORT[mIdx];
  }

  function formatDateDot(dateKey) {
    var parts = String(dateKey || '').split('-');
    if (parts.length !== 3) return dateKey;
    return parts[2] + '.' + parts[1] + '.' + parts[0];
  }

  function getGoldCellReward(gridSize) {
    if (gridSize >= 9) return 5;
    if (gridSize >= 7) return 4;
    return 3;
  }

  function getPlatform() {
    return window.CROSSLY.Platform || null;
  }

  function defaultDailyQuests(today) {
    return {
      date: today || '',
      words: 0,
      cleanWordStreak: 0,
      bestCleanWordStreak: 0,
      goldCells: 0,
      cleanLevels: 0,
      anyWins: 0,
      specialWins: 0,
      chestClaimed: false
    };
  }

  function defaultState() {
    return {
      v: 5,
      updatedAt: 0,
      coins: ECONOMY.startCoins,
      completed: [],
      cleanLevels: [],
      unlockedStages: [1],
      dailyDay: 0,
      weekNum: 1,
      lastDailyTs: 0,
      shields: 0,
      palette: 'graphite',
      ownedPalettes: ['graphite', 'paper'],
      tileStyle: 'classic',
      ownedTiles: ['classic'],
      fontStyle: 'standard',
      ownedFonts: ['standard'],
      mHat: 'none',
      mEyes: 'none',
      mOutfit: 'none',
      mOwned: 0,
      unlimitedCoins: false,
      unlockAll: false,
      stats: {
        wordsSolved: 0,
        cleanStreak: 0,
        bestCleanStreak: 0,
        wagersPlayed: 0,
        wagersWon: 0,
        dailySolved: 0,
        dailyStreak: 0,
        bestDailyStreak: 0,
        goldCellsFound: 0
      },
      dailyPuzzle: {
        lastDate: '',
        lastTimeSec: 0,
        lastClean: false,
        history: []
      },
      archiveUnlocked: [],
      wager: {
        date: '',
        usedToday: 0,
        lastStartTs: 0
      },
      duel: {
        date: '',
        rewardsToday: 0,
        wins: 0,
        played: 0,
        beatenIds: []
      },
      dailyQuests: defaultDailyQuests(''),
      homeScreen: {
        dismissed: false,
        added: false,
        bonusClaimed: false
      },
      claimedAchievements: [],
      claimedStageCeremonies: [],
      topicRewardBits: [0, 0],
      freePlay: {
        date: '',
        rewardsToday: 0,
        totalSolved: 0
      },
      settings: {
        sound: true,
        haptic: true,
        effects: true
      },
      onboardingSeen: false,
      referral: {
        invitedBy: '',
        welcomeClaimed: false,
        invitesSent: 0,
        lastInviteTs: 0
      }
    };
  }

  var data = defaultState();

  function uniqSortedNums(arr) {
    var map = {};
    var out = [];
    if (!Array.isArray(arr)) return out;
    for (var i = 0; i < arr.length; i++) {
      var n = Number(arr[i]);
      if (n > 0 && !map[n]) {
        map[n] = true;
        out.push(n);
      }
    }
    out.sort(function (a, b) { return a - b; });
    return out;
  }

  function uniqStrings(arr, fallback) {
    var map = {};
    var out = [];
    var src = (Array.isArray(arr) ? arr : []).concat(fallback || []);
    for (var i = 0; i < src.length; i++) {
      var s = String(src[i] || '');
      if (s && !map[s]) {
        map[s] = true;
        out.push(s);
      }
    }
    return out;
  }

  function nonNegInt(v, fallback) {
    var n = Number(v);
    return (typeof n === 'number' && isFinite(n) && n >= 0) ? Math.floor(n) : (fallback || 0);
  }

  function findMascotCatalogItem(slot, id) {
    var list = (SHOP.mascot && SHOP.mascot[slot]) ? SHOP.mascot[slot] : [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) return list[i];
    }
    return null;
  }

  function isMascotItemOwnedInMask(slot, id, mask) {
    var item = findMascotCatalogItem(slot, id);
    if (!item) return false;
    if (item.price <= 0 || item.bit < 0) return true;
    return (((mask >>> 0) & (1 << item.bit)) !== 0);
  }

  function sanitizeState(raw) {
    var def = defaultState();
    if (!raw || typeof raw !== 'object') return def;

    var rawStats = raw.stats && typeof raw.stats === 'object' ? raw.stats : {};
    var rawDP = raw.dailyPuzzle && typeof raw.dailyPuzzle === 'object' ? raw.dailyPuzzle : {};
    var rawWager = raw.wager && typeof raw.wager === 'object' ? raw.wager : {};
    var rawDuel = raw.duel && typeof raw.duel === 'object' ? raw.duel : {};
    var rawDQ = raw.dailyQuests && typeof raw.dailyQuests === 'object' ? raw.dailyQuests : {};
    var rawHS = raw.homeScreen && typeof raw.homeScreen === 'object' ? raw.homeScreen : {};
    var rawSet = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
    var rawRef = raw.referral && typeof raw.referral === 'object' ? raw.referral : {};
    var rawFP = raw.freePlay && typeof raw.freePlay === 'object' ? raw.freePlay : {};
    var compList = uniqSortedNums(raw.completed || raw.completedLevels);

    var dpHistory = uniqStrings(rawDP.history, []);
    if (dpHistory.length > 45) dpHistory = dpHistory.slice(dpHistory.length - 45);

    var archUnl = uniqStrings(raw.archiveUnlocked, []);
    if (archUnl.length > 35) archUnl = archUnl.slice(archUnl.length - 35);

    var beatenIds = uniqStrings(rawDuel.beatenIds, []);
    if (beatenIds.length > 25) beatenIds = beatenIds.slice(beatenIds.length - 25);

    var s = {
      v: 5,
      updatedAt: nonNegInt(raw.updatedAt, 0),
      coins: typeof raw.coins === 'number' && isFinite(raw.coins) && raw.coins >= 0 ? Math.floor(raw.coins) : def.coins,
      completed: compList,
      cleanLevels: uniqSortedNums(raw.cleanLevels),
      unlockedStages: uniqSortedNums((raw.unlockedStages || []).concat([1])),
      dailyDay: Math.max(0, Math.min(6, nonNegInt(raw.dailyDay, 0))),
      weekNum: Math.max(1, nonNegInt(raw.weekNum, 1)),
      lastDailyTs: nonNegInt(raw.lastDailyTs, 0),
      shields: Math.max(0, Math.min(ECONOMY.maxShields, nonNegInt(raw.shields, 0))),
      palette: typeof raw.palette === 'string' ? raw.palette : def.palette,
      ownedPalettes: uniqStrings(raw.ownedPalettes, ['graphite', 'paper']),
      tileStyle: typeof raw.tileStyle === 'string' ? raw.tileStyle : def.tileStyle,
      ownedTiles: uniqStrings(raw.ownedTiles, ['classic']),
      fontStyle: typeof raw.fontStyle === 'string' ? raw.fontStyle : def.fontStyle,
      ownedFonts: uniqStrings(raw.ownedFonts, ['standard']),
      mHat: typeof raw.mHat === 'string' ? raw.mHat : 'none',
      mEyes: typeof raw.mEyes === 'string' ? raw.mEyes : 'none',
      mOutfit: typeof raw.mOutfit === 'string' ? raw.mOutfit : 'none',
      mOwned: ((Number(raw.mOwned) >>> 0) || 0) & 0xFFFF,
      unlimitedCoins: !!raw.unlimitedCoins,
      unlockAll: !!raw.unlockAll,
      stats: {
        wordsSolved: nonNegInt(rawStats.wordsSolved, 0),
        cleanStreak: nonNegInt(rawStats.cleanStreak, 0),
        bestCleanStreak: nonNegInt(rawStats.bestCleanStreak, 0),
        wagersPlayed: nonNegInt(rawStats.wagersPlayed, 0),
        wagersWon: nonNegInt(rawStats.wagersWon, 0),
        dailySolved: nonNegInt(rawStats.dailySolved, dpHistory.length),
        dailyStreak: nonNegInt(rawStats.dailyStreak, 0),
        bestDailyStreak: nonNegInt(rawStats.bestDailyStreak, 0),
        goldCellsFound: nonNegInt(rawStats.goldCellsFound, 0)
      },
      dailyPuzzle: {
        lastDate: typeof rawDP.lastDate === 'string' ? rawDP.lastDate : '',
        lastTimeSec: nonNegInt(rawDP.lastTimeSec, 0),
        lastClean: !!rawDP.lastClean,
        history: dpHistory
      },
      archiveUnlocked: archUnl,
      wager: {
        date: typeof rawWager.date === 'string' ? rawWager.date : '',
        usedToday: Math.min(ECONOMY.wagerMaxPerDay, nonNegInt(rawWager.usedToday, 0)),
        lastStartTs: nonNegInt(rawWager.lastStartTs, 0)
      },
      duel: {
        date: typeof rawDuel.date === 'string' ? rawDuel.date : '',
        rewardsToday: Math.min(ECONOMY.duelMaxRewardsPerDay, nonNegInt(rawDuel.rewardsToday, 0)),
        wins: nonNegInt(rawDuel.wins, 0),
        played: nonNegInt(rawDuel.played, 0),
        beatenIds: beatenIds
      },
      dailyQuests: {
        date: typeof rawDQ.date === 'string' ? rawDQ.date : '',
        words: nonNegInt(rawDQ.words, 0),
        cleanWordStreak: nonNegInt(rawDQ.cleanWordStreak, 0),
        bestCleanWordStreak: nonNegInt(rawDQ.bestCleanWordStreak, 0),
        goldCells: nonNegInt(rawDQ.goldCells, 0),
        cleanLevels: nonNegInt(rawDQ.cleanLevels, 0),
        anyWins: nonNegInt(rawDQ.anyWins, 0),
        specialWins: nonNegInt(rawDQ.specialWins, 0),
        chestClaimed: !!rawDQ.chestClaimed
      },
      homeScreen: {
        dismissed: !!rawHS.dismissed,
        added: !!rawHS.added,
        bonusClaimed: !!rawHS.bonusClaimed
      },
      claimedAchievements: uniqStrings(raw.claimedAchievements, []),
      claimedStageCeremonies: uniqSortedNums(raw.claimedStageCeremonies),
      topicRewardBits: Array.isArray(raw.topicRewardBits)
        ? [((Number(raw.topicRewardBits[0]) >>> 0) || 0), ((Number(raw.topicRewardBits[1]) >>> 0) || 0)]
        : [0, 0],
      freePlay: {
        date: typeof rawFP.date === 'string' ? rawFP.date : '',
        rewardsToday: Math.min(ECONOMY.freePlayMaxRewardsPerDay, nonNegInt(rawFP.rewardsToday, 0)),
        totalSolved: nonNegInt(rawFP.totalSolved, 0)
      },
      settings: {
        sound: rawSet.sound !== false,
        haptic: rawSet.haptic !== false,
        effects: rawSet.effects !== false
      },
      onboardingSeen: typeof raw.onboardingSeen === 'boolean' ? raw.onboardingSeen : (compList.length > 0),
      referral: {
        invitedBy: typeof rawRef.invitedBy === 'string' ? rawRef.invitedBy : '',
        welcomeClaimed: !!rawRef.welcomeClaimed,
        invitesSent: Math.min(ECONOMY.inviteMaxRewards, nonNegInt(rawRef.invitesSent, 0)),
        lastInviteTs: nonNegInt(rawRef.lastInviteTs, 0)
      }
    };

    if (s.ownedPalettes.indexOf(s.palette) === -1) s.palette = 'graphite';
    if (s.ownedTiles.indexOf(s.tileStyle) === -1) s.tileStyle = 'classic';
    if (s.ownedFonts.indexOf(s.fontStyle) === -1) s.fontStyle = 'standard';
    if (!isMascotItemOwnedInMask('hats', s.mHat, s.mOwned)) s.mHat = 'none';
    if (!isMascotItemOwnedInMask('eyes', s.mEyes, s.mOwned)) s.mEyes = 'none';
    if (!isMascotItemOwnedInMask('outfits', s.mOutfit, s.mOwned)) s.mOutfit = 'none';
    return s;
  }

  function loadLocal() {
    try {
      var str = localStorage.getItem(STORAGE_KEY);
      if (str) {
        data = sanitizeState(JSON.parse(str));
        return;
      }
      var legacy = localStorage.getItem(LEGACY_KEY);
      if (legacy) {
        var parsed = JSON.parse(legacy);
        var migrated = defaultState();
        migrated.completed = uniqSortedNums(parsed.completedLevels || parsed.completed);
        data = sanitizeState(migrated);
        saveLocal();
      }
    } catch (e) {
      data = defaultState();
    }
  }

  function saveLocal() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (e) {}
  }

  function saveCloud() {
    var pf = getPlatform();
    if (!pf || !pf.canUseCloud()) return;
    var serialized = JSON.stringify(data);
    if (serialized.length < 4000) {
      pf.cloudSet(STORAGE_KEY, serialized);
    }
  }

  function save() {
    data.updatedAt = Date.now();
    saveLocal();
    saveCloud();
  }

  function mergeWithCloud(onMerged) {
    var pf = getPlatform();
    if (!pf || !pf.canUseCloud()) return;
    pf.cloudGet(STORAGE_KEY, function (err, val) {
      if (err || !val) return;
      try {
        var remote = sanitizeState(JSON.parse(val));
        var merged = sanitizeState(data);
        merged.completed = uniqSortedNums(merged.completed.concat(remote.completed));
        merged.cleanLevels = uniqSortedNums(merged.cleanLevels.concat(remote.cleanLevels));
        merged.unlockedStages = uniqSortedNums(merged.unlockedStages.concat(remote.unlockedStages));
        merged.ownedPalettes = uniqStrings(merged.ownedPalettes, remote.ownedPalettes);
        merged.ownedTiles = uniqStrings(merged.ownedTiles, remote.ownedTiles);
        merged.ownedFonts = uniqStrings(merged.ownedFonts, remote.ownedFonts);
        merged.mOwned = ((merged.mOwned | remote.mOwned) >>> 0) & 0xFFFF;
        merged.claimedAchievements = uniqStrings(merged.claimedAchievements, remote.claimedAchievements);
        merged.claimedStageCeremonies = uniqSortedNums(merged.claimedStageCeremonies.concat(remote.claimedStageCeremonies));
        merged.topicRewardBits = [
          ((merged.topicRewardBits[0] | remote.topicRewardBits[0]) >>> 0),
          ((merged.topicRewardBits[1] | remote.topicRewardBits[1]) >>> 0)
        ];
        merged.freePlay.totalSolved = Math.max(merged.freePlay.totalSolved, remote.freePlay.totalSolved);
        merged.archiveUnlocked = uniqStrings(merged.archiveUnlocked, remote.archiveUnlocked).slice(-35);
        merged.duel.beatenIds = uniqStrings(merged.duel.beatenIds, remote.duel.beatenIds).slice(-25);
        merged.duel.wins = Math.max(merged.duel.wins, remote.duel.wins);
        merged.duel.played = Math.max(merged.duel.played, remote.duel.played);

        if (remote.onboardingSeen) merged.onboardingSeen = true;
        if (remote.homeScreen.bonusClaimed) {
          merged.homeScreen.bonusClaimed = true;
          merged.homeScreen.added = true;
        }

        merged.referral.welcomeClaimed = merged.referral.welcomeClaimed || remote.referral.welcomeClaimed;
        if (!merged.referral.invitedBy && remote.referral.invitedBy) {
          merged.referral.invitedBy = remote.referral.invitedBy;
        }
        merged.referral.invitesSent = Math.max(merged.referral.invitesSent, remote.referral.invitesSent);
        merged.referral.lastInviteTs = Math.max(merged.referral.lastInviteTs, remote.referral.lastInviteTs);

        merged.stats.wordsSolved = Math.max(merged.stats.wordsSolved, remote.stats.wordsSolved);
        merged.stats.bestCleanStreak = Math.max(merged.stats.bestCleanStreak, remote.stats.bestCleanStreak);
        merged.stats.wagersPlayed = Math.max(merged.stats.wagersPlayed, remote.stats.wagersPlayed);
        merged.stats.wagersWon = Math.max(merged.stats.wagersWon, remote.stats.wagersWon);
        merged.stats.dailySolved = Math.max(merged.stats.dailySolved, remote.stats.dailySolved);
        merged.stats.bestDailyStreak = Math.max(merged.stats.bestDailyStreak, remote.stats.bestDailyStreak);
        merged.stats.goldCellsFound = Math.max(merged.stats.goldCellsFound, remote.stats.goldCellsFound);
        merged.dailyPuzzle.history = uniqStrings(merged.dailyPuzzle.history, remote.dailyPuzzle.history).slice(-45);
        if (remote.dailyPuzzle.lastDate > merged.dailyPuzzle.lastDate) {
          merged.dailyPuzzle.lastDate = remote.dailyPuzzle.lastDate;
          merged.dailyPuzzle.lastTimeSec = remote.dailyPuzzle.lastTimeSec;
          merged.dailyPuzzle.lastClean = remote.dailyPuzzle.lastClean;
          merged.stats.dailyStreak = Math.max(merged.stats.dailyStreak, remote.stats.dailyStreak);
        }

        if (remote.wager.lastStartTs > merged.wager.lastStartTs) {
          merged.wager = remote.wager;
        }

        var localFresh = (data.completed.length === 0 && data.stats.wordsSolved === 0 && data.lastDailyTs === 0 && data.updatedAt === 0);
        var remoteNewer = (remote.updatedAt > 0 && remote.updatedAt > data.updatedAt) ||
          (remote.updatedAt === 0 && data.updatedAt === 0 && (remote.completed.length > data.completed.length || remote.stats.wordsSolved > data.stats.wordsSolved));

        if (localFresh || remoteNewer) {
          merged.coins = remote.coins;
          if (merged.ownedPalettes.indexOf(remote.palette) !== -1) merged.palette = remote.palette;
          if (merged.ownedTiles.indexOf(remote.tileStyle) !== -1) merged.tileStyle = remote.tileStyle;
          if (merged.ownedFonts.indexOf(remote.fontStyle) !== -1) merged.fontStyle = remote.fontStyle;
          if (isMascotItemOwnedInMask('hats', remote.mHat, merged.mOwned)) merged.mHat = remote.mHat;
          if (isMascotItemOwnedInMask('eyes', remote.mEyes, merged.mOwned)) merged.mEyes = remote.mEyes;
          if (isMascotItemOwnedInMask('outfits', remote.mOutfit, merged.mOwned)) merged.mOutfit = remote.mOutfit;
          merged.shields = remote.shields;
          merged.updatedAt = Math.max(data.updatedAt, remote.updatedAt);
        } else if (remote.completed.length > data.completed.length) {
          merged.coins = Math.max(merged.coins, remote.coins);
          merged.shields = Math.max(merged.shields, remote.shields);
        }

        if (remote.lastDailyTs > merged.lastDailyTs || (localFresh && remote.lastDailyTs > 0)) {
          merged.dailyDay = remote.dailyDay;
          merged.weekNum = Math.max(merged.weekNum, remote.weekNum);
          merged.lastDailyTs = remote.lastDailyTs;
        }

        if (remote.freePlay && remote.freePlay.date > merged.freePlay.date) {
          merged.freePlay.date = remote.freePlay.date;
          merged.freePlay.rewardsToday = remote.freePlay.rewardsToday;
        } else if (remote.freePlay && remote.freePlay.date === merged.freePlay.date) {
          merged.freePlay.rewardsToday = Math.max(merged.freePlay.rewardsToday, remote.freePlay.rewardsToday);
        }

        data = merged;
        saveLocal();
        if (data.updatedAt > remote.updatedAt) {
          saveCloud();
        }
        if (typeof onMerged === 'function') onMerged();
      } catch (e2) {}
    });
  }

  function isAdmin() {
    try {
      var pf = getPlatform();
      var uid = pf ? pf.getUser().id : 0;
      return ADMIN_IDS.indexOf(uid) !== -1;
    } catch (e) {
      return false;
    }
  }

  function hasInfiniteCoins() {
    return isAdmin() && !!data.unlimitedCoins;
  }

  function spendCoins(amount) {
    var cost = Math.max(0, Math.floor(Number(amount) || 0));
    if (hasInfiniteCoins()) return true;
    if (data.coins < cost) return false;
    data.coins -= cost;
    save();
    return true;
  }

  function addCoins(amount) {
    var add = Math.max(0, Math.floor(Number(amount) || 0));
    if (add <= 0) return;
    data.coins += add;
    save();
  }

  function getRank(completedCount) {
    var cnt = typeof completedCount === 'number' ? completedCount : data.completed.length;
    var title = RANKS[0].title;
    for (var i = 0; i < RANKS.length; i++) {
      if (cnt >= RANKS[i].min) title = RANKS[i].title;
    }
    return title;
  }

  function isCompleted(lvl) {
    return data.completed.indexOf(lvl) !== -1;
  }

  function isClean(lvl) {
    return data.cleanLevels.indexOf(lvl) !== -1;
  }

  function isStageUnlocked(stage) {
    if (!stage) return false;
    if (stage.id === 1) return true;
    if (isAdmin() && data.unlockAll) return true;
    if (data.unlockedStages.indexOf(stage.id) !== -1) return true;
    if (isCompleted(stage.start - 1)) return true;
    return false;
  }

  function isLevelUnlocked(lvl) {
    if (lvl <= 1) return true;
    if (isAdmin() && data.unlockAll) return true;
    if (isCompleted(lvl) || isCompleted(lvl - 1)) return true;
    var stage = window.CROSSLY.Dict.getStageForLevel(lvl);
    if (stage && lvl === stage.start && isStageUnlocked(stage)) return true;
    return false;
  }

  function getNextPlayableLevel() {
    var total = window.CROSSLY.Dict.TOTAL_LEVELS;
    for (var i = 1; i <= total; i++) {
      if (!isCompleted(i) && isLevelUnlocked(i)) return i;
    }
    return total;
  }

  // ==================== DAILY QUEST PROGRESS HOOKS ====================
  function ensureTodayQuests() {
    var today = getLocalDateKey();
    if (!data.dailyQuests || data.dailyQuests.date !== today) {
      data.dailyQuests = defaultDailyQuests(today);
    }
    return data.dailyQuests;
  }

  function recordWordsSolved(count, wordHadError) {
    var c = Math.max(0, Math.floor(Number(count) || 0));
    if (c <= 0) return;
    data.stats.wordsSolved += c;
    var dq = ensureTodayQuests();
    dq.words += c;
    if (wordHadError) {
      dq.cleanWordStreak = 0;
    } else {
      dq.cleanWordStreak += c;
      if (dq.cleanWordStreak > dq.bestCleanWordStreak) {
        dq.bestCleanWordStreak = dq.cleanWordStreak;
      }
    }
    save();
  }

  function breakCleanWordStreak() {
    var dq = ensureTodayQuests();
    if (dq.cleanWordStreak > 0) {
      dq.cleanWordStreak = 0;
      save();
    }
  }

  function recordGoldCellCollected(amount) {
    var add = Math.max(1, Math.floor(Number(amount) || 3));
    data.coins += add;
    data.stats.goldCellsFound += 1;
    var dq = ensureTodayQuests();
    dq.goldCells += 1;
    save();
    return add;
  }

  function recordQuestWin(isCleanWin, isSpecialMode) {
    var dq = ensureTodayQuests();
    dq.anyWins += 1;
    if (isCleanWin) dq.cleanLevels += 1;
    if (isSpecialMode) dq.specialWins += 1;
    save();
  }

  function resetDailyQuestsForTest() {
    data.dailyQuests = defaultDailyQuests(getLocalDateKey());
    save();
  }

  // ==================== CAMPAIGN WIN (WITH <=2 ERROR THRESHOLD FOR STAR) ====================
  function recordComboBonus(amount) {
    var add = Math.max(1, Math.floor(Number(amount) || 0));
    if (add <= 0) return 0;
    data.coins += add;
    save();
    return add;
  }

  function isStageAllCompleted(stage) {
    if (!stage) return false;
    for (var l = stage.start; l <= stage.end; l++) {
      if (!isCompleted(l)) return false;
    }
    return true;
  }

  function recordLevelWin(lvl, usedHint, errorCount) {
    var Dict = window.CROSSLY.Dict;
    var stage = Dict.getStageForLevel(lvl);
    var isThematic = !!Dict.getThemeForLevel(lvl);
    var errs = Math.max(0, Math.floor(Number(errorCount) || 0));
    var qualifiedClean = !usedHint && errs <= ECONOMY.cleanMaxErrors;

    var prevRank = getRank(data.completed.length);
    var firstClear = !isCompleted(lvl);
    var firstClean = qualifiedClean && !isClean(lvl);

    var baseCoins = 0;
    var themeBonus = 0;
    var cleanCoins = 0;
    var stageBonus = 0;
    var stageCompletedId = 0;
    var stageCompletedName = '';
    var nextStage = null;

    if (firstClear) {
      data.completed = uniqSortedNums(data.completed.concat([lvl]));
      baseCoins = stage.baseReward;
      if (isThematic) themeBonus = stage.baseReward;
      if (lvl === stage.end && stage.id < Dict.STAGES.length) {
        data.unlockedStages = uniqSortedNums(data.unlockedStages.concat([stage.id + 1]));
      }
      if (!qualifiedClean) {
        data.stats.cleanStreak = 0;
      } else {
        data.stats.cleanStreak += 1;
        if (data.stats.cleanStreak > data.stats.bestCleanStreak) {
          data.stats.bestCleanStreak = data.stats.cleanStreak;
        }
      }
    }
    if (firstClean) {
      data.cleanLevels = uniqSortedNums(data.cleanLevels.concat([lvl]));
      cleanCoins = stage.cleanBonus;
    }

    // Check if the entire stage just finished for the first time
    if (stage && isStageAllCompleted(stage) && data.claimedStageCeremonies.indexOf(stage.id) === -1) {
      data.claimedStageCeremonies = uniqSortedNums(data.claimedStageCeremonies.concat([stage.id]));
      stageCompletedId = stage.id;
      stageCompletedName = stage.name;
      stageBonus = ECONOMY.stageClearBonuses[stage.id] || 40;
      if (stage.id < Dict.STAGES.length) {
        data.unlockedStages = uniqSortedNums(data.unlockedStages.concat([stage.id + 1]));
        nextStage = Dict.STAGES[stage.id];
      }
    }

    var newRank = getRank(data.completed.length);
    var rankUp = (firstClear && newRank !== prevRank);

    var totalEarned = baseCoins + themeBonus + cleanCoins + stageBonus;
    if (totalEarned > 0) data.coins += totalEarned;
    recordQuestWin(qualifiedClean, false);

    return {
      firstClear: firstClear,
      firstClean: firstClean,
      qualifiedClean: qualifiedClean,
      baseCoins: baseCoins,
      themeBonus: themeBonus,
      cleanCoins: cleanCoins,
      stageBonus: stageBonus,
      stageCompletedId: stageCompletedId,
      stageCompletedName: stageCompletedName,
      nextStage: nextStage,
      prevRank: prevRank,
      newRank: newRank,
      rankUp: rankUp,
      totalEarned: totalEarned
    };
  }

  function getFreePlayStatus() {
    var today = getLocalDateKey();
    if (!data.freePlay) data.freePlay = { date: today, rewardsToday: 0, totalSolved: 0 };
    var used = data.freePlay.date === today ? data.freePlay.rewardsToday : 0;
    var left = Math.max(0, ECONOMY.freePlayMaxRewardsPerDay - used);
    return {
      rewardsLeft: left,
      maxPerDay: ECONOMY.freePlayMaxRewardsPerDay,
      totalSolved: data.freePlay.totalSolved || 0
    };
  }

  function recordFreePlayWin(size, usedHint, errorCount) {
    var today = getLocalDateKey();
    if (!data.freePlay) data.freePlay = { date: today, rewardsToday: 0, totalSolved: 0 };
    if (data.freePlay.date !== today) {
      data.freePlay.date = today;
      data.freePlay.rewardsToday = 0;
    }
    var errs = Math.max(0, Math.floor(Number(errorCount) || 0));
    var qualifiedClean = !usedHint && errs <= ECONOMY.cleanMaxErrors;
    var baseCoins = 0;
    var cleanCoins = 0;
    if (data.freePlay.rewardsToday < ECONOMY.freePlayMaxRewardsPerDay) {
      data.freePlay.rewardsToday += 1;
      baseCoins = ECONOMY.freePlayRewards[size] || 8;
      if (qualifiedClean) cleanCoins = ECONOMY.freePlayCleanBonus;
    }
    data.freePlay.totalSolved += 1;
    var totalEarned = baseCoins + cleanCoins;
    if (totalEarned > 0) data.coins += totalEarned;
    recordQuestWin(qualifiedClean, false);
    return {
      qualifiedClean: qualifiedClean,
      baseCoins: baseCoins,
      cleanCoins: cleanCoins,
      totalEarned: totalEarned,
      rewardsLeft: Math.max(0, ECONOMY.freePlayMaxRewardsPerDay - data.freePlay.rewardsToday)
    };
  }

  // ==================== MASCOT LAYERED WARDROBE (COMPACT BITMASK) ====================
  function getMascotLook() {
    return {
      hat: data.mHat || 'none',
      eyes: data.mEyes || 'none',
      outfit: data.mOutfit || 'none'
    };
  }

  function isMascotItemOwned(slot, id) {
    return isMascotItemOwnedInMask(slot, id, data.mOwned || 0);
  }

  function equipMascotItem(slot, id) {
    if (!isMascotItemOwned(slot, id)) return false;
    if (slot === 'hats') data.mHat = id;
    else if (slot === 'eyes') data.mEyes = id;
    else if (slot === 'outfits') data.mOutfit = id;
    else return false;
    save();
    return true;
  }

  function buyMascotItem(slot, id) {
    var item = findMascotCatalogItem(slot, id);
    if (!item) return { ok: false, reason: 'missing' };
    if (isMascotItemOwned(slot, id)) {
      equipMascotItem(slot, id);
      return { ok: true, already: true };
    }
    if (!spendCoins(item.price)) return { ok: false, reason: 'coins', price: item.price };
    if (item.bit >= 0) {
      data.mOwned = (((data.mOwned || 0) | (1 << item.bit)) >>> 0) & 0xFFFF;
    }
    if (slot === 'hats') data.mHat = id;
    else if (slot === 'eyes') data.mEyes = id;
    else if (slot === 'outfits') data.mOutfit = id;
    save();
    return { ok: true, price: item.price, name: item.name };
  }

  function countOwnedMascotItems() {
    var m = (data.mOwned || 0) >>> 0;
    var count = 0;
    while (m) {
      count += (m & 1);
      m >>>= 1;
    }
    return count;
  }

  function resetMascotShop() {
    data.mHat = 'none';
    data.mEyes = 'none';
    data.mOutfit = 'none';
    data.mOwned = 0;
    save();
  }

  // ==================== 100% TOPIC COMPLETION REWARDS (64-BIT COMPACT MASK) ====================
  function getTopicBitIndex(topicId) {
    var Dict = window.CROSSLY.Dict;
    if (!Dict || !Array.isArray(Dict.CATEGORY_IDS)) return -1;
    var idx = Dict.CATEGORY_IDS.indexOf(topicId);
    return (idx >= 0 && idx < 64) ? idx : -1;
  }

  function isTopicRewardClaimed(topicId) {
    var idx = getTopicBitIndex(topicId);
    if (idx < 0) return false;
    var bits = data.topicRewardBits || [0, 0];
    var wordIdx = idx >> 5;
    var mask = (1 << (idx & 31)) >>> 0;
    return ((bits[wordIdx] >>> 0) & mask) !== 0;
  }

  function claimTopicReward(topicId) {
    var idx = getTopicBitIndex(topicId);
    if (idx < 0) return { ok: false, reason: 'invalid' };
    if (isTopicRewardClaimed(topicId)) return { ok: false, reason: 'claimed' };
    var Vocab = window.CROSSLY.Vocab;
    if (!Vocab || typeof Vocab.isTopicCompleted !== 'function' || !Vocab.isTopicCompleted(topicId)) {
      return { ok: false, reason: 'incomplete' };
    }
    if (!Array.isArray(data.topicRewardBits) || data.topicRewardBits.length < 2) {
      data.topicRewardBits = [0, 0];
    }
    var wordIdx = idx >> 5;
    var mask = (1 << (idx & 31)) >>> 0;
    data.topicRewardBits[wordIdx] = ((data.topicRewardBits[wordIdx] >>> 0) | mask) >>> 0;
    var reward = ECONOMY.topicMasterReward || 50;
    data.coins += reward;
    save();
    return { ok: true, reward: reward };
  }

  function resetTopicRewardsForTest() {
    data.topicRewardBits = [0, 0];
    save();
  }

  // ==================== DAILY PUZZLE & ARCHIVE (21 DAYS) ====================
  function isDailyPuzzleDone(dateKey) {
    var key = dateKey || getLocalDateKey();
    return data.dailyPuzzle.lastDate === key || data.dailyPuzzle.history.indexOf(key) !== -1;
  }

  function getDailyPuzzleStatus() {
    var today = getLocalDateKey();
    var yesterday = getDateKeyOffset(1);
    var done = isDailyPuzzleDone(today);
    var streak = data.stats.dailyStreak;
    if (!done && data.dailyPuzzle.lastDate && data.dailyPuzzle.lastDate !== yesterday) {
      streak = 0;
    }
    return {
      dateKey: today,
      dateRu: formatDateRu(today),
      dateDot: formatDateDot(today),
      done: done,
      timeSec: done ? data.dailyPuzzle.lastTimeSec : 0,
      clean: done ? !!data.dailyPuzzle.lastClean : false,
      streak: streak,
      bestStreak: data.stats.bestDailyStreak,
      msUntilNext: getMsUntilMidnight()
    };
  }

  function recordDailyPuzzleWin(dateKey, timeSec, usedHint, errorCount) {
    var key = dateKey || getLocalDateKey();
    var already = isDailyPuzzleDone(key);
    var sec = Math.max(1, Math.floor(Number(timeSec) || 1));
    var errs = Math.max(0, Math.floor(Number(errorCount) || 0));
    var qualifiedClean = !usedHint && errs <= ECONOMY.cleanMaxErrors;
    var baseCoins = 0;
    var cleanCoins = 0;

    if (!already) {
      var yest = getDateKeyOffset(1);
      if (data.dailyPuzzle.lastDate === yest) {
        data.stats.dailyStreak += 1;
      } else {
        data.stats.dailyStreak = 1;
      }
      if (data.stats.dailyStreak > data.stats.bestDailyStreak) {
        data.stats.bestDailyStreak = data.stats.dailyStreak;
      }
      data.stats.dailySolved += 1;
      data.dailyPuzzle.lastDate = key;
      data.dailyPuzzle.lastTimeSec = sec;
      data.dailyPuzzle.lastClean = qualifiedClean;
      data.dailyPuzzle.history = uniqStrings(data.dailyPuzzle.history.concat([key]), []).slice(-45);

      if (!qualifiedClean) {
        data.stats.cleanStreak = 0;
      } else {
        data.stats.cleanStreak += 1;
        if (data.stats.cleanStreak > data.stats.bestCleanStreak) {
          data.stats.bestCleanStreak = data.stats.cleanStreak;
        }
      }

      baseCoins = ECONOMY.dailyPuzzleReward;
      if (qualifiedClean) cleanCoins = ECONOMY.dailyPuzzleCleanBonus;
      data.coins += baseCoins + cleanCoins;
      recordQuestWin(qualifiedClean, true);
    }

    return {
      already: already,
      baseCoins: baseCoins,
      cleanCoins: cleanCoins,
      totalEarned: baseCoins + cleanCoins,
      timeSec: sec,
      clean: qualifiedClean,
      streak: data.stats.dailyStreak
    };
  }

  function isArchiveUnlocked(dateKey) {
    if (isDailyPuzzleDone(dateKey)) return true;
    return data.archiveUnlocked.indexOf(dateKey) !== -1;
  }

  function unlockArchiveDay(dateKey) {
    if (isArchiveUnlocked(dateKey)) return { ok: true, already: true };
    if (!spendCoins(ECONOMY.archiveUnlockCost)) return { ok: false, reason: 'coins' };
    data.archiveUnlocked = uniqStrings(data.archiveUnlocked.concat([dateKey]), []).slice(-35);
    save();
    return { ok: true };
  }

  function recordArchiveWin(dateKey, timeSec, usedHint, errorCount) {
    var already = isDailyPuzzleDone(dateKey);
    var sec = Math.max(1, Math.floor(Number(timeSec) || 1));
    var errs = Math.max(0, Math.floor(Number(errorCount) || 0));
    var qualifiedClean = !usedHint && errs <= ECONOMY.cleanMaxErrors;
    var baseCoins = 0;
    var cleanCoins = 0;

    if (!already) {
      data.stats.dailySolved += 1;
      data.dailyPuzzle.history = uniqStrings(data.dailyPuzzle.history.concat([dateKey]), []).slice(-45);
      baseCoins = ECONOMY.archiveReward;
      if (qualifiedClean) cleanCoins = ECONOMY.archiveCleanBonus;
      data.coins += baseCoins + cleanCoins;
      recordQuestWin(qualifiedClean, true);
    }

    return {
      already: already,
      baseCoins: baseCoins,
      cleanCoins: cleanCoins,
      totalEarned: baseCoins + cleanCoins,
      timeSec: sec,
      clean: qualifiedClean
    };
  }

  // ==================== DUEL MODE (CLIENT-SIDE SEEDED) ====================
  function recordDuelFinish(duelKey, beatTarget, isIncomingChallenge) {
    var today = getLocalDateKey();
    if (data.duel.date !== today) {
      data.duel.date = today;
      data.duel.rewardsToday = 0;
    }
    data.duel.played += 1;

    var bonus = 0;
    var alreadyBeaten = duelKey ? (data.duel.beatenIds.indexOf(duelKey) !== -1) : false;

    if (isIncomingChallenge && beatTarget) {
      data.duel.wins += 1;
      if (!alreadyBeaten && data.duel.rewardsToday < ECONOMY.duelMaxRewardsPerDay) {
        bonus = ECONOMY.duelWinBonus;
        data.duel.rewardsToday += 1;
        data.coins += bonus;
        if (duelKey) {
          data.duel.beatenIds = uniqStrings(data.duel.beatenIds.concat([duelKey]), []).slice(-25);
        }
      }
    } else if (!isIncomingChallenge) {
      if (data.duel.rewardsToday < ECONOMY.duelMaxRewardsPerDay) {
        bonus = ECONOMY.duelCreateBonus;
        data.duel.rewardsToday += 1;
        data.coins += bonus;
      }
    }

    recordQuestWin(true, true);
    return {
      bonus: bonus,
      beatTarget: !!beatTarget,
      rewardsLeftToday: Math.max(0, ECONOMY.duelMaxRewardsPerDay - data.duel.rewardsToday)
    };
  }

  // ==================== HOME SCREEN SHORTCUT ====================
  function shouldPromptHomeScreen() {
    var pf = getPlatform();
    if (!pf || !pf.supportsHomeScreen()) return false;
    if (data.homeScreen.dismissed || data.homeScreen.added || data.homeScreen.bonusClaimed) return false;
    return data.completed.length >= ECONOMY.homeScreenMinLevels;
  }

  function dismissHomeScreenPrompt() {
    data.homeScreen.dismissed = true;
    save();
  }

  function claimHomeScreenBonus() {
    data.homeScreen.added = true;
    if (data.homeScreen.bonusClaimed) return { rewarded: false };
    data.homeScreen.bonusClaimed = true;
    data.coins += ECONOMY.homeScreenBonus;
    save();
    return { rewarded: true, bonus: ECONOMY.homeScreenBonus };
  }

  function resetHomeScreenForTest() {
    data.homeScreen = { dismissed: false, added: false, bonusClaimed: false };
    save();
  }

  // ==================== REFERRAL / INVITE FRIENDS ====================
  function processStartParam(param) {
    var raw = String(param || '').trim();
    if (!raw || raw.indexOf('ref_') !== 0) return { granted: false };
    var refId = raw.slice(4).trim();
    if (!refId) return { granted: false };
    if (data.referral.welcomeClaimed) return { granted: false, reason: 'already' };

    var pf = getPlatform();
    var myId = pf ? String(pf.getUser().id || '') : '';
    if (myId && myId !== '0' && refId === myId) {
      return { granted: false, reason: 'self' };
    }

    data.referral.invitedBy = refId;
    data.referral.welcomeClaimed = true;
    data.coins += ECONOMY.inviteWelcomeBonus;
    save();
    return { granted: true, bonus: ECONOMY.inviteWelcomeBonus, refId: refId };
  }

  function getInviteStatus() {
    var now = Date.now();
    var sent = data.referral.invitesSent || 0;
    var max = ECONOMY.inviteMaxRewards;
    var left = Math.max(0, max - sent);
    var cooldownMs = data.referral.lastInviteTs > 0
      ? Math.max(0, (data.referral.lastInviteTs + ECONOMY.inviteCooldownMs) - now)
      : 0;
    var canClaimBonus = left > 0 && cooldownMs === 0;
    return {
      sent: sent,
      max: max,
      left: left,
      canClaimBonus: canClaimBonus,
      cooldownMs: cooldownMs,
      reward: ECONOMY.inviteReward,
      welcomeBonus: ECONOMY.inviteWelcomeBonus,
      invitedBy: data.referral.invitedBy || ''
    };
  }

  function claimInviteSendBonus() {
    var st = getInviteStatus();
    if (!st.canClaimBonus) {
      return { rewarded: false, reason: st.left <= 0 ? 'max' : 'cooldown', cooldownMs: st.cooldownMs };
    }
    data.referral.invitesSent = Math.min(ECONOMY.inviteMaxRewards, (data.referral.invitesSent || 0) + 1);
    data.referral.lastInviteTs = Date.now();
    data.coins += ECONOMY.inviteReward;
    save();
    return {
      rewarded: true,
      bonus: ECONOMY.inviteReward,
      sent: data.referral.invitesSent,
      max: ECONOMY.inviteMaxRewards
    };
  }

  function resetReferralForTest() {
    data.referral = {
      invitedBy: '',
      welcomeClaimed: false,
      invitesSent: 0,
      lastInviteTs: 0
    };
    save();
  }

  // ==================== WAGER LIMIT (6/DAY + 2H COOLDOWN) ====================
  function getWagerStatus() {
    var now = Date.now();
    var today = getLocalDateKey(now);
    var usedToday = (data.wager.date === today) ? data.wager.usedToday : 0;
    var leftToday = Math.max(0, ECONOMY.wagerMaxPerDay - usedToday);
    var cooldownMs = data.wager.lastStartTs > 0
      ? Math.max(0, (data.wager.lastStartTs + ECONOMY.wagerCooldownMs) - now)
      : 0;

    var canPlay = true;
    var reason = 'ok';
    var waitMs = 0;

    if (usedToday >= ECONOMY.wagerMaxPerDay) {
      canPlay = false;
      reason = 'daily_limit';
      waitMs = getMsUntilMidnight();
    } else if (cooldownMs > 0) {
      canPlay = false;
      reason = 'cooldown';
      waitMs = cooldownMs;
    }

    return {
      canPlay: canPlay,
      reason: reason,
      waitMs: waitMs,
      usedToday: usedToday,
      leftToday: leftToday,
      maxPerDay: ECONOMY.wagerMaxPerDay
    };
  }

  function consumeWagerAttempt() {
    var now = Date.now();
    var today = getLocalDateKey(now);
    if (data.wager.date !== today) {
      data.wager.date = today;
      data.wager.usedToday = 0;
    }
    data.wager.usedToday = Math.min(ECONOMY.wagerMaxPerDay, data.wager.usedToday + 1);
    data.wager.lastStartTs = now;
    data.stats.wagersPlayed += 1;
    save();
  }

  function recordWagerWin() {
    data.stats.wagersWon += 1;
    data.stats.cleanStreak += 1;
    if (data.stats.cleanStreak > data.stats.bestCleanStreak) {
      data.stats.bestCleanStreak = data.stats.cleanStreak;
    }
    recordQuestWin(true, false);
  }

  function resetWagerLimits() {
    data.wager = { date: '', usedToday: 0, lastStartTs: 0 };
    save();
  }

  // ==================== DAILY GIFT CALENDAR (7 DAYS + SHIELD) ====================
  function checkDailyStreakExpiry() {
    if (!data.lastDailyTs) return 'ok';
    var elapsed = Date.now() - data.lastDailyTs;
    if (elapsed >= EXPIRE_MS) {
      if (data.shields > 0) {
        data.shields -= 1;
        data.lastDailyTs = Date.now() - DAY_MS - 1000;
        save();
        return 'shield_used';
      } else {
        data.dailyDay = 0;
        data.lastDailyTs = 0;
        save();
        return 'reset';
      }
    }
    return 'ok';
  }

  function getDailyStatus() {
    var now = Date.now();
    var remaining = 0;
    var canClaim = true;
    if (data.lastDailyTs > 0) {
      var nextTs = data.lastDailyTs + DAY_MS;
      if (now < nextTs) {
        canClaim = false;
        remaining = nextTs - now;
      }
    }
    return {
      canClaim: canClaim,
      remainingMs: remaining,
      dayIndex: data.dailyDay,
      weekNum: data.weekNum,
      rewardAmount: ECONOMY.dailyRewards[data.dailyDay] || 10,
      shields: data.shields
    };
  }

  function claimDailyReward() {
    var st = getDailyStatus();
    if (!st.canClaim) return null;
    var reward = ECONOMY.dailyRewards[data.dailyDay] || 10;
    var claimedDay = data.dailyDay + 1;
    var finishedWeek = (data.dailyDay >= 6);
    data.coins += reward;
    data.lastDailyTs = Date.now();
    if (finishedWeek) {
      data.dailyDay = 0;
      data.weekNum += 1;
    } else {
      data.dailyDay += 1;
    }
    save();
    return { reward: reward, claimedDay: claimedDay, finishedWeek: finishedWeek };
  }

  function buyShield() {
    if (data.shields >= ECONOMY.maxShields) return { ok: false, reason: 'max' };
    if (!spendCoins(ECONOMY.shieldCost)) return { ok: false, reason: 'coins' };
    data.shields += 1;
    save();
    return { ok: true };
  }

  function unlockStageEarly(stageId) {
    var Dict = window.CROSSLY.Dict;
    var st = null;
    for (var i = 0; i < Dict.STAGES.length; i++) {
      if (Dict.STAGES[i].id === stageId) { st = Dict.STAGES[i]; break; }
    }
    if (!st) return { ok: false, reason: 'missing' };
    if (isStageUnlocked(st)) return { ok: true, already: true };
    if (!spendCoins(st.unlockCost)) return { ok: false, reason: 'coins' };
    data.unlockedStages = uniqSortedNums(data.unlockedStages.concat([stageId]));
    save();
    return { ok: true };
  }

  // ==================== DRAFTS ====================
  function loadDraft(lvl, sig) {
    if (!lvl) return null;
    try {
      var raw = localStorage.getItem(DRAFT_PREFIX + lvl);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || parsed.sig !== sig) return null;
      return parsed;
    } catch (e) {
      return null;
    }
  }

  function saveDraft(lvl, payload) {
    if (!lvl) return;
    try {
      localStorage.setItem(DRAFT_PREFIX + lvl, JSON.stringify(payload));
    } catch (e) {}
  }

  function clearDraft(lvl) {
    if (!lvl) return;
    try {
      localStorage.removeItem(DRAFT_PREFIX + lvl);
    } catch (e) {}
  }

  function loadDailyDraft(dateKey, sig) {
    try {
      var raw = localStorage.getItem(DAILY_DRAFT_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || parsed.dateKey !== dateKey || parsed.sig !== sig) return null;
      return parsed;
    } catch (e) {
      return null;
    }
  }

  function saveDailyDraft(payload) {
    try {
      localStorage.setItem(DAILY_DRAFT_KEY, JSON.stringify(payload));
    } catch (e) {}
  }

  function clearDailyDraft() {
    try {
      localStorage.removeItem(DAILY_DRAFT_KEY);
    } catch (e) {}
  }

  function loadArchiveDraft(dateKey, sig) {
    try {
      var raw = localStorage.getItem(ARCHIVE_DRAFT_PREFIX + dateKey);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || parsed.sig !== sig) return null;
      return parsed;
    } catch (e) {
      return null;
    }
  }

  function saveArchiveDraft(dateKey, payload) {
    try {
      localStorage.setItem(ARCHIVE_DRAFT_PREFIX + dateKey, JSON.stringify(payload));
    } catch (e) {}
  }

  function clearArchiveDraft(dateKey) {
    try {
      localStorage.removeItem(ARCHIVE_DRAFT_PREFIX + dateKey);
    } catch (e) {}
  }

  function clearAllDrafts() {
    try {
      var toRemove = [DAILY_DRAFT_KEY];
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && (k.indexOf(DRAFT_PREFIX) === 0 || k.indexOf(ARCHIVE_DRAFT_PREFIX) === 0)) {
          toRemove.push(k);
        }
      }
      for (var j = 0; j < toRemove.length; j++) {
        localStorage.removeItem(toRemove[j]);
      }
    } catch (e) {}
  }

  function fullReset() {
    data = defaultState();
    clearAllDrafts();
    try { localStorage.removeItem('crossly_v1_vocab'); } catch (e) {}
    save();
  }

  loadLocal();

  window.CROSSLY.State = {
    CONFIG: CONFIG,
    ECONOMY: ECONOMY,
    SHOP: SHOP,
    get: function () { return data; },
    save: save,
    mergeWithCloud: mergeWithCloud,
    isAdmin: isAdmin,
    hasInfiniteCoins: hasInfiniteCoins,
    spendCoins: spendCoins,
    addCoins: addCoins,
    getRank: getRank,
    isCompleted: isCompleted,
    isClean: isClean,
    isStageUnlocked: isStageUnlocked,
    isLevelUnlocked: isLevelUnlocked,
    getNextPlayableLevel: getNextPlayableLevel,
    getGoldCellReward: getGoldCellReward,
    ensureTodayQuests: ensureTodayQuests,
    recordWordsSolved: recordWordsSolved,
    breakCleanWordStreak: breakCleanWordStreak,
    recordGoldCellCollected: recordGoldCellCollected,
    recordQuestWin: recordQuestWin,
    resetDailyQuestsForTest: resetDailyQuestsForTest,
    recordLevelWin: recordLevelWin,
    recordComboBonus: recordComboBonus,
    getFreePlayStatus: getFreePlayStatus,
    recordFreePlayWin: recordFreePlayWin,
    getMascotLook: getMascotLook,
    isMascotItemOwned: isMascotItemOwned,
    equipMascotItem: equipMascotItem,
    buyMascotItem: buyMascotItem,
    countOwnedMascotItems: countOwnedMascotItems,
    resetMascotShop: resetMascotShop,
    isTopicRewardClaimed: isTopicRewardClaimed,
    claimTopicReward: claimTopicReward,
    resetTopicRewardsForTest: resetTopicRewardsForTest,
    processStartParam: processStartParam,
    getInviteStatus: getInviteStatus,
    claimInviteSendBonus: claimInviteSendBonus,
    resetReferralForTest: resetReferralForTest,
    getLocalDateKey: getLocalDateKey,
    getPastDateKeys: getPastDateKeys,
    formatDateRu: formatDateRu,
    formatDateShort: formatDateShort,
    formatDateDot: formatDateDot,
    isDailyPuzzleDone: isDailyPuzzleDone,
    getDailyPuzzleStatus: getDailyPuzzleStatus,
    recordDailyPuzzleWin: recordDailyPuzzleWin,
    isArchiveUnlocked: isArchiveUnlocked,
    unlockArchiveDay: unlockArchiveDay,
    recordArchiveWin: recordArchiveWin,
    recordDuelFinish: recordDuelFinish,
    shouldPromptHomeScreen: shouldPromptHomeScreen,
    dismissHomeScreenPrompt: dismissHomeScreenPrompt,
    claimHomeScreenBonus: claimHomeScreenBonus,
    resetHomeScreenForTest: resetHomeScreenForTest,
    getWagerStatus: getWagerStatus,
    consumeWagerAttempt: consumeWagerAttempt,
    recordWagerWin: recordWagerWin,
    resetWagerLimits: resetWagerLimits,
    checkDailyStreakExpiry: checkDailyStreakExpiry,
    getDailyStatus: getDailyStatus,
    claimDailyReward: claimDailyReward,
    buyShield: buyShield,
    unlockStageEarly: unlockStageEarly,
    loadDraft: loadDraft,
    saveDraft: saveDraft,
    clearDraft: clearDraft,
    loadDailyDraft: loadDailyDraft,
    saveDailyDraft: saveDailyDraft,
    clearDailyDraft: clearDailyDraft,
    loadArchiveDraft: loadArchiveDraft,
    saveArchiveDraft: saveArchiveDraft,
    clearArchiveDraft: clearArchiveDraft,
    getSettings: function () { return data.settings; },
    setSetting: function (key, val) {
      if (!data.settings) data.settings = { sound: true, haptic: true, effects: true };
      data.settings[key] = !!val;
      save();
    },
    isOnboardingSeen: function () { return !!data.onboardingSeen; },
    setOnboardingSeen: function (val) {
      data.onboardingSeen = !!val;
      save();
    },
    fullReset: fullReset,
    DAY_MS: DAY_MS
  };
})();
