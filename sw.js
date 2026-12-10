/* =====================================================================
   Service Worker — برنامج «توقيت الصلاة في عُمان»
   يحفظ نسخة من البرنامج داخل المتصفح حتى يفتح دون إنترنت.
   - مع الإنترنت: يجلب أحدث نسخة من الاستضافة ويحدّث المحفوظ.
   - دون إنترنت: يعرض النسخة المحفوظة.
   ارفعه بجانب index.html بنفس الاسم: sw.js
   ===================================================================== */
const CACHE = "taimofsalah-app-v1";
const NETWORK_TIMEOUT_MS = 5000;   // إذا لم تردّ الاستضافة خلال 5 ثوانٍ نستخدم النسخة المحفوظة

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(["./", "./index.html"]).catch(() => cache.add("./")))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.indexOf("taimofsalah-app-") === 0 && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then(r => { clearTimeout(t); resolve(r); }, e => { clearTimeout(t); reject(e); });
  });
}

function isAppPage(req, url) {
  if (req.mode === "navigate") return true;
  const scope = new URL(self.registration.scope);
  return url.pathname === scope.pathname || url.pathname === scope.pathname + "index.html";
}

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;           // الخادم الوسيط وموقع الوزارة: بدون تدخل
  if (!isAppPage(req, url)) return;                           // ملف المواقيت وغيره: بدون تدخل

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await withTimeout(fetch(req, { cache: "no-store" }), NETWORK_TIMEOUT_MS);
      if (res && res.ok) {
        const copy = res.clone();
        // نحفظ أحدث نسخة باسمين حتى تُفتح من الرابط بأي صيغة
        await cache.put("./", copy.clone());
        await cache.put("./index.html", copy);
        return res;
      }
      throw new Error("bad status " + (res && res.status));
    } catch (e) {
      const cached = (await cache.match(req, { ignoreSearch: true })) ||
                     (await cache.match("./")) || (await cache.match("./index.html"));
      if (cached) return cached;
      return new Response(
        '<!DOCTYPE html><html lang="ar" dir="rtl"><meta charset="utf-8"><body style="background:#061819;color:#E6D9C3;font:24px Tahoma;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;text-align:center">' +
        'لا يوجد اتصال بالإنترنت، ولم تُحفظ نسخة من البرنامج بعد.<br>افتح البرنامج مرة واحدة والإنترنت متصل.</body></html>',
        { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } });
    }
  })());
});
