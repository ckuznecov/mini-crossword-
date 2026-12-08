(function () {
  'use strict';
  window.CROSSLY = window.CROSSLY || {};

  var SWASTIKA_A = [
    [1, 0, 1, 1, 1],
    [1, 0, 1, 0, 0],
    [1, 1, 1, 1, 1],
    [0, 0, 1, 0, 1],
    [1, 1, 1, 0, 1]
  ];
  var SWASTIKA_B = [
    [1, 1, 1, 0, 1],
    [0, 0, 1, 0, 1],
    [1, 1, 1, 1, 1],
    [1, 0, 1, 0, 0],
    [1, 0, 1, 1, 1]
  ];

  var TARGET_NORMAL = { 5: 5, 6: 6, 7: 8, 8: 9, 9: 11, 10: 12 };
  var TARGET_THEME  = { 5: 5, 6: 6, 7: 7, 8: 8, 9: 9,  10: 10 };

  // Профили сложности по этапам кампании:
  // weights: [доля лёгких(1), доля средних(2), доля сложных(3)]
  var STAGE_DIFF_PROFILES = {
    1: { weights: [1.00, 0.00, 0.00], minDiff: 1, maxDiff: 1 }, // Этап 1 (5x5): 100% Лёгкие
    2: { weights: [0.78, 0.22, 0.00], minDiff: 1, maxDiff: 2 }, // Этап 2 (6x6): ~80% Лёгкие, ~20% Средние
    3: { weights: [0.40, 0.60, 0.00], minDiff: 1, maxDiff: 2 }, // Этап 3 (7x7): ~40% Лёгкие, ~60% Средние
    4: { weights: [0.20, 0.65, 0.15], minDiff: 1, maxDiff: 3 }, // Этап 4 (8x8): ~20% Лёгкие, ~65% Средние, ~15% Сложные
    5: { weights: [0.10, 0.60, 0.30], minDiff: 1, maxDiff: 3 }, // Этап 5 (9x9): ~10% Лёгкие, ~60% Средние, ~30% Сложные
    6: { weights: [0.05, 0.45, 0.50], minDiff: 1, maxDiff: 3 }  // Этап 6 (10x10): преимущественно Средние и Сложные
  };

  var DAILY_DIFF_PROFILE = { weights: [0.55, 0.45, 0.00], minDiff: 1, maxDiff: 2 };
  var DUEL_DIFF_PROFILE  = { weights: [0.60, 0.40, 0.00], minDiff: 1, maxDiff: 2 };
  var WAGER_DIFF_PROFILES = {
    6: { weights: [0.70, 0.30, 0.00], minDiff: 1, maxDiff: 2 },
    7: { weights: [0.40, 0.55, 0.05], minDiff: 1, maxDiff: 3 },
    8: { weights: [0.15, 0.65, 0.20], minDiff: 1, maxDiff: 3 },
    9: { weights: [0.05, 0.55, 0.40], minDiff: 1, maxDiff: 3 }
  };

  var FREEPLAY_DIFF_PROFILES = {
    easy:   { label: 'Лёгкая',     weights: [0.95, 0.05, 0.00], minDiff: 1, maxDiff: 2 },
    medium: { label: 'Средняя',    weights: [0.25, 0.70, 0.05], minDiff: 1, maxDiff: 3 },
    hard:   { label: 'Сложная',    weights: [0.05, 0.35, 0.60], minDiff: 1, maxDiff: 3 },
    mixed:  { label: 'Смешанная',  weights: [0.40, 0.40, 0.20], minDiff: 1, maxDiff: 3 }
  };

  function mulberry32(seed) {
    var a = (seed >>> 0);
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a) >>> 0;
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      t = t >>> 0;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function safeMod(i, n) {
    if (!n || n <= 0) return 0;
    return ((i % n) + n) % n;
  }

  function shuffleInPlace(arr, rng) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function checkMaskForbidden(mask, sz) {
    if (sz < 5) return false;
    for (var r0 = 0; r0 <= sz - 5; r0++) {
      for (var c0 = 0; c0 <= sz - 5; c0++) {
        var mA = 0;
        var mB = 0;
        for (var dr = 0; dr < 5; dr++) {
          var row = mask[r0 + dr];
          var sa = SWASTIKA_A[dr];
          var sb = SWASTIKA_B[dr];
          for (var dc = 0; dc < 5; dc++) {
            var v = row[c0 + dc];
            if (v === sa[dc]) mA++;
            if (v === sb[dc]) mB++;
          }
        }
        if (mA >= 22 || mB >= 22) return true;

        if (mask[r0 + 2][c0 + 2] === 1) {
          var c4 = true;
          for (var r1 = 0; r1 < 5 && c4; r1++) {
            for (var c1 = 0; c1 < 5; c1++) {
              if (mask[r0 + r1][c0 + c1] !== mask[r0 + c1][c0 + 4 - r1]) {
                c4 = false;
                break;
              }
            }
          }
          if (c4) {
            var mirrorH = true;
            for (var r2 = 0; r2 < 5 && mirrorH; r2++) {
              for (var c2 = 0; c2 < 5; c2++) {
                if (mask[r0 + r2][c0 + c2] !== mask[r0 + r2][c0 + 4 - c2]) {
                  mirrorH = false;
                  break;
                }
              }
            }
            if (!mirrorH) return true;
          }
        }

        if (
          mask[r0 + 2][c0 + 2] &&
          mask[r0 + 1][c0 + 2] &&
          mask[r0 + 3][c0 + 2] &&
          mask[r0 + 2][c0 + 1] &&
          mask[r0 + 2][c0 + 3]
        ) {
          var cw =
            (mask[r0][c0 + 3] || mask[r0 + 1][c0 + 3]) && !mask[r0][c0 + 1] &&
            (mask[r0 + 3][c0 + 4] || mask[r0 + 3][c0 + 3]) && !mask[r0 + 1][c0 + 4] &&
            (mask[r0 + 4][c0 + 1] || mask[r0 + 3][c0 + 1]) && !mask[r0 + 4][c0 + 3] &&
            (mask[r0 + 1][c0] || mask[r0 + 1][c0 + 1]) && !mask[r0 + 3][c0];
          var ccw =
            (mask[r0][c0 + 1] || mask[r0 + 1][c0 + 1]) && !mask[r0][c0 + 3] &&
            (mask[r0 + 1][c0 + 4] || mask[r0 + 1][c0 + 3]) && !mask[r0 + 3][c0 + 4] &&
            (mask[r0 + 4][c0 + 3] || mask[r0 + 3][c0 + 3]) && !mask[r0 + 4][c0 + 1] &&
            (mask[r0 + 3][c0] || mask[r0 + 3][c0 + 1]) && !mask[r0 + 1][c0];
          if (cw || ccw) return true;
        }
      }
    }
    return false;
  }

  function hasForbiddenShape(grid, sz) {
    var active = new Array(sz);
    var voidM = new Array(sz);
    for (var r = 0; r < sz; r++) {
      var aRow = new Array(sz);
      var vRow = new Array(sz);
      for (var c = 0; c < sz; c++) {
        var has = grid[r][c] ? 1 : 0;
        aRow[c] = has;
        vRow[c] = has ? 0 : 1;
      }
      active[r] = aRow;
      voidM[r] = vRow;
    }
    return checkMaskForbidden(active, sz) || checkMaskForbidden(voidM, sz);
  }

  function makeEmptyGrid(sz) {
    var g = new Array(sz);
    for (var r = 0; r < sz; r++) {
      var row = new Array(sz);
      for (var c = 0; c < sz; c++) row[c] = null;
      g[r] = row;
    }
    return g;
  }

  function makeZeroMask(sz) {
    var m = new Array(sz);
    for (var r = 0; r < sz; r++) {
      var row = new Array(sz);
      for (var c = 0; c < sz; c++) row[c] = 0;
      m[r] = row;
    }
    return m;
  }

  // Жёсткое правило размещения слов:
  // 1) dirMask (1 = занято горизонтальным словом, 2 = занято вертикальным) — запрет любого совпадения/вложения слов одного направления.
  // 2) Запрет склейки до начала и после конца слова.
  // 3) Запрет касания соседних параллельных слов и прохождения через две уже занятые подряд клетки.
  // 4) Новое слово обязано добавить хотя бы 1 новую букву (intersects < L).
  function canPlace(grid, dirMask, sz, word, r, c, horiz, requireIntersect) {
    var L = word.length;
    var dirBit = horiz ? 1 : 2;
    if (horiz) {
      if (c < 0 || c + L > sz || r < 0 || r >= sz) return -1;
      if (c > 0 && grid[r][c - 1] !== null) return -1;
      if (c + L < sz && grid[r][c + L] !== null) return -1;
    } else {
      if (r < 0 || r + L > sz || c < 0 || c >= sz) return -1;
      if (r > 0 && grid[r - 1][c] !== null) return -1;
      if (r + L < sz && grid[r + L][c] !== null) return -1;
    }

    var intersects = 0;
    var prevWasFilled = false;
    for (var i = 0; i < L; i++) {
      var rr = horiz ? r : r + i;
      var cc = horiz ? c + i : c;

      // Клетка уже принадлежит другому слову в том же направлении (например, ТАП внутри ТАПОК) -> строго запрещено
      if ((dirMask[rr][cc] & dirBit) !== 0) return -1;

      var ch = grid[rr][cc];
      if (ch !== null) {
        if (ch !== word[i]) return -1;
        // Две занятые подряд клетки вдоль оси слова означают наложение или склейку -> запрещено
        if (prevWasFilled) return -1;
        intersects++;
        prevWasFilled = true;
      } else {
        prevWasFilled = false;
        if (horiz) {
          if ((rr > 0 && grid[rr - 1][cc] !== null) || (rr + 1 < sz && grid[rr + 1][cc] !== null)) {
            return -1;
          }
        } else {
          if ((cc > 0 && grid[rr][cc - 1] !== null) || (cc + 1 < sz && grid[rr][cc + 1] !== null)) {
            return -1;
          }
        }
      }
    }

    if (intersects >= L) return -1;
    if (requireIntersect && intersects === 0) return -1;
    if (!requireIntersect && intersects > 0) return -1;
    return intersects;
  }

  function tryPutWordSafe(grid, dirMask, charMap, sz, word, r, c, horiz, requireIntersect) {
    var inter = canPlace(grid, dirMask, sz, word, r, c, horiz, requireIntersect);
    if (inter < 0) return -1;
    var dirBit = horiz ? 1 : 2;
    var placedCoords = [];
    for (var i = 0; i < word.length; i++) {
      var rr = horiz ? r : r + i;
      var cc = horiz ? c + i : c;
      if (grid[rr][cc] === null) {
        grid[rr][cc] = word[i];
        placedCoords.push([rr, cc, word[i]]);
      }
    }
    if (hasForbiddenShape(grid, sz)) {
      for (var k = 0; k < placedCoords.length; k++) {
        grid[placedCoords[k][0]][placedCoords[k][1]] = null;
      }
      return -1;
    }
    for (var j = 0; j < word.length; j++) {
      var mr = horiz ? r : r + j;
      var mc = horiz ? c + j : c;
      dirMask[mr][mc] |= dirBit;
    }
    for (var m = 0; m < placedCoords.length; m++) {
      var ch = placedCoords[m][2];
      if (!charMap[ch]) charMap[ch] = [];
      charMap[ch].push([placedCoords[m][0], placedCoords[m][1]]);
    }
    return inter;
  }

  // Математически строгий инвариант кроссворда:
  // Каждая непрерывная полоса букв длиной >= 2 (по горизонтали или вертикали)
  // должна 1-в-1 совпадать со списком загаданных слов — никаких вложенных слов (ТАП в ТАПОК),
  // никаких склеек и никаких фантомных 2-буквенных обрывков.
  function validateGridWords(grid, sz, wordsList) {
    if (!grid || !wordsList || wordsList.length === 0) return false;
    var placedMap = {};
    var cellDir = {};

    for (var i = 0; i < wordsList.length; i++) {
      var wObj = wordsList[i];
      var key = wObj.r + ':' + wObj.c + ':' + (wObj.horiz ? 'H' : 'V') + ':' + wObj.word;
      if (placedMap[key]) return false;
      placedMap[key] = true;

      var bit = wObj.horiz ? 1 : 2;
      for (var k = 0; k < wObj.word.length; k++) {
        var rr = wObj.horiz ? wObj.r : wObj.r + k;
        var cc = wObj.horiz ? wObj.c + k : wObj.c;
        if (rr < 0 || rr >= sz || cc < 0 || cc >= sz) return false;
        if (grid[rr][cc] !== wObj.word[k]) return false;
        var ck = rr + ',' + cc;
        if (((cellDir[ck] || 0) & bit) !== 0) return false;
        cellDir[ck] = (cellDir[ck] || 0) | bit;
      }
    }

    var runCount = 0;
    // Проверка всех горизонтальных полос длиной >= 2
    for (var r = 0; r < sz; r++) {
      var c = 0;
      while (c < sz) {
        if (grid[r][c] !== null) {
          var c0 = c;
          var strH = '';
          while (c < sz && grid[r][c] !== null) {
            strH += grid[r][c];
            c++;
          }
          if (strH.length >= 2) {
            var kH = r + ':' + c0 + ':H:' + strH;
            if (!placedMap[kH]) return false;
            runCount++;
          }
        } else {
          c++;
        }
      }
    }

    // Проверка всех вертикальных полос длиной >= 2
    for (var col = 0; col < sz; col++) {
      var row = 0;
      while (row < sz) {
        if (grid[row][col] !== null) {
          var r0 = row;
          var strV = '';
          while (row < sz && grid[row][col] !== null) {
            strV += grid[row][col];
            row++;
          }
          if (strV.length >= 2) {
            var kV = r0 + ':' + col + ':V:' + strV;
            if (!placedMap[kV]) return false;
            runCount++;
          }
        } else {
          row++;
        }
      }
    }

    return runCount === wordsList.length;
  }

  function hashString32(str) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function finalizePuzzle(meta, sz, grid, placed) {
    var startCells = {};
    for (var i = 0; i < placed.length; i++) {
      var p = placed[i];
      startCells[p.r + ',' + p.c] = true;
    }
    var cellNums = {};
    var numCounter = 1;
    for (var r = 0; r < sz; r++) {
      for (var c = 0; c < sz; c++) {
        var key = r + ',' + c;
        if (startCells[key]) {
          cellNums[key] = numCounter++;
        }
      }
    }

    var words = [];
    for (var j = 0; j < placed.length; j++) {
      var item = placed[j];
      var cells = [];
      for (var k = 0; k < item.word.length; k++) {
        var rr = item.horiz ? item.r : item.r + k;
        var cc = item.horiz ? item.c + k : item.c;
        cells.push([rr, cc]);
      }
      words.push({
        id: j,
        num: cellNums[item.r + ',' + item.c] || (j + 1),
        word: item.word,
        clue: item.clue,
        cat: item.cat,
        diff: item.diff || 2,
        r: item.r,
        c: item.c,
        horiz: item.horiz,
        cells: cells
      });
    }

    words.sort(function (a, b) {
      if (a.horiz !== b.horiz) return a.horiz ? -1 : 1;
      return a.num - b.num;
    });
    for (var wIdx = 0; wIdx < words.length; wIdx++) {
      words[wIdx].id = wIdx;
    }

    var sigParts = [String(sz)];
    for (var s = 0; s < words.length; s++) {
      sigParts.push(words[s].r + ':' + words[s].c + ':' + (words[s].horiz ? 'H' : 'V') + ':' + words[s].word);
    }

    var sigStr = sigParts.join('|');
    var goldenCell = null;
    if (!meta.isWager) {
      var activeCells = [];
      for (var gr = 0; gr < sz; gr++) {
        for (var gc = 0; gc < sz; gc++) {
          if (grid[gr][gc]) activeCells.push([gr, gc]);
        }
      }
      if (activeCells.length > 0) {
        var gh = hashString32('GOLD_' + sigStr);
        goldenCell = activeCells[gh % activeCells.length];
      }
    }

    return {
      level: meta.level || 0,
      size: sz,
      isThematic: !!meta.isThematic,
      theme: meta.theme || null,
      isWager: !!meta.isWager,
      wagerTier: meta.wagerTier || null,
      isDaily: !!meta.isDaily,
      isArchive: !!meta.isArchive,
      dailyDate: meta.dailyDate || '',
      isDuel: !!meta.isDuel,
      duelSeed: meta.duelSeed || 0,
      duelTargetSec: meta.duelTargetSec || 0,
      duelKey: meta.duelKey || '',
      isFreePlay: !!meta.isFreePlay,
      freePlayDiff: meta.freePlayDiff || '',
      freePlayLabel: meta.freePlayLabel || '',
      freePlayTopic: meta.freePlayTopic || '',
      freePlayTopicLabel: meta.freePlayTopicLabel || '',
      goldenCell: goldenCell,
      grid: grid,
      words: words,
      cellNums: cellNums,
      sig: sigStr
    };
  }

  function computeDiffQuotas(target, profile) {
    if (!profile || !profile.weights) return [target, target, target];
    var w = profile.weights;
    var q1 = Math.round(target * (w[0] || 0));
    var q2 = Math.round(target * (w[1] || 0));
    var q3 = Math.max(0, target - q1 - q2);
    if (w[2] === 0) {
      q3 = 0;
      if (w[1] === 0) { q1 = target; q2 = 0; }
      else { q2 = Math.max(0, target - q1); }
    }
    return [q1, q2, q3];
  }

  function diffPriorityRank(diff, profile) {
    var d = diff || 2;
    if (!profile) return 0;
    var w = profile.weights || [0.33, 0.34, 0.33];
    if (d <= profile.maxDiff && d >= profile.minDiff && w[d - 1] > 0) {
      return (1 - w[d - 1]);
    }
    if (d > profile.maxDiff) return 2 + (d - profile.maxDiff);
    return 1.5 + (profile.minDiff - d);
  }

  function runLayoutEngine(sz, target, baseSeed, isThematic, poolOrCats, excludeSet, maxAttempts, diffProfile, preferUnlearnedMap) {
    var best = null;
    var attempts = maxAttempts || 20;
    var quotas = computeDiffQuotas(target, diffProfile);

    for (var attempt = 0; attempt < attempts; attempt++) {
      var rng = mulberry32(((baseSeed + Math.imul(attempt, 7919)) >>> 0));
      var grid = makeEmptyGrid(sz);
      var dirMask = makeZeroMask(sz);
      var charMap = {};
      var placed = [];
      var usedLocal = {};
      var usedCats = {};
      var diffCounts = [0, 0, 0];
      var cand = [];

      if (isThematic) {
        for (var t = 0; t < poolOrCats.length; t++) {
          var tw = poolOrCats[t];
          if (tw && tw.w && tw.w.length <= sz) cand.push(tw);
        }
        shuffleInPlace(cand, rng);
        if (preferUnlearnedMap || diffProfile) {
          cand.sort(function (a, b) {
            if (preferUnlearnedMap) {
              var aKnown = preferUnlearnedMap[a.w] ? 1 : 0;
              var bKnown = preferUnlearnedMap[b.w] ? 1 : 0;
              if (aKnown !== bKnown) return aKnown - bKnown;
            }
            if (diffProfile) {
              return diffPriorityRank(a.d, diffProfile) - diffPriorityRank(b.d, diffProfile);
            }
            return 0;
          });
        }
      } else {
        var catsOrder = [];
        var catIds = Object.keys(poolOrCats);
        for (var ci = 0; ci < catIds.length; ci++) {
          var cid = catIds[ci];
          var list = poolOrCats[cid];
          var avail = [];
          var inRangeCount = 0;
          for (var li = 0; li < list.length; li++) {
            var it = list[li];
            if (!it || !it.w || it.w.length > sz || excludeSet[it.w]) continue;
            avail.push(it);
            var dv = it.d || 2;
            if (!diffProfile || (dv <= diffProfile.maxDiff && diffProfile.weights[dv - 1] > 0)) {
              inRangeCount++;
            }
          }
          if (avail.length > 0) {
            catsOrder.push({ score: avail.length + inRangeCount * 0.6 + rng() * 3.0, avail: avail });
          }
        }
        catsOrder.sort(function (a, b) { return b.score - a.score; });

        var b1 = [];
        var b2 = [];
        var b3 = [];
        var bFb = [];
        var wArr = diffProfile ? diffProfile.weights : [0.34, 0.33, 0.33];

        for (var co = 0; co < catsOrder.length; co++) {
          var av = catsOrder[co].avail;
          shuffleInPlace(av, rng);
          var n1 = 0, n2 = 0, n3 = 0;
          for (var q = 0; q < av.length; q++) {
            var itemQ = av[q];
            var dq = itemQ.d || 2;
            if (dq === 1 && n1 < 6) {
              n1++;
              if (wArr[0] > 0) b1.push(itemQ); else bFb.push(itemQ);
            } else if (dq === 2 && n2 < 6) {
              n2++;
              if (wArr[1] > 0) b2.push(itemQ); else bFb.push(itemQ);
            } else if (dq === 3 && n3 < 6) {
              n3++;
              if (wArr[2] > 0) b3.push(itemQ); else bFb.push(itemQ);
            }
          }
        }

        var buckets = [
          { w: wArr[0] || 0, list: b1 },
          { w: wArr[1] || 0, list: b2 },
          { w: wArr[2] || 0, list: b3 }
        ];
        buckets.sort(function (a, b) { return b.w - a.w; });
        for (var bi = 0; bi < buckets.length; bi++) {
          if (buckets[bi].w > 0) {
            cand = cand.concat(buckets[bi].list);
          }
        }
        cand = cand.concat(bFb);
      }

      if (cand.length === 0) continue;

      var firstIdx = safeMod(attempt, Math.min(cand.length, 10));
      var first = cand[firstIdx];
      if (!first || !first.w) continue;

      var horiz0 = (attempt % 2 === 0);
      var r0 = horiz0 ? Math.floor(sz / 2) : Math.max(0, Math.floor((sz - first.w.length) / 2));
      var c0 = horiz0 ? Math.max(0, Math.floor((sz - first.w.length) / 2)) : Math.floor(sz / 2);

      if (tryPutWordSafe(grid, dirMask, charMap, sz, first.w, r0, c0, horiz0, false) >= 0) {
        var fd = first.d || 2;
        placed.push({ word: first.w, clue: first.c, cat: first.cat, diff: fd, r: r0, c: c0, horiz: horiz0 });
        usedLocal[first.w] = true;
        if (!isThematic) usedCats[first.cat] = true;
        diffCounts[fd - 1] += 1;
      }

      for (var pass = 0; pass < 5; pass++) {
        if (placed.length >= target) break;
        var strictQuota = (pass < 2 && !!diffProfile && !isThematic);
        var strictRange = (pass === 2 && !!diffProfile && !isThematic);
        var progress = false;

        for (var idxC = 0; idxC < cand.length; idxC++) {
          if (placed.length >= target) break;
          var item = cand[idxC];
          if (!item || !item.w) continue;
          var w = item.w;
          if (usedLocal[w]) continue;
          if (!isThematic && usedCats[item.cat]) continue;

          var dIdx = (item.d || 2) - 1;
          if (strictQuota && (quotas[dIdx] === 0 || diffCounts[dIdx] >= quotas[dIdx])) continue;
          if (strictRange && diffProfile.weights[dIdx] <= 0) continue;

          var bestPos = null;
          var bestScore = -1;
          for (var chIdx = 0; chIdx < w.length; chIdx++) {
            var coords = charMap[w[chIdx]];
            if (!coords) continue;
            for (var pIdx = 0; pIdx < coords.length; pIdx++) {
              var cr = coords[pIdx][0];
              var cc = coords[pIdx][1];
              var ih = canPlace(grid, dirMask, sz, w, cr, cc - chIdx, true, true);
              if (ih > 0) {
                var sch = ih * 10 + w.length + rng();
                if (sch > bestScore) {
                  bestScore = sch;
                  bestPos = [cr, cc - chIdx, true];
                }
              }
              var iv = canPlace(grid, dirMask, sz, w, cr - chIdx, cc, false, true);
              if (iv > 0) {
                var scv = iv * 10 + w.length + rng();
                if (scv > bestScore) {
                  bestScore = scv;
                  bestPos = [cr - chIdx, cc, false];
                }
              }
            }
          }

          if (bestPos) {
            if (tryPutWordSafe(grid, dirMask, charMap, sz, w, bestPos[0], bestPos[1], bestPos[2], true) > 0) {
              placed.push({ word: w, clue: item.c, cat: item.cat, diff: item.d || 2, r: bestPos[0], c: bestPos[1], horiz: bestPos[2] });
              usedLocal[w] = true;
              if (!isThematic) usedCats[item.cat] = true;
              diffCounts[dIdx] += 1;
              progress = true;
            }
          }
        }
        if (!progress && pass >= 3) break;
      }

      if (!hasForbiddenShape(grid, sz) && placed.length > 0 && validateGridWords(grid, sz, placed)) {
        var quotaHit = 0;
        var overMax = 0;
        if (diffProfile) {
          for (var qk = 0; qk < 3; qk++) {
            quotaHit += Math.min(diffCounts[qk], quotas[qk]);
          }
          for (var di = 0; di < placed.length; di++) {
            if ((placed[di].diff || 2) > diffProfile.maxDiff) overMax++;
          }
        }
        var unlearnedHit = 0;
        if (preferUnlearnedMap) {
          for (var ui = 0; ui < placed.length; ui++) {
            if (!preferUnlearnedMap[placed[ui].word]) unlearnedHit++;
          }
        }
        var totalQuality = placed.length * 20 + quotaHit * 3 + unlearnedHit * 5 - overMax * 10;
        if (!best || totalQuality > best.quality) {
          best = { grid: grid, placed: placed, quality: totalQuality };
        }
        if (!preferUnlearnedMap && placed.length >= target && quotaHit >= target && overMax === 0) break;
      }
    }

    if (!best) {
      var fbGrid = makeEmptyGrid(sz);
      var fbMask = makeZeroMask(sz);
      var fbChar = {};
      var fbPlaced = [];
      var fallbackList = isThematic ? poolOrCats : [];
      if (!isThematic) {
        var fCats = Object.keys(poolOrCats);
        for (var fi = 0; fi < fCats.length; fi++) {
          var fl = poolOrCats[fCats[fi]];
          for (var fj = 0; fj < fl.length; fj++) {
            if (fl[fj] && fl[fj].w && fl[fj].w.length <= sz) {
              fallbackList.push(fl[fj]);
              break;
            }
          }
        }
      }
      if (fallbackList.length > 0) {
        var fw = fallbackList[0];
        var fr = Math.floor(sz / 2);
        var fc = Math.max(0, Math.floor((sz - fw.w.length) / 2));
        if (tryPutWordSafe(fbGrid, fbMask, fbChar, sz, fw.w, fr, fc, true, false) >= 0) {
          fbPlaced.push({ word: fw.w, clue: fw.c, cat: fw.cat, diff: fw.d || 1, r: fr, c: fc, horiz: true });
        }
      }
      best = { grid: fbGrid, placed: fbPlaced, quality: 1 };
    }

    return best;
  }

  var levelCache = {};
  var builtUpTo = 0;
  var globalUsedWords = {};
  var initialized = false;

  function initGlobalUsed() {
    if (initialized) return;
    initialized = true;
    var Dict = window.CROSSLY.Dict;
    var resKeys = Object.keys(Dict.THEMATIC_RESERVED);
    for (var i = 0; i < resKeys.length; i++) {
      globalUsedWords[resKeys[i]] = true;
    }
  }

  function buildSingleCampaignLevel(lvl) {
    initGlobalUsed();
    var Dict = window.CROSSLY.Dict;
    var stage = Dict.getStageForLevel(lvl);
    var sz = stage.size;
    var theme = Dict.getThemeForLevel(lvl);
    var isThematic = !!theme;
    var target = isThematic ? (TARGET_THEME[sz] || 7) : (TARGET_NORMAL[sz] || 8);
    var profile = STAGE_DIFF_PROFILES[stage.id] || STAGE_DIFF_PROFILES[6];
    var baseSeed = (Math.imul(lvl, 2654435761) + (lvl === 8 ? 79193 : 1013904223)) >>> 0;

    var res = runLayoutEngine(
      sz,
      target,
      baseSeed,
      isThematic,
      isThematic ? theme.words : Dict.CATEGORIES,
      globalUsedWords,
      20,
      profile
    );

    if (!isThematic) {
      for (var i = 0; i < res.placed.length; i++) {
        globalUsedWords[res.placed[i].word] = true;
      }
    }

    return finalizePuzzle(
      { level: lvl, isThematic: isThematic, theme: theme, isWager: false },
      sz,
      res.grid,
      res.placed
    );
  }

  function ensureLevelsUpTo(n) {
    var Dict = window.CROSSLY.Dict;
    var cap = Math.min(Math.max(1, n), Dict.TOTAL_LEVELS);
    initGlobalUsed();
    for (var lvl = builtUpTo + 1; lvl <= cap; lvl++) {
      levelCache[lvl] = buildSingleCampaignLevel(lvl);
      builtUpTo = lvl;
    }
  }

  function getLevel(lvl) {
    var Dict = window.CROSSLY.Dict;
    var clamped = Math.min(Math.max(1, Number(lvl) || 1), Dict.TOTAL_LEVELS);
    if (!levelCache[clamped]) {
      ensureLevelsUpTo(clamped);
    }
    return levelCache[clamped];
  }

  function buildWagerPuzzle(tier, seedOverride) {
    var Dict = window.CROSSLY.Dict;
    var sz = tier.size;
    var target = TARGET_NORMAL[sz] || 7;
    var profile = WAGER_DIFF_PROFILES[sz] || WAGER_DIFF_PROFILES[7];
    var rawSeed = typeof seedOverride === 'number' ? seedOverride : ((Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0);
    var baseSeed = (rawSeed >>> 0) || 123456789;
    var res = runLayoutEngine(sz, target, baseSeed, false, Dict.CATEGORIES, {}, 24, profile);
    return finalizePuzzle(
      { level: 0, isThematic: false, theme: null, isWager: true, wagerTier: tier },
      sz,
      res.grid,
      res.placed
    );
  }

  function auditAllLevels() {
    var Dict = window.CROSSLY.Dict;
    ensureLevelsUpTo(Dict.TOTAL_LEVELS);
    var seen = {};
    var duplicates = 0;
    var catConflicts = 0;
    var forbiddenCount = 0;
    var overlapConflicts = 0;
    var issueLevels = [];

    for (var lvl = 1; lvl <= Dict.TOTAL_LEVELS; lvl++) {
      var puz = levelCache[lvl];
      var hasIssue = false;
      if (hasForbiddenShape(puz.grid, puz.size)) {
        forbiddenCount++;
        hasIssue = true;
      }
      if (!validateGridWords(puz.grid, puz.size, puz.words)) {
        overlapConflicts++;
        hasIssue = true;
      }
      var catsHere = {};
      for (var i = 0; i < puz.words.length; i++) {
        var wObj = puz.words[i];
        if (seen[wObj.word]) {
          duplicates++;
          hasIssue = true;
        }
        seen[wObj.word] = lvl;
        if (!puz.isThematic) {
          if (catsHere[wObj.cat]) {
            catConflicts++;
            hasIssue = true;
          }
          catsHere[wObj.cat] = true;
        }
      }
      if (hasIssue) issueLevels.push(lvl);
    }

    return {
      totalLevels: Dict.TOTAL_LEVELS,
      totalWords: Object.keys(seen).length,
      duplicates: duplicates,
      catConflicts: catConflicts,
      forbiddenCount: forbiddenCount,
      overlapConflicts: overlapConflicts,
      issueLevels: issueLevels
    };
  }

  var dailyCache = {};

  function buildDailyPuzzle(dateKey, isArchive) {
    var key = String(dateKey || '2026-01-01');
    var cacheKey = key + (isArchive ? '_arch' : '');
    if (dailyCache[cacheKey]) return dailyCache[cacheKey];
    var Dict = window.CROSSLY.Dict;
    var sz = 7;
    var target = 8;
    var seed = hashString32('CROSSLY_DAILY_V2_' + key) || 987654321;
    var res = runLayoutEngine(sz, target, seed, false, Dict.CATEGORIES, {}, 24, DAILY_DIFF_PROFILE);
    var puz = finalizePuzzle(
      { level: 0, isThematic: false, theme: null, isWager: false, isDaily: !isArchive, isArchive: !!isArchive, dailyDate: key },
      sz,
      res.grid,
      res.placed
    );
    dailyCache[cacheKey] = puz;
    return puz;
  }

  function buildDuelPuzzle(size, seedOverride, targetSec, duelKey) {
    var Dict = window.CROSSLY.Dict;
    var sz = (size === 6 || size === 7) ? size : 6;
    var target = TARGET_NORMAL[sz] || 7;
    var rawSeed = (typeof seedOverride === 'number' && seedOverride > 0)
      ? (seedOverride >>> 0)
      : ((((Date.now() & 0xFFFFFF) ^ (Math.floor(Math.random() * 900000) + 100000)) >>> 0) % 899999 + 100000);
    var seed = (rawSeed >>> 0) || 135791;
    var res = runLayoutEngine(sz, target, seed, false, Dict.CATEGORIES, {}, 24, DUEL_DIFF_PROFILE);
    return finalizePuzzle(
      {
        level: 0,
        isThematic: false,
        theme: null,
        isWager: false,
        isDaily: false,
        isDuel: true,
        duelSeed: seed,
        duelTargetSec: Math.max(0, Math.floor(Number(targetSec) || 0)),
        duelKey: duelKey || ''
      },
      sz,
      res.grid,
      res.placed
    );
  }

  function buildFreePlayPuzzle(size, diffKey, seedOverride, topicId) {
    var Dict = window.CROSSLY.Dict;
    var sz = Math.max(5, Math.min(10, Math.floor(Number(size) || 7)));
    var dk = FREEPLAY_DIFF_PROFILES[diffKey] ? diffKey : 'mixed';
    var profile = FREEPLAY_DIFF_PROFILES[dk];
    var target = TARGET_NORMAL[sz] || 8;
    var rawSeed = typeof seedOverride === 'number'
      ? seedOverride
      : ((Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0);
    var seed = (rawSeed >>> 0) || 24681357;

    var chosenTopic = (topicId && topicId !== 'all' && Dict.CATEGORIES[topicId] && Dict.CATEGORIES[topicId].length > 0)
      ? topicId
      : '';
    var topicLabel = chosenTopic ? Dict.getCategoryLabel(chosenTopic) : '';
    var res;

    if (chosenTopic) {
      var Vocab = window.CROSSLY.Vocab;
      var learnedMap = (Vocab && typeof Vocab.getLearnedMap === 'function') ? Vocab.getLearnedMap() : null;
      res = runLayoutEngine(sz, target, seed, true, Dict.CATEGORIES[chosenTopic], {}, 28, profile, learnedMap);
    } else {
      res = runLayoutEngine(sz, target, seed, false, Dict.CATEGORIES, {}, 24, profile);
    }

    return finalizePuzzle(
      {
        level: 0,
        isThematic: false,
        theme: null,
        isWager: false,
        isDaily: false,
        isDuel: false,
        isFreePlay: true,
        freePlayDiff: dk,
        freePlayLabel: profile.label,
        freePlayTopic: chosenTopic,
        freePlayTopicLabel: topicLabel
      },
      sz,
      res.grid,
      res.placed
    );
  }

  window.CROSSLY.Generator = {
    getLevel: getLevel,
    ensureLevelsUpTo: ensureLevelsUpTo,
    buildWagerPuzzle: buildWagerPuzzle,
    buildDailyPuzzle: buildDailyPuzzle,
    buildDuelPuzzle: buildDuelPuzzle,
    buildFreePlayPuzzle: buildFreePlayPuzzle,
    hasForbiddenShape: hasForbiddenShape,
    validateGridWords: validateGridWords,
    auditAllLevels: auditAllLevels
  };
})();
