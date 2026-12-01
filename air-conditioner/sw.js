'use strict'

const AIRCON_CACHE_PATTERN = /(?:air-conditioner|workbox-precache|workbox-runtime)/i

async function clearAirConditionerCaches() {
  const keys = await caches.keys()
  const targets = keys.filter(key => AIRCON_CACHE_PATTERN.test(key))
  await Promise.all(targets.map(key => caches.delete(key)))
  return targets
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    await clearAirConditionerCaches()
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const deletedCaches = await clearAirConditionerCaches()
    await self.clients.claim()
    await self.registration.unregister()

    const clients = await self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true
    })
    clients.forEach(client => {
      client.postMessage({
        type: 'air-conditioner-service-worker-removed',
        deletedCaches
      })
    })
  })())
})
