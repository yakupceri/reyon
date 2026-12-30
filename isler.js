// RPT (eksik numara isteme), iade ve transfer toplama, depo yeri, sayım: hesap ve yazı kısmı.
// Ekran uygulama.js'te. Hem sayfada hem "node test.mjs" içinde çalışır.
//
// YAZIM KURALI (bu dosyada uygulanmaya başlandı, ayrıntısı TEKNIK.md'de):
// her satırda tek iş, klasik for döngüsü, açık adlar, her işlevin üstünde ne yaptığını anlatan açıklama.
// Excel okuyan üç işlev (katalogCikar, hedefCikar, stokCikar) henüz eski sıkışık yazımda; sırada.
import { sutunBul, duz, genericSade, barkodSade, bizimMi, BIZIM_TIP } from "./oku.js";

export const BEDEN = {
  kadin: ["35", "36", "37", "38", "39", "40", "41", "42"],
  erkek: ["39", "40", "41", "42", "43", "44", "45", "46", "47"],
  cocuk: ["19", "20", "21", "22", "23", "24", "25", "26", "27", "28", "29", "30", "31", "32", "33", "34", "35", "36", "37", "38", "39"],
  tekstil: ["XS", "S", "M", "L", "XL", "XXL", "3XL"],
};
const hucre = (r, j) => (j == null || j < 0 ? "" : String(r[j] ?? "").trim());
const rakam = h => String(h ?? "").replace(/\.0+$/, "").replace(/\D/g, "");

/** Yüklenen Excel'deki bütün ürünlerin adı (yalnız bizim tipimiz değil): { generic: [ad, beden grubu] }. Öteki işlerde ürün adı göstermek için. */
export function katalogCikar(satirlar, s) {
  const gj = s.generic ?? (s.yalnizGeneric ? s.barkod : null), k = {}; if (gj == null) return k;
  const bd = s.baslik.map(duz), grup = bd.indexOf("urun grubu"), ana = bd.indexOf("urun ana grubu");
  for (const r of satirlar.slice(s.basSatir)) {
    const g = genericSade(rakam(r[gj])); if (!g || k[g]) continue;
    const a = duz(hucre(r, ana)), b = duz(hucre(r, grup));
    k[g] = [[hucre(r, s.marka), hucre(r, s.ad)].filter(Boolean).join(" "), /tekstil/.test(a) ? "tekstil" : /cocuk|bebek/.test(b) ? "cocuk" : /kadin/.test(b) ? "kadin" : /erkek/.test(b) ? "erkek" : ""];
  }
  return k;
}

/** Değer yoksa (undefined ya da null) yedeği verir. */
function yoksa(deger, yedek) {
  if (deger === undefined || deger === null) {
    return yedek;
  }
  return deger;
}

// ---------- RPT ----------
// RPT listesi şöyle tutulur: [{ no, ad, beden: { "40": 2 } }]
// no = Generic No; bilinmiyorsa barkod.

/** RPT listesinin kopyasını çıkarır: asıl liste değişmesin diye. */
function rptKopyala(liste) {
  const kopya = [];
  for (let i = 0; i < liste.length; i++) {
    const urun = Object.assign({}, liste[i]);
    urun.beden = Object.assign({}, liste[i].beden);
    kopya.push(urun);
  }
  return kopya;
}

/**
 * Listeye bir numara ekler (kac = 1) ya da geri alır (kac = -1). Yeni listeyi döndürür, eskisine dokunmaz.
 * Numarası kalmayan ürün listeden düşer.
 */
export function rptEkle(liste, urun, beden, kac = 1) {
  const no = urun.no;
  let ad = urun.ad;
  if (ad === undefined) {
    ad = "";
  }

  const yeni = rptKopyala(liste);

  // ürün listede var mı?
  let kayit = null;
  for (let i = 0; i < yeni.length; i++) {
    if (yeni[i].no === no) {
      kayit = yeni[i];
      break;
    }
  }

  if (kayit === null) {
    if (kac < 0) {
      return yeni; // olmayan üründen numara geri alınmaz
    }
    kayit = { no: no, ad: ad, beden: {} };
    yeni.unshift(kayit); // en son eklenen en üstte dursun
  }
  if (!kayit.ad) {
    kayit.ad = ad;
  }

  const adet = yoksa(kayit.beden[beden], 0) + kac;
  if (adet > 0) {
    kayit.beden[beden] = adet;
  } else {
    delete kayit.beden[beden];
  }

  const sonuc = [];
  for (let i = 0; i < yeni.length; i++) {
    if (Object.keys(yeni[i].beden).length > 0) {
      sonuc.push(yeni[i]);
    }
  }
  return sonuc;
}

/** Numaraları sıralamak için: 38 < 39 < ... ; XS, S, M gibi bedenler rakamlardan sonra gelir. */
function sira(beden) {
  const sayi = Number(beden);
  if (Number.isFinite(sayi)) {
    return sayi;
  }
  return 100 + BEDEN.tekstil.indexOf(beden);
}

function bedenKarsilastir(a, b) {
  return sira(a) - sira(b);
}

/** Ürünün istenen numaraları, küçükten büyüğe. */
export function bedenler(urun) {
  return Object.keys(urun.beden).sort(bedenKarsilastir);
}

/** Listedeki toplam çift sayısı. */
export function rptAdet(liste) {
  let toplam = 0;
  for (let i = 0; i < liste.length; i++) {
    const adetler = Object.values(liste[i].beden);
    for (let j = 0; j < adetler.length; j++) {
      toplam = toplam + adetler[j];
    }
  }
  return toplam;
}

/** "40, 41 x2" gibi: numaralar, birden çok istenen "x adet" ile. */
export function bedenYazi(urun) {
  const parcalar = [];
  const numaralar = bedenler(urun);
  for (let i = 0; i < numaralar.length; i++) {
    const numara = numaralar[i];
    const adet = urun.beden[numara];
    if (adet > 1) {
      parcalar.push(numara + " x" + adet);
    } else {
      parcalar.push(numara);
    }
  }
  return parcalar.join(", ");
}

/** Paylaşılacak yazı. */
export function rptMetni(liste, tarih = "") {
  const satirlar = ["RPT listesi: " + rptAdet(liste) + " adet", tarih, ""];
  for (let i = 0; i < liste.length; i++) {
    const urun = liste[i];
    let satir = urun.no + ": " + bedenYazi(urun);
    if (urun.ad) {
      satir = urun.ad + "\n" + satir;
    }
    satirlar.push(satir);
  }
  return satirlar.join("\n");
}

/** Excel'e gidecek tablo: her numara bir satır. */
export function rptTablo(liste) {
  const tablo = [["No", "Ürün", "Numara", "Adet"]];
  for (let i = 0; i < liste.length; i++) {
    const urun = liste[i];
    const numaralar = bedenler(urun);
    for (let j = 0; j < numaralar.length; j++) {
      tablo.push([urun.no, urun.ad, numaralar[j], urun.beden[numaralar[j]]]);
    }
  }
  return tablo;
}

// ---------- iade / transfer toplama
/**
 * İstenen ürünler. Dönen: { hedef: { no: { ad, istenen (null = adet yazmıyor, hepsi), beden: "38, 39 x2" } }, barkod: { barkod: no }, tipDisi, barkodlu }
 * no = Generic No; listede yoksa barkod. Aynı ürünün satırları toplanır.
 */
export function hedefCikar(satirlar) {
  const s = sutunBul(satirlar); if (s.barkod == null) throw new Error("Listede barkod ya da Generic No sütunu bulamadım.");
  const adetJ = s.baslik.findIndex(h => /\b(adet|miktar|qty|quantity)\b/.test(duz(h)));
  let veri = satirlar.slice(s.basSatir), tipDisi = 0;
  if (s.listeTipi != null) { const b = veri.filter(r => bizimMi(r[s.listeTipi])); if (!b.length) throw new Error("Liste tipi " + BIZIM_TIP + " olan satır yok."); tipDisi = veri.length - b.length; veri = b; }
  const hedef = {}, barkod = {};
  for (const r of veri) {
    const bk = barkodSade(rakam(r[s.barkod])), g = s.yalnizGeneric ? genericSade(bk) : s.generic != null ? genericSade(rakam(r[s.generic])) : "", no = g || bk; if (!no) continue;
    if (!s.yalnizGeneric && bk) barkod[bk] = no;
    const x = (hedef[no] ??= { ad: [hucre(r, s.marka), hucre(r, s.ad)].filter(Boolean).join(" "), istenen: adetJ < 0 ? null : 0, bedenler: {} }), n = adetJ < 0 ? 1 : Number(rakam(r[adetJ])) || 0, b = hucre(r, s.beden);
    if (adetJ >= 0) x.istenen += n; if (b) x.bedenler[b] = (x.bedenler[b] ?? 0) + n;
  }
  if (!Object.keys(hedef).length) throw new Error("Listede okunabilir ürün yok.");
  for (const x of Object.values(hedef)) { x.beden = Object.entries(x.bedenler).sort((a, b) => sira(a[0]) - sira(b[0])).map(([b, n]) => b + (adetJ >= 0 && n > 1 ? " x" + n : "")).join(", "); delete x.bedenler; }
  return { hedef, barkod, tipDisi, barkodlu: Object.keys(barkod).length > 0 };
}
// okutma listesi şöyle tutulur: [{ no, ad, koli }] ; her okutma bir çift.

/** Bu üründen şimdiye kadar kaç çift ayrıldı? */
export function ayrilan(okutma, no) {
  let adet = 0;
  for (let i = 0; i < okutma.length; i++) {
    if (okutma[i].no === no) {
      adet = adet + 1;
    }
  }
  return adet;
}

/**
 * Ürün okutulunca ne denmeli (okutma listeye eklenmeden önce sorulur):
 * "ayir" = ayır, "fazla" = istenen adet dolmuş, "kalsin" = listede yok.
 * hedef null ise liste yüklenmemiştir, her şey ayrılır.
 */
export function karar(hedef, okutma, no) {
  if (!hedef) {
    return "ayir";
  }
  const istenen = hedef[no];
  if (!istenen) {
    return "kalsin";
  }
  if (istenen.istenen != null && ayrilan(okutma, no) >= istenen.istenen) {
    return "fazla";
  }
  return "ayir";
}

/** Daha tamamlanmamış ürünler. Adet yazmayan listede hiç ayrılmamış olanlar eksik sayılır. */
export function eksikler(hedef, okutma) {
  const sonuc = [];
  const hedefler = yoksa(hedef, {});
  const nolar = Object.keys(hedefler);
  for (let i = 0; i < nolar.length; i++) {
    const no = nolar[i];
    const urun = Object.assign({ no: no }, hedefler[no], { ayrilan: ayrilan(okutma, no) });
    let eksik;
    if (urun.istenen == null) {
      eksik = urun.ayrilan === 0;
    } else {
      eksik = urun.ayrilan < urun.istenen;
    }
    if (eksik) {
      sonuc.push(urun);
    }
  }
  return sonuc;
}

/** Okutulanları koli koli toplar: [{ koli, adet, urun: [{ no, ad, adet }] }], koli numarasına göre sıralı. */
export function koliler(okutma) {
  const liste = [];
  for (let i = 0; i < okutma.length; i++) {
    const okunan = okutma[i];

    // bu okutmanın kolisi listede var mı?
    let koli = null;
    for (let j = 0; j < liste.length; j++) {
      if (liste[j].koli === okunan.koli) {
        koli = liste[j];
        break;
      }
    }
    if (koli === null) {
      koli = { koli: okunan.koli, adet: 0, urun: [] };
      liste.push(koli);
    }

    // kolide bu ürün var mı?
    let urun = null;
    for (let j = 0; j < koli.urun.length; j++) {
      if (koli.urun[j].no === okunan.no) {
        urun = koli.urun[j];
        break;
      }
    }
    if (urun === null) {
      urun = { no: okunan.no, ad: okunan.ad, adet: 0 };
      koli.urun.push(urun);
    }

    urun.adet = urun.adet + 1;
    koli.adet = koli.adet + 1;
  }

  liste.sort(function (a, b) {
    return a.koli - b.koli;
  });
  return liste;
}

/** Paylaşılacak yazı: koli koli ürünler, altında eksikler (en çok 200 satır). */
export function toplaMetni(baslik, hedef, okutma, tarih = "") {
  const satirlar = [baslik + ": " + okutma.length + " çift", tarih];

  const koliListesi = koliler(okutma);
  for (let i = 0; i < koliListesi.length; i++) {
    const koli = koliListesi[i];
    satirlar.push("");
    satirlar.push("Koli " + koli.koli + " (" + koli.adet + " çift)");
    for (let j = 0; j < koli.urun.length; j++) {
      const urun = koli.urun[j];
      let satir = urun.no + "  " + urun.adet + " adet";
      if (urun.ad) {
        satir = satir + "  " + urun.ad;
      }
      satirlar.push(satir);
    }
  }

  const eksik = eksikler(hedef, okutma);
  if (eksik.length > 0) {
    satirlar.push("");
    satirlar.push("Bulunamayan / eksik: " + eksik.length + " ürün");
    for (let i = 0; i < eksik.length && i < 200; i++) {
      const urun = eksik[i];
      let satir = urun.no;
      if (urun.istenen != null) {
        satir = satir + "  " + urun.ayrilan + " / " + urun.istenen;
      }
      if (urun.ad) {
        satir = satir + "  " + urun.ad;
      }
      satirlar.push(satir);
    }
  }
  return satirlar.join("\n");
}

/** Excel'e gidecek tablo. */
export function toplaTablo(okutma) {
  const tablo = [["Koli", "No", "Ürün", "Adet"]];
  const koliListesi = koliler(okutma);
  for (let i = 0; i < koliListesi.length; i++) {
    const koli = koliListesi[i];
    for (let j = 0; j < koli.urun.length; j++) {
      const urun = koli.urun[j];
      tablo.push([koli.koli, urun.no, urun.ad, urun.adet]);
    }
  }
  return tablo;
}

// ---------- stok: hangi numaradan kaç adet
const BEDEN_BASLIK = /^((1[5-9]|[2-4]\d|5[0-2])( 5)?|xs|s|m|l|xl|xxl|2xl|3xl)$/;
/**
 * Stok listesi. İki düzeni de okur: her satırda bir numara (Generic, Numara, Stok) ya da numaralar sütun sütun (Generic, 36, 37, 38…).
 * Dönen: { stok: { no: { "41": 2 } }, barkod: { barkod: [no, "41"] }, magaza }
 * Listede birden çok mağaza varsa ve hangisi olduğu verilmediyse hata.magazalar ile sorar: bütün mağazaları toplayıp yanlış adet göstermez.
 */
export function stokCikar(satirlar, magaza = "") {
  const s = sutunBul(satirlar); if (s.barkod == null) throw new Error("Listede barkod ya da Generic No sütunu bulamadım.");
  const bd = s.baslik.map(duz), adetJ = bd.findIndex(h => /\b(stok|stock|adet|miktar|mevcut|qty|quantity)\b/.test(h) && !/grub|grup|kod|no\b/.test(h));
  const bedenJ = s.beden >= 0 ? s.beden : bd.findIndex(h => /\b(numara|beden|size)\b/.test(h)), genis = bd.map((h, j) => j).filter(j => BEDEN_BASLIK.test(bd[j]));
  if (genis.length < 3 && (adetJ < 0 || bedenJ < 0)) throw new Error("Bu listede " + (bedenJ < 0 ? "numara (beden)" : "stok adedi") + " sütunu bulamadım. Başlıklar: " + s.baslik.filter(Boolean).slice(0, 12).join(", ") + ".");
  let veri = satirlar.slice(s.basSatir); const magJ = bd.findIndex(h => /\b(magaza\w*|sube\w*|uretim yeri|store)\b/.test(h));
  if (magJ >= 0) {
    const adlar = [...new Set(veri.map(r => hucre(r, magJ)).filter(Boolean))];
    if (adlar.length > 1) { if (!adlar.includes(magaza)) throw Object.assign(new Error("Listede birden çok mağaza var. Sizinkini seç."), { magazalar: adlar.sort((a, b) => a.localeCompare(b, "tr")) }); veri = veri.filter(r => hucre(r, magJ) === magaza); }
  }
  const stok = {}, barkod = {}, ekle = (no, b, h) => { const n = Number(String(h ?? "").trim().replace(",", ".")); if (b && Number.isFinite(n) && String(h ?? "").trim() !== "") (stok[no] ??= {})[b] = (stok[no][b] ?? 0) + n; };
  const sade = b => b.replace(/\.0+$/, "").replace(",", ".").toLocaleUpperCase("tr");
  for (const r of veri) {
    const bk = barkodSade(rakam(r[s.barkod])), g = s.yalnizGeneric ? genericSade(bk) : s.generic != null ? genericSade(rakam(r[s.generic])) : "", no = g || bk; if (!no) continue;
    if (genis.length >= 3) { for (const j of genis) ekle(no, sade(s.baslik[j]), r[j]); if (!s.yalnizGeneric && bk) barkod[bk] = [no, ""]; }
    else { const b = sade(hucre(r, bedenJ)); ekle(no, b, r[adetJ]); if (!s.yalnizGeneric && bk) barkod[bk] = [no, b]; }
  }
  if (!Object.keys(stok).length) throw new Error("Listede okunabilir stok satırı yok.");
  return { stok, barkod, magaza };
}
/** Karta yazılacak sıralı numaralar: [["41", 2]]. Sıfır ve eksi adet 0 sayılır (numara var ama stokta yok). */
export function stokSatir(bedenAdet) {
  const satirlar = [];
  const numaralar = Object.keys(yoksa(bedenAdet, {}));
  for (let i = 0; i < numaralar.length; i++) {
    const adet = bedenAdet[numaralar[i]];
    satirlar.push([numaralar[i], Math.max(0, adet)]);
  }
  satirlar.sort(function (a, b) {
    return sira(a[0]) - sira(b[0]);
  });
  return satirlar;
}

// ---------- Excel'in açtığı CSV ----------

// satır sonu, sekme gibi görünmeyen işaretler: ürün adı yeni hücre ya da yeni satır açamasın
const GORUNMEYEN = /[\x00-\x1f\x7f\u{85}\u{2028}\u{2029}]+/gu;
// baştaki boşluklardan sonra = + - @ gelirse Excel bunu formül sanıp çalıştırabilir
const FORMUL_BASI = /^\s*[=+\-@\u{FF1D}\u{FF0B}\u{FF0D}\u{FF20}]/u;

/** Tabloyu (satırların dizisi) Excel'in açtığı yazıya çevirir. Her hücre tırnak içindedir. */
export function csvYaz(tablo) {
  const satirlar = [];
  for (let i = 0; i < tablo.length; i++) {
    const hucreler = [];
    for (let j = 0; j < tablo[i].length; j++) {
      let yazi = String(yoksa(tablo[i][j], ""));
      yazi = yazi.replace(GORUNMEYEN, " ");
      if (FORMUL_BASI.test(yazi)) {
        yazi = "'" + yazi; // başına ' konunca Excel düz yazı sayar
      }
      yazi = yazi.replace(/"/g, '""');
      hucreler.push('"' + yazi + '"');
    }
    satirlar.push(hucreler.join(";"));
  }
  // baştaki işaret (BOM) Türkçe harflerin Excel'de doğru görünmesi için
  return "\u{FEFF}" + satirlar.join("\r\n") + "\r\n";
}

// ---------- depo yeri ----------
// Depo şöyle tutulur: { raf: "seçili rafın adı", raflar: { "Sol 1": { no: { ad, kac } } } }
// no = Generic No; bilinmiyorsa barkod.

export function depoBos() {
  return { raf: "", raflar: {} };
}

/** Deponun kopyası: asıl kayıt değişmesin diye. */
function depoKopyala(depo) {
  return JSON.parse(JSON.stringify(depo));
}

/** Rafa bir kutu yazar. Yeni depoyu döndürür. */
export function depoEkle(depo, raf, no, ad = "") {
  const yeni = depoKopyala(depo);
  if (!yeni.raflar[raf]) {
    yeni.raflar[raf] = {};
  }
  if (!yeni.raflar[raf][no]) {
    yeni.raflar[raf][no] = { ad: ad, kac: 0 };
  }
  const kayit = yeni.raflar[raf][no];
  kayit.kac = kayit.kac + 1;
  if (!kayit.ad) {
    kayit.ad = ad;
  }
  return yeni;
}

/** Raftan bir kutu düşer; hepsi = true ise o ürünün bütün kutularını siler. Yeni depoyu döndürür. */
export function depoCikar(depo, raf, no, hepsi = false) {
  const yeni = depoKopyala(depo);
  const rafKaydi = yeni.raflar[raf];
  if (!rafKaydi || !rafKaydi[no]) {
    return yeni;
  }
  if (hepsi) {
    delete rafKaydi[no];
    return yeni;
  }
  rafKaydi[no].kac = rafKaydi[no].kac - 1;
  if (rafKaydi[no].kac < 1) {
    delete rafKaydi[no];
  }
  return yeni;
}

function eslemeYok() {
  return undefined;
}

/**
 * Ürün hangi raflarda, kaç kutu: [{ raf, kac }].
 * esle(barkod) barkodun Generic No'sunu verir: rafa barkodla yazılmış kutu, ürün sonradan tanınınca da bulunur.
 */
export function depoBul(depo, no, esle = eslemeYok) {
  const sonuc = [];
  const rafAdlari = Object.keys(depo.raflar);
  for (let i = 0; i < rafAdlari.length; i++) {
    const raf = rafAdlari[i];
    const kayitlar = depo.raflar[raf];
    const nolar = Object.keys(kayitlar);
    let kac = 0;
    for (let j = 0; j < nolar.length; j++) {
      if (nolar[j] === no || esle(nolar[j]) === no) {
        kac = kac + kayitlar[nolar[j]].kac;
      }
    }
    if (kac) {
      sonuc.push({ raf: raf, kac: kac });
    }
  }
  return sonuc;
}

/** Depoda yazılı toplam kutu. */
export function depoAdet(depo) {
  let toplam = 0;
  const raflar = Object.values(depo.raflar);
  for (let i = 0; i < raflar.length; i++) {
    const kayitlar = Object.values(raflar[i]);
    for (let j = 0; j < kayitlar.length; j++) {
      toplam = toplam + kayitlar[j].kac;
    }
  }
  return toplam;
}

/** Excel'e gidecek tablo. */
export function depoTablo(depo) {
  const tablo = [["Raf", "No", "Ürün", "Kutu"]];
  const rafAdlari = Object.keys(depo.raflar);
  for (let i = 0; i < rafAdlari.length; i++) {
    const raf = rafAdlari[i];
    const nolar = Object.keys(depo.raflar[raf]);
    for (let j = 0; j < nolar.length; j++) {
      const kayit = depo.raflar[raf][nolar[j]];
      tablo.push([raf, nolar[j], kayit.ad, kayit.kac]);
    }
  }
  return tablo;
}

/** Paylaşılacak yazı: raf raf kutular. */
export function depoMetni(depo, tarih = "") {
  const satirlar = ["Depo yeri: " + depoAdet(depo) + " kutu", tarih];
  const rafAdlari = Object.keys(depo.raflar);
  for (let i = 0; i < rafAdlari.length; i++) {
    const raf = rafAdlari[i];
    satirlar.push("");
    satirlar.push(raf);
    const nolar = Object.keys(depo.raflar[raf]);
    for (let j = 0; j < nolar.length; j++) {
      const kayit = depo.raflar[raf][nolar[j]];
      let satir = nolar[j] + "  " + kayit.kac + " kutu";
      if (kayit.ad) {
        satir = satir + "  " + kayit.ad;
      }
      satirlar.push(satir);
    }
  }
  return satirlar.join("\n");
}

// ---------- sayım ----------
// Sayım şöyle tutulur: { MDO150: { adet, an, kodlar: { barkod: kaç kutu } } }

// raf kodu: harf ya da rakamla başlar ve biter, arada boşluk . _ / - olabilir, en çok 20 işaret
const RAF_KODU = /^[A-Z0-9](?:[A-Z0-9 ._\/-]{0,18}[A-Z0-9])$/;
const URUN_BARKODU = /^\d{8,14}$/;

/** Raf barkodundaki kod: "mdo150 " -> "MDO150". Ürün barkodu (8-14 rakam) raf sayılmaz, "" döner. */
export function rafKodu(ham) {
  const kod = String(yoksa(ham, "")).trim().toUpperCase().replace(/\s+/g, " ");
  if (URUN_BARKODU.test(kod)) {
    return "";
  }
  if (!RAF_KODU.test(kod)) {
    return "";
  }
  return kod;
}

/** Rafları ada göre sıralar; MDO20, MDO150'den önce gelir. Dönen: [[kod, kayıt], ...] */
function rafSirala(raflar) {
  const liste = Object.entries(raflar);
  liste.sort(function (a, b) {
    return a[0].localeCompare(b[0], "tr", { numeric: true });
  });
  return liste;
}

/** Bütün raflardaki toplam kutu. */
export function sayimAdet(raflar) {
  let toplam = 0;
  const kayitlar = Object.values(raflar);
  for (let i = 0; i < kayitlar.length; i++) {
    toplam = toplam + kayitlar[i].adet;
  }
  return toplam;
}

function bilgiYok() {
  return {};
}

/**
 * Excel'e gidecek tablo: raf raf, barkod barkod.
 * bilgi(barkod) -> { no, ad, beden } ; ürün tanınmıyorsa boş nesne.
 * Kameranın saymadığı, elle eklenen (ya da düşülen) kutular ayrı satırda yazar.
 */
export function sayimTablo(raflar, bilgi = bilgiYok) {
  const tablo = [["Raf", "Barkod", "Generic", "Ürün", "Numara", "Adet", "Saat"]];
  const sirali = rafSirala(raflar);
  for (let i = 0; i < sirali.length; i++) {
    const raf = sirali[i][0];
    const kayit = sirali[i][1];
    const kodlar = yoksa(kayit.kodlar, {});
    const barkodlar = Object.keys(kodlar);

    let barkodluToplam = 0;
    for (let j = 0; j < barkodlar.length; j++) {
      const barkod = barkodlar[j];
      const urun = bilgi(barkod);
      tablo.push([raf, barkod, yoksa(urun.no, ""), yoksa(urun.ad, ""), yoksa(urun.beden, ""), kodlar[barkod], kayit.an]);
      barkodluToplam = barkodluToplam + kodlar[barkod];
    }

    const elle = kayit.adet - barkodluToplam;
    if (elle !== 0 || barkodlar.length === 0) {
      let aciklama = "";
      if (barkodlar.length > 0) {
        aciklama = "Elle eklenen";
      }
      tablo.push([raf, "", "", aciklama, "", elle, kayit.an]);
    }
  }
  tablo.push(["Toplam", "", "", "", "", sayimAdet(raflar), ""]);
  return tablo;
}

/** Paylaşılacak yazı. */
export function sayimMetni(raflar, tarih = "") {
  const satirlar = ["Sayım: " + Object.keys(raflar).length + " raf, " + sayimAdet(raflar) + " kutu", tarih, ""];
  const sirali = rafSirala(raflar);
  for (let i = 0; i < sirali.length; i++) {
    satirlar.push(sirali[i][0] + ": " + sirali[i][1].adet);
  }
  return satirlar.join("\n");
}

/** Ekrandaki liste için sıralı raflar. */
export const sayimSatir = rafSirala;
