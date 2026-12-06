(function () {
  'use strict';
  window.CROSSLY = window.CROSSLY || {};

  function countShopPurchases(s) {
    var pals = Math.max(0, (s.ownedPalettes ? s.ownedPalettes.length : 2) - 2);
    var tiles = Math.max(0, (s.ownedTiles ? s.ownedTiles.length : 1) - 1);
    var fonts = Math.max(0, (s.ownedFonts ? s.ownedFonts.length : 1) - 1);
    return pals + tiles + fonts;
  }

  var LIST = [
    {
      id: 'first_win',
      title: 'Первые шаги',
      desc: 'Пройдите первый уровень кампании',
      icon: 'play',
      reward: 15,
      target: 1,
      progress: function (s) { return s.completed.length; }
    },
    {
      id: 'stage_1',
      title: 'Искра зажжена',
      desc: 'Пройдите 5 уровней кампании',
      icon: 'sparkles',
      reward: 25,
      target: 5,
      progress: function (s) { return s.completed.length; }
    },
    {
      id: 'levels_15',
      title: 'Уверенный ритм',
      desc: 'Пройдите 15 уровней кампании',
      icon: 'trophy',
      reward: 40,
      target: 15,
      progress: function (s) { return s.completed.length; }
    },
    {
      id: 'levels_50',
      title: 'Половина пути',
      desc: 'Пройдите 50 уровней кампании',
      icon: 'crown',
      reward: 80,
      target: 50,
      progress: function (s) { return s.completed.length; }
    },
    {
      id: 'words_50',
      title: 'Первая полусотня',
      desc: 'Отгадайте 50 слов в любых режимах',
      icon: 'books',
      reward: 25,
      target: 50,
      progress: function (s) { return s.stats.wordsSolved; }
    },
    {
      id: 'words_250',
      title: 'Словарный запас',
      desc: 'Отгадайте 250 слов в любых режимах',
      icon: 'award',
      reward: 60,
      target: 250,
      progress: function (s) { return s.stats.wordsSolved; }
    },
    {
      id: 'clean_5',
      title: 'Чистая работа',
      desc: 'Пройдите 5 уровней без подсказок',
      icon: 'star',
      reward: 35,
      target: 5,
      progress: function (s) { return s.cleanLevels.length; }
    },
    {
      id: 'clean_streak_5',
      title: 'Безупречная серия',
      desc: '5 побед без подсказок подряд',
      icon: 'shield',
      reward: 50,
      target: 5,
      progress: function (s) { return s.stats.bestCleanStreak; }
    },
    {
      id: 'daily_1',
      title: 'Привычка дня',
      desc: 'Пройдите первый Кроссворд дня',
      icon: 'calendar',
      reward: 25,
      target: 1,
      progress: function (s) { return s.stats.dailySolved; }
    },
    {
      id: 'daily_streak_7',
      title: 'Неделя в тонусе',
      desc: 'Серия из 7 Кроссвордов дня подряд',
      icon: 'clock',
      reward: 100,
      target: 7,
      progress: function (s) { return s.stats.bestDailyStreak; }
    },
    {
      id: 'wager_1',
      title: 'Смелый риск',
      desc: 'Выиграйте 1 Вызов на ставку',
      icon: 'flame',
      reward: 30,
      target: 1,
      progress: function (s) { return s.stats.wagersWon; }
    },
    {
      id: 'shop_3',
      title: 'Свой стиль',
      desc: 'Купите 3 предмета в магазине стиля',
      icon: 'palette',
      reward: 40,
      target: 3,
      progress: function (s) { return countShopPurchases(s); }
    }
  ];

  function getAllWithStatus() {
    var State = window.CROSSLY.State;
    var s = State.get();
    var claimed = s.claimedAchievements || [];
    var out = [];
    for (var i = 0; i < LIST.length; i++) {
      var a = LIST[i];
      var cur = Math.min(a.target, Math.max(0, Number(a.progress(s)) || 0));
      var unlocked = cur >= a.target;
      var isClaimed = claimed.indexOf(a.id) !== -1;
      out.push({
        id: a.id,
        title: a.title,
        desc: a.desc,
        icon: a.icon,
        reward: a.reward,
        target: a.target,
        current: cur,
        unlocked: unlocked,
        claimed: isClaimed,
        canClaim: unlocked && !isClaimed
      });
    }
    return out;
  }

  function getUnclaimedCount() {
    var all = getAllWithStatus();
    var count = 0;
    for (var i = 0; i < all.length; i++) {
      if (all[i].canClaim) count++;
    }
    return count;
  }

  function claim(id) {
    var State = window.CROSSLY.State;
    var s = State.get();
    var all = getAllWithStatus();
    for (var i = 0; i < all.length; i++) {
      if (all[i].id === id) {
        if (!all[i].canClaim) return { ok: false };
        s.claimedAchievements.push(id);
        State.addCoins(all[i].reward);
        return { ok: true, reward: all[i].reward, title: all[i].title };
      }
    }
    return { ok: false };
  }

  window.CROSSLY.Achievements = {
    LIST: LIST,
    getAllWithStatus: getAllWithStatus,
    getUnclaimedCount: getUnclaimedCount,
    claim: claim
  };
})();
