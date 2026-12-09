const name = 'cgr02-v10';
const files = [
  './','./index.html','./style.css?v=intervalos-cgr02','./app.js?v=intervalos-cgr02','./malha.js?v=geo-cgr02',
  './leaflet.js','./leaflet.css','./manifest.webmanifest','./der-verde-192.png','./der-verde-512.png',
  './logo-der.jpg','./pdf.js?v=geo-cgr02','./jspdf.umd.min.js'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(name).then(cache =>
    cache.addAll(files.map(file => new Request(file, {cache:'reload'})))
  ).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith('cgr02-') && key !== name).map(key => caches.delete(key))
  )).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  const network = fetch(event.request, {cache:'no-cache'});
  if (event.request.mode === 'navigate') {
    event.respondWith(network.catch(() => caches.match('./index.html')));
    return;
  }
  event.respondWith(network.then(response => {
    if (response.ok) {
      const copy = response.clone();
      event.waitUntil(caches.open(name).then(cache => cache.put(event.request, copy)));
    }
    return response;
  }).catch(() => caches.match(event.request)));
});
