// Kamerayla barkod okuma.
// Telefonun kendi okuyucusu (BarcodeDetector) varsa o kullanılır; yoksa (iPhone Safari'de yok)
// projeye kopyalanmış açık kaynak okuyucu: kutuphane/zxing-wasm (bkz. kutuphane/LISANSLAR.md).
// İnternetten hiçbir şey çekilmez, görüntü telefondan çıkmaz.

const YEREL_BICIM = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "itf"];
const ZXING_BICIM = ["EAN13", "EAN8", "UPCA", "UPCE", "Code128", "Code39", "ITF"];

/**
 * Aynı etiketi kameranın önünde tutunca tekrar tekrar "okudum" demez.
 * Etiket görüşten `ara` ms çıkınca ya da başka barkod gelince hemen yeniden hazırdır.
 * Listede olmayan kod yanlış okuma olabilir: art arda `onay` kez aynı gelmeden kabul edilmez.
 */
export class Suzgec {
  constructor({ ara = 1200, onay = 3 } = {}) { this.ara = ara; this.onay = onay; this.gorulen = new Map(); this.aday = ""; this.adaySayi = 0; this.adayAn = 0; }
  /** Karede görülen ama seçilmeyen kodlar: yalnız "hâlâ görüşte" diye işaretlenir. */
  tazele(kodlar, an) { for (const k of kodlar) if (this.gorulen.has(k)) this.gorulen.set(k, an); }
  /** Kabul edilirse kodu, edilmezse "" döner. */
  gor(kod, an, tanidik = true) {
    if (!kod) return "";
    const son = this.gorulen.get(kod);
    if (son != null && an - son < this.ara) { this.gorulen.set(kod, an); return ""; }
    if (!tanidik) {
      this.adaySayi = kod === this.aday && an - this.adayAn < 1000 ? this.adaySayi + 1 : 1;
      this.aday = kod; this.adayAn = an;
      if (this.adaySayi < this.onay) return "";
    }
    this.aday = ""; this.adaySayi = 0;
    for (const [k, t] of this.gorulen) if (an - t > 60000) this.gorulen.delete(k);
    this.gorulen.set(kod, an);
    return kod;
  }
}

/**
 * Barkod görünür görünmez değil, kamera onun üstünde `sure` ms sabit durunca okunur: telefon başka ürüne kayarken yanlışı okumasın.
 * Araya giren tek karelik başka kod (yanlış okuma) ve kısa kopmalar (`bosluk`) sayacı bozmaz.
 */
export class Sabit {
  constructor({ sure = 1500, bosluk = 450 } = {}) { this.sure = sure; this.bosluk = bosluk; this.sifirla(); }
  sifirla() { this.kod = ""; this.bas = 0; this.son = 0; this.yabanci = ""; }
  /** Dönen: 0..1 ; 1 = süre doldu (bir kez döner, sonra baştan sayar) */
  gor(kod, an) {
    if (this.kod && an - this.son > this.bosluk) this.sifirla();
    if (kod !== this.kod) { if (this.kod && this.yabanci !== kod) { this.yabanci = kod; return Math.min(0.99, (this.son - this.bas) / this.sure); } this.kod = kod; this.bas = an; }
    this.yabanci = ""; this.son = an; const oran = (an - this.bas) / this.sure; if (oran < 1) return oran; this.sifirla(); return 1;
  }
}

/** Videonun ekranda görünen parçası (object-fit: cover), kare koordinatında. */
export function gorunenAlan(kareEn, kareBoy, kutuEn, kutuBoy) {
  if (!kutuEn || !kutuBoy) return { x: 0, y: 0, en: kareEn, boy: kareBoy };
  const olcek = Math.max(kutuEn / kareEn, kutuBoy / kareBoy);
  const en = Math.min(kareEn, kutuEn / olcek), boy = Math.min(kareBoy, kutuBoy / olcek);
  return { x: (kareEn - en) / 2, y: (kareBoy - boy) / 2, en, boy };
}

const ortayaUzaklik = (x, y, a) => Math.hypot((x - (a.x + a.en / 2)) / a.en, (y - (a.y + a.boy / 2)) / a.boy);

async function yerelOkuyucu() {
  if (!("BarcodeDetector" in globalThis)) return null;
  let var_ = [];
  try { var_ = await BarcodeDetector.getSupportedFormats(); } catch { return null; }
  if (!var_.includes("ean_13")) return null;
  const d = new BarcodeDetector({ formats: YEREL_BICIM.filter(b => var_.includes(b)) });
  return {
    ad: "yerel",
    async oku(video, alan) {
      const bulunan = await d.detect(video), cikti = [];
      for (const b of bulunan) {
        const k = b.boundingBox, x = k.x + k.width / 2, y = k.y + k.height / 2;
        if (x < alan.x || x > alan.x + alan.en || y < alan.y || y > alan.y + alan.boy) continue; // ekranda görünmeyen barkodu sayma
        cikti.push({ kod: b.rawValue, uzaklik: ortayaUzaklik(x, y, alan), x: (x - alan.x) / alan.en, y: (y - alan.y) / alan.boy, en: Math.max(k.width, k.height) / alan.en });
      }
      return cikti.sort((a, b) => a.uzaklik - b.uzaklik);
    },
  };
}

/**
 * Kareyi kasadaki kırmızı ışıklı okuyucu gibi görür: kırmızı ve turuncu zemin beyaza döner, siyah çizgi siyah kalır.
 * Renkli etiket ve kutularda (kırmızı indirim etiketi, turuncu kutu) düz gri görüntüde barkod bulunamıyor. Kareyi yerinde değiştirir.
 */
export function kirmiziKanal(kare) { const d = kare.data; for (let i = 0; i < d.length; i += 4) d[i + 1] = d[i + 2] = d[i]; return kare; }

async function zxingOkuyucu() {
  const { readBarcodes, prepareZXingModule } = await import("./kutuphane/zxing-wasm/reader/index.js");
  const wasm = new URL("./kutuphane/zxing-wasm/reader/zxing_reader.wasm", import.meta.url).href;
  await prepareZXingModule({ overrides: { locateFile: (yol, onek) => (yol.endsWith(".wasm") ? wasm : onek + yol) }, fireImmediately: true });
  const tuval = document.createElement("canvas"), cizim = tuval.getContext("2d", { willReadFrequently: true });
  const secenek = { formats: ZXING_BICIM, tryHarder: true, tryRotate: true, tryInvert: false, tryDownscale: true, maxNumberOfSymbols: 4, textMode: "Plain" };
  let sira = 0;
  return {
    ad: "zxing",
    /** hepsi: karedeki bütün barkodlar, tam çözünürlükte (sayım). duz: kırmızı kanala çevirmeden */
    async oku(video, alan, { hepsi = false, duz } = {}) {
      const olcek = Math.min(1, (hepsi ? 2200 : 1600) / alan.en), en = Math.max(1, Math.round(alan.en * olcek)), boy = Math.max(1, Math.round(alan.boy * olcek));
      if (tuval.width !== en || tuval.height !== boy) { tuval.width = en; tuval.height = boy; }
      cizim.drawImage(video, alan.x, alan.y, alan.en, alan.boy, 0, 0, en, boy);
      // her dört kareden biri olduğu gibi: mavi/yeşil zeminli etiket kırmızı kanalda kararır
      const kare = cizim.getImageData(0, 0, en, boy), bulunan = await readBarcodes(duz ?? sira++ % 4 === 3 ? kare : kirmiziKanal(kare), hepsi ? { ...secenek, maxNumberOfSymbols: 60, tryDownscale: false } : secenek);
      const tam = { x: 0, y: 0, en, boy };
      return bulunan.filter(b => b.isValid && b.text).map(b => {
        const p = b.position, x = (p.topLeft.x + p.topRight.x + p.bottomLeft.x + p.bottomRight.x) / 4, y = (p.topLeft.y + p.topRight.y + p.bottomLeft.y + p.bottomRight.y) / 4;
        return { kod: b.text, uzaklik: ortayaUzaklik(x, y, tam), x: x / en, y: y / boy, en: Math.hypot(p.topRight.x - p.topLeft.x, p.topRight.y - p.topLeft.y) / en };
      }).sort((a, b) => a.uzaklik - b.uzaklik);
    },
  };
}

/** Kaynağın bir parçası, yazı okumaya uygun boyda gri tuval olarak. */
export function kareKes(kaynak, alan, kirmizi) {
  const t = document.createElement("canvas"), en = 1300; t.width = en; t.height = Math.round(en * alan.boy / alan.en);
  const c = t.getContext("2d", { willReadFrequently: true }); c.imageSmoothingQuality = "high"; c.drawImage(kaynak, alan.x, alan.y, alan.en, alan.boy, 0, 0, t.width, t.height);
  if (kirmizi) c.putImageData(kirmiziKanal(c.getImageData(0, 0, t.width, t.height)), 0, 0);
  return t;
}

/** Telefonun kendi kamerasıyla çekilen fotoğraftan barkod: { kod ("" = bulunamadı), tuval } */
export async function fotoOku(dosya) {
  const resim = await createImageBitmap(dosya), okuyucu = await zxingOkuyucu(), t = document.createElement("canvas");
  const olcek = Math.min(1, 2600 / Math.max(resim.width, resim.height));
  t.width = Math.round(resim.width * olcek); t.height = Math.round(resim.height * olcek); t.getContext("2d").drawImage(resim, 0, 0, t.width, t.height); resim.close?.();
  for (const oran of [1, 0.65, 0.4]) for (const kay of oran === 1 ? [0] : [0, -1, 1]) { // tamamı, sonra ortası, üstü, altı
    const en = t.width * oran, boy = t.height * oran, alan = { x: (t.width - en) / 2, y: (t.height - boy) / 2 * (1 + kay), en, boy };
    for (let i = 0; i < 4; i++) { const b = await okuyucu.oku(t, alan); if (b.length) return { kod: b[0].kod, tuval: t }; }
  }
  return { kod: "", tuval: t };
}

/** zorla = "zxing" ise telefonun kendi okuyucusu atlanır (deneme için). */
export async function okuyucuKur(zorla) {
  return (zorla === "zxing" ? null : await yerelOkuyucu()) ?? (await zxingOkuyucu());
}

export function kameraHataMetni(h) {
  if (!globalThis.isSecureContext) return "Kamera yalnız güvenli (https) adreste açılır. Barkodu elle yazabilirsin.";
  switch (h?.name) {
    case "NotAllowedError": case "SecurityError": return "Kamera izni verilmedi. Tarayıcı ayarından bu sayfaya kamera izni ver, sonra 'Kamerayı aç'a dokun.";
    case "NotFoundError": case "OverconstrainedError": return "Bu cihazda kamera bulunamadı. Barkodu elle yazabilirsin.";
    case "NotReadableError": case "AbortError": return "Kamera açılamadı; başka bir uygulamada açık olabilir. Onu kapatıp 'Kamerayı aç'a dokun.";
    default: return "Kamera açılamadı" + (h?.message ? " (" + h.message + ")" : "") + ". Barkodu elle yazabilirsin.";
  }
}

const kucukKamera = () => { try { return localStorage["etiket.kucukKamera"] === "1"; } catch { return false; } };
const anaEkrandan = () => navigator.standalone === true || !!globalThis.matchMedia?.("(display-mode: standalone)").matches;
const bekle = ms => new Promise(c => setTimeout(c, ms));

/**
 * Kamerayı açık tutar ve gördüğü barkodları bildirir.
 * bulundu(kodlar, an): kodlar ortaya en yakından uzağa sıralı [{kod, uzaklik}].
 * durum({acik, okuyucu, isik, yakin, hata, asama}): ekrana yansıtmak için.
 *
 * iPhone'da izin, görüntü başlatma ya da okuyucu yükleme bazen ne biter ne hata verir. Bu yüzden hiçbir adım sessizce beklemez:
 * uzarsa yazı çıkar ve `ac({ zorla: true })` (düğme) takılan denemeyi bırakıp baştan dener. `gunluk` hangi adımda kaldığını tutar.
 */
export class Tarayici {
  constructor(video, { bulundu, durum, zorla } = {}) { this.video = video; this.bulundu = bulundu; this.bildirim = durum ?? (() => {}); this.zorla = zorla; this.akis = null; this.okuyucu = null; this.istek = false; this.kilit = null; this.aciliyor = null; this.deneme = 0; this.sonHata = ""; this.gunluk = []; }

  durum(d) { if (d.hata) this.sonHata = d.hata; this.bildirim(d.acik || d.asama ? d : { ...d, hata: this.sonHata }); }
  #yaz(ne) { this.gunluk.push(((performance.now() - this.t0) / 1000).toFixed(1) + " sn " + ne); if (this.gunluk.length > 12) this.gunluk.shift(); }

  ac({ zorla = false, tekrar = false } = {}) {
    this.istek = true;
    if (this.akis) { this.video.play().catch(() => {}); return Promise.resolve(); }
    if (this.aciliyor && !zorla) return this.aciliyor;
    const no = ++this.deneme;
    return (this.aciliyor = this.#ac(no, tekrar).finally(() => { if (this.deneme === no) this.aciliyor = null; }));
  }

  async #ac(no, tekrar) {
    const gecerli = () => no === this.deneme;
    this.t0 = performance.now(); this.gunluk = []; this.sonHata = "";
    let uzadi;
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error("tarayıcı kamerayı desteklemiyor"), { name: "Desteklenmiyor" });
      this.durum({ acik: false, asama: "Kamera açılıyor. İzin sorarsa 'İzin Ver'e dokun." }); this.#yaz("izin istendi");
      const okuyucu = this.okuyucu ? Promise.resolve(this.okuyucu) : okuyucuKur(this.zorla);
      okuyucu.catch(() => {});
      uzadi = setTimeout(() => { if (gecerli() && !this.akis) { this.#yaz("cevap yok"); this.durum({ acik: false, hata: "Kamera cevap vermedi. 'Kamerayı aç'a yeniden dokun ya da 'Fotoğrafla okut'u kullan." }); } }, 10000);
      // küçük yazı (Ürün Kodu) ve küçük barkod için baştan yüksek çözünürlük; bu telefonda görüntü gelmediyse bir daha istenmez
      const kucuk = tekrar || kucukKamera();
      const akis = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, ...(kucuk ? { width: { ideal: 1920 }, height: { ideal: 1080 } } : { width: { ideal: 3840 }, height: { ideal: 2160 } }) } });
      clearTimeout(uzadi);
      if (!gecerli() || !this.istek) { akis.getTracks().forEach(t => t.stop()); return; }
      const iz = akis.getVideoTracks()[0], v = this.video;
      this.#yaz("izin verildi" + (iz.muted ? " (görüntü kapalı)" : ""));
      this.akis = akis; this.yetenek = {}; this.isikAcik = false; this.yakinAcik = false;
      iz.addEventListener("ended", () => { if (this.akis !== akis) return; this.#yaz("kamera kesildi"); this.#birak(); this.durum({ acik: false, hata: "Kamera kesildi. 'Kamerayı aç'a dokun." }); });
      this.#bildir(); // önce kutu görünsün: gizli görüntüyü iPhone başlatmayabilir
      v.muted = true; v.playsInline = true; v.srcObject = akis;
      v.play().then(() => this.#yaz("görüntü başladı"), h => this.#yaz("görüntü başlamadı: " + h?.name)); // beklenmez
      setTimeout(() => {
        if (this.akis !== akis) return; if (v.readyState >= 2) { if (tekrar && this.buyukDustu) { try { localStorage["etiket.kucukKamera"] = "1"; } catch { /* saklanamadı */ } } return; } // yüksek çözünürlük görüntü vermedi ama düşüğü verdi: bu telefonda bir daha istenmez
        // iPhone'un bilinen hatası (WebKit 252465, 273938): ana ekrandan açılan uygulamada kamera bağlanır ama kare gelmez; Safari'de çalışır.
        const gunluk = this.gunluk; this.#yaz("görüntü gelmedi" + (iz.muted ? " (kapalı)" : "")); this.#birak();
        if (!tekrar) { this.buyukDustu = !kucuk; this.ac({ zorla: true, tekrar: true }); this.gunluk = gunluk.concat(this.gunluk); return; }
        this.durum({ acik: false, hata: anaEkrandan() ? "iPhone kamerayı ana ekrandaki uygulamaya vermiyor (Apple'ın bilinen hatası). 'Fotoğrafla okut'u kullan ya da siteyi Safari'den aç." : "Kamera görüntü vermiyor. 'Fotoğrafla okut'u kullan ya da telefonu yeniden başlat." });
      }, 3500);
      const y = iz.getCapabilities?.() ?? {};
      this.yetenek = { isik: !!y.torch, yakin: y.zoom && y.zoom.max >= 1.8 ? Math.min(2, y.zoom.max) : 0 };
      this.#ekranAcik();
      try { this.okuyucu = await okuyucu; } catch (h) { throw Object.assign(new Error("barkod okuyucu yüklenemedi: " + (h?.message ?? h)), { name: "Okuyucu" }); }
      this.#yaz("okuyucu hazır");
      if (this.akis !== akis) return;
      this.#bildir();
      this.#dongu(akis);
    } catch (h) {
      clearTimeout(uzadi); this.#yaz("hata: " + (h?.name ?? h));
      if (gecerli()) { this.#birak(); this.durum({ acik: false, hata: kameraHataMetni(h) }); }
    }
  }

  async #dongu(akis) {
    const v = this.video;
    while (this.akis === akis) {
      let bulunan = [];
      if (!document.hidden && v.readyState >= 2 && v.videoWidth) {
        try { bulunan = await this.okuyucu.oku(v, gorunenAlan(v.videoWidth, v.videoHeight, v.clientWidth, v.clientHeight), { hepsi: this.hepsi }); } catch { /* tek kare okunamadı: sonraki kareye geç */ }
        if (this.akis !== akis) return;
        if (bulunan.length || this.hepsi) this.bulundu?.(bulunan, performance.now());
      }
      await bekle(this.hepsi ? 25 : bulunan.length ? 110 : 60);
    }
  }

  #bildir() { this.durum({ acik: !!this.akis, okuyucu: this.okuyucu?.ad, isik: this.yetenek?.isik ? this.isikAcik : null, yakin: this.yetenek?.yakin ? this.yakinAcik : null }); }
  #birak() { if (this.akis) { this.deneme++; this.aciliyor = null; } this.akis?.getTracks().forEach(t => t.stop()); this.akis = null; this.video.srcObject = null; this.kilit?.release?.().catch(() => {}); this.kilit = null; }
  async #ekranAcik() { try { this.kilit = await navigator.wakeLock?.request("screen"); } catch { /* ekran kilidi desteklenmiyor: sorun değil */ } }

  /** Ekranda görünen kare, yazı okumak için. Kırmızı kanal: renkli etikette yazı daha net. */
  kare(kirmizi, yer) {
    const v = this.video; if (!this.akis || !v.videoWidth) return null; let a = gorunenAlan(v.videoWidth, v.videoHeight, v.clientWidth, v.clientHeight);
    if (yer) { const e = yer.en * a.en, cx = a.x + yer.x * a.en, cy = a.y + yer.y * a.boy, x = Math.max(0, cx - 2.9 * e), y = Math.max(0, cy - 1.6 * e), en = Math.min(v.videoWidth, cx + 0.8 * e) - x, boy = Math.min(v.videoHeight, cy + 0.4 * e) - y; if (en > 80 && boy > 40) a = { x, y, en, boy }; } // kutu etiketi: Ürün Kodu barkodun solunda ve üstünde, küçük yazı büyütülür
    return kareKes(v, a, kirmizi);
  }

  /** Sayfa arka plana gidince kamerayı bırakır; geri gelince `ac()` yeniden açar. */
  kapat({ gecici = false } = {}) { if (!gecici) this.istek = false; this.#birak(); this.durum({ acik: false }); }

  /** Sayım: karedeki bütün barkodlar okunur. Kameranın ayarı DEĞİŞTİRİLMEZ: çözünürlük istemek iPhone'da görüntüyü kesebiliyor. */
  toplu(ac) { this.hepsi = ac; }

  async isik(ac) { try { await this.akis?.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: ac }] }); this.isikAcik = ac; } catch { /* bu kamerada ışık yok */ } this.#bildir(); }
  async yakin(ac) { try { await this.akis?.getVideoTracks()[0].applyConstraints({ advanced: [{ zoom: ac ? this.yetenek.yakin : 1 }] }); this.yakinAcik = ac; } catch { /* yakınlaştırma yok */ } this.#bildir(); }
}
