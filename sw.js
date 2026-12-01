/* 区切りカード service worker
   ページ一式をスマホ内に保存し、電波がなくても起動できるようにする。
   index.html を更新したら、下の CACHE の版数も必ず上げること（例 v1.1.0 → v1.1.1） */
const CACHE = "kugiri-card-v1.1.0";
const FILES = ["./", "./index.html", "./manifest.webmanifest",
  "./icon-192.png", "./icon-512.png", "./icon-maskable-512.png", "./apple-touch-icon.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith("kugiri-card-") && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // このアプリのフォルダ内のファイルだけを扱う（外部・他のページには関与しない）
  if (url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(CACHE).then(async (c) => {
    let hit = await c.match(req, { ignoreSearch: true });
    if (!hit && req.mode === "navigate") hit = await c.match("./index.html");
    // 保存済みを先に返し、裏で最新版を取りに行く（次回起動で反映）
    const net = fetch(req).then((r) => {
      if (r && r.ok && r.type === "basic") c.put(req, r.clone());
      return r;
    }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    return (await net) || new Response("オフラインです。電波のある所で一度開いてください。",
      { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }));
});
