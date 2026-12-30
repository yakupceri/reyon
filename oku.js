// Fiyat revize listesini (Excel .xlsx ya da .csv) tarayıcının içinde okur. Kütüphane yok, internet yok:
// dosya telefondan dışarı çıkmaz. Hem sayfada hem `node test.mjs` içinde çalışır.
// Çıktı: satırlar (dizi dizisi, hepsi yazı).

/** Barkod karşılaştırması: yalnız rakamlar, baştaki sıfırlar atılır (Excel sıfırı yutar, okuyucu yutmaz). */
export function barkodSade(s) {
  const r = String(s ?? "").replace(/\D/g, "").replace(/^0+/, "");
  return r.length >= 6 ? r : "";
}

/** "1.299,90", "1299.9", "1 299,90 TL" -> 1299.9 ; okunamazsa null. */
export function fiyatOku(s) {
  let t = String(s ?? "").replace(/[^\d.,-]/g, "");
  if (!t || !/\d/.test(t)) return null;
  // Excel küsuratı bazen böyle saklar: 2249.9899999999998 (= 2249,99). Binlik noktası sanılmasın.
  if (/^\d+[.,]\d{4,}$/.test(t)) return Math.round(Number(t.replace(",", ".")) * 100) / 100;
  const v = t.lastIndexOf(","), n = t.lastIndexOf(".");
  if (v >= 0 && n >= 0) t = v > n ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
  else if (v >= 0) t = /,\d{1,2}$/.test(t) ? t.replace(",", ".") : t.replace(/,/g, "");
  else if (n >= 0 && !/\.\d{1,2}$/.test(t)) t = t.replace(/\./g, "");
  const x = Number(t);
  return Number.isFinite(x) ? x : null;
}

export function fiyatYaz(x) {
  if (x == null) return "";
  const [tam, kurus] = x.toFixed(2).split(".");
  return tam.replace(/\B(?=(\d{3})+(?!\d))/g, ".") + (kurus === "00" ? "" : "," + kurus) + " TL";
}

export function csvOku(metin) {
  const ilk = metin.split(/\r?\n/, 1)[0] || "";
  const ayrac = [";", "\t", ","].sort((a, b) => ilk.split(b).length - ilk.split(a).length)[0];
  const satirlar = []; let satir = [], hucre = "", tirnak = false;
  for (let i = 0; i < metin.length; i++) {
    const c = metin[i];
    if (tirnak) { if (c === '"') { if (metin[i + 1] === '"') { hucre += '"'; i++; } else tirnak = false; } else hucre += c; }
    else if (c === '"') tirnak = true;
    else if (c === ayrac) { satir.push(hucre); hucre = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && metin[i + 1] === "\n") i++; satir.push(hucre); satirlar.push(satir); satir = []; hucre = ""; }
    else hucre += c;
  }
  if (hucre || satir.length) { satir.push(hucre); satirlar.push(satir); }
  return satirlar.filter(s => s.some(h => h.trim()));
}

const xmlCoz = s => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, "&");

/** Sıkıştırılmış parçayı açar. Dosyanın kendi yazdığı boya güvenmez: açılan gerçek bayt `butce`yi aşarsa durur (bozuk ya da kötü niyetli dosya telefonu kilitlemesin). */
async function ac(parca, yontem, butce) {
  const harca = n => { butce.kalan -= n; if (butce.kalan < 0) throw new Error("Dosya çok büyük."); };
  if (yontem === 0) { harca(parca.length); return parca; }
  if (yontem !== 8) throw new Error("Dosya açılamadı (bilinmeyen sıkıştırma).");
  const okur = new Blob([parca]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader(), parcalar = [];
  let toplam = 0;
  try {
    for (;;) { const { done, value } = await okur.read(); if (done) break; harca(value.length); toplam += value.length; parcalar.push(value); }
  } catch (h) { okur.cancel().catch(() => {}); throw h?.message === "Dosya çok büyük." ? h : new Error("Dosya açılamadı (bozuk olabilir)."); }
  const cikti = new Uint8Array(toplam); let p = 0;
  for (const x of parcalar) { cikti.set(x, p); p += x.length; }
  return cikti;
}

/** .xlsx içindeki dosyalar: ad -> metin (yalnız istenenler). Zip dizini sondan okunur. */
async function zipOku(bayt, istenen) {
  const g = new DataView(bayt.buffer, bayt.byteOffset, bayt.byteLength);
  let son = -1;
  for (let i = bayt.length - 22; i >= Math.max(0, bayt.length - 70000); i--) if (g.getUint32(i, true) === 0x06054b50) { son = i; break; }
  if (son < 0) throw new Error("Bu bir Excel dosyası değil.");
  const adet = g.getUint16(son + 10, true); let p = g.getUint32(son + 16, true); const cikti = {}, butce = { kalan: 150_000_000 };
  for (let k = 0; k < adet && p + 46 <= bayt.length; k++) {
    if (g.getUint32(p, true) !== 0x02014b50) break;
    const yontem = g.getUint16(p + 10, true), boy = g.getUint32(p + 20, true), acik = g.getUint32(p + 24, true);
    const adBoy = g.getUint16(p + 28, true), ek = g.getUint16(p + 30, true), yorum = g.getUint16(p + 32, true), yer = g.getUint32(p + 42, true);
    const ad = new TextDecoder().decode(bayt.subarray(p + 46, p + 46 + adBoy));
    if (istenen(ad)) {
      if (acik > 150_000_000) throw new Error("Dosya çok büyük.");
      const veriYer = yer + 30 + g.getUint16(yer + 26, true) + g.getUint16(yer + 28, true);
      cikti[ad] = new TextDecoder().decode(await ac(bayt.subarray(veriYer, veriYer + boy), yontem, butce));
    }
    p += 46 + adBoy + ek + yorum;
  }
  return cikti;
}

const sutunNo = harf => [...harf].reduce((t, c) => t * 26 + c.charCodeAt(0) - 64, 0) - 1;

/** İçinde satır olan ilk sayfanın satırları. */
export async function xlsxOku(bayt) {
  const d = await zipOku(bayt, a => a === "xl/sharedStrings.xml" || /^xl\/worksheets\/sheet\d+\.xml$/.test(a));
  const sayfalar = Object.keys(d).filter(a => a.startsWith("xl/worksheets/")).sort((a, b) => parseInt(a.match(/\d+/)[0]) - parseInt(b.match(/\d+/)[0]));
  if (!sayfalar.length) throw new Error("Dosyada sayfa bulunamadı.");
  const ortak = [...(d["xl/sharedStrings.xml"] || "").matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => [...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(t => xmlCoz(t[1])).join(""));
  for (const sayfa of sayfalar) { const satirlar = sayfaSatirlari(d[sayfa], ortak); if (satirlar.length) return satirlar; }
  return [];
}

function sayfaSatirlari(xml, ortak) {
  const satirlar = [];
  for (const s of xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const satir = [];
    for (const c of s[1].matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = /r="([A-Z]{1,3})\d+"/.exec(c[1]), tur = /t="(\w+)"/.exec(c[1])?.[1], ic = c[2] || "";
      const v = /<v>([\s\S]*?)<\/v>/.exec(ic)?.[1] ?? "";
      let deger = tur === "s" ? ortak[+v] ?? "" : tur === "inlineStr" ? [...ic.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(t => xmlCoz(t[1])).join("") : xmlCoz(v);
      // Excel uzun barkodu 8.69E+12 gibi yazabilir: tam sayıya çevir
      if (!tur && /^\d+(\.\d+)?E\+\d+$/i.test(deger)) deger = BigInt(Math.round(Number(deger))).toString();
      const i = ref ? sutunNo(ref[1]) : satir.length;
      if (i > 16383) continue; // Excel'in son sütunu XFD; ötesi bozuk dosyadır
      while (satir.length < i) satir.push("");
      satir[i] = deger;
    }
    if (satir.some(h => String(h).trim())) satirlar.push(satir);
  }
  return satirlar;
}

/** Başlık karşılaştırması için: küçük harf, Türkçe harfler sade, işaretler boşluk. "YENİ FİYAT (TL)" -> "yeni fiyat tl" */
export const duz = s => String(s ?? "").toLocaleLowerCase("tr").replace(/ı/g, "i").replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ş/g, "s").replace(/ö/g, "o").replace(/ç/g, "c").replace(/[^a-z0-9]+/g, " ").trim();

/** Generic No: rafta 9 rakam; kutu etiketinde sonuna numarayı gösteren 3 rakam eklenir (12 rakam). İlk 9'u modeldir. */
export const genericSade = h => { const k = barkodSade(h); return k.length === 12 ? k.slice(0, 9) : k; };
const hucreSade = h => String(h ?? "").replace(/\.0+$/, "").replace(/[\s'"=]/g, "");
const barkodGibi = h => /^\d{8,14}$/.test(hucreSade(h));
const kodGibi = h => /^\d{6,20}$/.test(hucreSade(h));
const BASLIK = {
  barkod: /\b(barkod\w*|barcode|ean\w*|gtin|upc)\b/,
  fiyat: /fiyat|price|psf|^satis$|etiket|tutar|pesin/, // yalnız "satis" değil: "Satış Org" fiyat değildir
  model: /\b(model\w*|urun adi|malzeme adi|tanim\w*|aciklama\w*|description|name|isim)\b/,
  marka: /^(marka|brand)$/,
  taksit: /taksit|vadeli/,
  generic: /\b(generic|generik|jenerik)\b|^urun kodu\b|\bproduct code\b/,
  listeTipi: /liste(si)?\s*tip(i)?\b|\blist type\b/,
  beden: /^(numara|beden|size|ayak no)\b/,
  yeni: /\b(yeni|new|revize|guncel|indirimli|kampanya\w*|son)\b/,
  eski: /\b(eski|old|once|onceki|mevcut|ilk|liste)\b/,
  ad: /\b(urun\w*|ad|adi|model\w*|tanim\w*|aciklama\w*|description|name|isim|malzeme\w*)\b/,
};
const TUR_SOZ = /\b(indirim\w*|revize\w*)\b/, SEZON_SOZ = /\b(sezon\w*|outlet)\b/;
const buyuk = h => { const t = String(h ?? "").trim().toLocaleUpperCase("tr"); return t.length > 14 ? t.slice(0, 13) + "…" : t; };
/** Listedeki yazıyı ekranda gösterilecek kısa söze çevirir: "indirimli fiyat" -> "İNDİRİM". Tanımadığını olduğu gibi (büyük harfle) bırakır. */
export const turYaz = h => { const d = duz(h); return /\bindirim/.test(d) ? "İNDİRİM" : /\brevize/.test(d) ? "REVİZE" : buyuk(h); };
export const sezonYaz = h => { const d = duz(h); return /\boutlet\b/.test(d) ? "OUTLET" : /^sezon\w*$/.test(d) ? "SEZON" : buyuk(h); };
/** Excel'de bütün mağaza gruplarının satırları olabilir; "Liste Tipi" bu olanlar bizim, gerisi yüklenirken elenir. */
export let BIZIM_TIP = "81";

/**
 * Mağazanın liste tipini değiştirir (başka mağaza aynı Excel'i yükleyebilsin diye).
 * Yalnız 1-4 rakam kabul eder; baştaki sıfırlar atılır. Geçersizse eski tip kalır.
 */
export function tipAyarla(deger) {
  let yazi = String(deger ?? "").trim();
  yazi = yazi.replace(/^0+/, "");
  const gecerli = /^\d{1,4}$/.test(yazi);
  if (!gecerli) {
    return false;
  }
  BIZIM_TIP = yazi;
  return true;
}
/** "81", 81.0, "081", "81 - Mağaza" -> bizim */
export const bizimMi = h => duz(h).split(" ").some(p => p.replace(/^0+/, "") === BIZIM_TIP);
export const sutunHarfi = j => { let s = ""; for (let n = j + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };

/**
 * Hangi sütun ne? Önce başlık adına, sonra içeriğe bakar. Hata vermez; bulamadığını `eksik` içinde söyler.
 * secim = { barkod, ad, eski, yeni, tur, sezon }: elle seçilen sütun numaraları. Verilmeyen kendisi bulunur, null "yok" demektir.
 * Dönen: { barkod, ad, eski, yeni, tur, sezon, basSatir, baslik, en, eksik: ["barkod" | "fiyat"], tahmin }
 *   tur: hücrelerinde "indirim" / "revize" yazan sütun. sezon: hücrelerinde "sezon" / "outlet" yazan (ya da başlığı öyle olan) sütun.
 *   taksitEski / taksitYeni: taksitli fiyat sütunları (raf etiketinde peşinin yanında ikinci fiyat); peşin fiyatla karıştırılmaz.
 *   generic: raf etiketinde yazan "Generic No" sütunu (yalnız başlıktan bulunur). yalnizGeneric: listede barkod yok, anahtar Generic No.
 *   tahmin: fiyat sütunları başlıktan değil içerikten bulunduysa true (kullanıcıya sorulmalı).
 */
export function sutunBul(satirlar, secim = {}) {
  const en = satirlar.reduce((t, s) => Math.max(t, s.length), 0); // yayma (...) büyük listede yığını taşırır
  const say = (f, bas = 0) => Array.from({ length: en }, (_, j) => satirlar.slice(bas).reduce((t, s) => t + (f(String(s[j] ?? "")) ? 1 : 0), 0));
  let b = secim.barkod ?? null, basSatir = -1, yalnizGeneric = false;
  // "Ürün kodu" başlığının altında 13 rakamlı barkod da olabilir: o zaman Generic No sayma
  const genericGibi = j => { const k = satirlar.map(s => hucreSade(s[j])).filter(h => /^\d{6,14}$/.test(h)); return k.length > 0 && k.filter(h => h.length >= 13).length < k.length / 2; };
  let generic = secim.generic;
  if (generic === undefined) { generic = null; for (const s of satirlar.slice(0, 15)) { const j = s.findIndex(h => BASLIK.generic.test(duz(h))); if (j >= 0 && genericGibi(j)) { generic = j; break; } } }
  if (b == null) {
    // Generic No da 9 rakam: barkod sanılmasın. Eşitlikte 13–14 rakamlı (gerçek barkod) sütun öne geçer.
    const uzun = say(h => /^\d{13,14}$/.test(hucreSade(h))), bSay = say(barkodGibi).map((n, j) => (j === generic ? 0 : n + uzun[j] / 2)), enCok = Math.max(0, ...bSay);
    if (enCok === 0 && generic != null && satirlar.some(s => kodGibi(s[generic]))) { b = generic; yalnizGeneric = true; }
    else if (enCok > 0) {
      b = bSay.indexOf(enCok);
      basSatir = satirlar.findIndex(s => barkodGibi(s[b]));
      const ust = basSatir > 0 ? satirlar[basSatir - 1].map(duz) : [];
      const adli = ust.findIndex((h, j) => BASLIK.barkod.test(h) && bSay[j] > 0);
      if (adli >= 0 && adli !== b) { b = adli; basSatir = satirlar.findIndex(s => barkodGibi(s[b])); }
    } else {
      // 8–14 rakamlı sütun yok: başlığında "barkod" yazan ve altında en az 6 rakamlı kod olan sütun
      for (let i = 0; i < Math.min(satirlar.length, 15) && b == null; i++) {
        const j = satirlar[i].findIndex(h => BASLIK.barkod.test(duz(h)));
        if (j >= 0 && satirlar.slice(i + 1).some(s => kodGibi(s[j]))) b = j;
      }
    }
  }
  if (b != null && basSatir < 0) basSatir = satirlar.findIndex(s => kodGibi(s[b]));
  if (b == null || basSatir < 0) return { barkod: null, ad: null, eski: null, yeni: null, tur: null, sezon: null, taksitEski: null, taksitYeni: null, generic: null, yalnizGeneric: false, listeTipi: null, basSatir: 0, baslik: satirlar[0]?.map(String) ?? [], en, eksik: ["barkod"], tahmin: false };

  const baslik = basSatir > 0 ? satirlar[basSatir - 1].map(h => String(h ?? "").trim()) : [];
  const bd = baslik.map(duz), veri = satirlar.length - basSatir;
  const sayi = say(h => fiyatOku(h) != null && !barkodGibi(h), basSatir), yazi = say(h => /[a-zçğıöşü]{3}/i.test(h), basSatir);
  const dolu = j => j !== b && sayi[j] > 0;

  // taksitli fiyatlar ayrı tutulur ("taksit sayısı" fiyat değildir)
  const taksitler = bd.map((h, j) => j).filter(j => j !== generic && BASLIK.taksit.test(bd[j]) && !/sayi|adet/.test(bd[j]));
  const taksitDolu = taksitler.filter(dolu);
  let taksitYeni = secim.taksitYeni, taksitEski = secim.taksitEski;
  if (taksitYeni === undefined) taksitYeni = taksitDolu.find(j => j !== taksitEski && BASLIK.yeni.test(bd[j])) ?? [...taksitDolu].reverse().find(j => j !== taksitEski && !BASLIK.eski.test(bd[j])) ?? null;
  if (taksitEski === undefined) taksitEski = taksitDolu.find(j => j !== taksitYeni && BASLIK.eski.test(bd[j])) ?? taksitDolu.find(j => j !== taksitYeni) ?? null;
  let listeTipi = secim.listeTipi;
  if (listeTipi === undefined) { const j = bd.findIndex((h, k) => k !== b && BASLIK.listeTipi.test(h)); listeTipi = j >= 0 ? j : null; }
  const baska = j => j === generic || j === listeTipi || BASLIK.listeTipi.test(bd[j] || "") || j === taksitYeni || j === taksitEski || BASLIK.taksit.test(bd[j] || "");

  let fiyatlar = [], tahmin = false;
  for (let j = 0; j < en; j++) if (dolu(j) && !baska(j) && (BASLIK.fiyat.test(bd[j] || "") || (BASLIK.yeni.test(bd[j] || "") && sayi[j] >= veri * 0.6))) fiyatlar.push(j);
  if (!fiyatlar.length) {
    // Başlık yardımcı olmadı: çoğu sayı olan sütunlar. Hepsi 60'tan küçük tam sayıysa (numara, adet) fiyat sayma.
    const kucuk = j => satirlar.slice(basSatir).every(s => { const x = fiyatOku(s[j]); return x == null || (Number.isInteger(x) && x <= 60); });
    for (let j = 0; j < en; j++) if (dolu(j) && !baska(j) && sayi[j] >= veri * 0.6 && yazi[j] < veri * 0.3 && !kucuk(j)) fiyatlar.push(j);
    tahmin = fiyatlar.length > 0;
  }
  let yeni = secim.yeni, eski = secim.eski;
  if (yeni === undefined) yeni = fiyatlar.find(j => j !== eski && BASLIK.yeni.test(bd[j] || "")) ?? [...fiyatlar].reverse().find(j => j !== eski && !BASLIK.eski.test(bd[j] || "")) ?? null;
  if (eski === undefined) eski = fiyatlar.find(j => j !== yeni && BASLIK.eski.test(bd[j] || "")) ?? fiyatlar.find(j => j !== yeni) ?? null;
  if (secim.yeni !== undefined || secim.eski !== undefined) tahmin = false;

  // İndirim mi revize mi, sezon mu outlet mi: hücrelerin en az yarısında bu sözler geçen sütun (ürün adı sütunu sayılmaz).
  const azSoz = (h, soz) => { const d = duz(h); return d.split(" ").length <= 2 && soz.test(d); };
  const turSay = say(h => azSoz(h, TUR_SOZ), basSatir), sezonSay = say(h => azSoz(h, SEZON_SOZ), basSatir);
  const kisa = j => satirlar.slice(basSatir).every(s => String(s[j] ?? "").trim().length <= 24);
  const enIyi = (sayim, haric) => { let k = null; for (let j = 0; j < en; j++) if (j !== b && j !== yeni && j !== eski && !baska(j) && !haric.includes(j) && kisa(j) && sayim[j] >= Math.max(1, veri * 0.5) && (k == null || sayim[j] > sayim[k])) k = j; return k; };
  let tur = secim.tur, sezon = secim.sezon;
  if (tur === undefined) tur = enIyi(turSay, [sezon]);
  if (sezon === undefined) { sezon = enIyi(sezonSay, [tur]); if (sezon == null) { const j = bd.findIndex((h, k) => k !== b && k !== yeni && k !== eski && k !== tur && SEZON_SOZ.test(h) && kisa(k)); sezon = j >= 0 ? j : null; } }

  let ad = secim.ad;
  if (ad === undefined) {
    const aday = j => j !== b && !baska(j) && j !== yeni && j !== eski && j !== tur && j !== sezon && yazi[j] > 0;
    ad = bd.findIndex((h, j) => aday(j) && BASLIK.model.test(h));
    if (ad < 0) ad = bd.findIndex((h, j) => aday(j) && BASLIK.ad.test(h) && !/grub|grup|kod/.test(h));
    if (ad < 0) { ad = null; for (let j = 0; j < en; j++) if (aday(j) && (ad == null || yazi[j] > yazi[ad])) ad = j; }
  }
  return { barkod: b, ad, eski, yeni, tur: tur ?? null, sezon: sezon ?? null, taksitEski, taksitYeni, generic: generic === b ? null : generic, yalnizGeneric, listeTipi, marka: bd.findIndex((h, j) => j !== b && j !== ad && BASLIK.marka.test(h)), beden: bd.findIndex((h, j) => j !== b && j !== ad && BASLIK.beden.test(h)), basSatir, baslik, en, eksik: yeni == null ? ["fiyat"] : [], tahmin };
}

/** Elle seçim ekranı için: her sütunun harfi, başlığı ve ilk dolu örneği. */
export function sutunSecenekleri(satirlar, sutunlar = sutunBul(satirlar)) {
  return Array.from({ length: sutunlar.en }, (_, j) => {
    const ornek = satirlar.slice(sutunlar.barkod == null ? 1 : sutunlar.basSatir).map(s => String(s[j] ?? "").trim()).find(Boolean) ?? "";
    return { no: j, harf: sutunHarfi(j), baslik: sutunlar.baslik[j] || "", ornek: ornek.length > 24 ? ornek.slice(0, 23) + "…" : ornek };
  });
}

/**
 * Satırlardan liste çıkarır. Sütunları `sutunBul` bulur; `secim` ile elle verilebilir.
 * Dönen: { urunler: Map(barkod -> {barkod, ad, eski, yeni}), sutunlar, tekrar, atlanan, eksik }
 * Barkod sütunu yoksa hata verir (hata.eksik = ["barkod"]).
 */
export function listeCikar(satirlar, secim = {}) {
  if (!satirlar.length) throw Object.assign(new Error("Dosyada hiç satır yok."), { eksik: ["satır"] });
  const s = sutunBul(satirlar, secim);
  if (s.barkod == null) throw Object.assign(new Error("Barkod sütunu bulunamadı: listede 8–14 rakamlı barkodların olduğu bir sütun olmalı. Sütunu elle seçebilirsin."), { eksik: ["barkod"] });
  let veri = satirlar.slice(s.basSatir), tipDisi = 0;
  if (s.listeTipi != null) {
    const bizim = veri.filter(r => bizimMi(r[s.listeTipi]));
    if (!bizim.length) {
      const tipler = [...new Set(veri.map(r => String(r[s.listeTipi] ?? "").trim()).filter(Boolean))].slice(0, 6);
      throw Object.assign(new Error(`Liste tipi ${BIZIM_TIP} olan satır yok.${tipler.length ? " Bu listede olanlar: " + tipler.join(", ") + "." : ""} Mağazanın tipi başkaysa ya da sütun yanlışsa 'Diğer sütunlar'dan düzelt; 'Yok' seçersen bütün satırlar alınır.`), { eksik: ["listeTipi"] });
    }
    tipDisi = veri.length - bizim.length; veri = bizim;
  }
  const urunler = new Map(), bd = s.baslik.map(duz), grupJ = bd.indexOf("urun grubu"), klasJ = bd.indexOf("klasman"); let tekrar = 0, atlanan = 0;
  for (const r of veri) {
    const k = barkodSade(hucreSade(r[s.barkod]));
    if (!k) { atlanan++; continue; }
    if (urunler.has(k)) tekrar++;
    urunler.set(k, { barkod: k, ad: [s.marka >= 0 ? r[s.marka] : "", s.ad != null ? r[s.ad] : ""].map(h => String(h ?? "").trim()).filter(Boolean).join(" "), eski: s.eski != null ? fiyatOku(r[s.eski]) : null, yeni: s.yeni != null ? fiyatOku(r[s.yeni]) : null,
      ...(s.tur != null && { tur: turYaz(r[s.tur]) }), ...(s.sezon != null && { sezon: sezonYaz(r[s.sezon]) }),
      ...(s.taksitEski != null && { taksitEski: fiyatOku(r[s.taksitEski]) }), ...(s.taksitYeni != null && { taksitYeni: fiyatOku(r[s.taksitYeni]) }), ...((s.generic ?? (s.yalnizGeneric ? s.barkod : null)) != null && { generic: genericSade(hucreSade(r[s.generic ?? s.barkod])) }),
      ...((grupJ >= 0 || klasJ >= 0) && { cins: cinsYaz(r[grupJ], r[klasJ]) }),
      ...(s.beden >= 0 && { beden: String(r[s.beden] ?? "").trim() }) });
  }
  if (!urunler.size) throw Object.assign(new Error("Seçilen barkod sütununda okunabilir barkod yok."), { eksik: ["barkod"] });
  return { urunler, sutunlar: s, tekrar, atlanan, tipDisi, eksik: s.eksik };
}

/**
 * Etiketi değişecek mi? Yeni fiyat eskisinden farklıysa evet.
 * Eski fiyat yoksa ya da yeni fiyat okunamadıysa da evet: revize listesinde olan ürünü "aynı" diye geçmek, boşuna bakmaktan pahalı.
 */
const fark = (a, b) => a != null && b != null && Math.abs(a - b) > 0.004;
export const degisti = u => u.yeni == null || u.eski == null || fark(u.yeni, u.eski) || fark(u.taksitYeni, u.taksitEski);

/**
 * Etiket numarası: "kaç etiket değişecek" bununla sayılır.
 * Sezon: rafta modelin tek etiketi durur; aynı Generic No'lu numaralar tek etikettir, birini okutmak yeter (fiyatı ayrı numara ayrı etiket).
 * Outlet: etiket kutunun üstünde, her numaranın kendi etiketi var. Hangisi olduğu bilinmiyorsa da ayrı sayılır: erken "hepsi tamam" demektense fazla saymak iyi.
 */
export const cumle = s => (s ? s[0] + s.slice(1).toLocaleLowerCase("tr") : ""); // "İNDİRİM" -> "İndirim"
/**
 * Listede sezon/outlet yazmıyorsa ürün yılından bulur (VARSAYIM; mağazadaki etiketlerle karşılaştırıldı): model adının sonundaki "6PR" 2026 ürünü demek,
 * Generic No da yıla göre büyüyor. En yeni İKİ yıl = SEZON, daha eskiler = OUTLET (26.12.2026: mağazada 5PR ürünün sezonda olduğu görüldü). Yıl kodu olmayan ürüne Generic No'sunun başına göre karar verir.
 * Dönen: { yil, sezon, outlet } ya da null (listede yeterli yıl kodu yok, dokunulmaz).
 */
export function sezonTahmin(urunler, buYil = new Date().getFullYear()) {
  const l = [...urunler], yil = u => { const m = /(?:^|\s)(\d)PR$/.exec((u.ad ?? "").trim()); if (!m) return null; const y = Math.floor(buYil / 10) * 10 + Number(m[1]); return y > buYil + 1 ? y - 10 : y; };
  const say = new Map(), grup = new Map(); let n = 0; for (const u of l) { const y = yil(u); if (y) { n++; say.set(y, (say.get(y) ?? 0) + 1); } }
  if (n < 20) return null; const yeni = Math.max(...[...say].filter(([, k]) => k >= Math.max(5, n * 0.02)).map(([y]) => y)), bas = u => (u.generic?.length === 9 ? u.generic.slice(0, 4) : "");
  for (const u of l) { const y = yil(u), b = bas(u); if (y && b) { const g = grup.get(b) ?? grup.set(b, [0, 0]).get(b); g[0]++; if (y >= yeni - 1) g[1]++; } }
  let sinir = ""; for (const [b, [k, s]] of [...grup].filter(([, g]) => g[0] >= 10).sort((a, b) => (a[0] < b[0] ? 1 : -1))) { if (s * 2 < k) break; sinir = b; }
  const r = { yil: yeni, sezon: 0, outlet: 0 }; for (const u of l) { const y = yil(u), b = bas(u); if (!u.sezon) u.sezon = y ? (y >= yeni - 1 ? "SEZON" : "OUTLET") : b && sinir ? (b >= sinir ? "SEZON" : "OUTLET") : ""; if (u.sezon === "SEZON") r.sezon++; else if (u.sezon === "OUTLET") r.outlet++; }
  return r;
}
export const tekEtiket = u => !!(u.generic && u.sezon && u.sezon !== "OUTLET");
export const etiketNo = u => (tekEtiket(u) ? u.generic + ":" + (u.yeni ?? "") : u.barkod);
export const etiketKodu = u => (tekEtiket(u) || (u.generic && u.generic === genericSade(u.barkod)) ? "Generic " + u.generic : u.barkod);
export const adYaz = u => (u.ad || "Adı yok") + (u.beden && !(u.numara > 1) ? ", " + u.beden + " numara" : "");

/** Değişecek raf etiketleri: her etiketten bir ürün, `numara` = o etikete giren ürün sayısı. */
export function etiketler(urunler) {
  const m = new Map();
  for (const u of urunler.values()) if (degisti(u)) { const k = etiketNo(u), e = m.get(k); if (e) e.numara++; else m.set(k, { ...u, no: k, numara: 1 }); }
  return [...m.values()];
}

/**
 * Değişecek etiket indirim mi, revize mi? Listede yazıyorsa o. Yazmıyorsa fiyata bakılır:
 * düştüyse "İNDİRİM", arttıysa "REVİZE" (VARSAYIM: gerçek kural farklıysa burası değişir). Bilinemiyorsa "".
 */
export const turBul = u => u.tur || (fark(u.yeni, u.eski) ? (u.yeni < u.eski ? "İNDİRİM" : "REVİZE") : fark(u.taksitYeni, u.taksitEski) ? (u.taksitYeni < u.taksitEski ? "İNDİRİM" : "REVİZE") : "");

/** 1299.9 -> { tam: "1.299", kurus: ",90" } ; 349 -> { tam: "349", kurus: "" } (etikette kuruş küçük yazılır) */
export function fiyatParca(x) {
  if (x == null) return { tam: "", kurus: "" };
  const [tam, kurus] = x.toFixed(2).split(".");
  return { tam: tam.replace(/\B(?=(\d{3})+(?!\d))/g, "."), kurus: kurus === "00" ? "" : "," + kurus };
}

/** Okutulmayan değişecek etiketler, paylaşmak için düz yazı. */
export function kalanMetni(urunler, okutulan, { listeAdi = "", tarih = "" } = {}) {
  const hepsi = etiketler(urunler), kalan = hepsi.filter(u => !okutulan.has(u.no));
  const bas = [`Okutulmayan etiketler: ${kalan.length} / ${hepsi.length}`, [listeAdi, tarih].filter(Boolean).join(", ")].filter(Boolean);
  if (!kalan.length) return bas.concat("Hepsi okutuldu.").join("\n");
  const satir = u => [adYaz(u) + ([turBul(u), u.sezon].filter(Boolean).length ? " (" + [turBul(u), u.sezon].filter(Boolean).join(", ") + ")" : ""), etiketKodu(u) + (u.yeni != null ? "  " + (u.eski != null ? fiyatYaz(u.eski) + " → " : "yeni ") + fiyatYaz(u.yeni) : "") + (u.taksitYeni != null ? "  taksitli " + fiyatYaz(u.taksitYeni) : "")].join("\n");
  return bas.concat("", kalan.map(satir).join("\n\n")).join("\n");
}

/** Okutulup değişecek çıkan etiketler, paylaşmak için düz yazı (listede bütün mağazaların ürünü varken "kalan" anlamsız). */
export function bulunanMetni(bulunan, { listeAdi = "", tarih = "" } = {}) {
  return [`Değişecek etiketler: ${bulunan.length}`, [listeAdi, tarih].filter(Boolean).join(", "), "", ...bulunan.map(u => adYaz(u) + "\n" + etiketKodu(u) + "  " + (u.eski != null ? fiyatYaz(u.eski) + " → " : "") + fiyatYaz(u.yeni))].join("\n");
}

/** Elle yazılan ya da telefonun "Metni Tara"sından gelen yazıdaki numara: "Generic No : 900 000 101 004" -> "900000101004" */
export function numaraAyikla(yazi) {
  const t = String(yazi ?? ""), r = t.replace(/\D/g, "");
  if (r.length <= 14) return r;
  return /\d{12,14}|\d{9}/.exec(t.replace(/(\d)[ ]+(?=\d)/g, "$1"))?.[0] ?? "";
}

/** Excel'deki "Erkek" + "KURKLU BOT" -> "erkek kürklü bot". Klasman büyük ve Türkçe harfsiz yazılıyor. */
const KLASMAN = { cizme: "çizme", kurklu: "kürklü", dis: "dış", ust: "üst", ayakkabi: "ayakkabı", grup: "giyim", canta: "çanta" };
export const cinsYaz = (grup, klasman) => [String(grup ?? "").trim().toLocaleLowerCase("tr"), duz(klasman).split(" ").map(k => KLASMAN[k] ?? k).join(" ")].filter(Boolean).join(" ");

/**
 * Taksitli fiyat TAHMİNİ: haftalık listede yazmıyor. Mağazadaki dört etikette de taksitli = peşin x 1,11, kuruşu 99'a tamamlanmış.
 * Ekranda "tahmini" diye gösterilir, etikete BASILMAZ, değişecek/aynı kararına girmez.
 */
export const taksitTahmin = pesin => (pesin > 0 ? Math.floor(pesin * 1.11 + 1e-6) + 0.99 : null);

/** Dosyayı satırlara çevirir (.xlsx ya da .csv). */
export async function dosyaSatirlari(ad, bayt) {
  const xlsx = bayt[0] === 0x50 && bayt[1] === 0x4b;
  if (!xlsx && (/\.xls$/i.test(ad) || (bayt[0] === 0xd0 && bayt[1] === 0xcf))) throw new Error("Eski Excel (.xls) okunamıyor. Excel'de 'Farklı kaydet' ile .xlsx ya da .csv yap.");
  if (xlsx) return xlsxOku(bayt);
  if (bayt[0] === 0xff && bayt[1] === 0xfe) return csvOku(new TextDecoder("utf-16le").decode(bayt).replace(/^\uFEFF/, ""));
  let metin;
  try { metin = new TextDecoder("utf-8", { fatal: true }).decode(bayt); }
  catch { metin = new TextDecoder("windows-1254").decode(bayt); } // Excel'in Türkçe "CSV" kaydı UTF-8 değildir
  return csvOku(metin.replace(/^\uFEFF/, ""));
}

export async function dosyaOku(ad, bayt, secim) {
  return listeCikar(await dosyaSatirlari(ad, bayt), secim);
}
