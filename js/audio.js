(function () {
  'use strict';
  window.CROSSLY = window.CROSSLY || {};

  var ctx = null;
  var noiseBuf = null;
  var unlocked = false;

  function isEnabled() {
    try {
      var State = window.CROSSLY.State;
      if (!State) return true;
      var s = State.get();
      return !(s && s.settings && s.settings.sound === false);
    } catch (e) {
      return true;
    }
  }

  function ensureContext() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) {
      try {
        ctx = new AC();
      } catch (e) {
        return null;
      }
    }
    if (ctx.state === 'suspended') {
      try { ctx.resume(); } catch (e2) {}
    }
    if (!noiseBuf && ctx) {
      try {
        var len = Math.floor(ctx.sampleRate * 0.04);
        var buf = ctx.createBuffer(1, len, ctx.sampleRate);
        var ch = buf.getChannelData(0);
        for (var i = 0; i < len; i++) {
          ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.25));
        }
        noiseBuf = buf;
      } catch (e3) {}
    }
    return ctx;
  }

  function unlock() {
    if (unlocked) return;
    var c = ensureContext();
    if (!c) return;
    unlocked = true;
    try {
      var b = c.createBuffer(1, 1, 22050);
      var src = c.createBufferSource();
      src.buffer = b;
      src.connect(c.destination);
      src.start(0);
    } catch (e) {}
  }

  function bindUnlockEvents() {
    var handler = function () {
      unlock();
      window.removeEventListener('pointerdown', handler, true);
      window.removeEventListener('touchstart', handler, true);
      window.removeEventListener('keydown', handler, true);
    };
    window.addEventListener('pointerdown', handler, true);
    window.addEventListener('touchstart', handler, true);
    window.addEventListener('keydown', handler, true);
  }

  function playTone(c, freq, startTime, duration, vol, type, endFreq) {
    var osc = c.createOscillator();
    var gain = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, startTime);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration);
    }
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(vol, startTime + Math.min(0.008, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.015);
  }

  // Soft tactile key click
  function playKey() {
    if (!isEnabled()) return;
    var c = ensureContext();
    if (!c) return;
    var now = c.currentTime;
    var jitter = 0.96 + Math.random() * 0.08;

    try {
      if (noiseBuf) {
        var src = c.createBufferSource();
        src.buffer = noiseBuf;
        var flt = c.createBiquadFilter();
        flt.type = 'bandpass';
        flt.frequency.setValueAtTime(1650 * jitter, now);
        flt.Q.setValueAtTime(2.2, now);
        var ng = c.createGain();
        ng.gain.setValueAtTime(0.065, now);
        ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.018);
        src.connect(flt);
        flt.connect(ng);
        ng.connect(c.destination);
        src.start(now);
        src.stop(now + 0.022);
      }
      playTone(c, 330 * jitter, now, 0.032, 0.045, 'triangle', 190 * jitter);
    } catch (e) {}
  }

  // Deeper muted backspace tap
  function playBackspace() {
    if (!isEnabled()) return;
    var c = ensureContext();
    if (!c) return;
    var now = c.currentTime;
    try {
      playTone(c, 210, now, 0.036, 0.048, 'triangle', 130);
    } catch (e) {}
  }

  // Rising warm chord when a word locks green; pitches up with combo (x2, x3, x4, x5+)
  function playWordLock(combo) {
    if (!isEnabled()) return;
    var c = ensureContext();
    if (!c) return;
    var now = c.currentTime;
    var step = Math.max(0, Math.min(7, (Number(combo) || 1) - 1));
    var ratio = Math.pow(2, step / 12);
    var notes = [523.25 * ratio, 659.25 * ratio, 783.99 * ratio];
    if (step >= 2) {
      notes.push(1046.5 * ratio);
    }
    try {
      for (var i = 0; i < notes.length; i++) {
        var t = now + i * 0.048;
        var vol = (i === notes.length - 1 && step >= 2) ? 0.06 : 0.052;
        playTone(c, notes[i], t, 0.34, vol, 'sine');
        playTone(c, notes[i] * 2, t, 0.16, 0.014, 'triangle');
      }
    } catch (e) {}
  }

  // Delicate crystalline shimmer when revealing a hint
  function playHint() {
    if (!isEnabled()) return;
    var c = ensureContext();
    if (!c) return;
    var now = c.currentTime;
    try {
      playTone(c, 880, now, 0.24, 0.05, 'sine');
      playTone(c, 1318.5, now + 0.055, 0.28, 0.04, 'sine');
    } catch (e) {}
  }

  // Crisp coin chime for rewards / daily gift / achievements
  function playCoin() {
    if (!isEnabled()) return;
    var c = ensureContext();
    if (!c) return;
    var now = c.currentTime;
    try {
      playTone(c, 987.77, now, 0.11, 0.055, 'sine');
      playTone(c, 1318.51, now + 0.07, 0.24, 0.06, 'sine');
    } catch (e) {}
  }

  // Soft muted double-thump for errors / insufficient coins
  function playError() {
    if (!isEnabled()) return;
    var c = ensureContext();
    if (!c) return;
    var now = c.currentTime;
    try {
      playTone(c, 175, now, 0.08, 0.055, 'triangle', 140);
      playTone(c, 145, now + 0.09, 0.11, 0.05, 'triangle', 115);
    } catch (e) {}
  }

  // Refined victory fanfare
  function playWin(isSpecial) {
    if (!isEnabled()) return;
    var c = ensureContext();
    if (!c) return;
    var now = c.currentTime;
    var seq = isSpecial
      ? [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98]
      : [523.25, 659.25, 783.99, 1046.5];
    try {
      for (var i = 0; i < seq.length; i++) {
        var t = now + i * 0.075;
        var isLast = (i === seq.length - 1);
        var dur = isLast ? 0.65 : 0.28;
        playTone(c, seq[i], t, dur, isLast ? 0.075 : 0.055, 'sine');
        playTone(c, seq[i] * 0.5, t, dur * 0.85, 0.025, 'triangle');
      }
    } catch (e) {}
  }

  // Grand ceremonial fanfare for Stage Completion & Rank Up
  function playCeremony() {
    if (!isEnabled()) return;
    var c = ensureContext();
    if (!c) return;
    var now = c.currentTime;
    var seq = [
      { f: 523.25, t: 0.00, d: 0.24 },
      { f: 659.25, t: 0.08, d: 0.24 },
      { f: 783.99, t: 0.16, d: 0.28 },
      { f: 1046.5, t: 0.26, d: 0.42 },
      { f: 1318.5, t: 0.36, d: 0.55 },
      { f: 1567.98, t: 0.46, d: 0.80 }
    ];
    try {
      for (var i = 0; i < seq.length; i++) {
        var n = seq[i];
        playTone(c, n.f, now + n.t, n.d, i >= 4 ? 0.075 : 0.058, 'sine');
        playTone(c, n.f * 0.5, now + n.t, n.d * 0.9, 0.028, 'triangle');
      }
    } catch (e) {}
  }

  // Subtle switch click (forced play when toggling sound ON)
  function playToggle(force) {
    if (!force && !isEnabled()) return;
    var c = ensureContext();
    if (!c) return;
    var now = c.currentTime;
    try {
      playTone(c, 620, now, 0.045, 0.045, 'sine', 780);
    } catch (e) {}
  }

  bindUnlockEvents();

  window.CROSSLY.Audio = {
    unlock: unlock,
    playKey: playKey,
    playBackspace: playBackspace,
    playWordLock: playWordLock,
    playHint: playHint,
    playCoin: playCoin,
    playError: playError,
    playWin: playWin,
    playCeremony: playCeremony,
    playToggle: playToggle
  };
})();
