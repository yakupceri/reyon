// Zebra etiketi: ekranda çizilen etiket siyah-beyaz resme, o da ZPL dosyasına çevrilir. Yazıcıya bağlanmaz; dosyayı Zebra'nın kendi uygulaması gönderir.
// Dosyada yalnız "bu resmi şu kadar bas" vardır: yazıcının genişlik, dil, kâğıt gibi hiçbir ayarına dokunulmaz (^PW, ^LL, ^JU, setvar YOK).
import { eanModul } from "./deneme/ean.js";
import { fiyatParca, fiyatYaz } from "./oku.js";
export const NOKTA = 8; // 203 dpi: milimetrede 8 nokta

/** Etiket türleri. en/boy: mm, TAHMİN (kullanıcı ruloya göre düzeltir). kutu: tek kutuya ait, kendi barkodu ve numarası basılır. */
export const TUR = {
  raf: { ad: "Gondol", en: 100, boy: 40 }, kutu: { ad: "Kutu", en: 40, boy: 60, kutu: true }, barkodsuz: { ad: "Kutu, barkodsuz", en: 40, boy: 60, kutu: true }, fiyatsiz: { ad: "Kutu, fiyatsız", en: 50, boy: 40, kutu: true },
  aksesuar: { ad: "Aksesuar", en: 45, boy: 30, kutu: true }, vitrin: { ad: "Vitrin", en: 100, boy: 60 },
};
/** Kırmızı indirim rulosunda çerçeve ve "İNDİRİM" yazısı hazır basılıdır; yalnız içteki beyaz alana yazılır. Kâğıdın oranı olarak [sol, üst, sağ, alt], fotoğraftan ölçüldü. Yoksa o türün kırmızı rulosu görülmedi. */
export const PENCERE = { kutu: [0.07, 0.21, 0.92, 0.95], barkodsuz: [0.07, 0.21, 0.92, 0.95], raf: [0.13, 0.055, 0.978, 0.945] }; // gondol (26.12.2026, boş etiketin fotoğrafından üç ayrı ölçüm): şerit solda %12,5, öbür kenarlar ince; çizgi beyaz alanın ortasında; üstteki %22 "peşin fiyat" / "taksitli fiyat" yazılarının
export const pencere = (tip, tur, yazi) => (tur === "İNDİRİM" && !yazi && PENCERE[tip]) || null;
const kac = n => { let s = ""; while (n >= 400) { s += "z"; n -= 400; } if (n >= 20) { s += String.fromCharCode(102 + Math.floor(n / 20)); n %= 20; } if (n) s += String.fromCharCode(70 + n); return s; };
/** ZPL'in kısaltması: "FFFF" -> "JF", satır sonundaki sıfırlar ",", aynı satır ":" */
export function satirKisalt(hex, once) {
  if (hex === once) return ":"; const kuyruk = /(0+)$/.exec(hex)?.[1].length ?? 0; let g = kuyruk > 1 ? hex.slice(0, -kuyruk) : hex, s = "";
  for (let i = 0; i < g.length;) { let j = i; while (g[j] === g[i]) j++; const n = j - i; s += (n > 1 ? kac(n) : "") + g[i]; i = j; }
  return s + (kuyruk > 1 ? "," : "");
}
/** ZQ511 kafası 72 mm. Yazıcı kâğıdı ORTALAR (26.12.2026, gerçek baskıda görüldü): dar kâğıtta resim sağa alınır. Kafadan geniş (yatık) etiket, rulodan çıktığı gibi 90 derece çevrilir: yatık hâlin solu önce çıkar, üstü sağa gelir. */
export const KAFA = 576;
export function yaziciyaCevir(r) {
  const d = r.en > KAFA ? { ...r, en: r.boy, boy: r.en, siyah: (x, y) => r.siyah(y, r.boy - 1 - x) } : r; return { ...d, sol: Math.max(0, Math.floor((KAFA - d.en) / 16) * 8) };
}
/** resim: { en, boy, siyah(x, y) -> true/false } ; adet: aynısından kaç tane */
export function zplYaz(resimler) {
  return resimler.map(({ en, boy, siyah, adet = 1, sol = 0 }) => {
    const bayt = Math.ceil(en / 8); let veri = "", once = "";
    for (let y = 0; y < boy; y++) {
      let hex = ""; for (let b = 0; b < bayt; b++) { let v = 0; for (let i = 0; i < 8; i++) { const x = b * 8 + i; v = (v << 1) | (x < en && siyah(x, y) ? 1 : 0); } hex += v.toString(16).toUpperCase().padStart(2, "0"); }
      veri += satirKisalt(hex, once); once = hex;
    }
    return `^XA\n^FO${sol},0^GFA,${bayt * boy},${bayt * boy},${bayt},${veri}^FS\n^PQ${Math.max(1, Math.min(99, Math.trunc(adet) || 1))}\n^XZ\n`;
  }).join("");
}

/** Aynı etiketin CPCL dilindeki hâli (ZQ serisi fabrika çıkışı bu dilde olabilir). Yine yalnız resim: ayar komutu yok. */
export function cpclYaz(resimler) {
  return resimler.map(({ en, boy, siyah, adet = 1, sol = 0 }) => {
    const bayt = Math.ceil(en / 8); let veri = "";
    for (let y = 0; y < boy; y++) for (let b = 0; b < bayt; b++) { let v = 0; for (let i = 0; i < 8; i++) { const x = b * 8 + i; v = (v << 1) | (x < en && siyah(x, y) ? 1 : 0); } veri += v.toString(16).toUpperCase().padStart(2, "0"); }
    return `! 0 200 200 ${boy} ${Math.max(1, Math.min(99, Math.trunc(adet) || 1))}\r\nEG ${bayt} ${boy} ${sol} 0 ${veri}\r\nFORM\r\nPRINT\r\n`;
  }).join("");
}

/**
 * Etiketi çizer. e: { tip (TUR), ad, eski, yeni, taksitEski, taksitYeni, no, barkod, beden, tur, tarih } ; ayar: { en, boy (mm), yazi: true = "İNDİRİM" yazısını da bas }
 * Dar ve uzun kâğıt = kutu etiketi (barkod üstte), yatık kâğıt = raf etiketi (fiyat üstte).
 */
export function etiketCiz(tuval, e, ayar) {
  const TW = Math.round(ayar.en * NOKTA), TH = Math.round(ayar.boy * NOKTA), c = tuval.getContext("2d", { willReadFrequently: true }), ic = pencere(e.tip, e.tur, ayar.yazi); tuval.width = TW; tuval.height = TH;
  c.fillStyle = "#fff"; c.fillRect(0, 0, TW, TH); if (ic) c.translate(Math.round(ic[0] * TW), Math.round(ic[1] * TH));
  const W = ic ? Math.round((ic[2] - ic[0]) * TW) : TW, H = ic ? Math.round((ic[3] - ic[1]) * TH) : TH, p = ic ? 8 : Math.round(Math.min(W, H) * 0.045) + 4; c.fillStyle = "#000"; c.textBaseline = "alphabetic"; const F = '"Helvetica Neue", Helvetica, Arial, sans-serif';
  const sigdir = (t, boy, en, kalin = 700) => { do c.font = kalin + " " + boy + "px " + F; while (c.measureText(t).width > en && --boy > 10); return boy; };
  /** Yazıyı en çok n satıra böler; sığmayanı "…" ile keser. Yazı boyu önceden ayarlanmış olmalı. */
  const bol = (t, en, n) => { const s = []; let k = String(t).split(/\s+/).filter(Boolean); while (k.length && s.length < n) { let i = 1; while (i < k.length && c.measureText(k.slice(0, i + 1).join(" ")).width <= en) i++; let x = k.slice(0, i).join(" "); k = k.slice(i); if (s.length === n - 1 && k.length) x += "…"; while (c.measureText(x).width > en && x.length > 2) x = x.replace(/…$/, "").slice(0, -1) + "…"; s.push(x); } return s; };
  const adYaz = (t, x, yy, boy, en, n) => { c.font = "700 " + boy + "px " + F; const s = bol(t, en, n); s.forEach((q, i) => c.fillText(q, x, yy + Math.round(boy * 1.16) * i + boy * 0.9)); return Math.round(boy * 1.16) * s.length; };
  let y = p; const yatik = W > H;
  if (ayar.yazi && e.tur) { const h = Math.round(H * 0.11); c.fillRect(0, 0, W, h); c.fillStyle = "#fff"; const b = sigdir(e.tur, Math.round(h * 0.78), W - 2 * p); c.fillText(e.tur, (W - c.measureText(e.tur).width) / 2, h / 2 + b * 0.36); c.fillStyle = "#000"; y = h + Math.round(p * 0.6); }
  let modul = ""; try { if (e.barkod) modul = eanModul(e.barkod); } catch { /* EAN-13 değil: barkod basılmaz */ }
  const barkodBas = (x, yy, en, h) => { const m = Math.min(3, Math.floor(en / (95 + 14))); if (!modul || m < 2) return 0; const bw = 95 * m, bx = x + Math.max(7 * m, Math.round((en - bw) / 2)); for (let i = 0; i < 95; i++) if (modul[i] === "1") c.fillRect(bx + i * m, yy, m, h); const f = Math.round(9 * m); c.font = "500 " + f + "px " + F; c.fillText(e.barkod, bx + (bw - c.measureText(e.barkod).width) / 2, yy + h + f); return h + Math.round(f * 1.25); };
  const fiyatBoy = (en, b, yeni) => { const q = fiyatParca(yeni); for (;; b -= 2) { c.font = "800 " + b + "px " + F; const a = c.measureText(q.tam).width; c.font = "700 " + Math.round(b * 0.42) + "px " + F; if (a + Math.max(c.measureText(q.kurus).width, c.measureText(" TL").width) <= en || b < 14) return b; } };
  const fiyat = (x, yy, en, h, ad, eski, yeni, tavan = Infinity) => { // ad + üstü çizili eski fiyat (yalnız fiyat düştüyse), altında yeni fiyat
    let t = yy; const cizili = eski != null && eski > yeni, pay = ad || cizili ? 0.27 : 0.03; let k = Math.round(Math.min(h * 0.2, en * 0.085)); if (ad) { k = sigdir(ad, k, cizili ? en * 0.34 : en, 500); c.fillText(ad, x, t + k * 0.95); }
    if (cizili) { const s = fiyatYaz(eski), b = sigdir(s, Math.round(Math.min(h * 0.25, en * 0.13)), en * 0.6, 500), g = c.measureText(s).width, sx = x + en - g; c.fillText(s, sx, t + b * 0.85); c.lineWidth = Math.max(2, Math.round(b * 0.1)); c.beginPath(); c.moveTo(sx - 3, t + b * 0.82); c.lineTo(sx + g + 3, t + b * 0.24); c.stroke(); }
    const q = fiyatParca(yeni), b = fiyatBoy(en, Math.min(tavan, Math.round(h * (pay > 0.1 ? 0.82 : 1.2))), yeni), kb = Math.round(b * 0.42);
    const taban = yy + h * pay + Math.min(h * (0.95 - pay), b * 0.74); c.font = "700 " + kb + "px " + F; const kw = Math.max(c.measureText(q.kurus).width, c.measureText("TL").width); c.font = "800 " + b + "px " + F; const tx = x + en - kw - c.measureText(q.tam).width; c.fillText(q.tam, tx, taban); c.font = "700 " + kb + "px " + F; if (q.kurus) c.fillText(q.kurus, x + en - kw, taban - b * 0.72 + kb * 0.72); c.fillText("TL", x + en - kw + kb * 0.1, taban);
  };
  if (e.tip === "aksesuar" || e.tip === "fiyatsiz") { // küçük etiket: ad, barkod; aksesuarda altta fiyat
    const f = Math.max(15, Math.round(H * 0.085)), kutu = e.beden && e.tip === "fiyatsiz" ? Math.round(W * 0.2) : 0; adYaz(e.ad || "Generic No: " + e.no, p, y, f, W - 2 * p - (kutu ? kutu + 8 : 0), 1);
    c.font = "500 " + Math.round(f * 0.82) + "px " + F; if (e.ad) c.fillText("Generic No: " + e.no, p, y + f * 2); if (kutu) { c.font = "800 " + Math.round(f * 1.9) + "px " + F; c.fillText(e.beden, W - p - c.measureText(e.beden).width, y + f * 1.75); }
    const bas = y + Math.round(f * 2.6), alan = H - bas - p; if (e.tip === "fiyatsiz") { barkodBas(p, bas, W - 2 * p, Math.max(20, alan - 36)); return tuval; }
    const bh = barkodBas(p, bas, W - 2 * p, Math.round(alan * 0.3)); fiyat(p, bas + bh + 2, W - 2 * p, alan - bh, "", e.eski, e.yeni); return tuval;
  }
  const oran = e.eski > 0 && e.yeni < e.eski ? "İndirim oranı: %" + Math.round((1 - e.yeni / e.eski) * 100) : "", satirlar = [e.ad, "Generic No: " + (e.no || "")].filter(Boolean);
  if (e.tip === "raf") { // gondol etiketi: solda ad ve peşin, çizginin sağında taksitli, altta küçük bilgiler
    const f = Math.round(H * 0.075), bas = Math.round(H * 0.1), taksitli = e.taksitYeni != null, iki = taksitli || !!ic /* kırmızı ruloda ortada hazır çizgi var: fiyat sol bölmeye sığar */, g = iki ? (W - 4 * p) / 2 : W - 2 * p, sag = 3 * p + g, alt = Math.round(f * 1.3) * 3 + p, ust = ic ? Math.round(H * 0.24) : y + Math.round(bas * 1.5) /* kırmızı ruloda üst kısım hazır basılı başlıkların */, h = H - ust - alt - Math.round(p * 0.4);
    if (!ic) adYaz(e.ad || "Generic No: " + e.no, p, y, bas, g, 1); const boy = iki ? Math.min(...[e.yeni, taksitli ? e.taksitYeni : e.yeni].map(v => fiyatBoy(g, Math.round(h * 1.2), v))) : Infinity; fiyat(p, ust, g, h, "", e.eski, e.yeni, boy);
    if (iki) { if (!ic) { c.fillRect(2 * p + g - 1, y, 2, ust + h - y); sigdir("taksitli fiyat", bas, g, 500); c.fillText("taksitli fiyat", sag, y + bas * 0.9); } /* kırmızı ruloda çizgi ve adlar hazır basılı */ if (taksitli) fiyat(sag, ust, g, h, "", e.taksitEski, e.taksitYeni, boy); }
    const yari = (W - 4 * p) / 2, kucuk = (l, x) => l.filter(Boolean).forEach((s, i) => { sigdir(s, f, yari, 500); c.fillText(s, x, H - alt + Math.round(f * 1.3) * (i + 1)); });
    kucuk([ic && e.ad, e.tarih && "Fiyat değişim tarihi: " + e.tarih, "Fiyatlara KDV dahildir."], p); kucuk(["Generic No: " + (e.no || ""), oran], 3 * p + yari); return tuval;
  }
  if (yatik) {
    const alt = Math.round(H * 0.3), ust = H - y - alt - p, iki = e.taksitYeni != null, g = iki ? (W - 3 * p) / 2 : W - 2 * p;
    fiyat(p, y, g, ust, iki ? "peşin fiyat" : "yeni fiyat", e.eski, e.yeni); if (iki) { c.fillRect(W / 2 - 1, y, 2, ust); fiyat(2 * p + g, y, g, ust, "taksitli fiyat", e.taksitEski, e.taksitYeni); }
    let t = H - alt; const f = Math.round(alt * 0.2); if (e.ad) { t += Math.round(f * 0.35); t += adYaz(satirlar.shift(), p, t, Math.round(f * 1.2), W - 2 * p, 1); } satirlar.concat([oran, e.tarih && "Fiyat tarihi: " + e.tarih].filter(Boolean).join("   ")).forEach(s => { sigdir(s, f, W - 2 * p, 500); t += Math.round(f * 1.3); c.fillText(s, p, t); });
  } else {
    // kutunun yapışkan etiketi: üstte barkod ve yanında numara, küçük bilgiler, altta peşin ve taksitli (adları yanda dik yazar)
    const f = Math.max(ic ? 14 : 16, Math.round(W * 0.05)), kutu = e.beden ? Math.round(W * 0.19) : 0, yan = kutu && modul && e.tip !== "barkodsuz" && W - 2 * p - kutu - 4 >= 218;
    const numara = yy => { const h = Math.round(kutu * 0.72); c.fillRect(W - p - kutu, yy, kutu, h); c.fillStyle = "#fff"; const b = sigdir(e.beden, Math.round(kutu * 0.58), kutu - 8, 800); c.fillText(e.beden, W - p - kutu / 2 - c.measureText(e.beden).width / 2, yy + h / 2 + b * 0.36); c.fillStyle = "#000"; };
    if (yan) numara(y); if (e.tip !== "barkodsuz") y += barkodBas(p, y, W - 2 * p - (yan ? kutu + 4 : 0), Math.round(H * 0.13)); if (kutu && !yan) numara(y + 4);
    const g = W - 2 * p - (kutu && !yan ? kutu + 8 : 0); if (e.ad) y += adYaz(satirlar.shift(), p, y, Math.round(f * 1.15), g, 2) + 2;
    (ic && oran ? ["Generic No: " + (e.no || "") + ",  %" + oran.split("%")[1] + " indirim"] : satirlar.concat(oran)).concat(e.tarih ? "Fiyat değişim tarihi: " + e.tarih : "", "Fiyatlara KDV dahildir.").filter(Boolean).forEach(s => { sigdir(s, f, g, 500); y += Math.round(f * 1.28); c.fillText(s, p, y); });
    y += Math.round(f * 0.6); const kalan = H - y - p * 0.6, iki = e.taksitYeni != null, h = iki ? kalan / 2 : Math.min(kalan, W * 0.6), x = p + Math.round(f * 1.2), en = W - p - x, tavan = iki ? Math.min(fiyatBoy(en, Math.round(h * 0.8), e.yeni), fiyatBoy(en, Math.round(h * 0.8), e.taksitYeni)) : Infinity;
    const bolum = (yy, ad, eski, yeni) => { c.fillRect(p, yy, W - 2 * p, 2); const b = sigdir(ad, Math.round(f * 0.95), h - 10, 500); c.save(); c.translate(p + b * 0.85, yy + h / 2 + c.measureText(ad).width / 2); c.rotate(-Math.PI / 2); c.fillText(ad, 0, 0); c.restore(); fiyat(x, yy + 7, en, h - 9, "", eski, yeni, tavan); };
    bolum(y, "Peşin fiyat", e.eski, e.yeni); if (iki) bolum(y + h, "Taksitli fiyat", e.taksitEski, e.taksitYeni);
  }
  return tuval;
}
/**
 * Yazdır ekranından giden etiketin kodu: sayfada resmin altında küçük yazar, yazıcı köprüsü (iphone/Kaynak/AirYazici.swift) resmi değil bunu okur ve etiketi kendisi çizer.
 * Sonda toplam var: yazıdan yanlış okunan kod yanlış fiyat basmasın, hiç basılmasın.
 */
const ALAN = ["tip", "tur", "ad", "no", "barkod", "beden", "eski", "yeni", "taksitEski", "taksitYeni", "tarih"], topla16 = b => b.reduce((t, x) => (t * 31 + x) & 65535, 7), hexle = b => [...b].map(x => x.toString(16).padStart(2, "0")).join("").toUpperCase();
export function kodYaz(e) { const b = new TextEncoder().encode(JSON.stringify([1, ...ALAN.map(a => (typeof e[a] === "string" ? e[a].slice(0, 60) : e[a] ?? null)), Math.max(1, Math.min(99, e.adet || 1))])), t = topla16(b); return "R1_" + hexle([...b, t >> 8, t & 255]) + "_R1"; }
/** Dönen: etiket ya da null (bozuk, yabancı, saçma değerli) */
export function kodOku(kod) {
  const h = /^(?:R1_)?([0-9A-F]+)(?:_R1)?$/.exec(kod)?.[1]; if (!h || h.length % 2 || h.length > 2000) return null;
  const b = h.match(/../g).map(x => parseInt(x, 16)), v = b.slice(0, -2); if (topla16(v) !== b.at(-2) * 256 + b.at(-1)) return null;
  let d; try { d = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(new Uint8Array(v))); } catch { return null; } if (!Array.isArray(d) || d[0] !== 1 || d.length !== ALAN.length + 2) return null;
  const e = { adet: d.at(-1) }; for (const [i, a] of ALAN.entries()) { const x = d[i + 1], sayi = /eski|yeni/i.test(a); if (x !== null && (sayi ? !(Number.isFinite(x) && x > 0 && x < 1e6) : typeof x !== "string" || x.length > 60)) return null; e[a] = x ?? (sayi ? null : ""); }
  return Object.hasOwn(TUR, e.tip) && e.yeni != null && Number.isInteger(e.adet) && e.adet > 0 && e.adet < 100 && /^\d*$/.test(e.barkod) ? e : null;
}
/** Tuval -> zplYaz'ın istediği resim */
export function tuvalResim(tuval, adet = 1) { const { width: en, height: boy } = tuval, d = tuval.getContext("2d").getImageData(0, 0, en, boy).data; return { en, boy, adet, siyah: (x, y) => d[(y * en + x) * 4] < 140 }; }
