(function () {
  'use strict'

  var scopePath = '/air-conditioner/'
  var reloadKey = 'air-conditioner-cache-cleanup-v1'
  var cachePattern = /(?:air-conditioner|workbox-precache|workbox-runtime)/i

  function registrationMatches(registration) {
    if (registration.scope.indexOf(scopePath) !== -1) return true
    return [
      registration.active,
      registration.waiting,
      registration.installing
    ].some(function (worker) {
      return worker && worker.scriptURL.indexOf(scopePath) !== -1
    })
  }

  async function cleanup() {
    var removed = false
    var deletedCaches = []

    if ('serviceWorker' in navigator) {
      var registrations = await navigator.serviceWorker.getRegistrations()
      for (var i = 0; i < registrations.length; i += 1) {
        if (!registrationMatches(registrations[i])) continue
        removed = (await registrations[i].unregister()) || removed
      }
    }

    if ('caches' in window) {
      var keys = await caches.keys()
      var targets = keys.filter(function (key) {
        return cachePattern.test(key)
      })
      var results = await Promise.all(targets.map(function (key) {
        return caches.delete(key)
      }))
      deletedCaches = targets.filter(function (key, index) {
        return results[index]
      })
    }

    window.dispatchEvent(new CustomEvent('air-conditioner-service-worker-cleanup', {
      detail: {
        removed: removed,
        deletedCaches: deletedCaches
      }
    }))

    if (removed && window.location.pathname.indexOf(scopePath) === 0) {
      if (!sessionStorage.getItem(reloadKey)) {
        sessionStorage.setItem(reloadKey, '1')
        window.location.reload()
      }
    }
  }

  cleanup().catch(function (error) {
    console.warn('Air-conditioner service worker cleanup failed', error)
  })
}())
