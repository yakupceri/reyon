// Etiket Kontrol: ekranın davranışı. Liste okuma oku.js'te, kamera tara.js'te.
// Hiçbir veri bu telefondan çıkmaz; tek istisna kullanıcının kendi bastığı "paylaş".
import { dosyaSatirlari, listeCikar, sutunBul, sutunSecenekleri, sutunHarfi, barkodSade, fiyatYaz, fiyatParca, degisti, etiketNo, etiketKodu, etiketler, adYaz, genericSade, taksitTahmin, sezonTahmin, cumle, BIZIM_TIP, tipAyarla, turBul, kalanMetni, bulunanMetni, numaraAyikla } from "./oku.js";
import { Tarayici, Suzgec, Sabit, fotoOku, kareKes, okuyucuKur } from "./tara.js";
import { yaziOkuyucu, numaralar } from "./yazi.js";
import { Sayac, fotoBarkodlari } from "./say.js";
import * as isler from "./isler.js";
import { etiketCiz, tuvalResim, zplYaz, cpclYaz, TUR, pencere, kodYaz, kodOku, yaziciyaCevir, KAFA } from "./etiketbas.js";
import { bluetoothVar, yaziciHazir, yaziciSec, yaziciHatirla, yaziciDene, yazdir, yaziciBilgi } from "./yazici.js";

const $ = id => document.getElementById(id);
const ANAHTAR = { liste: "etiket.liste", okutulan: "etiket.okutulan", ses: "etiket.ses", tanidik: "etiket.tanidik", is: "etiket.is", katalog: "etiket.katalog", rpt: "etiket.rpt", depo: "etiket.depo", sure: "etiket.sure", yazici: "etiket.yazici", bas: "etiket.bas", kagit: "etiket.kagit", sezon: "etiket.sezon", istasyon: "etiket.istasyon", raflar: "etiket.raflar", gecmis: "etiket.gecmis", fiyatlar: "etiket.fiyatlar", stok: "etiket.stok", iade: "etiket.iade", transfer: "etiket.transfer", bedenGrup: "etiket.bedenGrup", tip: "etiket.tip" };
const saklaOku = (a, yoksa) => { try { return JSON.parse(localStorage.getItem(a)) ?? yoksa; } catch { return yoksa; } };
// "Bütün veriyi sil"den sonra sayfa kapanırken hiçbir kayıt geri yazılmasın diye.
let yazmaKapali = false;
const saklaYaz = (a, d) => { if (yazmaKapali) return false; try { localStorage.setItem(a, JSON.stringify(d)); return true; } catch { return false; } };
// Mağazanın liste tipi telefonda saklanır; kayıt yoksa oku.js'teki varsayılan kalır.
tipAyarla(saklaOku(ANAHTAR.tip, BIZIM_TIP));

let liste = null;                    // { ad, urunler: Map, notlar: [] }
let okutulan = new Set();
let hamSatirlar = null, hamAd = "";  // sütunları elle seçebilmek için; yalnız bellekte durur
// Listede barkod yoksa: bir kez Generic No'su yazılan barkod burada kalır, sonraki listelerde de tanınır. { barkod: generic }
let tanidik = saklaOku(ANAHTAR.tanidik, {}), bekleyenBarkod = "";
let sesAcik = saklaOku(ANAHTAR.ses, true);
const suzgec = new Suzgec(), sabit = new Sabit();
let bekleme = saklaOku(ANAHTAR.sure, 1500), dolumSaat = 0; // barkodun üstünde sabit durma süresi (ms); koli ve depoda çok kutu okutulduğu için yarısı
function dolum(oran) { clearTimeout(dolumSaat); $("nisan").style.setProperty("--oran", oran); $("nisan").classList.toggle("tutuyor", oran > 0); if (oran > 0) dolumSaat = setTimeout(() => { sabit.sifirla(); dolum(0); }, 500); }
// Hangi iş açık: "etiket" | "rpt" | "iade" | "transfer". Her işin listesi ayrı saklanır; öğrenilen barkodlar ve ürün adları ortaktır.
const IS_ADI = { etiket: "Etiket değişimi", rpt: "RPT listesi", iade: "İade toplama", transfer: "Transfer toplama", depo: "Depo yeri", sayim: "Sayım" };
let is = "etiket", katalog = saklaOku(ANAHTAR.katalog, {}), rpt = saklaOku(ANAHTAR.rpt, []), depo = saklaOku(ANAHTAR.depo, isler.depoBos()), depoYerlestir = false;
const topla = { iade: saklaOku(ANAHTAR.iade, null), transfer: saklaOku(ANAHTAR.transfer, null) }; // { ad, hedef (null = listesiz), barkod, barkodlu, okutma: [{no, ad, koli}], koli }
// Stok listesi (ayrı Excel): { ad, tarih, magaza, stok: {no: {numara: adet}}, barkod: {barkod: [no, numara]} }
let stok = saklaOku(ANAHTAR.stok, null), stokHam = null;
/** Barkodun Generic No'su: kullanıcının öğrettiği, yoksa stok listesinde yazan. */
const esle = k => tanidik[k] ?? stok?.barkod[k]?.[0];
const hazir = () => (is === "etiket" ? !!liste : is === "rpt" || is === "depo" || is === "sayim" || !!topla[is]);
const sayim = { kamera: 0, elle: 0 };

// ---------- ses ve titreşim ----------
let sesOrtami = null;
// Tarayıcılar (iPhone dahil) ekrana dokunulmadan ses çaldırmaz; uygulama yeniden açılınca bir dokunuş gerekir.
function sesHazirla() {
  try {
    if (!sesOrtami) { sesOrtami = new (window.AudioContext || window.webkitAudioContext)(); sesOrtami.onstatechange = sesNotYaz; }
    if (sesOrtami.state !== "running") sesOrtami.resume().then(sesNotYaz, () => {});
  } catch { /* ses yoksa sessiz çalışır */ }
  sesNotYaz();
}
function sesNotYaz() { $("sesNot").hidden = !(sesAcik && !$("calis").hidden && sesOrtami?.state !== "running"); }
function bip(notalar) {
  if (!sesAcik || sesOrtami?.state !== "running") return;
  const t0 = sesOrtami.currentTime;
  for (const [frekans, bas, sure] of notalar) {
    const o = sesOrtami.createOscillator(), g = sesOrtami.createGain();
    o.type = "square"; o.frequency.value = frekans;
    g.gain.setValueAtTime(0.0001, t0 + bas); g.gain.exponentialRampToValueAtTime(0.25, t0 + bas + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + bas + sure);
    o.connect(g).connect(sesOrtami.destination); o.start(t0 + bas); o.stop(t0 + bas + sure + 0.02);
  }
}
// Kulaktan da ayırt edilsin: değişecek = yükselen çift ses, aynı = tek kısa, yok = tek kalın.
const GERI = {
  degisti: { ses: [[880, 0, 0.09], [1320, 0.11, 0.14]], titresim: [120, 60, 120] },
  ayni: { ses: [[660, 0, 0.07]], titresim: [50] },
  yok: { ses: [[220, 0, 0.12]], titresim: [30, 50, 30] },
  tamam: { ses: [[660, 0, 0.1], [880, 0.12, 0.1], [1320, 0.24, 0.22]], titresim: [80, 60, 80, 60, 200] },
};
function geriBildirim(tur) { bip(GERI[tur].ses); try { navigator.vibrate?.(GERI[tur].titresim); } catch { /* titreşim yok */ } }

// ---------- sayaç, sonuç, kalanlar ----------
function sayilar() {
  const d = etiketler(liste.urunler), yapilan = d.filter(u => okutulan.has(u.no)).length;
  return { degisen: d.length, yapilan, kalan: d.length - yapilan };
}
/** Listede bütün mağaza grubunun ürünleri varsa "kalan" sayılmaz: bulunanlar sayılır. */
const bulunanlar = () => etiketler(liste.urunler).filter(u => okutulan.has(u.no));
function sayaclar() {
  sayaclarYaz(); $("kalanSayi").textContent = (is === "etiket" ? (liste ? (liste.bolge ? sayilar().yapilan : sayilar().kalan) : 0) : is === "sayim" ? Object.keys(raflar).length : is === "depo" ? isler.depoAdet(depo) : is === "rpt" ? isler.rptAdet(rpt) : topla[is]?.okutma.length ?? 0).toLocaleString("tr-TR");
}
function sayaclarYaz() {
  if (is !== "etiket") { isSayac(); return; }
  const s = sayilar(), bitti = !liste.bolge && s.degisen > 0 && s.kalan === 0;
  $("yol").hidden = !!liste.bolge; $("kalanYazi").textContent = $("pKalanBas").textContent = liste.bolge ? "Bulunanlar" : "Kalanlar";
  if (liste.bolge) {
    $("durum").hidden = false; $("tamam").hidden = true;
    $("sKalan").textContent = "Bulunan etiket"; $("sOzet").textContent = s.yapilan.toLocaleString("tr-TR");
    $("paylas").hidden = !s.yapilan; $("paylas").textContent = `${s.yapilan} etiketi paylaş`;
    if (!$("pKalan").hidden) kalanlariYaz();
    return;
  }
  $("durum").hidden = bitti; $("tamam").hidden = !bitti; $("tamam").textContent = bitti ? `Hepsi tamam: ${s.degisen} etiket` : "";
  $("sKalan").textContent = s.degisen ? `${s.kalan} etiket kaldı` : "Değişecek etiket yok";
  $("sOzet").textContent = s.degisen ? `${s.yapilan} / ${s.degisen}` : "";
  $("cubuk").style.width = (s.degisen ? (s.yapilan / s.degisen) * 100 : 0) + "%";
  $("paylas").hidden = s.degisen === 0; $("paylas").textContent = s.kalan ? `Kalan ${s.kalan} etiketi paylaş` : "Sonucu paylaş";
  if (!$("pKalan").hidden) kalanlariYaz();
}
/** Okutulan ya da elle yazılan numara: önce barkod, yoksa raf etiketindeki Generic No. */
function bul(k) {
  if (!liste.generic) { liste.generic = new Map(); for (const u of liste.urunler.values()) if (u.generic && (!liste.generic.has(u.generic) || (degisti(u) && !degisti(liste.generic.get(u.generic))))) liste.generic.set(u.generic, u); }
  if (liste.yalnizGeneric && esle(k)) return liste.generic.get(esle(k));
  return liste.urunler.get(k) ?? liste.generic.get(k) ?? (k.length === 12 ? liste.generic.get(genericSade(k)) : undefined);
}
/** Kartın altındaki stok tablosu: üstte numaralar, altında adetler; çok numara varsa eşit bölünmüş iki tablo. barkod verilirse okutulan kutunun numarası işaretlenir. Stok listesi yoksa yükleme düğmesi. */
function stokYaz(kutu, no, barkod = "") {
  const b = stok && isler.stokSatir(stok.stok[no]); kutu.hidden = !stok && (kutu.id !== "stok" || $("sonuc").dataset.durum === "yok"); if (kutu.hidden) return;
  if (!stok) { const d = eleman("button", "Yükle"), p = eleman("p", ""); d.addEventListener("click", () => { stokDonus = sonGosterilen; stokEkrani(); }); p.className = "stokYok"; p.append(eleman("span", "Stok listesi yüklü değil"), d); kutu.replaceChildren(p); return; }
  const bu = stok.barkod[barkod]?.[1], bas = eleman("p", ""), ad = eleman("span", "Stok"); bas.className = "stokBas"; ad.append(eleman("small", stok.tarih + " listesi")); bas.append(ad, eleman("span", b.length ? b.reduce((t, [, a]) => t + a, 0) + " adet" : "Listede yok"));
  const enCok = b.length <= 6 ? b.length : Math.min(6, Math.ceil(b.length / Math.ceil(b.length / 6))), tablolar = [];
  for (let i = 0; i < b.length; i += enCok) {
    const t = document.createElement("table"), ust = t.createTHead().insertRow(), alt = t.createTBody().insertRow(), bolum = b.slice(i, i + enCok), baslik = (satir, yazi, kapsam) => { const h = eleman("th", yazi); h.scope = kapsam; satir.append(h); return h; };
    baslik(ust, "Numara", "row"); baslik(alt, "Adet", "row"); for (let j = 0; j < enCok; j++) { const x = bolum[j], h = baslik(ust, x?.[0] ?? "", "col"), d = alt.insertCell(); if (!x) continue; d.textContent = x[1] || "yok"; if (!x[1]) d.className = "yok"; if (x[0] === bu) { h.className = "bu"; h.setAttribute("aria-current", "true"); } }
    tablolar.push(t);
  }
  kutu.replaceChildren(bas, ...tablolar);
}
const eleman = (ad, yazi) => { const e = document.createElement(ad); e.textContent = yazi; return e; };
function kalanlariYaz() {
  if (is !== "etiket") { isListeYaz(); return; }
  const l = liste.bolge ? bulunanlar() : etiketler(liste.urunler).filter(u => !okutulan.has(u.no)), ul = $("kalanlar");
  ul.replaceChildren(...l.slice(0, 300).map(u => {
    const li = document.createElement("li"), tur = turBul(u), alt = eleman("span", [cumle(u.sezon), tur === "İNDİRİM" ? "" : cumle(tur), etiketKodu(u)].filter(Boolean).join(", ")), ek = [u.numara > 1 ? u.numara + " numara" : "", u.taksitYeni != null ? "taksitli " + fiyatYaz(u.taksitYeni) : ""].filter(Boolean).join(", ");
    alt.append(eleman("i", u.yeni != null ? fiyatYaz(u.yeni) : ""));
    li.append(eleman("b", adYaz(u)), alt); if (ek) li.append(eleman("span", ek[0].toUpperCase() + ek.slice(1)));
    return li;
  }));
  if (!l.length) ul.append(eleman("li", liste.bolge ? "Henüz değişecek etiket okutmadın." : "Kalan yok."));
  if (l.length > 300) ul.append(eleman("li", `ve ${l.length - 300} etiket daha (paylaşınca hepsi gelir)`));
}
/** Etiketi doldurur. durum: "degisti" | "ayni" | "yok" | "bos" */
function sonucYaz(durum, { u = {}, kod = "", not = "" } = {}) {
  basHata("");
  if (durum === "bos") { $("stok").hidden = true; $("yer").textContent = ""; basAday = null; basYaz(); }
  const s = $("sonuc"), tur = durum === "degisti" ? turBul(u) : "", fiyat = durum === "degisti" ? u.yeni : durum === "ayni" ? u.yeni ?? u.eski : null;
  s.dataset.durum = durum; s.dataset.tur = tur === "İNDİRİM" ? "indirim" : tur ? "diger" : "";
  const taksit = durum === "degisti" ? u.taksitYeni : durum === "ayni" ? u.taksitYeni ?? u.taksitEski : null, taksitEski = durum === "degisti" ? u.taksitEski : null;
  const tahmin = taksit == null && liste?.bolge && fiyat != null ? taksitTahmin(fiyat) : null;
  $("taksit").hidden = taksit == null && tahmin == null; $("taksitNot").textContent = tahmin != null ? "(tahmini)" : ""; $("taksitEski").textContent = taksit != null && taksitEski != null && taksitEski !== taksit ? fiyatYaz(taksitEski) : ""; $("taksitYeni").textContent = fiyatYaz(taksit ?? tahmin);
  $("pesin").hidden = fiyat == null; $("pesinYazi").textContent = u.eski != null && u.eski !== u.yeni && durum === "degisti" ? "Eski" : ""; 
  $("karar").textContent = { degisti: "Etiket değişecek", ayni: "Fiyat değişimi yok", yok: "Listede yok", bos: "" }[durum];
  $("ad").textContent = durum === "yok" || durum === "bos" ? "" : [adYaz(u), u.cins].filter(Boolean).join(", "); $("tur").textContent = cumle(tur); $("sezon").textContent = cumle(u.sezon); $("sezon").hidden = !u.sezon; $("serit").hidden = !tur && !u.sezon;
  $("eski").textContent = durum === "degisti" && u.eski != null && u.eski !== u.yeni ? fiyatYaz(u.eski) : "";
  const p = fiyatParca(fiyat); $("yeni").hidden = fiyat == null; $("yeniTam").textContent = p.tam; $("yeniKurus").textContent = p.kurus;
  // yaklaşık genişlik (em): uzun fiyat etikete sığsın diye yazı boyu buna göre küçülür
  $("yeni").style.setProperty("--en", ([...p.tam].reduce((t, c) => t + (c === "." ? 0.28 : 0.6), 0) + (p.kurus ? 0.72 : 0.4)).toFixed(2));
  $("pesin").dataset.uzun = String(u.eski >= 10000); $("oran").replaceChildren(...(durum === "degisti" && u.eski > 0 && u.yeni != null && u.yeni < u.eski ? ["%" + Math.round((1 - u.yeni / u.eski) * 100), eleman("span", " indirim")] : [])); // etikette yazan "indirim oranı"
  $("not").textContent = not; $("kod").textContent = kod;
  $("orta").scrollTop = 0;
  s.classList.remove("yeniGeldi"); void s.offsetWidth; if (durum !== "bos") s.classList.add("yeniGeldi");
}

// ---------- etiketteki numarayı yazıdan okuma (yalnız öneri; kullanıcı onaylar) ----------
let aramaNo = 0, fotoTuval = null;
const genericler = () => { if (liste) bul(""); return new Set([...(liste?.generic.keys() ?? []), ...Object.keys(katalog), ...Object.keys(topla[is]?.hedef ?? {}).filter(g => g.length === 9), ...Object.values(tanidik)]); };
const onEkler = () => { const e = new Set([...genericler()].map(g => g.slice(0, 3))); return e.size ? e : new Set(["100", "101", "102", "103"]); };
/** kareAl(i): i. denemede okunacak tuval. Aynı numara iki kez okununca (ya da denemeler bitince en çok okunan) önerilir. */
/** Kutu etiketinden sormadan ürün: okunan numara listede olmalı VE o ürünün model adı aynı yazıda geçmeli. Yakın numaraya (tek rakam farkı) kendiliğinden BAĞLANMAZ: o hafta listede olmayan bir ürünün kardeşi çıkabilir. */
function etiketUrunu(yazi, nolar) {
  if (!liste || !nolar.length) return ""; const t = sadeAd(yazi).replace(/[^A-Z0-9]+/g, " "), k = " " + t + " ";
  const tutar = ad => { const p = sadeAd(ad).replace(/[^A-Z0-9 ]+/g, " ").split(" ").filter(Boolean).slice(-2); return p.length === 2 && p[0].length >= 4 && /[A-Z]/.test(p[0]) && k.includes(" " + p[0] + " "); };
  bul(""); for (const x of nolar) if (tutar(bul(x)?.ad)) return x;
  return "";
}
async function yaziAra(barkod, kareAl, enCok, sessiz = false) {
  const no = ++aramaNo, oy = new Map(), ek = onEkler(), gecerli = () => no === aramaNo && !acikPanel;
  let okur; try { okur = await yaziOkuyucu(); } catch { if (gecerli() && barkod && !sessiz) $("not").textContent = "Numarayı okuyamadım. Kutudaki Ürün Kodu'nu sen yaz."; return false; }
  for (let i = 0; i < enCok && gecerli(); i++) {
    const kare = kareAl(i); if (!kare) { await new Promise(c => setTimeout(c, 400)); continue; }
    let n = [], y = ""; try { y = await okur.oku(kare); n = numaralar(y, ek); } catch { /* bu kare okunamadı */ }
    if (!gecerli()) return false;
    const kesin = barkod && kare.yerinde && etiketUrunu(y, n); // sormadan kabul: yalnız bekleyen barkodun o an görünen etiketinden kesilen karede
    if (kesin) { ogren(barkod, kesin); goster(kesin, "elle"); return true; }
    for (const x of n) oy.set(x, (oy.get(x) ?? 0) + 1);
    if ([...oy.values()].some(v => v >= 2)) break;
  }
  if (!gecerli() || sessiz) return false;
  const sirali = [...oy].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([g]) => g);
  if (!sirali.length) { if (barkod) $("not").textContent = "Numarayı okuyamadım. Daha yakından göster ya da sen yaz."; return false; }
  $("not").textContent = "Etiketteki numara bu mu?"; $("oneri").replaceChildren(...sirali.map(g => {
    const b = eleman("button", ""); b.className = "ana"; b.append(eleman("b", g.replace(/(\d{3})(?=\d)/g, "$1 ")), eleman("span", "Evet, aynı")); b.dataset.no = g;
    b.addEventListener("click", () => { if (barkod) ogren(barkod, g); goster(g, "elle"); }); return b;
  }));
  $("oneri").hidden = false; $("noYaz").hidden = false; $("noYaz").textContent = "Hayır, ben yazayım"; $("noYaz").classList.remove("ana");
  return true;
}
function ogren(barkod, g) { tanidik[barkod] = g; const oldu = saklaYaz(ANAHTAR.tanidik, tanidik); bekleyenBarkod = ""; hafizaYaz(); return oldu; }

/** Elle yazılan: tam numara ya da Generic No'nun son 6–8 hanesi. Birden çok ürüne uyarsa null (tamamını ister). */
function elleNumara(ham) {
  const r = numaraAyikla(ham);
  if (r.length < 6 || r.length > 8) return barkodSade(r);
  bul(""); const uyan = [...liste.generic.keys()].filter(g => g.endsWith(r));
  if (uyan.length > 1) { sonucYaz("bos", { not: "Bu son hanelerle birden çok ürün var. Generic No'nun tamamını yaz." }); return null; }
  if (!uyan.length && liste.generic.size) { sonucYaz("bos", { not: "Bu son hanelerle bulamadım. Emin olmak için numaranın tamamını yaz (9 ya da 12 hane)." }); return null; } // kısa numarayla "listede yok" denmez
  return uyan[0] ?? (barkodSade(r) || r);
}

/** Aynı modelin numaraları çoğunlukla art arda barkod taşır: yakınındaki barkod öğretildiyse o ürün önerilir (kullanıcı onaylar). */
const komsu = k => { if (k.length !== 13) return ""; const s = Number(k.slice(0, 12)); let en = ["", 13]; for (const [b, g] of Object.entries(tanidik)) if (b.length === 13) { const f = Math.abs(Number(b.slice(0, 12)) - s); if (f && f < en[1]) en = [g, f]; } return en[0]; };
let bekleyenYer = null; // tanınmayan barkodun karedeki son yeri: { x, y, en, an }
const tanimsizYaz = k => {
  bekleyenYer = null; bekleyenBarkod = k; sonucYaz("bos", { kod: k, not: (is === "etiket" ? "Etiket okunuyor…" : "Bu barkodu ilk kez görüyorum.") + " Etiketin tamamını göster, ürünü kendim bulayım." }); $("basKutu").hidden = true; // tek iş: numarayı öğrenmek
  $("noYaz").textContent = "Modelden seç ya da numarayı yaz"; $("noYaz").classList.add("ana"); $("noYaz").hidden = false; geriBildirim("yok"); 
  const g = komsu(k), ad = g && isAdYaz(g); if (ad) { const b = eleman("button", ""); b.className = "ana"; b.append(eleman("b", ad), eleman("span", "Evet, bu")); b.dataset.no = g; b.addEventListener("click", () => { ogren(k, g); goster(g, "elle"); }); $("oneri").replaceChildren(b); $("oneri").hidden = false; $("not").textContent = "Bu, az önceki ürünün başka numarası mı?"; $("noYaz").textContent = "Hayır, ben bulayım"; $("noYaz").classList.remove("ana"); }
  if (!fotoTuval) yaziAra(k, i => { const y = i % 3 !== 2 && bekleyenYer && performance.now() - bekleyenYer.an < 500 ? bekleyenYer : null, t = tarayici.kare(i % 2 === 0, y); if (t) t.yerinde = !!y; return t; }, 25, !!ad); // yerinde: barkod yarım saniye içinde bu karede görüldü, kare onun etiketinden kesildi
};

// ---------- RPT, iade, transfer ----------
// ---------- etiket basma sırası (Zebra) ----------
// sira: [{ tip, adet, ad, eski, yeni, taksitEski, taksitYeni, no, barkod (kutunun kendi barkodu), okunan, beden, tur }]
let sira = saklaOku(ANAHTAR.bas, []), basAday = null, basSecili = "", basSira = 0;
let kagit = { otomatik: false, ...saklaOku(ANAHTAR.kagit, {}) }; // { otomatik, <tip>: { en, boy, yazi } }
if (kagit.raf?.en === 88 && kagit.raf?.boy === 38) { delete kagit.raf.en; delete kagit.raf.boy; saklaYaz(ANAHTAR.kagit, kagit); } // eski tahmin ölçü kayıtlı kaldıysa yerini cetvelle ölçülen (TUR.raf) alır
const kagitAl = tip => ({ en: TUR[tip].en, boy: TUR[tip].boy, yazi: false, ...kagit[tip] });
const kagitYaz = (tip, a) => { kagit[tip] = { ...kagitAl(tip), ...a }; saklaYaz(ANAHTAR.kagit, kagit); };
let basTarihi = new Date().toLocaleDateString("sv-SE"); // fiyat tarihi: bugün başlar, kullanıcı değiştirir
const siraAdet = () => sira.reduce((t, x) => t + x.adet, 0);
/** Aynı ruloya basılanlar bir aradadır: tür + indirim/revize */
const siraGrup = () => { const m = new Map(); for (const x of sira) { const k = x.tip + "|" + x.tur; m.set(k, [...(m.get(k) ?? []), x]); } return [...m].map(([k, l]) => ({ k, tip: l[0].tip, tur: l[0].tur, l, adet: l.reduce((t, x) => t + x.adet, 0) })); };
const siradaki = () => basAday && sira.find(x => x.no === basAday.no && x.okunan === basAday.okunan);
function basYaz() {
  const v = siradaki(); $("basKutu").hidden = (!basAday && !sira.length) || is !== "etiket"; $("basEkle").hidden = !basAday; $("basHemen").hidden = !basAday; $("basEkle").textContent = v ? `Sırada ${v.adet}, +1` : "Sıraya ekle"; $("basAc").hidden = !!basAday || !sira.length; $("basAc").textContent = `Sıradaki ${siraAdet()} etiketi bas`;
}
function basEkle() { const v = siradaki(); if (v) v.adet = Math.min(99, v.adet + 1); else sira.push({ ...basAday, adet: 1 }); saklaYaz(ANAHTAR.bas, sira); basYaz(); }
$("basEkle").addEventListener("click", () => { basEkle(); bip([[990, 0, 0.05]]); });
// ---------- doğrudan basma: iPhone uygulamasında (iphone/) köprüyle, Bluetooth veren tarayıcıda yazici.js ile. Safari'de ikisi de yok: basım ekranı açılır, dosya hazırlanır.
const kopru = window.webkit?.messageHandlers?.reyon;
let yazici = saklaOku(ANAHTAR.yazici, null), yaziciSonra = null; // { id, ad }
const kopyala = metin => kopru ? kopru.postMessage({ is: "kopyala", metin }) : navigator.clipboard.writeText(metin);
const dogrudan = () => !!kopru || bluetoothVar(); // her seferinde sorulur: eklenti Bluetooth'u sayfaya sonradan verebilir
/** Ana sayfadaki kutu: yazıcı baştan bir kez bağlanır. iPhone'da Safari/ana ekran Bluetooth vermediği için kutu ne yapılacağını anlatır. */
const evYazici = durum => { const h = kopru ? !!yazici : yaziciHazir(); $("evYaziciYazi").textContent = durum || (!dogrudan() ? "Nasıl basılır" : h ? `${yazici?.ad ?? "Yazıcı"} hazır` : yazici ? `${yazici.ad}, bağla` : "Bağla"); $("evYazici").dataset.hazir = dogrudan() && h; };
async function yaziciBagla() {
  if (!dogrudan()) { panelAc("pYazici", $("evYazici")); $("yaziciNot").textContent = ""; $("yaziciListe").replaceChildren(); return; }
  if (kopru) { yaziciPanel(() => evYazici()); return; }
  if (!yaziciHazir() || !(await dene())) webYazici(dene);
}
/** Yazıcıya bir kez bağlanıp durumunu sorar, bir şey basmaz. */
async function dene() { evYazici("Bağlanıyor…"); $("evYazici").disabled = true; const h = await yaziciDene(); { const t = yaziciBilgi(); if (t) saklaYaz("etiket.yaziciBilgi", t); $("yaziciBilgi").textContent = t; } $("evYazici").disabled = false; evYazici(h); if (h) $("evYazici").dataset.hazir = "false"; return !h; }
const yaziciYaz = () => { $("yaziciBilgi").textContent = saklaOku("etiket.yaziciBilgi", ""); $("olcuBas").hidden = !dogrudan(); $("basYaziciSatir").hidden = !dogrudan(); $("basYaziciAd").textContent = yazici?.ad ?? "Seçilmedi"; };
const yaziciAl = y => { yazici = { id: y.id, ad: y.ad }; saklaYaz(ANAHTAR.yazici, yazici); yaziciYaz(); };
/** Sitede yazıcı listesini tarayıcı gösterir; seçilmezse panelde ne yapılacağı yazar. */
async function webYazici(sonra, hepsi) {
  const y = await yaziciSec(hepsi); if (!y.hata) { yaziciAl(y); if (!$("pYazici").hidden) panelKapat(); sonra?.(); return; }
  yaziciSonra = sonra ?? null; if ($("pYazici").hidden) panelAc("pYazici", $("basHemen")); $("yaziciListe").replaceChildren(); $("yaziciNot").textContent = y.hata + " Yazıcı açık ve yakında olmalı. Listede göremediysen \"Yeniden ara\" bütün cihazları gösterir; adı genelde üstündeki seri numarasıdır.";
}
async function yaziciPanel(sonra) {
  if (!kopru) { webYazici(sonra); return; }
  yaziciSonra = sonra ?? null; panelAc("pYazici", $("basHemen")); $("yaziciNot").textContent = "Aranıyor…"; $("yaziciListe").replaceChildren(); $("yaziciAra").disabled = true;
  let l = [], neden = ""; try { const c = await kopru.postMessage({ is: "yazicilar" }); l = c.liste; neden = c.hata; } catch { /* aşağıdaki yazı yeter */ }
  $("yaziciAra").disabled = false; $("yaziciNot").textContent = l.length ? "Hangisi? Adını yazıcının üstündeki etiketle karşılaştır." : neden || "Yazıcı bulamadım. Açık ve yakında olduğuna bak; olmazsa iPhone'un Bluetooth ayarından eşleştir.";
  $("yaziciListe").replaceChildren(...l.map(y => { const b = document.createElement("button"); b.append(eleman("b", y.ad), eleman("span", y.yol)); b.setAttribute("aria-pressed", String(y.id === yazici?.id)); b.addEventListener("click", () => { yaziciAl(y); const s = yaziciSonra; yaziciSonra = null; panelKapat(); s?.(); }); return b; }));
}
/** Etiketleri seçili yazıcıya yollar. Dönen: "" = yazıcıya gitti, yoksa hata yazısı. */
async function bas(l, ilerleme, veri = etiketVeri) {
  const t = document.createElement("canvas"), r = l.map(x => tuvalResim(etiketCiz(t, veri(x), kagitAl(x.tip)), x.adet)).map((x, i) => { const d = []; for (let y = 0; y < x.boy; y++) for (let k = 0; k < x.en; k++) d.push(x.siyah(k, y)); return { ...x, siyah: (a, b) => d[b * x.en + a], adet: l[i].adet }; }).map(yaziciyaCevir);
  if (r.some(x => x.en > KAFA)) return "Bu yazıcı en çok 72 mm genişliğe basar. Kâğıt ölçüsünü küçült.";
  return resimGonder(r, ilerleme);
}
/** Ölçü etiketi: kafanın bütün genişliğinde, 100 mm boyunda cetvel. Tek baskı, kâğıdın kafanın neresine geldiğini, hangi ucun önce çıktığını ve yazıcının kaç mm bastığını gösterir. */
function olcuResim() {
  const W = KAFA, H = 800, t = document.createElement("canvas"); t.width = W; t.height = H; const c = t.getContext("2d"); c.fillStyle = "#fff"; c.fillRect(0, 0, W, H); c.fillStyle = "#000"; c.font = "700 22px Helvetica, Arial, sans-serif";
  for (let y = 0; y < H; y += 80) { c.fillRect(0, y, W, 2); for (let x = 0; x < W; x += 40) c.fillRect(x, y, 2, x % 80 ? 10 : 20); for (let x = 0; x < W; x += 80) c.fillText(String(x / 8), x + 5, y + 42); for (const x of [170, 330]) c.fillText("boy " + y / 8 + " mm", x, y + 70); }
  return { ...tuvalResim(t), sol: 0 };
}
async function resimGonder(r, ilerleme) {
  if (!kopru) return yazdir(zplYaz(r), cpclYaz(r), ilerleme);
  try { const c = await kopru.postMessage({ is: "yazdir", yazici: yazici.id, zpl: zplYaz(r), cpcl: cpclYaz(r) }); return c?.tamam ? "" : c?.hata || "Yazıcıya gönderemedim."; } catch { return "Yazıcıya gönderemedim."; }
}
/** Safari ve ana ekran: Bluetooth yok ama iPhone'un Yazdır ekranı var. Her etiket bir sayfa; mağazadaki köprü telefon ("Reyon Etiket") sayfadaki kodu okuyup Zebra'ya basar. */
function yazdirEkrani(l) {
  $("cikti").replaceChildren(...l.map(x => { const s = document.createElement("section"), v = etiketVeri(x), k = eleman("p", kodYaz(v)); s.append(etiketCiz(document.createElement("canvas"), v, kagitAl(x.tip)), k); s.dataset.yatik = String(kagitAl(x.tip).en > kagitAl(x.tip).boy); return s; })); window.print();
}
// ---------- yazıcı köprüsü (yalnız iPhone uygulamasında): bu telefon öbürlerine AirPrint yazıcısı olur ----------
let istasyonSira = Promise.resolve();
/** Uygulama, gelen sayfadaki kodlarla çağırır. Dönen: "" = yazıcıya gitti, yoksa hata yazısı. */
window.reyonIstasyon = (kodlar, kac = 1) => (istasyonSira = istasyonSira.then(async () => {
  const l = kodlar.map(kodOku); if (!l.length || l.includes(null)) return "Etiket kodu okunamadı, basılmadı."; if (!yazici) return "Köprü telefonunda yazıcı seçilmemiş.";
  for (const x of l) x.adet = Math.min(99, x.adet * Math.max(1, Math.min(20, kac))); const h = await bas(l, undefined, x => x), n = l.reduce((t, x) => t + x.adet, 0); istasyonYaz(h || `Son basılan: ${l[0].ad || l[0].no}${n > 1 ? ` (${n} etiket)` : ""}, ${new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}`); return h;
}).catch(() => "Etiket basılamadı."));
const istasyonYaz = t => { $("istasyonNot").textContent = t; };
window.reyonKopru = durum => istasyonYaz(durum || "Hazır. Öbür telefonlarda \"Reyon Etiket\" adıyla görünür. Bu ekran açık kalsın, telefon şarjda dursun.");
async function istasyonAc(acik) { saklaYaz(ANAHTAR.istasyon, acik); $("istasyon").checked = acik; istasyonYaz(acik ? "Açılıyor…" : ""); await kopru.postMessage({ is: "istasyon", acik }).catch(() => istasyonYaz("Açılamadı.")); }
if (kopru) { $("istasyonKutu").hidden = false; $("istasyon").addEventListener("change", e => istasyonAc(e.target.checked)); if (saklaOku(ANAHTAR.istasyon, false)) istasyonAc(true); }
let basTut = 0; // basılırken ve hata yazısı okunurken kamera karttaki ürünü değiştirmesin
async function hemenBas(dugme, l, bitince) {
  if (kopru ? !yazici : !yaziciHazir()) { yaziciPanel(() => hemenBas(dugme, l, bitince)); return; }
  const yazi = dugme.querySelector("span"), once = yazi.textContent; dugme.disabled = true; yazi.textContent = "Basılıyor…"; basTut = Infinity; const h = await bas(l, y => { yazi.textContent = `Gönderiliyor %${y}`; }).catch(() => "Etiket basılamadı."); basTut = Date.now() + (h ? 6000 : 800); dugme.disabled = false; yazi.textContent = h ? once : "Gönderildi";
  if (h) { basHata(h); geriBildirim("yok"); } else { basHata(""); if (!kagit.denendi) { kagit.denendi = true; saklaYaz(ANAHTAR.kagit, kagit); } geriBildirim("ayni"); bitince?.(); setTimeout(() => { if (yazi.textContent === "Gönderildi") { yazi.textContent = once; basYaz(); } }, 1800); }
}
$("olcuBas").addEventListener("click", async () => { const d = $("olcuBas"); if (kopru ? !yazici : !yaziciHazir()) { yaziciPanel(); return; } d.disabled = true; d.textContent = "Gönderiliyor…"; const h = await resimGonder([olcuResim()]).catch(() => "Gönderemedim."); d.disabled = false; d.textContent = "Ölçü etiketi bas"; basHata(h || ""); if (!h) $("yaziciBilgi").textContent += " Ölçü etiketi gönderildi."; });
const basHata = h => { for (const id of ["basHataKart", "basHataPanel"]) $(id).textContent = h; };
$("yaziciAra").addEventListener("click", () => (kopru ? yaziciPanel(yaziciSonra) : webYazici(yaziciSonra, true))); $("basYaziciSec").addEventListener("click", () => yaziciPanel()); yaziciYaz();
$("yaziciOkut").addEventListener("click", () => { panelKapat(); isAc("etiket"); }); $("evYazici").addEventListener("click", yaziciBagla); if (!kopru && yazici) yaziciHatirla(yazici.id).then(v => v && evYazici());

// "Etiket bas": Bluetooth varsa doğrudan basar (kâğıt ölçüsü bir kez denendikten sonra). Yoksa sıraya ekler, basım ekranını bu etikette açar.
$("basHemen").addEventListener("click", () => {
  if (!dogrudan()) { yazdirEkrani([{ ...basAday, adet: 1 }]); return; }
  if (kagit.denendi) { hemenBas($("basHemen"), [{ ...basAday, adet: 1 }]); return; }
  basimAc();
});
function basimAc() {
  if (!siradaki()) basEkle(); const v = siradaki(); basSecili = v.tip + "|" + v.tur; basSira = siraGrup().find(g => g.k === basSecili).l.indexOf(v); panelAc("pBas", $("basHemen")); $("basIc").scrollTop = 0;
}
/** Barkodu panoya alır; düğmeye elle basıldıysa sıradaki etikete geçer ki dönünce bir sonraki hazır olsun. */
async function barkodKopya() {
  const l = siraGrup().find(g => g.k === basSecili).l, x = l[basSira], d = $("basKopya"); let oldu = true; try { await kopyala(x.okunan || x.no); } catch { oldu = false; }
  if (oldu && basSira < l.length - 1) { basSira++; basPanel(); d.textContent = "Kopyalandı, sıradaki"; } else d.textContent = oldu ? "Kopyalandı" : "Kopyalanamadı"; setTimeout(() => { d.textContent = "Barkodu kopyala"; }, 2000);
}
$("basKopya").addEventListener("click", barkodKopya);
// Listede taksitli yoksa etikete ancak kullanıcı açarsa, tahmin olarak basılır.
const taksitsiz = x => x.taksitYeni == null && !["aksesuar", "fiyatsiz"].includes(x.tip);
const etiketVeri = x => ({ ...x, ...(kagit.taksit && taksitsiz(x) && { taksitEski: taksitTahmin(x.eski), taksitYeni: taksitTahmin(x.yeni) }), tarih: basTarihi.split("-").reverse().join(".") });
function basPanel() {
  const g = siraGrup(); $("basBos").hidden = !!g.length; $("basDolu").hidden = $("basAlt").hidden = !g.length; if (!g.length) return;
  const s = g.find(x => x.k === basSecili) ?? g[0]; basSecili = s.k; basSira = Math.min(basSira, s.l.length - 1); const a = kagitAl(s.tip), e = s.l[basSira];
  $("basSekme").hidden = g.length < 2; $("basSekme").replaceChildren(...g.map(x => { const b = eleman("button", `${TUR[x.tip].ad}${x.tur ? ", " + x.tur.toLocaleLowerCase("tr") : ""} (${x.adet})`); b.setAttribute("aria-pressed", String(x === s)); b.addEventListener("click", () => { basSecili = x.k; basSira = 0; basPanel(); }); return b; }));
  // önizleme: gerçek oranında; kırmızı = indirim rulosunun hazır basılı kısmı, oraya yazılmaz
  etiketCiz($("basOn"), etiketVeri(e), a); const ic = pencere(s.tip, s.tur, a.yazi), gen = Math.round(Math.min(310, a.en * 4.6, (250 / a.boy) * a.en)), kg = $("kagit"), kb = kg.querySelector("b"); $("basOn").style.width = gen + "px"; kg.dataset.rulo = ic ? (s.tip === "raf" ? "kirmizi yan" : "kirmizi") : "beyaz";
  kg.style.background = ic ? (s.tip === "raf" ? "linear-gradient(#8d8f94, #8d8f94) 55.4% 50% / 1px 74% no-repeat, " : "") + `linear-gradient(#fff, #fff) ${(100 * ic[0]) / (1 - ic[2] + ic[0])}% ${(100 * ic[1]) / (1 - ic[3] + ic[1])}% / ${100 * (ic[2] - ic[0])}% ${100 * (ic[3] - ic[1])}% no-repeat var(--kirmizi)` : ""; kb.style.cssText = !ic ? "" : s.tip === "raf" ? `width:${100 * ic[0]}%;height:100%` : `width:100%;height:${100 * ic[1]}%`;
  $("basOlcu").textContent = `${a.en} x ${a.boy} mm, ${ic ? "kırmızı indirim rulosu" : "beyaz rulo"}`; $("basSayfa").textContent = `${basSira + 1} / ${s.l.length}`; $("basGez").hidden = s.l.length < 2;
  $("basTip").replaceChildren(...Object.entries(TUR).map(([k, t]) => { const o = eleman("option", t.ad); o.value = k; return o; })); $("basTip").value = s.tip; $("basTip").onchange = o => { const k = o.target.value; for (const x of s.l) x.tip = k; saklaYaz(ANAHTAR.bas, sira); basSecili = k + "|" + s.tur; basPanel(); };
  $("basEn").value = a.en; $("basBoy").value = a.boy; $("basTarih").value = basTarihi; $("basYazi").checked = a.yazi; $("basYaziSatir").hidden = !s.tur; $("basYaziAd").textContent = s.tur === "İNDİRİM" ? "Beyaz kâğıda bas, İNDİRİM yazısıyla" : `${s.tur} yazısını da bas`; $("basOto").checked = kagit.otomatik; $("basTaksitSatir").hidden = !taksitsiz(e); $("basTaksit").checked = !!kagit.taksit;
  $("basSiraListe").replaceChildren(...s.l.map((x, i) => {
    const li = document.createElement("li"), d = eleman("div", ""), kod = x.okunan || x.no, k = eleman("button", "Kopyala"), say = document.createElement("div"), eks = eleman("button", "−"), art = eleman("button", "+"); say.className = "say";
    d.append(eleman("b", x.ad || "Generic " + x.no), eleman("span", [kod, x.beden && x.beden + " numara", x.yeni != null && fiyatYaz(x.yeni)].filter(Boolean).join(", "))); k.className = "kopya"; k.setAttribute("aria-label", kod + " numarasını kopyala");
    k.addEventListener("click", async () => { try { await kopyala(kod); k.textContent = "Kopyalandı"; } catch { k.textContent = "Olmadı"; } setTimeout(() => { k.textContent = "Kopyala"; }, 1500); });
    const deg = n => () => { x.adet = Math.min(99, x.adet + n); if (x.adet < 1) sira = sira.filter(z => z !== x); saklaYaz(ANAHTAR.bas, sira); basPanel(); basYaz(); };
    eks.setAttribute("aria-label", "Bir azalt"); art.setAttribute("aria-label", "Bir artır"); eks.addEventListener("click", deg(-1)); art.addEventListener("click", deg(1)); say.append(eks, eleman("b", x.adet), art); d.addEventListener("click", () => { basSira = i; basPanel(); }); if (i === basSira) li.setAttribute("aria-current", "true"); li.append(d, k, say); return li;
  }));
  yaziciYaz(); $("safariNot").hidden = dogrudan(); $("basGonderYazi").textContent = `Bas (${s.adet})`; $("basIlk").hidden = !dogrudan() || !!kagit.denendi;
}
const gez = n => () => { const s = siraGrup().find(x => x.k === basSecili); basSira = (basSira + n + s.l.length) % s.l.length; basPanel(); };
$("basGeri").addEventListener("click", gez(-1)); $("basIleri").addEventListener("click", gez(1));
const basTipi = () => basSecili.split("|")[0], olcuAl = (i, ust) => Math.min(ust, Math.max(20, Math.round(Number(i.value)) || 20));
$("basEn").addEventListener("change", e => { kagitYaz(basTipi(), { en: olcuAl(e.target, 104) }); basPanel(); }); $("basBoy").addEventListener("change", e => { kagitYaz(basTipi(), { boy: olcuAl(e.target, 150) }); basPanel(); });
$("basYazi").addEventListener("change", e => { kagitYaz(basTipi(), { yazi: e.target.checked }); basPanel(); }); $("basTarih").addEventListener("change", e => { if (e.target.value) basTarihi = e.target.value; basPanel(); });
$("basTaksit").addEventListener("change", e => { kagit.taksit = e.target.checked; saklaYaz(ANAHTAR.kagit, kagit); basPanel(); });
$("basOto").addEventListener("change", e => { kagit.otomatik = e.target.checked; saklaYaz(ANAHTAR.kagit, kagit); });
$("basGonder").addEventListener("click", () => {
  const g = siraGrup().find(x => x.k === basSecili); if (!dogrudan()) { yazdirEkrani(g.l); return; }
  hemenBas($("basGonder"), g.l, () => { sira = sira.filter(x => !g.l.includes(x)); saklaYaz(ANAHTAR.bas, sira); basPanel(); basYaz(); });
});
$("basBosalt").addEventListener("click", () => { sira = []; saklaYaz(ANAHTAR.bas, sira); basPanel(); basYaz(); });

let sonBarkod = "";
let isSon = null; // { no, ad, grup } kartta duran ürün
const isAdYaz = no => katalog[no]?.[0] || topla[is]?.hedef?.[no]?.ad || (liste && bul(no)?.ad) || "";
const isSakla = () => saklaYaz(ANAHTAR[is], is === "rpt" ? rpt : is === "depo" ? depo : topla[is]);
/** Öteki işlerde okutulan ya da yazılan numara. Dönen: "eklendi" | "ayir" | "fazla" | "kalsin" | "tanimsiz" | null */
function isGoster(ham, kaynak) {
  $("noYaz").hidden = $("oneri").hidden = $("barkodla").hidden = true; aramaNo++; $("isKart").hidden = true; $("sonuc").hidden = false;
  const r = kaynak === "elle" ? numaraAyikla(ham) : barkodSade(ham), ek = onEkler(), t = topla[is]; let no = "";
  if (kaynak === "elle" && r.length >= 6 && r.length <= 8) {
    const u = [...genericler()].filter(g => g.endsWith(r)); if (u.length === 1) no = u[0];
    else { sonucYaz("bos", { not: "Bu son hanelerle bulamadım. Numaranın tamamını yaz (9 ya da 12 hane)." }); return null; }
  } else if (r.length === 9 || (r.length === 12 && ek.has(r.slice(0, 3)))) no = genericSade(r);
  else if (r.length < 8) { if (kaynak === "elle") sonucYaz("bos", { not: "En az 6 rakam yaz." }); return null; }
  else no = t?.barkod?.[barkodSade(r)] ?? esle(barkodSade(r)) ?? (t?.barkodlu ? barkodSade(r) : "");
  sayim[kaynak]++; sonBarkod = r.length >= 12 && !(r.length === 12 && ek.has(r.slice(0, 3))) ? barkodSade(r) : "";
  if (!no && is === "depo" && depoYerlestir) no = barkodSade(r); // rafa koyarken numara sorulmaz: barkod yeter, sonradan tanınınca modele bağlanır
  if (!no) { tanimsizYaz(r); if (is === "rpt" || (t && !t.hedef)) $("barkodla").hidden = false; return "tanimsiz"; }
  return isUygula(no);
}
function isUygula(no) {
  bekleyenBarkod = ""; isSon = { no, ad: isAdYaz(no) }; $("sonuc").hidden = true; $("isKart").hidden = false; $("orta").scrollTop = 0;
  stokYaz($("isStok"), no, sonBarkod); $("isYer").textContent = is === "depo" ? "" : depoYazi(no);
  if (is === "depo") return depoKart();
  if (is === "rpt") { rptKart(); geriBildirim("ayni"); return "eklendi"; }
  const t = topla[is], k = isler.karar(t.hedef, t.okutma, no);
  if (k === "ayir") { t.okutma.push({ no, ad: isSon.ad, koli: t.koli }); isSakla(); } // fazlası kendiliğinden sayılmaz: "Yine de ekle" var
  const n = isler.ayrilan(t.okutma, no), h = t.hedef?.[no];
  $("isKart").dataset.ne = k; $("isKarar").textContent = { ayir: "Ayır", fazla: "Fazla", kalsin: "Kalsın" }[k];
  $("isUrun").textContent = isSon.ad || (no.length === 9 ? "Generic " : "Barkod ") + no;
  $("isBilgi").textContent = (k === "kalsin" ? ["Bu ürün listede yok."] : k === "fazla" ? [`İstenen ${h.istenen} çift tamam, bunu ayırma.`] : [(h?.istenen != null ? n + " / " + h.istenen : n) + " çift ayrıldı, Koli " + t.koli, h?.beden ? "İstenen numaralar: " + h.beden : ""]).concat(isSon.ad ? "No " + no : "").filter(Boolean).join("\n");
  $("bedenGrup").replaceChildren(); $("bedenler").replaceChildren(); $("geriAl").hidden = k === "kalsin"; $("geriAl").textContent = k === "fazla" ? "Yine de ekle" : "Son eklediğimi geri al"; isSon.fazla = k === "fazla";
  sayaclar(); geriBildirim({ ayir: "degisti", fazla: "yok", kalsin: "ayni" }[k]); return k;
}
const kutuYazi = l => l.map(x => `${x.raf} (${x.kac} kutu)`).join(", ");
function depoKart() {
  const no = isSon.no, once = isler.depoBul(depo, no, esle); $("bedenGrup").replaceChildren(); $("bedenler").replaceChildren(); $("isUrun").textContent = isSon.ad || (no.length === 9 ? "Generic " : "Barkod ") + no;
  if (depoYerlestir) {
    if (!depo.raf) { rafPanel(); return null; }
    depo = isler.depoEkle(depo, depo.raf, no, isSon.ad); isSakla(); const baska = once.filter(x => x.raf !== depo.raf), burada = isler.depoBul(depo, no, esle).find(x => x.raf === depo.raf)?.kac;
    $("isKart").dataset.ne = "ayir"; $("isKarar").textContent = depo.raf + " rafına yazıldı"; $("isBilgi").textContent = [`Bu rafta ${burada} kutu`, baska.length ? "Başka yerde de var: " + kutuYazi(baska) : ""].filter(Boolean).join("\n"); $("geriAl").hidden = false; $("geriAl").textContent = "Son eklediğimi geri al"; geriBildirim("ayni");
  } else {
    $("isKart").dataset.ne = once.length ? "raf" : "kalsin"; $("isKarar").textContent = once.length ? once.map(x => x.raf).join(", ") : "Yeri yazılı değil"; $("isBilgi").textContent = once.length ? kutuYazi(once) : "Bu modeli henüz hiçbir rafa yazmadın."; $("geriAl").hidden = true; geriBildirim(once.length ? "degisti" : "yok");
  }
  sayaclar(); return depoYerlestir ? "yazildi" : once.length ? "bulundu" : "yok";
}
function depoModu(yerlestir) {
  depoYerlestir = yerlestir; suzgec.gorulen.clear(); for (const b of $("depoMod").children) b.setAttribute("aria-pressed", String((b.dataset.mod === "koy") === yerlestir));
  $("isKart").hidden = true; $("sonuc").hidden = false; $("noYaz").hidden = $("oneri").hidden = true; aramaNo++; sonucYaz("bos", { not: yerlestir ? (depo.raf ? `${depo.raf} rafındaki kutuları tek tek okut.` : "Önce rafı seç.") : "Kutuyu okut ya da numarasını yaz, hangi rafta olduğunu söyleyeyim." }); sayaclar(); if (yerlestir && !depo.raf) rafPanel();
}
function rafPanel() { panelAc("pRaf", $("koliDugme")); }
function rafYaz() { $("rafListe").replaceChildren(...Object.entries(depo.raflar).map(([ad, u]) => { const b = document.createElement("button"), n = Object.values(u).reduce((t, x) => t + x.kac, 0); b.append(eleman("b", ad), eleman("span", n + " kutu")); b.setAttribute("aria-pressed", String(ad === depo.raf)); b.addEventListener("click", () => rafSec(ad)); return b; })); }
function rafSec(ad) { const a = ad.trim().slice(0, 24); if (!a) return; depo.raflar[a] ??= {}; depo.raf = a; saklaYaz(ANAHTAR.depo, depo); $("rafYeni").value = ""; panelKapat(); depoModu(true); }
/** Öteki kartlarda "Depoda: Sol 1 (2 kutu)" satırı. */
const depoYazi = no => { const l = no ? isler.depoBul(depo, no, esle) : []; return l.length ? "Depoda: " + kutuYazi(l) : ""; };
const GRUP_ADI = { kadin: "Kadın", erkek: "Erkek", cocuk: "Çocuk", tekstil: "Tekstil" };
function rptKart() {
  const x = rpt.find(y => y.no === isSon.no), grup = (isSon.grup ??= katalog[isSon.no]?.[1] || saklaOku(ANAHTAR.bedenGrup, "kadin"));
  $("isKart").dataset.ne = "rpt"; $("isKarar").textContent = "Eksik numara"; $("isUrun").textContent = isSon.ad || (isSon.no.length === 9 ? "Generic " : "Barkod ") + isSon.no;
  $("isBilgi").textContent = x ? "İstenen: " + isler.bedenYazi(x) : isSon.ad ? isSon.no : ""; $("geriAl").hidden = !isSon.sonBeden; $("geriAl").textContent = "Son eklediğimi geri al";
  $("bedenGrup").replaceChildren(...Object.entries(GRUP_ADI).map(([g, ad]) => { const b = eleman("button", ad); b.setAttribute("aria-pressed", String(g === grup)); b.addEventListener("click", () => { isSon.grup = g; saklaYaz(ANAHTAR.bedenGrup, g); rptKart(); }); return b; }));
  $("bedenler").replaceChildren(...isler.BEDEN[grup].map(n => { const b = eleman("button", n); if (x?.beden[n]) b.dataset.kac = x.beden[n]; b.addEventListener("click", () => { rpt = isler.rptEkle(rpt, isSon, n); isSon.sonBeden = n; isSakla(); bip([[990, 0, 0.05]]); rptKart(); }); return b; }));
  sayaclar();
}
// ---------- sayım: raf barkodu okutulur, kutuların önünden geçilir, her kutunun barkodu bir kez sayılır, kaydedilir ----------
let raflar = saklaOku(ANAHTAR.raflar, {}), say = null; // say: { raf, duvar, elle, son }
const sayBilgi = k => { const no = esle(k) ?? bul0(k)?.generic ?? "", beden = stok?.barkod[k]?.[1] ?? bul0(k)?.beden ?? ""; return { no, ad: no ? isAdYaz(no) : bul0(k)?.ad ?? "", beden }; }, bul0 = k => (liste ? bul(k) : null);
const sayToplam = () => say.yazilan ?? say.duvar.adet + say.elle; // elle yazılan toplam kesindir: kamera sonradan ne görürse görsün değişmez
function sayimBekle(not = "Rafın barkodunu okut.") { say = null; tarayici.toplu(false); sayOrtu([]); $("kamera").classList.remove("saymada"); $("sayDugme").hidden = true; $("isKart").hidden = true; $("sonuc").hidden = false; sonucYaz("bos", { not }); sayaclar(); kipYaz(); }
/** Raf okundu: kamera artık kutuları sayar. */
function rafAc(kod) {
  if (say?.raf === kod) return "raf"; if (say && sayToplam()) { $("isBilgi").textContent = `${kod} rafına geçmeden önce ${say.raf} sayımını kaydet.`; return "raf"; }
  say = { raf: kod, duvar: new Sayac(), elle: 0, yazilan: null, hemen: 0 }; const o = raflar[kod];
  $("sonuc").hidden = true; $("isKart").hidden = false; $("isKart").dataset.ne = "raf"; $("isKarar").textContent = kod; $("isUrun").textContent = ""; $("isBilgi").textContent = o ? `Bu raf ${o.an} saatinde ${o.adet} sayıldı. Kaydedersen yenisi geçer.` : "Kutuları sırayla göster. Sayılan barkod yeşil olur ve bip sesi çıkar.";
  $("isYer").textContent = ""; $("isStok").hidden = true; $("bedenGrup").replaceChildren(); $("bedenler").replaceChildren(); $("geriAl").hidden = true; $("sayDugme").hidden = false; $("kamera").classList.add("saymada"); tarayici.toplu(true); sayYaz(); kipYaz(); return "raf";
}
function sayYaz() { const n = sayToplam(); if (document.activeElement !== $("sayYazi")) $("sayYazi").value = say.yazilan ?? ""; $("sayKac").textContent = n.toLocaleString("tr-TR"); $("sayEk").textContent = say.yazilan != null ? "elle yazıldı" : say.elle ? (say.elle > 0 ? "+" : "") + say.elle + " elle" : ""; $("sayKaydet").disabled = !n; $("ekEksi").disabled = !n; }
/** Kamera karesindeki bütün barkodlar: [{ kod, x, y, en }] görünen alana oranla. */
function sayGor(l, an, alanOran, kesin, foto) {
  const u = l.filter(o => /^\d{8,14}$/.test(o.kod)).map(o => ({ ...o, kod: barkodSade(o.kod) })).filter(o => o.kod), d = say.duvar.gor(u.map(o => ({ kod: o.kod, x: o.x, y: o.y * alanOran, en: o.en })), an, kesin, foto), yeni = u.filter((_, i) => d[i] === "yeni");
  if (yeni.length) { geriBildirim("ayni"); const b = sayBilgi(yeni.at(-1).kod); $("isUrun").textContent = [b.ad || yeni.at(-1).kod, b.beden && b.beden + " numara"].filter(Boolean).join(", "); $("isBilgi").textContent = "Sıradaki kutuyu göster. Yeşil olanı yeniden gösterme."; sayYaz(); }
  return u.map((o, i) => ({ ...o, ne: d[i] }));
}
/** Kameranın üstüne işaret: yeşil = sayıldı, beyaz = okunuyor */
function sayOrtu(l) {
  const t = $("sayOrtu"), o = Math.min(2, devicePixelRatio || 1), W = t.clientWidth, H = t.clientHeight; if (t.width !== Math.round(W * o) || t.height !== Math.round(H * o)) { t.width = Math.round(W * o); t.height = Math.round(H * o); } const c = t.getContext("2d"); c.setTransform(o, 0, 0, o, 0, 0); c.clearRect(0, 0, W, H);
  for (const b of l) { const x = b.x * W, y = b.y * H, en = Math.max(30, b.en * W + 14), boy = Math.max(26, b.en * W * 0.55), s = b.ne !== "aday"; c.beginPath(); c.roundRect(x - en / 2, y - boy / 2, en, boy, 7); c.lineWidth = 3; c.strokeStyle = s ? "#25d07a" : "#fff"; c.stroke(); if (s) { c.beginPath(); c.arc(x + en / 2, y - boy / 2, 10, 0, 7); c.fillStyle = "#0f8a4b"; c.fill(); c.beginPath(); c.moveTo(x + en / 2 - 4.5, y - boy / 2 + 0.5); c.lineTo(x + en / 2 - 1.2, y - boy / 2 + 3.8); c.lineTo(x + en / 2 + 4.8, y - boy / 2 - 3.5); c.lineWidth = 2.2; c.strokeStyle = "#fff"; c.stroke(); } }
}
async function sayFotograf(dosyalar) {
  const s = say; let top = 0; for (const [i, f] of dosyalar.entries()) { if (say !== s) return; $("isBilgi").textContent = `Fotoğraf okunuyor${dosyalar.length > 1 ? ` ${i + 1} / ${dosyalar.length}` : ""}…`; try { sayFotoOkur ??= await okuyucuKur("zxing"); const l = await fotoBarkodlari(f, sayFotoOkur); if (say !== s) return; top += l.length; if (l.length) s.foto = true; sayGor(l, performance.now(), 1, true, true); } catch { /* sıradaki fotoğraf */ } }
  $("isBilgi").textContent = top ? `Fotoğrafta ${top} barkod okundu, Kamerayla sürdürmek için turuncu düğmeye bas.` : "Barkod okuyamadım. Daha yakından çek: karede en çok 3 kutu yan yana olsun."; if (!top) geriBildirim("yok");
}
let sayFotoOkur = null;
/** Kaydetmeden çıkılırsa sayılan kaybolmasın; daha büyük eski sayımın üstüne yarım sayım yazılmaz. */
function sayYarim() { if (say && sayToplam() > (raflar[say.raf]?.adet ?? 0)) { raflar[say.raf] = { adet: sayToplam(), an: new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }), kodlar: say.duvar.kodlar }; saklaYaz(ANAHTAR.raflar, raflar); } }
function sayKaydet() { const n = sayToplam(), kod = say.raf; raflar[kod] = { adet: n, an: new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }), kodlar: say.duvar.kodlar }; const oldu = saklaYaz(ANAHTAR.raflar, raflar); sayimBekle(oldu ? `${kod} kaydedildi: ${n.toLocaleString("tr-TR")} kutu. Sıradaki rafın barkodunu okut.` : `${kod}: ${n.toLocaleString("tr-TR")} kutu. Telefonda yer kalmadı, kalıcı kaydedilemedi: listeyi şimdi paylaş.`); }
/** Sayımda kod: kameradan ya da elle. */
function sayimGoster(ham, kaynak) { const k = isler.rafKodu(ham); if (k) { if (say?.raf !== k) geriBildirim("ayni"); return rafAc(k); } if (/^\d{8,14}$/.test(String(ham).trim())) { if (!say) sonucYaz("bos", { not: "Bu ürün barkodu. Rafın kendi barkodunu okut (MDO150 gibi)." }); } else if (kaynak === "elle") sonucYaz("bos", { not: "Raf kodunu yaz (MDO150 gibi)." }); return null; }

function isListeYaz() {
  const ul = $("kalanlar"), satir = (bas, sol, sag, sil) => { const li = document.createElement("li"), a = eleman("span", sol); li.append(eleman("b", bas), a); a.append(eleman("i", sag)); if (sil) { const b = eleman("button", "Sil"); b.addEventListener("click", () => { sil(); isSakla(); sayaclar(); }); li.append(b); } return li; };
  if (is === "depo") ul.replaceChildren(...Object.entries(depo.raflar).filter(([, u]) => Object.keys(u).length).flatMap(([raf, u]) => [satir(raf, "", Object.values(u).reduce((t, x) => t + x.kac, 0) + " kutu"), ...Object.entries(u).map(([no, x]) => satir(x.ad || isAdYaz(esle(no) ?? no) || no, no, x.kac + " kutu", () => { depo = isler.depoCikar(depo, raf, no, true); }))]));
  else if (is === "sayim") ul.replaceChildren(...isler.sayimSatir(raflar).map(([k, x]) => satir(k, [x.an, x.kodlar && Object.keys(x.kodlar).length + " çeşit"].filter(Boolean).join(", "), x.adet + " kutu", () => { delete raflar[k]; saklaYaz(ANAHTAR.raflar, raflar); })));
  else if (is === "rpt") ul.replaceChildren(...rpt.map(x => satir(x.ad || x.no, x.no, isler.bedenYazi(x), () => { rpt = rpt.filter(y => y.no !== x.no); })));
  else {
    const t = topla[is], e = isler.eksikler(t.hedef, t.okutma);
    ul.replaceChildren(...isler.koliler(t.okutma).flatMap(k => [satir("Koli " + k.koli, "", k.adet + " çift"), ...k.urun.map(u => satir(u.ad || u.no, u.no, u.adet + " çift", () => { t.okutma = t.okutma.filter(x => !(x.no === u.no && x.koli === k.koli)); }))]),
      ...(e.length ? [satir("Daha bulunmayan: " + e.length + " ürün", "", ""), ...e.slice(0, 200).map(x => satir(x.ad || x.no, x.no, x.istenen != null ? `${x.ayrilan} / ${x.istenen}` : ""))] : []));
  }
  if (!ul.children.length) ul.append(eleman("li", "Henüz bir şey okutmadın."));
}
function isSayac() {
  if (is === "sayim") { const n = Object.keys(raflar).length; $("durum").hidden = false; $("tamam").hidden = $("yol").hidden = $("koliDugme").hidden = true; $("tamam").hidden = true; $("sKalan").textContent = n ? `${n} raf sayıldı` : "Sayılan raf"; $("sOzet").textContent = n ? isler.sayimAdet(raflar).toLocaleString("tr-TR") + " kutu" : "0"; $("kalanYazi").textContent = "Liste"; $("pKalanBas").textContent = "Sayım"; $("paylas").hidden = $("paylasExcel").hidden = $("isTemizle").hidden = !n; $("paylas").textContent = "Listeyi paylaş"; if (!$("pKalan").hidden) isListeYaz(); return; }
  const t = topla[is], n = is === "depo" ? isler.depoAdet(depo) : is === "rpt" ? isler.rptAdet(rpt) : t?.okutma.length ?? 0, istenen = Object.values(t?.hedef ?? {}).reduce((a, h) => a + (h.istenen ?? 0), 0), bitti = !!t?.hedef && !isler.eksikler(t.hedef, t.okutma).length;
  $("durum").hidden = bitti; $("tamam").hidden = !bitti; $("tamam").textContent = bitti ? `Hepsi tamam: ${n} çift` : "";
  $("sKalan").textContent = is === "depo" ? "Yazılan kutu" : is === "rpt" ? "İstenen" : "Ayrılan"; $("sOzet").textContent = is === "depo" ? `${n} kutu, ${Object.keys(depo.raflar).length} raf` : istenen ? `${n} / ${istenen} çift` : `${n} çift`; $("yol").hidden = !istenen; $("cubuk").style.width = istenen ? Math.min(100, (n / istenen) * 100) + "%" : "0";
  $("kalanYazi").textContent = "Liste"; $("pKalanBas").textContent = IS_ADI[is]; $("paylas").hidden = $("paylasExcel").hidden = $("isTemizle").hidden = !n; $("paylas").textContent = "Listeyi paylaş";
  $("koliDugme").hidden = is === "rpt"; $("koliDugme").textContent = is === "depo" ? depo.raf || "Raf seç" : t ? `Koli ${t.koli} +` : ""; if (is === "depo") $("koliDugme").hidden = !depoYerlestir;
  if (!$("pKalan").hidden) isListeYaz();
}
/** İşi açar: listesi varsa çalışma ekranı, yoksa yükleme ekranı. */
function isAc(ne) {
  say = null; tarayici.toplu(false); sayOrtu([]); $("sayDugme").hidden = true; $("kamera").classList.remove("saymada");
  is = ne; saklaYaz(ANAHTAR.is, is); suzgec.gorulen.clear(); bekleyenBarkod = ""; aramaNo++; isSon = null;
  $("isAdi").textContent = { iade: "İade", transfer: "Transfer" }[is] ?? IS_ADI[is]; $("excelDugme").hidden = is !== "etiket"; $("isExcel").hidden = is !== "iade" && is !== "transfer"; $("koliDugme").hidden = $("paylasExcel").hidden = $("isTemizle").hidden = true;
  $("isKart").hidden = $("barkodla").hidden = $("noYaz").hidden = $("oneri").hidden = true; $("sonuc").hidden = false;
  if (is === "etiket") { $("depoMod").hidden = true; if (liste) basla(); else ekran("bos"); return; }
  $("depoMod").hidden = is !== "depo"; if (is === "sayim") { ekran("calis"); sayimBekle(); tarayici.ac(); sesNotYaz(); return; } if (is === "depo") { ekran("calis"); depoModu(!isler.depoAdet(depo)); tarayici.ac(); sesNotYaz(); return; }
  if (!hazir()) { topEkrani(); return; }
  sonucYaz("bos", { not: is === "rpt" ? "Numarası biten ayakkabının kutusunu ya da kalan bir çiftini okut." : topla[is].hedef ? "Kutuyu okut: ayrılacak mı, kalacak mı söyleyeyim." : `Kutuları okut, Koli ${topla[is].koli} için yazayım.` });
  ekran("calis"); sayaclar(); tarayici.ac(); sesNotYaz();
}
function topEkrani() { $("topBaslik").textContent = IS_ADI[is]; $("topHata").textContent = ""; $("topVazgec").hidden = !topla[is]; ekran("topYukle"); }
/** Haftalık Excel yalnız fiyatı değişenleri taşır. Yüklenen listelerin fiyatı burada kalır: ürün sonraki hafta listede olmasa da son bilinen fiyatı gösterilir. { Generic: [fiyat, tarih, ad, sezon, cins] } */
let fiyatlar = saklaOku(ANAHTAR.fiyatlar, {});
function fiyatSakla() {
  const t = new Date().toLocaleDateString("tr-TR", { day: "numeric", month: "long" }), y = {}; for (const u of liste.urunler.values()) { const f = u.yeni ?? u.eski; if (u.generic && f != null && f > 0) y[u.generic] = [f, t, adYaz(u), u.sezon ?? "", u.cins ?? ""]; }
  if (!Object.keys(y).length) return; for (const g of Object.keys(y)) delete fiyatlar[g]; let e = [...Object.entries(fiyatlar), ...Object.entries(y)].slice(-8000); fiyatlar = Object.fromEntries(e);
  while (!saklaYaz(ANAHTAR.fiyatlar, fiyatlar) && e.length > 200) { e = e.slice(-Math.floor(e.length / 2)); fiyatlar = Object.fromEntries(e); } // telefonda yer azsa en eskiler bırakılır
}
const sonFiyat = g => { const f = fiyatlar[g]; return f ? { generic: g, barkod: g, ad: f[2], eski: null, yeni: f[0], sezon: f[3], cins: f[4], tarih: f[1] } : null; };
/** Son okutulanlar: yalnız bu telefonda, en çok 30. Dokununca ürün o anki listeden yeniden bakılır. */
let gecmis = saklaOku(ANAHTAR.gecmis, []);
function gecmiseYaz(k, durum, u) { if (durum === "yok" && k.length < 9) return; gecmis = [{ k, durum, ad: u ? adYaz(u) : "", fiyat: u?.yeni ?? u?.eski ?? null, an: Date.now() }, ...gecmis.filter(x => x.k !== k)].slice(0, 30); saklaYaz(ANAHTAR.gecmis, gecmis); }
function gecmisYaz() {
  const bugun = new Date().toDateString(); $("evGecmis").hidden = !gecmis.length || !liste;
  $("gecmisListe").replaceChildren(...gecmis.slice(0, 4).map(x => {
    const b = eleman("button", ""), sol = eleman("div", ""), sag = eleman("div", ""), d = eleman("span", { degisti: "Etiket değişecek", ayni: "Fiyat değişimi yok", yok: "Listede yok" }[x.durum]), t = new Date(x.an); d.dataset.durum = x.durum; b.className = "gecmis";
    sol.append(eleman("b", x.ad || x.k), d); sag.append(eleman("b", x.fiyat != null ? fiyatYaz(x.fiyat) : ""), eleman("span", t.toDateString() === bugun ? t.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }) : t.toLocaleDateString("tr-TR", { day: "numeric", month: "short" }))); b.append(sol, sag);
    b.addEventListener("click", () => { isAc("etiket"); if (!$("calis").hidden) goster(x.k, "elle"); }); return b;
  }));
}
/** Müdüre ya da vardiyaya atılacak kısa durum yazısı: yalnız sayılar, ürün ve fiyat yok. */
function ozetPaylas() {
  const n = x => x.toLocaleString("tr-TR"), s = liste && sayilar(), l = [new Date().toLocaleString("tr-TR", { dateStyle: "long", timeStyle: "short" }), ""], r = Object.keys(raflar).length;
  if (s) l.push(liste.bolge ? `Etiket değişimi: ${n(s.yapilan)} etiket bulundu` : `Etiket değişimi: ${n(s.yapilan)} tamam, ${n(s.kalan)} kaldı`); if (r) l.push(`Sayım: ${n(r)} raf, ${n(isler.sayimAdet(raflar))} kutu`); if (rpt.length) l.push(`RPT: ${n(isler.rptAdet(rpt))} çift istendi`);
  for (const i of ["iade", "transfer"]) if (topla[i]?.okutma.length) l.push(`${i === "iade" ? "İade" : "Transfer"}: ${n(topla[i].okutma.length)} çift, ${topla[i].koli} koli`); if (isler.depoAdet(depo)) l.push(`Depo yeri: ${n(isler.depoAdet(depo))} kutu yazıldı`);
  if (l.length === 2) l.push("Henüz kayıt yok."); return metinPaylas("Durum özeti", "Durum özeti, " + l.join("\n"));
}
function evAc() {
  sayYarim(); if (say) sayimBekle();
  stokDonus = ""; evYazici(); ekran("ev");
  const sayi = n => n.toLocaleString("tr-TR"), yaz = (id, n, birim, ek = "") => { $(id).replaceChildren(eleman("b", sayi(n)), " " + birim + ek); $(id).parentElement.dataset.dolu = !!n; }, yok = (id, yazi) => { $(id).textContent = yazi; $(id).parentElement.dataset.dolu = "false"; }, cift = is => { const t = topla[is], n = t?.okutma.length ?? 0; yaz(is === "iade" ? "evIade" : "evTransfer", n, "çift", n ? `, koli ${t.koli}` : ""); };
  const bugun = new Date(), g = new Date(Date.UTC(bugun.getFullYear(), bugun.getMonth(), bugun.getDate())); g.setUTCDate(g.getUTCDate() + 4 - (g.getUTCDay() || 7)); // haftanın perşembesi: ISO hafta numarası
  $("evTarih").textContent = bugun.toLocaleDateString("tr-TR", { weekday: "long", day: "numeric", month: "long" }) + ", " + Math.ceil(((g - Date.UTC(g.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7) + ". hafta";
  gecmisYaz(); $("evOzetYazi").textContent = "Metin olarak"; $("evAnaYazi").textContent = liste ? "Barkod okut" : "Excel yükle"; $("evListe").textContent = liste ? "Yenile, ayarlar" : "Yüklü değil"; { const s = liste && sayilar(); $("evBulunan").textContent = !s ? "" : liste.bolge ? `${sayi(s.yapilan)} etiket bulundu` : s.kalan ? `${sayi(s.kalan)} etiket kaldı` : "Hepsi tamam"; }
  if (liste) yaz("evEtiket", liste.urunler.size, "ürün"); else yok("evEtiket", "Liste yüklü değil"); if (stok) yaz("evStok", Object.keys(stok.stok).length, "model", ", " + stok.tarih); else yok("evStok", "Yüklü değil");
  { const n = Object.keys(raflar).length; yaz("evSayim", n, "raf", n ? `, ${sayi(isler.sayimAdet(raflar))} kutu` : ""); } yaz("evRpt", isler.rptAdet(rpt), "çift"); yaz("evDepo", isler.depoAdet(depo), "kutu"); yaz("evSira", siraAdet(), "etiket"); cift("iade"); cift("transfer");
  for (const [id, t] of Object.entries({ evSayim: "Kutu barkodlarını say", evRpt: "Eksik numara iste", evIade: "Gidecekleri ayır", evTransfer: "Koli koli topla", evDepo: "Kutu hangi rafta" })) if ($(id).parentElement.dataset.dolu === "false") $(id).textContent = t; // boşken sıfır değil, işin ne olduğu yazar
}

/** Bir barkodun cevabını gösterir. Dönen: "degisti" | "ayni" | "yok" | null (barkod değil). */
function goster(ham, kaynak = "elle") {
  if (is === "sayim") return sayimGoster(ham, kaynak);
  if (is !== "etiket") return hazir() ? isGoster(ham, kaynak) : null;
  if (!liste) return null;
  const k = kaynak === "elle" ? elleNumara(ham) : barkodSade(ham);
  $("noYaz").hidden = $("oneri").hidden = true; aramaNo++;
  if (k === null) return null;
  if (!k) { if (kaynak === "elle") sonucYaz("bos", { not: "En az 6 rakam yaz." }); return null; }
  sayim[kaynak]++;
  if (kaynak === "kamera" && liste.yalnizGeneric && !esle(k) && !bul(k)) {
    tanimsizYaz(k); return "tanimsiz";
  }
  sonGosterilen = k;
  const eskiBilgi = !bul(k) && sonFiyat(esle(k) ?? k), u = bul(k) ?? (eskiBilgi || undefined), durum = !u ? "yok" : eskiBilgi ? "ayni" : degisti(u) ? "degisti" : "ayni";
  const once = durum === "degisti" && okutulan.has(etiketNo(u));
  let simdiBitti = false;
  if (durum === "degisti" && !once) { okutulan.add(etiketNo(u)); saklaYaz(ANAHTAR.okutulan, [...okutulan]); simdiBitti = sayilar().kalan === 0; }
  const not = once ? "Bunu daha önce okuttun." : durum === "degisti" && u.yeni == null ? "Yeni fiyat listede okunamadı." : eskiBilgi ? `Bu hafta listede yok. Fiyat ${eskiBilgi.tarih} listesinden, basmadan önce reyondakiyle karşılaştır.` : durum === "yok" ? (liste.bolge ? "Numara doğruysa bu hafta fiyatı değişmemiş. Excel'de olmadığı için fiyatını yazamıyorum." : "Bu ürün listede değil.") : "";
  { // basılacak etiketin bilgisi: outlet'te kutunun kendi barkodu ve numarası, sezonda modelin raf etiketi
    const kutu = u?.sezon === "OUTLET", bk = k.length === 13 ? k : "", no = u ? u.generic || u.barkod : "";
    const ay = durum === "ayni"; basAday = (ay ? u.yeni ?? u.eski : durum === "degisti" ? u.yeni : null) != null ? { tip: kutu ? "kutu" : "raf", okunan: bk, ad: u.ad || "", eski: ay ? null : u.eski, yeni: ay ? u.yeni ?? u.eski : u.yeni, taksitEski: ay ? null : u.taksitEski ?? null, taksitYeni: ay ? u.taksitYeni ?? u.taksitEski ?? null : u.taksitYeni ?? null, no, barkod: bk, beden: kutu ? u.beden || stok?.barkod[bk]?.[1] || "" : "", tur: ay ? "" : turBul(u) } : null; /* değişmeyen: beyaz rulo, tek fiyat */ if (basAday && !ay && kagit.otomatik && kaynak === "kamera") basEkle(); basYaz();
  }
  gecmiseYaz(k, durum, u); $("yer").textContent = depoYazi(u?.generic || esle(k) || k);
  sonucYaz(durum, { u, kod: u ? etiketKodu(u) : esle(k) ? "Generic " + esle(k) : k, not });
  stokYaz($("stok"), u?.generic || esle(k) || (k.length === 9 ? k : k.length === 12 ? genericSade(k) : k), k); // sonucYaz'dan SONRA: kartın yeni durumuna bakar
  sayaclar(); geriBildirim(durum);
  if (simdiBitti) setTimeout(() => geriBildirim("tamam"), 450);
  return durum;
}

// ---------- kamera ----------
const zorla = new URLSearchParams(location.search).get("okuyucu");
let sonKamera = {};
const tarayici = new Tarayici(document.querySelector("#kamera video"), {
  zorla,
  bulundu(kodlar, an) {
    if (!hazir() || acikPanel || $("calis").hidden || Date.now() < basTut) { say?.duvar.duraklat(); return; } // açık panel cevabı örter: o sırada okutulan sayılmasın; sayımda bu süre "kutu gitti" sayılmasın
    if (is === "sayim" && say?.foto) { sayOrtu([]); return; } if (is === "sayim" && say) { const v = document.querySelector("#kamera video"), baska = kodlar.find(x => x.uzaklik < 0.32 && isler.rafKodu(x.kod)); const he = an < say.hemen && kodlar.length > 0; if (he) say.hemen = 0; sayOrtu(sayGor(kodlar, an, v.clientHeight / (v.clientWidth || 1), he)); if (baska && isler.rafKodu(baska.kod) !== say.raf) rafAc(isler.rafKodu(baska.kod)); return; }
    if (bekleyenBarkod) { const y = kodlar.find(x => barkodSade(x.kod) === bekleyenBarkod); if (y) bekleyenYer = { x: y.x, y: y.y, en: y.en, an }; }
    const hepsi = kodlar.map(x => ({ k: is === "sayim" ? isler.rafKodu(x.kod) || (say ? "" : barkodSade(x.kod)) : barkodSade(x.kod), u: x.uzaklik })).filter(x => x.k), orta = hepsi.find(x => x.u < 0.32)?.k; // yalnız ortadaki: kenardaki komşu etiket okunmaz
    suzgec.tazele(hepsi.map(x => x.k), an);
    if (!orta || suzgec.gorulen.get(orta) === an) { dolum(0); return; } // az önce okundu, hâlâ görüşte
    sabit.sure = is === "etiket" || is === "rpt" ? bekleme : bekleme * 0.55;
    const oran = an < hemenAn ? 1 : sabit.gor(orta, an); if (oran === 1) hemenAn = 0; dolum(oran < 1 ? oran : 0); if (oran === 1 && suzgec.gor(orta, an)) goster(orta, "kamera");
  },
  durum(d) {
    sonKamera = d;
    $("kamera").hidden = !d.acik; $("kameraYok").hidden = !!d.acik;
    $("kameraNot").textContent = d.asama ?? d.hata ?? ""; $("kameraNot").classList.toggle("uyari", !d.asama);
    $("isik").hidden = d.isik == null; $("isik").setAttribute("aria-pressed", String(!!d.isik)); $("isik").setAttribute("aria-label", d.isik ? "Işığı kapat" : "Işığı aç");
    $("yakin").hidden = d.yakin == null; $("yakin").setAttribute("aria-pressed", String(!!d.yakin)); $("yakin").setAttribute("aria-label", d.yakin ? "Uzaklaştır" : "Yakınlaştır"); $("yakin").textContent = d.yakin ? "1x" : "2x";
    if (d.okuyucu) $("okuyucuBilgi").textContent = d.okuyucu === "yerel" ? "Okuyucu: telefonun kendi barkod okuyucusu." : "Okuyucu: uygulamayla gelen okuyucu (zxing).";
  },
});
let hemenAn = 0;
$("cek").addEventListener("click", () => {
  if (is === "sayim" && say) { if (!sonKamera.acik) { $("sayFoto").click(); return; } say.foto = false; say.hemen = performance.now() + 2500; tarayici.ac(); return; } // turuncu düğme: görüneni hemen say, kamera açık kalır
  if (!sonKamera.acik) { $("foto").click(); return; } // kamera yoksa telefonun kendi kamerası
  hemenAn = performance.now() + 2500; suzgec.gorulen.clear(); // az önce okunanı da yeniden okur
});
let yeniSurum = false;
document.addEventListener("visibilitychange", () => {
  if (yeniSurum) { location.reload(); return; }
  if (document.hidden) { sayYarim(); say?.duvar.duraklat(); tarayici.kapat({ gecici: true }); return; }
  if (hazir() && tarayici.istek) tarayici.ac();
  sesNotYaz();
  navigator.serviceWorker?.getRegistration().then(k => k?.update()).catch(() => {}); // uygulama öne gelince yeni sürüm var mı bak
});

// ---------- liste ----------
const sutunAdi = (s, j) => (j == null ? "yok" : sutunHarfi(j) + (s.baslik[j] ? " (" + s.baslik[j] + ")" : ""));
function listeKur(sonuc, ad) {
  const s = sonuc.sutunlar, notlar = [];
  if (sonuc.eksik.includes("fiyat")) notlar.push("Fiyat sütunu bulunamadı: listedeki her ürün 'değişecek' sayılıyor. Yanlışsa sütunları elle seç.");
  else if (s.eski == null) notlar.push("Eski fiyat sütunu yok: listedeki her ürün 'değişecek' sayılıyor.");
  if (s.tahmin) notlar.push(`Fiyat sütunlarını başlıktan çıkaramadım, tahmin ettim: eski ${sutunAdi(s, s.eski)}, yeni ${sutunAdi(s, s.yeni)}. Yanlışsa sütunları elle seç.`);
  if (sonuc.tekrar) notlar.push(`${sonuc.tekrar} barkod listede iki kez geçiyor (son satır geçerli).`);
  if (sonuc.atlanan) notlar.push(`${sonuc.atlanan} satırda barkod yok, atlandı.`);
  const parca = [["Barkod", s.yalnizGeneric ? null : s.barkod], ["ürün adı", s.ad], ["eski fiyat", s.eski], ["yeni fiyat", s.yeni], ["taksitli eski", s.taksitEski], ["taksitli yeni", s.taksitYeni], ["liste tipi", s.listeTipi], ["indirim/revize", s.tur], ["sezon/outlet", s.sezon], ["Generic No", s.yalnizGeneric ? s.barkod : s.generic]];
  const sutunlar = "Okunan sütunlar: " + parca.filter(([, j]) => j != null).map(([a, j]) => a + " " + sutunAdi(s, j)).join(", ") + ".";
  const sayi = n => n.toLocaleString("tr-TR");
  const ozet = s.listeTipi != null ? `Liste tipi ${BIZIM_TIP}: ${sayi(sonuc.urunler.size)} ürün alındı, diğer tiplerden ${sayi(sonuc.tipDisi)} satır elendi.` : `Dikkat: liste tipine göre ayıklanmadı, ${sayi(sonuc.urunler.size)} ürünün hepsi alındı.`;
  if (s.yalnizGeneric) notlar.push("Listede barkod yok, yalnız Generic No var. İlk kez okuttuğun barkodda Generic No'yu bir kez yazman gerekir; sonra tanır.");
  if (s.tur == null && s.eski != null && s.yeni != null) notlar.push("Fiyatı düşen ürün indirim, artan ürün revize sayılır.");
  liste = { ad, urunler: sonuc.urunler, notlar, sutunlar, yalnizGeneric: s.yalnizGeneric, sezonSor: s.sezon == null, ozet, bolge: s.yalnizGeneric && sonuc.tipDisi > 0 };
  sezonBul(); liste.sezonKural = 2; okutulan = new Set(); saklaYaz(ANAHTAR.okutulan, []); gecmis = []; saklaYaz(ANAHTAR.gecmis, gecmis); fiyatSakla(); // fiyatlar yalnız liste yüklenince, o günün tarihiyle saklanır
  const saklandi = listeSakla();
  if (!saklandi) liste.notlar.push("Liste telefona kaydedilemedi (çok büyük): sayfa kapanırsa yeniden seçmen gerekir.");
  navigator.storage?.persist?.().catch(() => {}); // telefon yer açarken listeyi silmesin
  yeniYuklendi = true; sonGosterilen = ""; suzgec.gorulen.clear(); basla();
}
const listeSakla = () => saklaYaz(ANAHTAR.liste, { ad: liste.ad, notlar: liste.notlar, sutunlar: liste.sutunlar, yalnizGeneric: liste.yalnizGeneric, sezonSor: liste.sezonSor, ozet: liste.ozet, bolge: liste.bolge, sezonKural: liste.sezonKural,
  urunler: [...liste.urunler.values()].map(u => [u.barkod, u.ad, u.eski, u.yeni, u.tur, u.sezon, u.taksitEski, u.taksitYeni, u.generic, u.beden, u.cins]) });
/** Sezon/outlet: listede yazmıyorsa ürün yılından bulunur. Yanlış çıkanı kullanıcı karttaki yazıya dokunup çevirir, düzeltme sonraki listelerde de geçerli. */
let sezonDuzelt = saklaOku(ANAHTAR.sezon, {});
function sezonBul() {
  const l = [...liste.urunler.values()], t = l.some(u => u.sezon) ? null : sezonTahmin(l); if (t) { liste.sezonSor = false; liste.notlar.push(`Sezon / outlet ürün yılından bulunur: ${t.yil} ve ${t.yil - 1} ürünleri sezon (${t.sezon.toLocaleString("tr-TR")}), eskiler outlet (${t.outlet.toLocaleString("tr-TR")}). Yanlış yazarsa okuttuktan sonra o yazıya dokun, düzelir.`); }
  for (const u of l) { const d = sezonDuzelt[u.generic || u.barkod]; if (d) u.sezon = d; }
  return !!t;
}
/** Listede ne yazı ne yıl kodu varsa bir kez sorar: etiket sayısı buna göre değişir. */
let yeniYuklendi = false, sonGosterilen = "";
function basla() { if (liste.sezonSor) { $("sorOzet").textContent = liste.ozet ?? ""; ekran("sor"); } else calismaEkrani(); }
function sezonSec(ne) { for (const u of liste.urunler.values()) u.sezon = ne; liste.sezonSor = false; liste.generic = null; listeSakla(); const son = sonGosterilen; calismaEkrani(); if (son) goster(son, "elle"); }
function calismaEkrani() { if (liste.yalnizGeneric) setTimeout(() => yaziOkuyucu().catch(() => {}), 1500); // yazı okuyucu önden hazırlansın, ilk kutuda beklenmesin
  const s = sayilar();
  const sayi = n => n.toLocaleString("tr-TR"), bilgi = n => /^(Listede barkod yok|İndirim\/revize|Fiyatı düşen|Sezon \/ outlet)/.test(n), sz = [...liste.urunler.values()].reduce((t, u) => { if (u.sezon === "OUTLET") t[1]++; else if (u.sezon) t[0]++; return t; }, [0, 0]);
  $("listeAd").textContent = liste.ad; $("listeUrun").textContent = sayi(liste.urunler.size); $("listeDegisen").textContent = sayi(s.degisen); $("listeSezonSatir").hidden = !(sz[0] + sz[1]); $("listeSezon").textContent = sayi(sz[0]) + " / " + sayi(sz[1]);
  $("listeNot").textContent = liste.notlar.filter(n => !bilgi(n)).join(" "); $("listeAciklama").textContent = liste.notlar.filter(bilgi).join(" ");
  $("sutunBilgi").textContent = liste.sutunlar ?? "";
  $("sutunDugme").hidden = !hamSatirlar;
  $("listeOzet").textContent = $("sorOzet").textContent = liste.ozet ?? "";
  sonucYaz("bos", { not: (yeniYuklendi && liste.ozet ? liste.ozet + " " : "") + "Barkodu kameraya göster." }); yeniYuklendi = false;
  ekran("calis"); sayaclar(); tarayici.ac(); sesNotYaz();
}
function kipYaz() { $("cek").dataset.say = String(is === "sayim" && !!say); }
function ekran(ad) { panelKapat(); $("kip").hidden = ad !== "calis"; for (const e of ["ev", "stokEkran", "bos", "calis", "sutun", "sor", "topYukle"]) $(e).hidden = e !== ad; $("vazgec").hidden = !(ad === "bos" && liste); if (ad !== "calis") tarayici.kapat(); kipYaz(); }

// ---------- paneller (kalanlar, elle yaz, liste) ----------
let acikPanel = null, panelAcan = null;
addEventListener("keydown", e => { if (e.key === "Tab") document.documentElement.dataset.klavye = ""; }, true); addEventListener("pointerdown", () => { delete document.documentElement.dataset.klavye; }, true);
function panelAc(id, acan) {
  panelKapat(); acikPanel = $(id); panelAcan = acan; if (id === "pYazici") { $("yaziciYok").hidden = dogrudan(); $("yaziciAra").hidden = !dogrudan(); } acikPanel.hidden = false; document.querySelector("main").inert = true;
  if (id === "pBas") basPanel(); if (id === "pRaf") rafYaz();
  if (id === "pKalan") kalanlariYaz();
  if (id === "pVeri") veriYaz();
  if (id === "pListe") $("kameraGunluk").textContent = "Kamera: " + (tarayici.gunluk.join(", ") || "henüz denenmedi") + ".";
  if (id === "pElle") { if ($("noYaz").hidden) bekleyenBarkod = ""; $("elleBilgi").textContent = bekleyenBarkod ? "Okuttuğun barkod bu ürüne bağlanacak: " + bekleyenBarkod : ""; } // soru ekrandaysa hangi düğmeden girilirse girilsin barkod öğrenilir
  if (id === "pElle") { const r = is === "sayim"; $("pElleBas").textContent = r ? "Raf kodunu yaz" : "Numarayı yaz"; $("elle").inputMode = r ? "text" : "numeric"; $("elle").placeholder = r ? "MDO150" : "Generic No ya da barkod"; $("elleIpucu").hidden = $("elleAd").parentElement.hidden = r; $("elleAd").value = ""; $("elleSonuc").hidden = true; }
  (id === "pElle" ? $("elle") : acikPanel.querySelector(".kapat")).focus();
}
function panelKapat() { if (!acikPanel) return; acikPanel.hidden = true; acikPanel = null; document.querySelector("main").inert = false; panelAcan?.focus({ preventScroll: true }); panelAcan = null; }

async function dosyaSecildi(f) {
  $("dosyaHata").textContent = "";
  let satirlar;
  $("yukleYazi").textContent = "Okunuyor…"; await new Promise(c => setTimeout(c, 30)); // büyük Excel birkaç saniye sürer: önce yazı görünsün
  try { satirlar = await dosyaSatirlari(f.name, new Uint8Array(await f.arrayBuffer())); }
  catch (h) { $("dosyaHata").textContent = h.message || "Dosya okunamadı."; return; }
  finally { $("yukleYazi").textContent = "Excel listesi yükle"; }
  hamSatirlar = satirlar; hamAd = f.name;
  { const k = isler.katalogCikar(satirlar, sutunBul(satirlar)); if (Object.keys(k).length) { katalog = k; saklaYaz(ANAHTAR.katalog, k); } }
  try { listeKur(listeCikar(satirlar), f.name); }
  catch (h) { if ((h.eksik?.includes("barkod") || h.eksik?.includes("listeTipi")) && satirlar.length) { sutunEkrani(h.message); if (h.eksik.includes("listeTipi")) $("digerSutun").open = true; } else $("dosyaHata").textContent = h.message || "Dosya okunamadı."; }
}

// ---------- sütunları elle seçme ----------
const SECIM = [["secBarkod", "barkod", false], ["secAd", "ad", true], ["secEski", "eski", true], ["secYeni", "yeni", true], ["secTur", "tur", true], ["secSezon", "sezon", true], ["secTaksitEski", "taksitEski", true], ["secTaksitYeni", "taksitYeni", true], ["secGeneric", "generic", true], ["secListeTipi", "listeTipi", true]];
function sutunEkrani(mesaj = "") {
  const bulunan = sutunBul(hamSatirlar), secenek = sutunSecenekleri(hamSatirlar, bulunan);
  for (const [id, alan, bosOlur] of SECIM) {
    const sel = $(id); sel.textContent = "";
    if (bosOlur) sel.append(new Option("Yok", ""));
    else if (bulunan.barkod == null) sel.append(new Option("Seç", ""));
    for (const o of secenek) sel.append(new Option(`${o.harf}: ${o.baslik || "başlıksız"}${o.ornek ? " (" + o.ornek + ")" : ""}`, String(o.no)));
    sel.value = bulunan[alan] == null ? "" : String(bulunan[alan]);
  }
  $("sutunHata").textContent = mesaj; $("digerSutun").open = false;
  $("tipSutun").value = BIZIM_TIP;
  ekran("sutun");
}
function sutunUygula() {
  const v = Object.fromEntries(SECIM.map(([id, alan]) => [alan, $(id).value === "" ? null : Number($(id).value)]));
  const dolu = Object.values(v).filter(x => x != null);
  if (v.barkod == null) { $("sutunHata").textContent = "Barkod sütununu seçmelisin."; return; }
  if (new Set(dolu).size !== dolu.length) { $("sutunHata").textContent = "Aynı sütunu iki iş için seçemezsin."; return; }
  const tipSonuc = tipKaydet($("tipSutun").value);
  if (tipSonuc === "gecersiz") {
    $("sutunHata").textContent = TIP_HATA;
    return;
  }
  tipYaz();
  try { listeKur(listeCikar(hamSatirlar, v), hamAd); } catch (h) { $("sutunHata").textContent = h.message; }
}

// ---------- paylaşma ----------
let bildirimSayaci = 0;
function bildir(yazi) { $("bildirim").textContent = yazi; $("evOzetYazi").textContent = "Kopyalandı"; const n = ++bildirimSayaci; setTimeout(() => { if (n === bildirimSayaci) { $("bildirim").textContent = ""; $("evOzetYazi").textContent = "Metin olarak"; } }, 5000); }
async function paylas() {
  if (is !== "etiket") {
    const tarih = new Date().toLocaleString("tr-TR", { dateStyle: "short", timeStyle: "short" }), t = topla[is];
    return metinPaylas(IS_ADI[is], is === "sayim" ? isler.sayimMetni(raflar, tarih) : is === "depo" ? isler.depoMetni(depo, tarih) : is === "rpt" ? isler.rptMetni(rpt, tarih) : isler.toplaMetni(IS_ADI[is], t.hedef, t.okutma, tarih));
  }
  const bilgi = { listeAdi: liste.ad, tarih: new Date().toLocaleString("tr-TR", { dateStyle: "short", timeStyle: "short" }) };
  const metin = liste.bolge ? bulunanMetni(bulunanlar(), bilgi) : kalanMetni(liste.urunler, okutulan, bilgi);
  return metinPaylas(liste.bolge ? "Değişecek etiketler" : "Okutulmayan etiketler", metin);
}
async function metinPaylas(title, text) {
  if (kopru) { await kopru.postMessage({ is: "paylas", metin: text }).catch(() => {}); return; }
  if (navigator.share) { try { await navigator.share({ title, text }); return; } catch (h) { if (h?.name === "AbortError") return; } }
  try { await navigator.clipboard.writeText(text); bildir("Liste kopyalandı; istediğin yere yapıştır."); } catch { indir(new File([text], "liste.txt", { type: "text/plain" })); }
}
function indir(dosya) { const a = document.createElement("a"); a.href = URL.createObjectURL(dosya); a.download = dosya.name; a.click(); bildir("Liste dosya olarak indirildi."); }
async function excelPaylas() {
  const v = is === "sayim" ? isler.sayimTablo(raflar, sayBilgi) : is === "depo" ? isler.depoTablo(depo) : is === "rpt" ? isler.rptTablo(rpt) : isler.toplaTablo(topla[is].okutma);
  if (kopru) { await kopru.postMessage({ is: "paylas", ad: is + ".csv", metin: isler.csvYaz(v) }).catch(() => {}); return; }
  const f = new File([isler.csvYaz(v)], is + "-" + new Date().toLocaleDateString("sv-SE") + ".csv", { type: "text/csv" });
  if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f], title: IS_ADI[is] }); return; } catch (h) { if (h?.name === "AbortError") return; } }
  indir(f);
}

// ---------- düğmeler ----------
document.addEventListener("pointerdown", sesHazirla, { passive: true });
$("dosya").addEventListener("change", async e => { const f = e.target.files[0]; if (f) await dosyaSecildi(f); e.target.value = ""; });
$("ornekDugme").addEventListener("click", async () => {
  try { const y = await fetch("./ornek/ornek-kamera.csv"); if (!y.ok) throw new Error(); await dosyaSecildi(new File([await y.arrayBuffer()], "ornek-kamera.csv")); }
  catch { $("dosyaHata").textContent = "Örnek liste açılamadı."; }
});
$("elleDugme").addEventListener("click", () => {
  const yazi = $("elle").value, barkod = bekleyenBarkod; $("elle").value = ""; panelKapat();
  const ne = goster(yazi, "elle");
  if (!barkod || !ne) return;
  // barkodu yalnız kesin bilinen Generic No'ya bağla: listede bulunan ya da tamamı yazılan
  const r = numaraAyikla(yazi), u = is === "etiket" ? bul(elleNumara(yazi) ?? "") : { generic: isSon?.no.length === 9 ? isSon.no : undefined }, g = u?.generic ?? (r.length === 9 || r.length === 12 ? genericSade(r) : "");
  if (g) { const oldu = ogren(barkod, g), e = $(is === "etiket" ? "not" : "isBilgi"); e.textContent += (e.textContent ? " " : "") + (oldu ? "Barkodu öğrendim, artık okutunca tanırım." : "Telefonda yer kalmadı, bu barkodu hatırlayamayacağım."); }
});
$("noYaz").addEventListener("click", () => { const b = bekleyenBarkod; panelAc("pElle", $("noYaz")); bekleyenBarkod = b; $("elleBilgi").textContent = b ? "Okuttuğun barkod: " + b : ""; });
function hafizaYaz() { const n = Object.keys(tanidik).length; $("hafizaSil").hidden = !n; $("hafizaSil").firstElementChild.textContent = `Öğrenilen ${n} barkodu unut`; }
let hafizaAn = 0; // emekle öğretilen barkodlar tek yanlış dokunuşla gitmesin
$("hafizaSil").addEventListener("click", () => { if (Date.now() - hafizaAn > 4000) { hafizaAn = Date.now(); $("hafizaSil").firstElementChild.textContent = "Emin misin? Bir daha dokun"; setTimeout(hafizaYaz, 4000); return; } hafizaAn = 0; tanidik = {}; saklaYaz(ANAHTAR.tanidik, tanidik); hafizaYaz(); });
hafizaYaz();
/** Model adıyla arama: haftalık listeden, dokununca numarası yazılmış gibi işler (bekleyen barkod varsa öğrenilir). */
const sadeAd = s => String(s ?? "").toLocaleUpperCase("tr").replace(/İ/g, "I").replace(/Ş/g, "S").replace(/Ğ/g, "G").replace(/Ü/g, "U").replace(/Ö/g, "O").replace(/Ç/g, "C");
$("elleAd").addEventListener("input", () => {
  const p = sadeAd($("elleAd").value).split(/\s+/).filter(Boolean), l = []; if (p.join("").length >= 2) { const gor = new Set(); for (const u of liste?.urunler.values() ?? []) { const no = u.generic || u.barkod; if (gor.has(no)) continue; const a = sadeAd(adYaz(u)); if (p.every(s => a.includes(s))) { gor.add(no); l.push(u); if (l.length >= 8) break; } } }
  $("elleSonuc").hidden = p.join("").length < 2; $("elleSonuc").replaceChildren(...(l.length ? l.map(u => { const b = eleman("button", ""), s = eleman("div", ""), g = eleman("div", ""); b.className = "gecmis"; s.append(eleman("b", adYaz(u)), eleman("span", u.generic || u.barkod)); g.append(eleman("b", u.yeni != null ? fiyatYaz(u.yeni) : "")); b.append(s, g); b.addEventListener("click", () => { $("elleAd").value = ""; $("elleSonuc").hidden = true; $("elle").value = u.generic || u.barkod; $("elleDugme").click(); }); return b; }) : [eleman("p", "Bu haftanın listesinde böyle bir model yok.")]));
});
$("elle").addEventListener("keydown", e => { if (e.key === "Enter") $("elleDugme").click(); });
for (const b of document.querySelectorAll("[data-panel]")) b.addEventListener("click", () => panelAc(b.dataset.panel, b));
for (const b of document.querySelectorAll(".kapat")) b.addEventListener("click", panelKapat);
document.addEventListener("keydown", e => { if (e.key === "Escape") panelKapat(); });
$("paylas").addEventListener("click", paylas); $("paylasExcel").addEventListener("click", excelPaylas);
for (const b of document.querySelectorAll("[data-is]")) b.addEventListener("click", () => isAc(b.dataset.is));
$("evSorDugme").addEventListener("click", () => { isAc("etiket"); if (!$("calis").hidden) panelAc("pElle", $("kalanDugme")); });
$("evExcel").addEventListener("click", () => { isAc("etiket"); if (!$("calis").hidden) panelAc("pListe", $("excelDugme")); }); $("evOzet").addEventListener("click", ozetPaylas);
for (const b of document.querySelectorAll("[data-ev]")) b.addEventListener("click", evAc);
$("barkodla").addEventListener("click", () => { if (bekleyenBarkod) isUygula(bekleyenBarkod); });
$("sayFoto").addEventListener("change", e => { const l = [...e.target.files]; e.target.value = ""; if (l.length && say) sayFotograf(l); }); $("sayKaydet").addEventListener("click", sayKaydet);
$("sayYazi").addEventListener("input", e => { const v = e.target.value.replace(/\D/g, "").slice(0, 4); e.target.value = v; if (!say) return; say.yazilan = v === "" ? null : Number(v); sayYaz(); }); $("sayYazi").addEventListener("keydown", e => { if (e.key === "Enter" && sayToplam()) { e.target.blur(); sayKaydet(); } });
$("ekArti").addEventListener("click", () => { if (say.yazilan != null) say.yazilan++; else say.elle++; sayYaz(); }); $("ekEksi").addEventListener("click", () => { if (!sayToplam()) return; if (say.yazilan != null) say.yazilan--; else say.elle--; sayYaz(); });
$("geriAl").addEventListener("click", () => {
  if (is === "depo") { depo = isler.depoCikar(depo, depo.raf, isSon.no); isSakla(); $("isKart").dataset.ne = "kalsin"; $("isKarar").textContent = "Geri alındı"; $("isBilgi").textContent = depoYazi(isSon.no) || "Hiçbir rafta yazılı değil."; $("geriAl").hidden = true; sayaclar(); return; }
  if (is === "rpt") { rpt = isler.rptEkle(rpt, isSon, isSon.sonBeden, -1); isSon.sonBeden = ""; isSakla(); rptKart(); return; }
  const t = topla[is]; if (isSon.fazla) { t.okutma.push({ no: isSon.no, ad: isSon.ad, koli: t.koli }); isSon.fazla = false; isSakla(); $("geriAl").textContent = "Son eklediğimi geri al"; $("isKart").dataset.ne = "ayir"; $("isKarar").textContent = "Eklendi"; $("isBilgi").textContent = isler.ayrilan(t.okutma, isSon.no) + " çift ayrıldı, Koli " + t.koli; sayaclar(); return; }
  const i = t.okutma.findLastIndex(x => x.no === isSon.no); if (i >= 0) t.okutma.splice(i, 1); isSakla(); $("geriAl").hidden = true; $("isKart").dataset.ne = "kalsin"; $("isKarar").textContent = "Geri alındı"; $("isBilgi").textContent = isler.ayrilan(t.okutma, isSon.no) + " çift ayrıldı"; sayaclar();
});
for (const b of $("depoMod").children) b.addEventListener("click", () => depoModu(b.dataset.mod === "koy"));
$("rafEkle").addEventListener("click", () => rafSec($("rafYeni").value)); $("rafYeni").addEventListener("keydown", e => { if (e.key === "Enter") rafSec($("rafYeni").value); });
$("koliDugme").addEventListener("click", () => { if (is === "depo") { rafPanel(); return; } const t = topla[is]; if (t.okutma.some(x => x.koli === t.koli)) { t.koli++; isSakla(); $("isKart").hidden = true; $("sonuc").hidden = false; sonucYaz("bos", { not: `Koli ${t.koli} açıldı. Kutuları okut.` }); sayaclar(); } });
// stok listesi
let stokDonus = ""; // karttaki "Yükle"den gelindiyse liste yüklenince aynı ürüne dönülür
function stokEkrani() { $("stokHata").textContent = ""; $("stokMagaza").hidden = true; $("stokSil").hidden = !stok; $("stokBilgi").textContent = stok ? `${stok.ad}${stok.magaza ? ", " + stok.magaza : ""}: ${Object.keys(stok.stok).length.toLocaleString("tr-TR")} model, ${stok.tarih} tarihinde yüklendi. Satış oldukça eskir, her gün yenile.` : ""; ekran("stokEkran"); }
function stokOku(magaza) {
  try {
    const s = isler.stokCikar(stokHam.satirlar, magaza ?? stok?.magaza ?? ""); stok = { ad: stokHam.ad, tarih: new Date().toLocaleDateString("tr-TR", { day: "numeric", month: "long" }), ...s }; stokHam = null;
    if (!saklaYaz(ANAHTAR.stok, stok)) { stokEkrani(); $("stokHata").textContent = "Liste çok büyük, telefona kaydedilemedi: uygulama kapanınca yeniden yüklemen gerekir."; return; }
    if (stokDonus) { const k = stokDonus; isAc("etiket"); goster(k, "elle"); stokDonus = ""; } else evAc();
  } catch (h) {
    $("stokHata").textContent = h.message || "Dosya okunamadı."; $("stokMagaza").hidden = !h.magazalar;
    if (h.magazalar) $("secMagaza").replaceChildren(new Option("Seç", ""), ...h.magazalar.map(m => new Option(m, m)));
  }
}
$("stokAc").addEventListener("click", stokEkrani); $("secMagaza").addEventListener("change", e => { if (e.target.value) stokOku(e.target.value); });
$("stokDosya").addEventListener("change", async e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return; $("stokHata").textContent = ""; $("stokMagaza").hidden = true; $("stokYazi").textContent = "Okunuyor…"; await new Promise(c => setTimeout(c, 30));
  try { stokHam = { ad: f.name, satirlar: await dosyaSatirlari(f.name, new Uint8Array(await f.arrayBuffer())) }; stokOku(); } catch (h) { $("stokHata").textContent = h.message || "Dosya okunamadı."; } finally { $("stokYazi").textContent = "Stok listesi yükle"; }
});
$("stokSil").addEventListener("click", () => { stok = null; try { localStorage.removeItem(ANAHTAR.stok); } catch { /* zaten yok */ } stokEkrani(); });
$("isExcel").addEventListener("click", topEkrani); $("topVazgec").addEventListener("click", () => isAc(is));
const topBasla = (ad, h) => { topla[is] = { ad, hedef: null, barkod: {}, barkodlu: false, ...h, okutma: [], koli: 1 }; isSakla(); isAc(is); };
$("topListesiz").addEventListener("click", () => topBasla("Listesiz", {}));
$("topDosya").addEventListener("change", async e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return; $("topHata").textContent = ""; $("topYazi").textContent = "Okunuyor…"; await new Promise(c => setTimeout(c, 30));
  try { topBasla(f.name, isler.hedefCikar(await dosyaSatirlari(f.name, new Uint8Array(await f.arrayBuffer())))); } catch (h) { $("topHata").textContent = h.message || "Dosya okunamadı."; } finally { $("topYazi").textContent = "Excel listesi yükle"; }
});
let temizleAn = 0;
$("isTemizle").addEventListener("click", () => {
  if (Date.now() - temizleAn > 4000) { temizleAn = Date.now(); $("isTemizle").textContent = "Emin misin? Bir daha dokun"; setTimeout(() => { $("isTemizle").textContent = "Listeyi temizle"; }, 4000); return; }
  temizleAn = 0; $("isTemizle").textContent = "Listeyi temizle"; if (is === "sayim") { raflar = {}; saklaYaz(ANAHTAR.raflar, raflar); } else if (is === "depo") depo = isler.depoBos(); else if (is === "rpt") rpt = []; else Object.assign(topla[is], { okutma: [], koli: 1 }); isSakla(); isAc(is);
});
$("kameraAc").addEventListener("click", () => tarayici.ac({ zorla: true }));
$("foto").addEventListener("change", async e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f || !hazir()) return; $("isKart").hidden = $("barkodla").hidden = true; $("sonuc").hidden = false;
  aramaNo++; $("oneri").hidden = $("noYaz").hidden = true; // önceki etiketin önerisi kalmasın
  sonucYaz("bos", { not: "Fotoğraf okunuyor…" });
  let kod = ""; try { ({ kod, tuval: fotoTuval } = await fotoOku(f)); } catch { /* aşağıdaki yazı yeter */ }
  const ne = kod ? goster(kod, "kamera") : null, t = fotoTuval; fotoTuval = null;
  // fotoğraftaki numara: tamamı, sonra parçaları (yakından daha iyi okunur)
  const parca = i => { const [x, y, o] = [[0, 0, 1], [.5, .1, .5], [0, .1, .5], [.25, .1, .5], [.5, .5, .5], [0, .5, .5]][i >> 1]; return kareKes(t, { x: t.width * x, y: t.height * y, en: t.width * o, boy: t.height * o }, i % 2 === 0); };
  if (t && is !== "sayim" && (ne === "tanimsiz" || (!ne && (is !== "etiket" || liste.yalnizGeneric)))) { if (!ne) { bekleyenBarkod = ""; $("not").textContent = "Fotoğraftaki numara okunuyor…"; } if (await yaziAra(ne ? bekleyenBarkod : "", parca, 12) || ne) return; }
  if (ne === null) sonucYaz("bos", { not: "Fotoğrafta barkod bulamadım. Barkoda daha yakından, net bir fotoğraf çek ya da 'Elle yaz'ı kullan." });
});
$("isik").addEventListener("click", () => tarayici.isik(!sonKamera.isik));
$("yakin").addEventListener("click", () => tarayici.yakin(!sonKamera.yakin));
$("listeDugme").addEventListener("click", () => ekran("bos"));
$("sezon").addEventListener("click", () => { const u = liste && bul(sonGosterilen), no = u && (u.generic || u.barkod);
  if (!u) { const g = esle(sonGosterilen) ?? sonGosterilen, f = fiyatlar[g]; if (!f) return; f[3] = f[3] === "OUTLET" ? "SEZON" : "OUTLET"; saklaYaz(ANAHTAR.fiyatlar, fiyatlar); sezonDuzelt[g] = f[3]; saklaYaz(ANAHTAR.sezon, sezonDuzelt); goster(sonGosterilen, "elle"); return; } // bu hafta listede olmayan, son bilinen fiyatıyla gösterilen ürün
  const yeni = u.sezon === "OUTLET" ? "SEZON" : "OUTLET"; sezonDuzelt[no] = yeni; saklaYaz(ANAHTAR.sezon, sezonDuzelt); for (const x of liste.urunler.values()) if ((x.generic || x.barkod) === no) x.sezon = yeni; liste.generic = null; listeSakla(); goster(sonGosterilen, "elle"); });
$("vazgec").addEventListener("click", basla);
for (const b of document.querySelectorAll("[data-sezon]")) b.addEventListener("click", () => sezonSec(b.dataset.sezon));
$("sutunDugme").addEventListener("click", () => sutunEkrani());
$("sutunUygula").addEventListener("click", sutunUygula);
$("sutunVazgec").addEventListener("click", () => (liste ? basla() : ekran("bos")));
function sureYaz() { for (const b of $("sureSec").children) b.setAttribute("aria-pressed", String(Number(b.dataset.ms) === bekleme)); }
for (const b of $("sureSec").children) b.addEventListener("click", () => { bekleme = Number(b.dataset.ms); saklaYaz(ANAHTAR.sure, bekleme); sureYaz(); });

// ---------- mağazanın liste tipi ----------
const TIP_HATA = "Liste tipi 1 ile 4 rakam arasında bir sayı olmalı.";

/** Ayar ekranlarındaki liste tipi kutularına şimdiki tipi yazar. */
function tipYaz() {
  $("tipNo").value = BIZIM_TIP;
  $("tipSutun").value = BIZIM_TIP;
}

/**
 * Yazılan liste tipini kaydeder. Döndürdüğü: "gecersiz", "ayni" ya da "degisti".
 * Tip değişince saklanan son fiyatlar silinir: onlar eski tipin (başka mağaza grubunun) fiyatlarıdır.
 */
function tipKaydet(yazi) {
  const eski = BIZIM_TIP;
  const oldu = tipAyarla(yazi);
  if (!oldu) {
    return "gecersiz";
  }
  if (BIZIM_TIP === eski) {
    return "ayni";
  }
  saklaYaz(ANAHTAR.tip, BIZIM_TIP);
  fiyatlar = {};
  saklaYaz(ANAHTAR.fiyatlar, fiyatlar);
  return "degisti";
}

/** "Excel ve ayarlar"daki kutu değişince çalışır. Yüklü liste eski tiple okunduğu için yeniden yükletir. */
function tipKutusuDegisti() {
  const sonuc = tipKaydet($("tipNo").value);
  if (sonuc === "gecersiz") {
    $("tipNo").value = BIZIM_TIP;
    $("tipBilgi").textContent = TIP_HATA;
    return;
  }
  tipYaz();
  if (sonuc === "degisti") {
    $("tipBilgi").textContent = "Liste tipi " + BIZIM_TIP + " oldu. Yüklü liste eski tiple okundu; Excel'i yeniden yükle.";
  }
}
$("tipNo").addEventListener("change", tipKutusuDegisti);
tipYaz();

// ---------- telefondaki veri ----------
/** "Telefondaki veri" ekranında gösterilen kayıtlar: [ANAHTAR içindeki ad, ekranda yazan ad]. */
const VERI_ADI = [
  ["liste", "Haftalık fiyat listesi"],
  ["fiyatlar", "Son bilinen fiyatlar"],
  ["katalog", "Ürün adları"],
  ["tanidik", "Öğrenilen barkodlar"],
  ["stok", "Stok listesi"],
  ["okutulan", "Okutulanlar"],
  ["gecmis", "Son okutulanlar"],
  ["rpt", "RPT listesi"],
  ["iade", "İade listesi"],
  ["transfer", "Transfer listesi"],
  ["depo", "Depo yeri"],
  ["raflar", "Sayım"],
  ["bas", "Basılacak etiketler"],
];

/** Bu uygulamanın telefonda tuttuğu bütün kayıtların adları ("etiket." ile başlayanlar). */
function veriAnahtarlari() {
  const adlar = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const ad = localStorage.key(i);
      if (ad && ad.startsWith("etiket.")) {
        adlar.push(ad);
      }
    }
  } catch {
    return adlar;
  }
  return adlar;
}

/** Bir kaydın saklanan yazısının uzunluğu; kayıt yoksa 0. */
function kayitBoyu(anahtar) {
  let yazi = null;
  try {
    yazi = localStorage.getItem(anahtar);
  } catch {
    yazi = null;
  }
  if (yazi == null) {
    return 0;
  }
  return yazi.length;
}

/** Uzunluğu okunur yazıya çevirir: "yok", "1 KB'tan az", "412 KB", "1,2 MB". Boş liste ("[]") de "yok" sayılır. */
function boyutYaz(harf) {
  if (harf <= 2) {
    return "yok";
  }
  const kb = harf / 1024;
  if (kb < 1) {
    return "1 KB'tan az";
  }
  if (kb < 1024) {
    return Math.round(kb) + " KB";
  }
  const mb = kb / 1024;
  return mb.toLocaleString("tr-TR", { maximumFractionDigits: 1 }) + " MB";
}

/** Ekrana "ad ... değer" satırı çizer. */
function veriSatir(ad, deger) {
  const satir = document.createElement("div");
  satir.className = "bilgiSatir";
  const sol = document.createElement("span");
  sol.textContent = ad;
  const sag = document.createElement("b");
  sag.textContent = deger;
  satir.append(sol, sag);
  return satir;
}

/** "Telefondaki veri" ekranını doldurur: her kayıt ne kadar yer tutuyor, toplam ne kadar. */
function veriYaz() {
  const kutu = $("veriListe");
  kutu.textContent = "";
  const gosterilen = new Set();
  let toplam = 0;
  for (let i = 0; i < VERI_ADI.length; i++) {
    const anahtar = ANAHTAR[VERI_ADI[i][0]];
    const boy = kayitBoyu(anahtar);
    gosterilen.add(anahtar);
    toplam = toplam + boy;
    kutu.append(veriSatir(VERI_ADI[i][1], boyutYaz(boy)));
  }
  // Geri kalan kayıtlar ayarlardır: ses, bekleme süresi, liste tipi, kâğıt ölçüsü...
  let ayar = 0;
  const hepsi = veriAnahtarlari();
  for (let i = 0; i < hepsi.length; i++) {
    if (!gosterilen.has(hepsi[i])) {
      ayar = ayar + kayitBoyu(hepsi[i]);
    }
  }
  toplam = toplam + ayar;
  kutu.append(veriSatir("Ayarlar", boyutYaz(ayar)));
  $("veriToplam").textContent = boyutYaz(toplam);
  veriSilAn = 0;
  $("veriSil").firstElementChild.textContent = "Telefondaki bütün veriyi sil";
}

let veriSilAn = 0;

/** İlk dokunuş sorar, 4 saniye içindeki ikinci dokunuş bütün kayıtları siler ve sayfayı baştan açar. */
function veriSilDokundu() {
  const simdi = Date.now();
  if (simdi - veriSilAn > 4000) {
    veriSilAn = simdi;
    $("veriSil").firstElementChild.textContent = "Emin misin? Bir daha dokun: hepsi silinir";
    setTimeout(veriSilVazgec, 4000);
    return;
  }
  yazmaKapali = true;
  const adlar = veriAnahtarlari();
  for (let i = 0; i < adlar.length; i++) {
    try {
      localStorage.removeItem(adlar[i]);
    } catch {
      // silinemeyen kayıt kalır; sayfa yeniden açılınca ekranda görünür
    }
  }
  location.reload();
}

/** İkinci dokunuş gelmediyse düğmenin yazısını eski hâline döndürür. */
function veriSilVazgec() {
  if (yazmaKapali) {
    return;
  }
  if (Date.now() - veriSilAn >= 4000) {
    $("veriSil").firstElementChild.textContent = "Telefondaki bütün veriyi sil";
  }
}
$("veriSil").addEventListener("click", veriSilDokundu);
sureYaz();
function sesYaz() { $("sesDugme").checked = sesAcik; sesNotYaz(); }
$("sesDugme").addEventListener("change", e => { sesAcik = e.target.checked; saklaYaz(ANAHTAR.ses, sesAcik); sesYaz(); if (sesAcik) { sesHazirla(); bip(GERI.ayni.ses); } });
let sifirlaAn = 0;
$("sifirla").addEventListener("click", () => {
  if (Date.now() - sifirlaAn > 4000) { sifirlaAn = Date.now(); $("sifirla").firstElementChild.textContent = "Emin misin? Bir daha dokun"; setTimeout(() => { $("sifirla").firstElementChild.textContent = "Okutulanları sıfırla"; }, 4000); return; }
  sifirlaAn = 0; okutulan = new Set(); saklaYaz(ANAHTAR.okutulan, []); gecmis = []; saklaYaz(ANAHTAR.gecmis, gecmis); $("sifirla").firstElementChild.textContent = "Okutulanları sıfırla"; sayaclar();
});

// ---------- telefona kurma ve internetsiz çalışma ----------
let kurIstegi = null;
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); kurIstegi = e; $("kur").hidden = false; });
$("kur").addEventListener("click", async () => { $("kur").hidden = true; await kurIstegi?.prompt(); kurIstegi = null; });
const kurulu = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
// iPhone, ana ekrandan açılınca sayfa boyunu üst çubuk kadar kısa verir (altta gri boşluk kalır): ekranın kendi boyu kullanılır.
if (navigator.standalone === true) { const boy = () => { const dik = innerHeight > innerWidth, fark = screen.height - innerHeight; document.documentElement.style.setProperty("--boy", dik && fark >= 0 && fark < 70 ? screen.height + "px" : "100dvh"); }; boy(); addEventListener("resize", boy); visualViewport?.addEventListener("resize", boy); } // klavye kapanınca sayfa kısa kalmasın
if (!kurulu && /iPhone|iPad|iPod/.test(navigator.userAgent)) $("kurNot").textContent = "Kamera en sağlam Safari'de çalışır. Ana ekrana eklersen iPhone bazen kamerayı vermez; o zaman 'Fotoğrafla okut'u kullan. Liste Safari'de ve ana ekranda ayrı durur.";
if ("serviceWorker" in navigator) {
  const vardi = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register("./sw.js").catch(() => {});
  navigator.serviceWorker.ready.then(async () => {
    $("cevrimdisi").textContent = "İnternetsiz çalışmaya hazır.";
    const surum = (await caches.keys()).filter(k => k.startsWith("etiket-")).pop();
    if (surum) { $("surumBilgi").textContent = "Sürüm " + surum.slice(7, 13); $("evSurum").textContent = surum.slice(7, 13); }
  }).catch(() => {});
  // Yeni sürüm geldi: henüz okutma yoksa hemen yenilen; iş ortasındaysa ekrandaki cevabı silme, uygulamadan çıkıp dönünce yenilen.
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (!vardi) return; if (sayim.kamera + sayim.elle) yeniSurum = true; else location.reload(); });
}

// ---------- açılış: telefonda kayıtlı liste varsa kaldığı yerden ----------
sesYaz();
const kayit = saklaOku(ANAHTAR.liste, null);
if (kayit?.urunler?.length) {
  liste = { ad: kayit.ad, notlar: kayit.notlar ?? [], sutunlar: kayit.sutunlar, yalnizGeneric: kayit.yalnizGeneric, sezonSor: kayit.sezonSor, ozet: kayit.ozet, bolge: kayit.bolge, sezonKural: kayit.sezonKural, urunler: new Map(kayit.urunler.map(([barkod, ad, eski, yeni, tur, sezon, taksitEski, taksitYeni, generic, beden, cins]) => [barkod, { barkod, ad, eski, yeni, tur, sezon, taksitEski, taksitYeni, generic, beden, cins }])) };
  okutulan = new Set(saklaOku(ANAHTAR.okutulan, [])); if (liste.sezonKural !== 2 && liste.notlar.some(n => n.startsWith("Sezon / outlet ürün yılından"))) { // kural değişti (5PR artık sezon): kayıtlı liste BİR KEZ yeniden hesaplanır, okutulmuş etiketler yeni anahtarlarına taşınır
    const eski = [...liste.urunler.values()].map(u => [u, etiketNo(u)]); liste.notlar = liste.notlar.filter(n => !n.startsWith("Sezon / outlet ürün yılından")); for (const u of liste.urunler.values()) u.sezon = ""; sezonBul();
    const cev = new Map(eski.map(([u, k]) => [k, etiketNo(u)])); okutulan = new Set([...okutulan].map(k => cev.get(k) ?? k)); saklaYaz(ANAHTAR.okutulan, [...okutulan]); liste.sezonKural = 2; liste.generic = null; listeSakla();
  } else if (sezonBul()) listeSakla();
  if (!Object.keys(fiyatlar).length) fiyatSakla();
}
{ const s = new URLSearchParams(location.search).get("is"); if (IS_ADI[s]) isAc(s); else evAc(); } // uygulama ana menüyle açılır; ?is=... ile doğrudan iş

// Deneme için (tarayıcı konsolu ve otomatik deneme): ekrana dokunmadan durum okunur.
window.etiketDene = { goster, basimAc, is: () => ({ is, rpt, topla: topla[is], kart: $("isKart").hidden ? "" : $("isKarar").textContent, bilgi: $("isBilgi").textContent }), durum: () => (liste ? { ...sayilar(), sonuc: $("sonuc").dataset.durum, karar: $("karar").textContent, kod: $("kod").textContent, sayim: { ...sayim }, kamera: { ...sonKamera } } : null) };
