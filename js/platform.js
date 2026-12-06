(function () {
  'use strict';
  window.CROSSLY = window.CROSSLY || {};

  var BOT_URL = 'https://t.me/mini_crossword_play_bot';

  var sdkInitialized = false;
  var backBound = false;
  var backHandler = null;
  var backVisible = false;
  var closingConfirmEnabled = false;
  var onReadyCallbacks = [];
  var onViewportCallbacks = [];

  function getTG() {
    return (window.Telegram && window.Telegram.WebApp) ? window.Telegram.WebApp : null;
  }

  function isTelegram() {
    var tg = getTG();
    return !!(tg && (tg.initData || (tg.initDataUnsafe && tg.initDataUnsafe.user) || tg.platform && tg.platform !== 'unknown'));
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
    }, 1000);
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

  function buildInviteLink(userId) {
    var uid = Number(userId) || getUser().id || 0;
    var param = uid > 0 ? ('ref_' + uid) : 'ref_friend';
    return BOT_URL + '?startapp=' + encodeURIComponent(param);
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

  // Ready hook for future Telegram Stars payments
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

  function init(callbacks) {
    if (callbacks) {
      if (typeof callbacks.onReady === 'function') onReadyCallbacks.push(callbacks.onReady);
      if (typeof callbacks.onViewport === 'function') onViewportCallbacks.push(callbacks.onViewport);
    }

    var tg = getTG();
    if (!tg) return false;

    if (!sdkInitialized) {
      sdkInitialized = true;
      try {
        if (typeof tg.ready === 'function') tg.ready();
        if (typeof tg.expand === 'function') tg.expand();
        if (typeof tg.onEvent === 'function') {
          tg.onEvent('viewportChanged', function () {
            for (var i = 0; i < onViewportCallbacks.length; i++) {
              try { onViewportCallbacks[i](); } catch (e) {}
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
    haptic: haptic,
    setColors: setColors,
    setBackButton: setBackButton,
    setClosingConfirmation: setClosingConfirmation,
    canUseCloud: canUseCloud,
    cloudGet: cloudGet,
    cloudSet: cloudSet,
    buildInviteLink: buildInviteLink,
    shareUrl: shareUrl,
    openInvoice: openInvoice
  };
})();
