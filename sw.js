/* 区切りカード service worker
   ページ一式をスマホ内に保存し、電波がなくても起動できるようにする。
   index.html を更新したら、下の CACHE の版数も必ず上げること（例 v1.2.1 → v1.2.2）
   ・電波があるとき：最新版を取りに行く（最大3秒）。取れなければ保存済みを表示
   ・電波がないとき：保存済みをすぐ表示
   ・保存するときはブラウザの一時保存（HTTPキャッシュ）を使わず、必ずサーバーから取り直す */
const CACHE = "kugiri-card-v1.2.1";
const FILES = ["./", "./index.html", "./manifest.webmanifest",
  "./icon-192.png", "./icon-512.png", "./icon-maskable-512.png", "./apple-touch-icon.png"];
const WAIT_MS = 3000;

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith("kugiri-card-") && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

function fresh(req) {
  // 一時保存を通さず、サーバーに最新か確かめて取る
  return fetch(req, { cache: "no-cache" });
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // このアプリのフォルダ内のファイルだけを扱う（外部・他のページには関与しない）
  if (url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  const isPage = req.mode === "navigate" || url.pathname.endsWith("/") || url.pathname.endsWith("/index.html");

  e.respondWith(caches.open(CACHE).then(async (c) => {
    const key = isPage ? "./index.html" : req;
    const saved = await c.match(key, { ignoreSearch: true });
    const net = fresh(isPage ? new Request("./index.html") : req).then((r) => {
      if (r && r.ok && r.type === "basic") c.put(key, r.clone());
      return r;
    }).catch(() => null);

    if (!isPage) {
      // アイコン等：保存済みを先に返し、裏で更新
      if (saved) { e.waitUntil(net); return saved; }
      return (await net) || new Response("", { status: 504 });
    }
    // ページ：最新版を優先（最大3秒）。電波がなければ保存済み
    const timer = new Promise((res) => setTimeout(() => res(null), saved ? WAIT_MS : 15000));
    const r = await Promise.race([net, timer]);
    if (r && r.ok) return r;
    if (saved) { e.waitUntil(net); return saved; }
    return (await net) || new Response("オフラインです。電波のある所で一度開いてください。",
      { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }));
});
