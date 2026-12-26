# Projeye kopyalanan kütüphaneler

Hepsi açık kaynak, ticari kullanımı serbest. Dosyalar bu klasörde durur; uygulama dışarıdan hiçbir şey çekmez.

| Kütüphane | Sürüm | Lisans | Ne için | Alındığı yer | Kopyalanan dosyalar |
| --- | --- | --- | --- | --- | --- |
| zxing-wasm | 3.1.9 | MIT (`zxing-wasm/LICENSE`) | Telefonun kendi barkod okuyucusu yoksa (iPhone Safari) kameradan barkod okur | npm paketi `zxing-wasm@3.1.9` | `dist/es/reader/index.js`, `dist/es/share.js`, `dist/reader/zxing_reader.wasm` |
| zxing-cpp | zxing-wasm 3.1.9 içindeki derleme (commit 16f1d281) | Apache-2.0 (`zxing-wasm/LICENSE-zxing-cpp`) | `zxing_reader.wasm` bunun derlenmiş hâli | zxing-wasm paketinin içinde gelir | `zxing_reader.wasm` |
| tesseract.js | 7.0.0 | Apache-2.0 (`tesseract/LICENSE-tesseract.js.md`) | Etiketteki Ürün Kodu / Generic No yazısını okur | npm `tesseract.js@7.0.0` | `dist/tesseract.esm.min.js`, `dist/worker.min.js` |
| tesseract.js-core | 7.0.0 | Apache-2.0 (`tesseract/LICENSE-tesseract.js-core`) | Tesseract'ın derlenmiş hâli | npm `tesseract.js-core@7.0.0` | `tesseract-core-simd-lstm.wasm.js` |
| İngilizce okuma verisi | @tesseract.js-data/eng 1.0.0 (4.0.0_best_int) | paket MIT, veri (tessdata) Apache-2.0 | Rakam ve harf tanıma | npm `@tesseract.js-data/eng` | `eng.traineddata.gz` |

Dosyalara dokunulmadı. `zxing_reader.wasm` özeti (sha256) kütüphanenin kendi beklediği değerle aynı; `node test.mjs` her seferinde denetler.

Kütüphane normalde wasm dosyasını jsDelivr'den indirir. `tara.js` bunu projedeki dosyaya çevirir (`locateFile`); tarayıcı denemesi dış adrese istek gitmediğini denetler.

Güncellemek için: `npm pack zxing-wasm@<sürüm>`, aynı üç dosyayı kopyala, bu tabloyu güncelle, `node deneme/surum.mjs && node test.mjs`.
