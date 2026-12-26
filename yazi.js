// Etiketteki numarayı (Ürün Kodu / Generic No) kameradan yazı olarak okur. Kütüphane: kutuphane/tesseract (Apache-2.0), projeden yüklenir.
// Yanlış okuyabilir (bozuk baskıda 5'i 6 sanıyor); bu yüzden sonucu yalnız ÖNERİdir, kullanıcı onaylamadan kullanılmaz.
let hazir = null;
export function yaziOkuyucu() {
  return (hazir ??= (async () => {
    const { default: T } = await import("./kutuphane/tesseract/tesseract.esm.min.js"), kok = new URL("./kutuphane/tesseract/", import.meta.url).href;
    const w = await T.createWorker("eng", 1, { workerPath: kok + "worker.min.js", corePath: kok + "tesseract-core-simd-lstm.wasm.js", langPath: kok.slice(0, -1), workerBlobURL: false, gzip: true, cacheMethod: "none", errorHandler: () => {} });
    await w.setParameters({ tessedit_pageseg_mode: "11" }); // dağınık kısa yazılar
    return { oku: async tuval => (await w.recognize(tuval)).data.text };
  })().catch(h => { hazir = null; throw h; }));
}

/** Okunan yazıdaki Generic No'lar: 9 (ya da sonunda numara eki olan 12) rakam ve listedekiler gibi başlayan. Barkod ve tarih elenir. */
export function numaralar(yazi, onEkler) {
  const t = String(yazi).replace(/(\d) (?=\d)/g, "$1");
  return [...new Set((t.match(/\d+/g) ?? []).filter(r => (r.length === 9 || r.length === 12) && onEkler.has(r.slice(0, 3))).map(r => r.slice(0, 9)))];
}
