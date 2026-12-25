// Only the generic offline page and brand image can be retrieved from cache.
// All family data, auth requests, and audio always require a live connection.
const shell = 'vayam-offline-v1'
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(shell).then((cache) => cache.addAll(['/offline.html','/icon.svg'])))
})
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((k) => k.startsWith('vayam-offline-') && k !== shell).map((k) => caches.delete(k)),
  )))
})
self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  if (request.mode === 'navigate' && url.pathname === '/') {
    event.respondWith(fetch(request).catch(() => caches.match('/offline.html')))
  } else if (url.pathname === '/icon.svg') {
    event.respondWith(fetch(request).catch(() => caches.match('/icon.svg')))
  }
})
