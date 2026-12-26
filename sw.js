// İnternetsiz çalışma: uygulamanın bütün dosyaları ilk açılışta telefona alınır, sonra oradan verilir.
// SURUM dosyaların içeriğinden hesaplanır; bir dosya değişince `node deneme/surum.mjs` çalıştır (test bunu denetler).
const SURUM = "etiket-bccd8c610c52";
const DOSYALAR = [
  "./",
  "./index.html",
  "./uygulama.js",
  "./oku.js",
  "./isler.js",
  "./etiketbas.js",
  "./yazici.js",
  "./say.js",
  "./deneme/ean.js",
  "./tara.js",
  "./yazi.js",
  "./manifest.webmanifest",
  "./ornek/ornek-kamera.csv",
  "./ikon/ikon-180.png",
  "./ikon/ikon-192.png",
  "./ikon/ikon-512.png",
  "./ikon/ikon-maskeli-512.png",
  "./kutuphane/zxing-wasm/reader/index.js",
  "./kutuphane/zxing-wasm/share.js",
  "./kutuphane/zxing-wasm/reader/zxing_reader.wasm",
  "./kutuphane/tesseract/tesseract.esm.min.js",
  "./kutuphane/tesseract/worker.min.js",
  "./kutuphane/tesseract/tesseract-core-simd-lstm.wasm.js",
  "./kutuphane/tesseract/eng.traineddata.gz"
];

self.addEventListener("install", e => e.waitUntil(
  caches.open(SURUM).then(c => c.addAll(DOSYALAR.map(d => new Request(d, { cache: "reload" })))).then(() => self.skipWaiting())
));
self.addEventListener("activate", e => e.waitUntil(
  caches.keys().then(a => Promise.all(a.filter(k => (k.startsWith("etiket-") && k !== SURUM) || k === "reyon-ayakkabi-1").map(k => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r ?? fetch(e.request)));
});
