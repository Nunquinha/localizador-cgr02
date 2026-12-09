const name = 'cgr02-v3';
const files = ['./','./index.html','./style.css','./app.js','./malha.js','./leaflet.js','./leaflet.css','./manifest.webmanifest','./icon-192.png','./icon-512.png','./logo-der.jpg','./pdf.js','./jspdf.umd.min.js'];
self.addEventListener('install', event => event.waitUntil(caches.open(name).then(cache => cache.addAll(files))));
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys =>
  Promise.all(keys.filter(key => key.startsWith('cgr02-') && key !== name).map(key => caches.delete(key)))
)));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(() => caches.match('./index.html')));
  } else {
    event.respondWith(fetch(event.request).then(response => { if (response.ok) { const copy = response.clone(); event.waitUntil(caches.open(name).then(cache => cache.put(event.request, copy))); } return response; }).catch(() => caches.match(event.request)));
  }
});
