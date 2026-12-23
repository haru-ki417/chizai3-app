// オフラインで使うためのサービスワーカー
// まず保存してある版を表示し、つながっていれば裏で最新版を取りに行く（次に開いたときに新しい版になる）
const CACHE = "chizai3-v6";
const FILES = [
  "./css/theme.css", "./css/wide.css", "./js/keys.js", "./img/band.svg", "./img/mark.svg", "./img/seal.svg", "./img/wm-dark.svg", "./img/wm.svg", "./fonts/cormorant-garamond-latin-600-normal.woff2", "./fonts/cormorant-garamond-latin-700-normal.woff2",
  "./", "./index.html", "./manifest.webmanifest", "./css/style.css",
  "./js/topics.js", "./js/q-pat.js", "./js/q-des-tm.js", "./js/q-cr.js", "./js/q-other.js", "./js/q-more-ipr.js", "./js/q-more-cr-etc.js", "./js/summary.js",
  "./js/j-pat-des.js", "./js/j-tm-cr.js", "./js/j-other.js", "./js/j-more-ipr.js", "./js/j-more-etc.js", "./js/app.js",
  "./icons/icon-192.png", "./icons/icon-512.png", "./icons/apple-touch-icon.png"
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      // 同じ github.io に置いたほかのアプリの保存分は消さない
      .then(keys => Promise.all(keys.filter(k => k.startsWith("chizai3-") && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true }).then(hit => {
    const net = fetch(e.request)
      .then(res => { if (res.ok) c.put(e.request, res.clone()); return res; })
      .catch(() => hit);
    return hit || net;
  })));
});
