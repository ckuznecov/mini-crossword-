'use strict';

var CACHE_NAME = 'crossly-static-v9.2';
var CORE_ASSETS = [
  './',
  './index.html',
  './style.css?v=15',
  './manifest.json?v=14',
  './js/platform.js?v=13',
  './js/icons.js?v=11',
  './js/mascot.js?v=15',
  './js/dict.js?v=8',
  './js/dict_pack1.js?v=8',
  './js/dict_pack2.js?v=9',
  './js/dict_pack3.js?v=10',
  './js/generator.js?v=11',
  './js/state.js?v=11',
  './js/audio.js?v=11',
  './js/achievements.js?v=15',
  './js/quests.js?v=15',
  './js/fx.js?v=7',
  './js/modals.js?v=15',
  './js/game.js?v=11',
  './js/app.js?v=13'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return Promise.all(
        CORE_ASSETS.map(function (url) {
          return cache.add(url).catch(function () {});
        })
      );
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.map(function (k) {
          if (k.indexOf('crossly-static-') === 0 && k !== CACHE_NAME) {
            return caches.delete(k);
          }
          return Promise.resolve();
        })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('message', function (event) {
  if (event.data && event.data.type === 'CLEAR_CACHE') {
    event.waitUntil(
      caches.keys().then(function (keys) {
        return Promise.all(keys.map(function (k) { return caches.delete(k); }));
      })
    );
  }
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (!req || req.method !== 'GET') return;

  var url;
  try {
    url = new URL(req.url);
  } catch (e) {
    return;
  }

  // Never intercept third-party requests (e.g. telegram.org SDK)
  if (url.origin !== self.location.origin) return;

  var isNav = req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');

  if (isNav) {
    // Network-first for HTML so new GitHub Pages releases arrive promptly, fallback to cache offline
    event.respondWith(
      fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE_NAME).then(function (cache) { cache.put(req, copy); });
        }
        return res;
      }).catch(function () {
        return caches.match(req).then(function (cached) {
          return cached || caches.match('./index.html');
        });
      })
    );
    return;
  }

  // Cache-first for versioned static assets (instant repeat launch on 3G/4G)
  event.respondWith(
    caches.match(req).then(function (cached) {
      if (cached) return cached;
      return fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE_NAME).then(function (cache) { cache.put(req, copy); });
        }
        return res;
      });
    })
  );
});
