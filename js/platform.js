(function () {
  'use strict';
  window.CROSSLY = window.CROSSLY || {};

  var BOT_URL = 'https://t.me/mini_crossword_play_bot';

  var sdkInitialized = false;
  var backBound = false;
  var backHandler = null;
  var backVisible = false;
  var closingConfirmEnabled = false;
  var homeScreenAddedCallbacks = [];
  var onReadyCallbacks = [];
  var onViewportCallbacks = [];

  function getTG() {
    return (window.Telegram && window.Telegram.WebApp) ? window.Telegram.WebApp : null;
  }

  function isTelegram() {
    var tg = getTG();
    return !!(tg && (tg.initData || (tg.initDataUnsafe && tg.initDataUnsafe.user) || (tg.platform && tg.platform !== 'unknown')));
  }

  function getPlatformName() {
    return isTelegram() ? 'telegram' : 'web';
  }

  function versionAtLeast(ver) {
    try {
      var tg = getTG();
      return !!(tg && typeof tg.isVersionAtLeast === 'function' && tg.isVersionAtLeast(ver));
    } catch (e) {
      return false;
    }
  }

  function getUser() {
    try {
      var tg = getTG();
      var u = tg && tg.initDataUnsafe && tg.initDataUnsafe.user ? tg.initDataUnsafe.user : null;
      if (u && u.id) {
        return {
          id: Number(u.id) || 0,
          firstName: String(u.first_name || ''),
          username: String(u.username || '')
        };
      }
    } catch (e) {}
    return { id: 0, firstName: '', username: '' };
  }

  function getStartParam() {
    try {
      var tg = getTG();
      if (tg && tg.initDataUnsafe && tg.initDataUnsafe.start_param) {
        return String(tg.initDataUnsafe.start_param).trim();
      }
    } catch (e) {}
    try {
      var qs = window.location.search || '';
      if (qs) {
        var params = new URLSearchParams(qs);
        var p = params.get('tgWebAppStartParam') || params.get('startapp') || '';
        if (p) return String(p).trim();
      }
    } catch (e2) {}
    return '';
  }

  function parseStartParam(rawParam) {
    var raw = String(rawParam || getStartParam() || '').trim();
    if (!raw) return null;
    if (raw.indexOf('ref_') === 0) {
      var refId = raw.slice(4).trim();
      if (refId) return { type: 'ref', refId: refId, raw: raw };
    }
    if (raw.indexOf('duel_') === 0) {
      var parts = raw.split('_');
      // duel_<seed>_<size>_<timeSec>
      if (parts.length >= 4) {
        var seed = parseInt(parts[1], 10);
        var size = parseInt(parts[2], 10);
        var sec = parseInt(parts[3], 10);
        if (isFinite(seed) && seed > 0 && (size === 6 || size === 7) && isFinite(sec) && sec >= 1) {
          return {
            type: 'duel',
            seed: (seed >>> 0),
            size: size,
            targetSec: sec,
            duelKey: (seed >>> 0) + '_' + size + '_' + sec,
            raw: raw
          };
        }
      }
    }
    return null;
  }

  function haptic(type) {
    try {
      var State = window.CROSSLY.State;
      var set = State && State.getSettings ? State.getSettings() : null;
      if (set && set.haptic === false) return;
      var tg = getTG();
      if (!tg || !tg.HapticFeedback) return;
      if (type === 'light') tg.HapticFeedback.impactOccurred('light');
      else if (type === 'medium') tg.HapticFeedback.impactOccurred('medium');
      else if (type === 'ok') tg.HapticFeedback.notificationOccurred('success');
      else if (type === 'err') tg.HapticFeedback.notificationOccurred('error');
    } catch (e) {}
  }

  function setColors(bg, header) {
    try {
      var tg = getTG();
      if (!tg) return;
      if (bg && typeof tg.setBackgroundColor === 'function') tg.setBackgroundColor(bg);
      if (header && typeof tg.setHeaderColor === 'function') tg.setHeaderColor(header);
    } catch (e) {}
  }

  // Telegram 8.0+ Portrait Orientation Lock (with Web Screen Orientation fallback)
  function lockPortrait() {
    try {
      var tg = getTG();
      if (tg && typeof tg.lockOrientation === 'function' && versionAtLeast('8.0')) {
        tg.lockOrientation();
        return true;
      }
    } catch (e) {}
    try {
      if (window.screen && window.screen.orientation && typeof window.screen.orientation.lock === 'function') {
        var p = window.screen.orientation.lock('portrait');
        if (p && typeof p.catch === 'function') p.catch(function () {});
        return true;
      }
    } catch (e2) {}
    return false;
  }

  // Telegram 8.0+ Safe Area & Content Safe Area CSS variable sync
  function applySafeAreaInsets() {
    try {
      var tg = getTG();
      var root = document.documentElement;
      if (!root) return;
      var safe = (tg && tg.safeAreaInset) ? tg.safeAreaInset : null;
      var content = (tg && tg.contentSafeAreaInset) ? tg.contentSafeAreaInset : null;
      var top = Math.max(0, Math.round((safe && Number(safe.top) || 0) + (content && Number(content.top) || 0)));
      var bottom = Math.max(0, Math.round((safe && Number(safe.bottom) || 0) + (content && Number(content.bottom) || 0)));
      var left = Math.max(0, Math.round((safe && Number(safe.left) || 0) + (content && Number(content.left) || 0)));
      var right = Math.max(0, Math.round((safe && Number(safe.right) || 0) + (content && Number(content.right) || 0)));
      root.style.setProperty('--tg-safe-top', top + 'px');
      root.style.setProperty('--tg-safe-bottom', bottom + 'px');
      root.style.setProperty('--tg-safe-left', left + 'px');
      root.style.setProperty('--tg-safe-right', right + 'px');
    } catch (e) {}
  }

  function applyBackButtonState() {
    try {
      var tg = getTG();
      if (!tg || !tg.BackButton || !versionAtLeast('6.1')) return;
      if (!backBound) {
        backBound = true;
        tg.BackButton.onClick(function () {
          if (typeof backHandler === 'function') {
            backHandler();
          }
        });
      }
      if (backVisible) {
        tg.BackButton.show();
      } else {
        tg.BackButton.hide();
      }
    } catch (e) {}
  }

  function setBackButton(visible, handler) {
    backVisible = !!visible;
    backHandler = typeof handler === 'function' ? handler : null;
    applyBackButtonState();
  }

  function applyClosingConfirmationState() {
    try {
      var tg = getTG();
      if (!tg) return;
      if (versionAtLeast('6.2')) {
        if (closingConfirmEnabled && typeof tg.enableClosingConfirmation === 'function') {
          tg.enableClosingConfirmation();
        } else if (!closingConfirmEnabled && typeof tg.disableClosingConfirmation === 'function') {
          tg.disableClosingConfirmation();
        }
      }
      if (versionAtLeast('7.7')) {
        if (closingConfirmEnabled && typeof tg.disableVerticalSwipes === 'function') {
          tg.disableVerticalSwipes();
        } else if (!closingConfirmEnabled && typeof tg.enableVerticalSwipes === 'function') {
          tg.enableVerticalSwipes();
        }
      }
    } catch (e) {}
  }

  function setClosingConfirmation(enabled) {
    closingConfirmEnabled = !!enabled;
    applyClosingConfirmationState();
  }

  // Telegram 8.0+ Add to Home Screen API
  function supportsHomeScreen() {
    try {
      var tg = getTG();
      return !!(tg && typeof tg.addToHomeScreen === 'function' && versionAtLeast('8.0'));
    } catch (e) {
      return false;
    }
  }

  function checkHomeScreenStatus(cb) {
    if (!supportsHomeScreen()) {
      if (typeof cb === 'function') cb('unsupported');
      return;
    }
    try {
      var tg = getTG();
      if (typeof tg.checkHomeScreenStatus === 'function') {
        tg.checkHomeScreenStatus(function (status) {
          if (typeof cb === 'function') cb(status || 'unknown');
        });
      } else {
        if (typeof cb === 'function') cb('unknown');
      }
    } catch (e) {
      if (typeof cb === 'function') cb('unsupported');
    }
  }

  function addToHomeScreen(onAdded) {
    if (typeof onAdded === 'function') {
      homeScreenAddedCallbacks.push(onAdded);
    }
    if (!supportsHomeScreen()) return false;
    try {
      getTG().addToHomeScreen();
      return true;
    } catch (e) {
      return false;
    }
  }

  function canUseCloud() {
    try {
      var tg = getTG();
      return !!(tg && tg.CloudStorage && versionAtLeast('6.9'));
    } catch (e) {
      return false;
    }
  }

  function cloudGet(key, cb) {
    if (!canUseCloud()) {
      if (typeof cb === 'function') cb(new Error('no_cloud'), null);
      return;
    }
    var done = false;
    var timer = setTimeout(function () {
      if (done) return;
      done = true;
      if (typeof cb === 'function') cb(new Error('timeout'), null);
    }, 1500);
    try {
      getTG().CloudStorage.getItem(key, function (err, val) {
        if (done) return;
        clearTimeout(timer);
        done = true;
        if (typeof cb === 'function') cb(err, val);
      });
    } catch (e) {
      clearTimeout(timer);
      if (!done) {
        done = true;
        if (typeof cb === 'function') cb(e, null);
      }
    }
  }

  function cloudSet(key, val, cb) {
    if (!canUseCloud()) return;
    try {
      getTG().CloudStorage.setItem(key, val, function (err) {
        if (typeof cb === 'function') cb(err);
      });
    } catch (e) {}
  }

  function cloudRemove(key, cb) {
    if (!canUseCloud()) return;
    try {
      getTG().CloudStorage.removeItem(key, function (err) {
        if (typeof cb === 'function') cb(err);
      });
    } catch (e) {}
  }

  function buildInviteLink(userId) {
    var uid = Number(userId) || getUser().id || 0;
    var param = uid > 0 ? ('ref_' + uid) : 'ref_friend';
    return BOT_URL + '?startapp=' + encodeURIComponent(param);
  }

  function buildDuelLink(seed, size, timeSec) {
    var s = (Number(seed) >>> 0) || 12345;
    var sz = (size === 6 || size === 7) ? size : 6;
    var t = Math.max(1, Math.floor(Number(timeSec) || 60));
    return BOT_URL + '?startapp=' + encodeURIComponent('duel_' + s + '_' + sz + '_' + t);
  }

  function shareUrl(url, text, fallbackCopyFn) {
    var targetUrl = url || BOT_URL;
    var msg = text || '';
    try {
      var tg = getTG();
      if (tg && typeof tg.openTelegramLink === 'function') {
        var tgShare = 'https://t.me/share/url?url=' + encodeURIComponent(targetUrl) + '&text=' + encodeURIComponent(msg);
        tg.openTelegramLink(tgShare);
        return true;
      }
    } catch (e) {}

    if (navigator.share) {
      navigator.share({
        title: 'CROSSLY',
        text: msg + (targetUrl ? '\n' + targetUrl : '')
      }).catch(function () {});
      return true;
    }

    if (typeof fallbackCopyFn === 'function') {
      fallbackCopyFn(msg + (targetUrl ? '\n' + targetUrl : ''));
      return true;
    }
    return false;
  }

  function openInvoice(invoiceUrl, cb) {
    try {
      var tg = getTG();
      if (tg && typeof tg.openInvoice === 'function' && invoiceUrl) {
        tg.openInvoice(invoiceUrl, function (status) {
          if (typeof cb === 'function') cb(status);
        });
        return true;
      }
    } catch (e) {}
    if (typeof cb === 'function') cb('unsupported');
    return false;
  }

  function notifyViewport() {
    for (var i = 0; i < onViewportCallbacks.length; i++) {
      try { onViewportCallbacks[i](); } catch (e) {}
    }
  }

  function init(callbacks) {
    if (callbacks) {
      if (typeof callbacks.onReady === 'function') onReadyCallbacks.push(callbacks.onReady);
      if (typeof callbacks.onViewport === 'function') onViewportCallbacks.push(callbacks.onViewport);
      if (typeof callbacks.onHomeScreenAdded === 'function') homeScreenAddedCallbacks.push(callbacks.onHomeScreenAdded);
    }

    var tg = getTG();
    if (!tg) return false;

    if (!sdkInitialized) {
      sdkInitialized = true;
      try {
        if (typeof tg.ready === 'function') tg.ready();
        if (typeof tg.expand === 'function') tg.expand();
        lockPortrait();
        applySafeAreaInsets();
        if (typeof tg.onEvent === 'function') {
          tg.onEvent('viewportChanged', function () {
            applySafeAreaInsets();
            notifyViewport();
          });
          tg.onEvent('safeAreaChanged', function () {
            applySafeAreaInsets();
            notifyViewport();
          });
          tg.onEvent('contentSafeAreaChanged', function () {
            applySafeAreaInsets();
            notifyViewport();
          });
          tg.onEvent('homeScreenAdded', function () {
            for (var j = 0; j < homeScreenAddedCallbacks.length; j++) {
              try { homeScreenAddedCallbacks[j](); } catch (e2) {}
            }
          });
        }
      } catch (e) {}
    }

    applyBackButtonState();
    applyClosingConfirmationState();

    while (onReadyCallbacks.length > 0) {
      var fn = onReadyCallbacks.shift();
      try { fn(); } catch (e2) {}
    }
    return true;
  }

  window.CROSSLY.Platform = {
    BOT_URL: BOT_URL,
    init: init,
    isTelegram: isTelegram,
    getPlatformName: getPlatformName,
    getUser: getUser,
    getStartParam: getStartParam,
    parseStartParam: parseStartParam,
    haptic: haptic,
    setColors: setColors,
    lockPortrait: lockPortrait,
    applySafeAreaInsets: applySafeAreaInsets,
    setBackButton: setBackButton,
    setClosingConfirmation: setClosingConfirmation,
    supportsHomeScreen: supportsHomeScreen,
    checkHomeScreenStatus: checkHomeScreenStatus,
    addToHomeScreen: addToHomeScreen,
    canUseCloud: canUseCloud,
    cloudGet: cloudGet,
    cloudSet: cloudSet,
    cloudRemove: cloudRemove,
    buildInviteLink: buildInviteLink,
    buildDuelLink: buildDuelLink,
    shareUrl: shareUrl,
    openInvoice: openInvoice
  };
})();
