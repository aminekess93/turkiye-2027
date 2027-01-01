/* Türkiye 2027 – service worker.
   - L'app est disponible hors ligne après la première visite.
   - Les pages HTML passent d'abord par le réseau : une nouvelle version publiée est donc
     récupérée dès la prochaine ouverture en ligne, sans rien toucher aux données
     (elles vivent dans localStorage, jamais dans ce cache).
   - version.json n'est jamais mis en cache : il sert à détecter une nouvelle version.
   - BUILD est changé à chaque publication par deploy.sh : l'ancien cache est alors supprimé. */
const BUILD = "tr2027-b202701011932";
const CACHE = BUILD;
const RT = BUILD + "-rt";
const CORE = ["./", "./index.html", "./manifest.json", "./icon-180.png", "./icon-512.png", "./icon-512-maskable.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== RT).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("message", e => { if (e.data === "skipWaiting") self.skipWaiting(); });

self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  const sameOrigin = url.origin === location.origin;

  // Détection de version : réseau uniquement.
  if (sameOrigin && url.pathname.endsWith("/version.json")) { e.respondWith(fetch(e.request)); return; }

  // Calcul d'itinéraires, géocodage et API GitHub (coffre chiffré) : réseau uniquement, jamais mis en cache.
  if (/valhalla|project-osrm|nominatim|api\.github\.com/.test(url.host)) { e.respondWith(fetch(e.request)); return; }

  // Météo, taux, photos (Wikipédia / Wikimedia Commons) et tuiles : réseau d'abord ; photos et tuiles gardées en secours.
  if (/open-meteo|er-api|wikipedia|wikimedia|openstreetmap|cartocdn|opentopomap|arcgisonline/.test(url.host)) {
    e.respondWith(fetch(e.request).then(r => {
      if (r.ok && /wikipedia|wikimedia|openstreetmap|cartocdn|opentopomap|arcgisonline/.test(url.host)) { const copy = r.clone(); caches.open(RT).then(c => c.put(e.request, copy)); }
      return r;
    }).catch(() => caches.match(e.request)));
    return;
  }

  const isPage = e.request.mode === "navigate" || url.pathname.endsWith("/") || url.pathname.endsWith(".html");

  // Pages de l'app : réseau d'abord (mises à jour immédiates), cache en secours (hors ligne).
  if (sameOrigin && isPage) {
    e.respondWith(fetch(e.request).then(r => {
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put("./index.html", copy)); }
      return r;
    }).catch(() => caches.match("./index.html")));
    return;
  }

  // Icônes, manifest, Leaflet, polices : cache d'abord, réseau en secours, mise en cache au passage.
  e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(r => {
    if (r.ok && (sameOrigin || /cdnjs|gstatic|googleapis/.test(url.host))) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  })));
});
