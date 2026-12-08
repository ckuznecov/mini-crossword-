(function () {
  'use strict';
  window.CROSSLY = window.CROSSLY || {};

  // ==================== 1. AMBIENT LOBBY CANVAS (SNOWFLAKES / SPARKLES) ====================
  var bgRaf = null;
  var bgParticles = [];
  var bgRunning = false;
  var bgWidth = 0;
  var bgHeight = 0;

  function isEffectsEnabled() {
    try {
      var State = window.CROSSLY.State;
      var set = State && State.getSettings ? State.getSettings() : null;
      return !(set && set.effects === false);
    } catch (e) {
      return true;
    }
  }

  function getActiveSeason() {
    try {
      var Mascot = window.CROSSLY.Mascot;
      if (Mascot && typeof Mascot.getActiveSeason === 'function') return Mascot.getActiveSeason();
      return Mascot && Mascot.isSantaHatEnabled() ? 'winter' : 'summer';
    } catch (e) {
      return 'winter';
    }
  }

  function initBgParticles(w, h, season) {
    bgParticles = [];
    var isFalling = (season === 'winter' || season === 'autumn' || season === 'spring');
    var count = season === 'winter' ? 32 : (season === 'autumn' ? 20 : 24);
    for (var i = 0; i < count; i++) {
      bgParticles.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: season === 'autumn' ? (2.8 + Math.random() * 2.6) : (1.4 + Math.random() * 2.4),
        vy: isFalling ? (0.24 + Math.random() * 0.46) : -(0.18 + Math.random() * 0.32),
        vx: (Math.random() - 0.5) * (season === 'autumn' ? 0.38 : 0.24),
        phase: Math.random() * Math.PI * 2,
        vphase: 0.014 + Math.random() * 0.024,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.04,
        star: (i % 5 === 0),
        shade: i % 3,
        alpha: 0.28 + Math.random() * 0.48
      });
    }
  }

  function stopAmbientBg() {
    bgRunning = false;
    if (bgRaf) {
      cancelAnimationFrame(bgRaf);
      bgRaf = null;
    }
    var cv = document.getElementById('lobby-bg-canvas');
    if (cv) {
      var ctx = cv.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, cv.width, cv.height);
      cv.style.display = 'none';
    }
  }

  function startAmbientBg(forceReset) {
    if (!isEffectsEnabled()) {
      stopAmbientBg();
      return;
    }
    var cv = document.getElementById('lobby-bg-canvas');
    if (!cv) return;
    var ctx = cv.getContext('2d');
    if (!ctx) return;

    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var rect = cv.parentElement ? cv.parentElement.getBoundingClientRect() : { width: window.innerWidth, height: window.innerHeight };
    var w = Math.max(240, Math.floor(rect.width || window.innerWidth || 380));
    var h = Math.max(320, Math.floor(rect.height || window.innerHeight || 680));

    var season = getActiveSeason();
    if (forceReset || w !== bgWidth || h !== bgHeight || bgParticles.length === 0) {
      bgWidth = w;
      bgHeight = h;
      cv.width = Math.floor(w * dpr);
      cv.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      initBgParticles(w, h, season);
    }

    cv.style.display = 'block';
    if (bgRunning) return;
    bgRunning = true;

    function drawFourStar(c, x, y, r) {
      c.beginPath();
      c.moveTo(x, y - r);
      c.quadraticCurveTo(x, y, x + r, y);
      c.quadraticCurveTo(x, y, x, y + r);
      c.quadraticCurveTo(x, y, x - r, y);
      c.quadraticCurveTo(x, y, x, y - r);
      c.fill();
    }

    function tick() {
      if (!bgRunning) return;
      if (document.hidden) {
        bgRaf = requestAnimationFrame(tick);
        return;
      }
      var cs = getComputedStyle(document.documentElement);
      var accent = cs.getPropertyValue('--accent').trim() || '#e6a84c';
      var isPaper = document.documentElement.getAttribute('data-palette') === 'paper';
      var snowCol = isPaper ? '#93B4DC' : '#FFFFFF';
      var curSeason = getActiveSeason();
      var falling = (curSeason === 'winter' || curSeason === 'autumn' || curSeason === 'spring');

      ctx.clearRect(0, 0, bgWidth, bgHeight);

      for (var i = 0; i < bgParticles.length; i++) {
        var p = bgParticles[i];
        p.phase += p.vphase;
        p.rot = (p.rot || 0) + (p.vrot || 0.02);
        p.x += p.vx + Math.sin(p.phase) * (curSeason === 'autumn' ? 0.5 : 0.3);
        p.y += p.vy;

        if (falling && p.y > bgHeight + 12) {
          p.y = -10;
          p.x = Math.random() * bgWidth;
        } else if (!falling && p.y < -12) {
          p.y = bgHeight + 10;
          p.x = Math.random() * bgWidth;
        }
        if (p.x < -12) p.x = bgWidth + 10;
        if (p.x > bgWidth + 12) p.x = -10;

        var twinkle = 0.55 + 0.45 * Math.sin(p.phase * 1.8);
        ctx.save();
        ctx.globalAlpha = p.alpha * twinkle;
        if (curSeason === 'autumn' && !p.star) {
          var leafCols = ['#F59E0B', '#EA580C', '#DC2626'];
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = leafCols[p.shade || 0];
          ctx.beginPath();
          ctx.ellipse(0, 0, p.r * 1.3, p.r * 0.65, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (curSeason === 'spring' && !p.star) {
          var petCols = ['#FBCFE8', '#F9A8D4', '#BBF7D0'];
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = petCols[p.shade || 0];
          ctx.beginPath();
          ctx.ellipse(0, 0, p.r * 1.25, p.r * 0.72, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.star) {
          ctx.fillStyle = curSeason === 'winter' ? '#FFE380' : accent;
          drawFourStar(ctx, p.x, p.y, p.r * 2.0);
        } else {
          ctx.fillStyle = curSeason === 'winter' ? snowCol : accent;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      bgRaf = requestAnimationFrame(tick);
    }

    bgRaf = requestAnimationFrame(tick);
  }

  // ==================== 2. CONFETTI CANVAS ====================
  var confettiRaf = null;
  var confettiParticles = [];

  function stopConfetti() {
    if (confettiRaf) {
      cancelAnimationFrame(confettiRaf);
      confettiRaf = null;
    }
    confettiParticles = [];
    var cv = document.getElementById('confetti-canvas');
    if (cv) {
      var ctx = cv.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, cv.width, cv.height);
      cv.style.display = 'none';
    }
  }

  function launchConfetti(isSpecial) {
    stopConfetti();
    var cv = document.getElementById('confetti-canvas');
    if (!cv) return;
    var ctx = cv.getContext('2d');
    if (!ctx) return;

    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var w = window.innerWidth || 380;
    var h = window.innerHeight || 720;
    cv.width = Math.floor(w * dpr);
    cv.height = Math.floor(h * dpr);
    cv.style.display = 'block';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var cs = getComputedStyle(document.documentElement);
    var colAccent = cs.getPropertyValue('--accent').trim() || '#e6a84c';
    var colOk = cs.getPropertyValue('--ok').trim() || '#3ea86f';
    var palette = isSpecial
      ? [colAccent, '#FFE380', '#FFF4C6', colOk, '#F59E0B', '#FFFFFF']
      : [colAccent, colOk, '#FFE380', '#FFFFFF'];

    var count = isSpecial ? 92 : 44;
    confettiParticles = [];

    for (var i = 0; i < count; i++) {
      var fromLeft = isSpecial && (i % 2 === 0);
      var x, y, vx, vy;
      if (isSpecial) {
        x = fromLeft ? w * 0.14 : w * 0.86;
        y = h * 0.42 + (Math.random() - 0.5) * 60;
        var angle = fromLeft
          ? (-Math.PI * 0.42 + (Math.random() - 0.5) * 0.72)
          : (-Math.PI * 0.58 + (Math.random() - 0.5) * 0.72);
        var speed = 5.5 + Math.random() * 6.5;
        vx = Math.cos(angle) * speed;
        vy = Math.sin(angle) * speed - 1.5;
      } else {
        x = w * 0.5 + (Math.random() - 0.5) * (w * 0.45);
        y = h * 0.24 + (Math.random() - 0.5) * 40;
        vx = (Math.random() - 0.5) * 5.2;
        vy = -3.2 - Math.random() * 4.5;
      }

      confettiParticles.push({
        x: x,
        y: y,
        vx: vx,
        vy: vy,
        size: (isSpecial ? 5.5 : 4.5) + Math.random() * 4.5,
        aspect: 0.45 + Math.random() * 0.45,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.24,
        wobble: Math.random() * Math.PI * 2,
        vwobble: 0.08 + Math.random() * 0.08,
        color: palette[i % palette.length],
        circle: (i % 5 === 0),
        life: 0,
        maxLife: (isSpecial ? 135 : 95) + Math.floor(Math.random() * 40)
      });
    }

    function frame() {
      ctx.clearRect(0, 0, w, h);
      var alive = 0;
      for (var i = 0; i < confettiParticles.length; i++) {
        var p = confettiParticles[i];
        p.life++;
        if (p.life >= p.maxLife || p.y > h + 30) continue;
        alive++;
        p.vy += 0.16;
        p.vx *= 0.985;
        p.wobble += p.vwobble;
        p.x += p.vx + Math.sin(p.wobble) * 0.55;
        p.y += p.vy;
        p.rot += p.vrot;

        var fade = p.life > p.maxLife * 0.65
          ? Math.max(0, 1 - (p.life - p.maxLife * 0.65) / (p.maxLife * 0.35))
          : 1;

        ctx.save();
        ctx.globalAlpha = fade * 0.92;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        if (p.circle) {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.42, 0, Math.PI * 2);
          ctx.fill();
        } else {
          var rw = p.size;
          var rh = p.size * p.aspect * (0.4 + 0.6 * Math.abs(Math.cos(p.wobble)));
          ctx.fillRect(-rw * 0.5, -rh * 0.5, rw, rh);
        }
        ctx.restore();
      }

      if (alive > 0) {
        confettiRaf = requestAnimationFrame(frame);
      } else {
        stopConfetti();
      }
    }

    confettiRaf = requestAnimationFrame(frame);
  }

  // ==================== 3. FLYING COINS ALONG CURVED ARC ====================
  function getVisibleCoinPill() {
    var ids = ['game-coin-pill', 'map-coin-pill', 'home-coin-pill'];
    for (var i = 0; i < ids.length; i++) {
      var el = document.getElementById(ids[i]);
      if (el && el.offsetParent !== null) return el;
    }
    return document.getElementById('home-coin-pill');
  }

  function flyCoins(origin, count) {
    var Icons = window.CROSSLY.Icons;
    if (!Icons) return;
    var target = getVisibleCoinPill();
    if (!target) return;

    var tr = target.getBoundingClientRect();
    var tx = tr.left + tr.width * 0.35;
    var ty = tr.top + tr.height * 0.5;

    var sx = window.innerWidth * 0.5;
    var sy = window.innerHeight * 0.54;
    if (origin && typeof origin.getBoundingClientRect === 'function') {
      var or = origin.getBoundingClientRect();
      if (or.width > 0 && or.height > 0) {
        sx = or.left + or.width * 0.5;
        sy = or.top + or.height * 0.5;
      }
    } else if (origin && typeof origin.x === 'number' && typeof origin.y === 'number') {
      sx = origin.x;
      sy = origin.y;
    }

    var n = Math.max(3, Math.min(7, count || 5));
    for (var i = 0; i < n; i++) {
      (function (idx) {
        var coin = document.createElement('div');
        coin.className = 'fly-coin';
        coin.innerHTML = Icons.coinSVG(20);
        document.body.appendChild(coin);

        var delay = idx * 65;
        var dur = 540 + idx * 30;
        var jitterX = (Math.random() - 0.5) * 44;
        var jitterY = (Math.random() - 0.5) * 28;
        var x0 = sx + jitterX;
        var y0 = sy + jitterY;
        var cx = (x0 + tx) * 0.5 + (Math.random() - 0.5) * 90;
        var cy = Math.min(y0, ty) - 45 - Math.random() * 45;
        var startTs = null;

        function step(ts) {
          if (startTs === null) startTs = ts;
          var elapsed = ts - startTs;
          if (elapsed < delay) {
            requestAnimationFrame(step);
            return;
          }
          var t = Math.min(1, (elapsed - delay) / dur);
          // Ease in-out cubic
          var e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
          var inv = 1 - e;
          var x = inv * inv * x0 + 2 * inv * e * cx + e * e * tx;
          var y = inv * inv * y0 + 2 * inv * e * cy + e * e * ty;
          var sc = t < 0.2 ? (0.5 + t * 3.2) : (1.14 - t * 0.44);
          var op = t > 0.85 ? (1 - (t - 0.85) / 0.15) : 1;

          coin.style.opacity = String(op);
          coin.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) scale(' + sc.toFixed(2) + ')';

          if (t < 1) {
            requestAnimationFrame(step);
          } else {
            if (coin.parentNode) coin.parentNode.removeChild(coin);
          }
        }
        requestAnimationFrame(step);
      })(i);
    }
  }

  // ==================== 4. SMOOTH COIN NUMBER ROLL-UP ====================
  var rollRaf = null;
  var displayedCoinNum = null;

  function rollCoinNumbers(targetVal, isInfinite) {
    var vals = [
      document.getElementById('home-coin-val'),
      document.getElementById('map-coin-val'),
      document.getElementById('game-coin-val')
    ];
    if (isInfinite) {
      if (rollRaf) { cancelAnimationFrame(rollRaf); rollRaf = null; }
      displayedCoinNum = null;
      for (var i = 0; i < vals.length; i++) {
        if (vals[i]) vals[i].textContent = '∞';
      }
      return;
    }

    var to = Math.max(0, Math.floor(Number(targetVal) || 0));
    if (displayedCoinNum === null || displayedCoinNum === to) {
      displayedCoinNum = to;
      for (var j = 0; j < vals.length; j++) {
        if (vals[j]) vals[j].textContent = String(to);
      }
      return;
    }

    if (rollRaf) cancelAnimationFrame(rollRaf);
    var from = displayedCoinNum;
    var startTs = null;
    var dur = Math.min(580, Math.max(220, Math.abs(to - from) * 14));

    function tick(ts) {
      if (startTs === null) startTs = ts;
      var t = Math.min(1, (ts - startTs) / dur);
      var eased = 1 - Math.pow(1 - t, 3);
      var cur = Math.round(from + (to - from) * eased);
      displayedCoinNum = cur;
      for (var k = 0; k < vals.length; k++) {
        if (vals[k]) vals[k].textContent = String(cur);
      }
      if (t < 1) {
        rollRaf = requestAnimationFrame(tick);
      } else {
        displayedCoinNum = to;
        rollRaf = null;
      }
    }

    rollRaf = requestAnimationFrame(tick);
  }

  window.CROSSLY.FX = {
    startAmbientBg: startAmbientBg,
    stopAmbientBg: stopAmbientBg,
    launchConfetti: launchConfetti,
    stopConfetti: stopConfetti,
    flyCoins: flyCoins,
    rollCoinNumbers: rollCoinNumbers
  };
})();
