// RPT (eksik numara isteme), iade ve transfer toplama: hesap ve yazı kısmı. Ekran uygulama.js'te. Hem sayfada hem `node test.mjs` içinde çalışır.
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

// ---------- RPT: [{ no, ad, beden: { "40": 2 } }] ; no = Generic No ya da (bilinmiyorsa) barkod
export function rptEkle(liste, { no, ad = "" }, beden, kac = 1) {
  const l = liste.map(x => ({ ...x, beden: { ...x.beden } })); let x = l.find(y => y.no === no);
  if (!x) { if (kac < 0) return l; l.unshift(x = { no, ad, beden: {} }); }
  if (!x.ad) x.ad = ad;
  const n = (x.beden[beden] ?? 0) + kac; if (n > 0) x.beden[beden] = n; else delete x.beden[beden];
  return l.filter(y => Object.keys(y.beden).length);
}
const sira = b => { const n = Number(b); return Number.isFinite(n) ? n : 100 + BEDEN.tekstil.indexOf(b); };
export const bedenler = x => Object.keys(x.beden).sort((a, b) => sira(a) - sira(b));
export const rptAdet = l => l.reduce((t, x) => t + Object.values(x.beden).reduce((a, b) => a + b, 0), 0);
export const bedenYazi = x => bedenler(x).map(b => b + (x.beden[b] > 1 ? " x" + x.beden[b] : "")).join(", ");
export const rptMetni = (l, tarih = "") => ["RPT listesi: " + rptAdet(l) + " adet", tarih, "", ...l.map(x => (x.ad ? x.ad + "\n" : "") + x.no + ": " + bedenYazi(x))].join("\n");
export const rptTablo = l => [["No", "Ürün", "Numara", "Adet"], ...l.flatMap(x => bedenler(x).map(b => [x.no, x.ad, b, x.beden[b]]))];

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
/** okutma: [{ no, ad, koli }] ; her okutma bir çift. */
export const ayrilan = (okutma, no) => okutma.filter(x => x.no === no).length;
/** "ayir" | "fazla" | "kalsin" : bu ürün okutulunca ne denmeli (okutma eklenmeden önce). hedef null = listesiz, her şey ayrılır. */
export function karar(hedef, okutma, no) {
  if (!hedef) return "ayir"; const h = hedef[no]; if (!h) return "kalsin";
  return h.istenen != null && ayrilan(okutma, no) >= h.istenen ? "fazla" : "ayir";
}
export function eksikler(hedef, okutma) { return Object.entries(hedef ?? {}).map(([no, h]) => ({ no, ...h, ayrilan: ayrilan(okutma, no) })).filter(x => (x.istenen == null ? x.ayrilan === 0 : x.ayrilan < x.istenen)); }
/** Koli koli: [{ koli, adet, urun: [{ no, ad, adet }] }] */
export function koliler(okutma) {
  const m = new Map(); for (const x of okutma) { const k = m.get(x.koli) ?? m.set(x.koli, new Map()).get(x.koli), u = k.get(x.no) ?? k.set(x.no, { no: x.no, ad: x.ad, adet: 0 }).get(x.no); u.adet++; }
  return [...m].sort((a, b) => a[0] - b[0]).map(([koli, u]) => ({ koli, adet: [...u.values()].reduce((t, x) => t + x.adet, 0), urun: [...u.values()] }));
}
export function toplaMetni(baslik, hedef, okutma, tarih = "") {
  const e = eksikler(hedef, okutma), s = [baslik + ": " + okutma.length + " çift", tarih];
  for (const k of koliler(okutma)) s.push("", "Koli " + k.koli + " (" + k.adet + " çift)", ...k.urun.map(u => u.no + "  " + u.adet + " adet" + (u.ad ? "  " + u.ad : "")));
  if (e.length) s.push("", "Bulunamayan / eksik: " + e.length + " ürün", ...e.slice(0, 200).map(x => x.no + (x.istenen != null ? "  " + x.ayrilan + " / " + x.istenen : "") + (x.ad ? "  " + x.ad : "")));
  return s.join("\n");
}
export const toplaTablo = okutma => [["Koli", "No", "Ürün", "Adet"], ...koliler(okutma).flatMap(k => k.urun.map(u => [k.koli, u.no, u.ad, u.adet]))];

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
/** Karta yazılacak sıralı numaralar: [["41", 2]]. Sıfır ve eksi adet 0 sayılır (numara var ama yok). */
export const stokSatir = b => Object.entries(b ?? {}).map(([n, a]) => [n, Math.max(0, a)]).sort((x, y) => sira(x[0]) - sira(y[0]));

/**
 * Excel'in açtığı CSV. Her hücre tırnak içinde, satır sonu ve sekme boşluğa çevrilir: ürün adı yeni hücre ya da satır açamasın.
 * Baştaki boşluklardan sonra = + - @ gelen yazının başına ' konur ki Excel formül sanıp çalıştırmasın.
 */
export const csvYaz = t => "\u{FEFF}" + t.map(r => r.map(h => { const y = String(h ?? "").replace(/[\x00-\x1f\x7f\u{85}\u{2028}\u{2029}]+/gu, " "); return '"' + (/^\s*[=+\-@\u{FF1D}\u{FF0B}\u{FF0D}\u{FF20}]/u.test(y) ? "'" + y : y).replace(/"/g, '""') + '"'; }).join(";")).join("\r\n") + "\r\n";

// ---------- depo yeri: { raf: "Raf adı" (seçili), raflar: { ad: { no: { ad, kac } } } } ; no = Generic No ya da (bilinmiyorsa) barkod
export const depoBos = () => ({ raf: "", raflar: {} });
export function depoEkle(d, raf, no, ad = "") { const y = structuredCloneYa(d); y.raflar[raf] ??= {}; const x = (y.raflar[raf][no] ??= { ad, kac: 0 }); x.kac++; if (!x.ad) x.ad = ad; return y; }
export function depoCikar(d, raf, no, hepsi = false) { const y = structuredCloneYa(d), x = y.raflar[raf]?.[no]; if (x && (hepsi || --x.kac < 1)) delete y.raflar[raf][no]; return y; }
const structuredCloneYa = o => JSON.parse(JSON.stringify(o));
/** Ürünün durduğu raflar: [{ raf, kac }]. esle: barkod -> Generic No; önce barkodla konmuş kutu sonradan tanınınca da bulunur. */
export const depoBul = (d, no, esle = () => undefined) => Object.entries(d.raflar).map(([raf, u]) => ({ raf, kac: Object.entries(u).reduce((t, [k, x]) => t + (k === no || esle(k) === no ? x.kac : 0), 0) })).filter(x => x.kac);
export const depoAdet = d => Object.values(d.raflar).reduce((t, u) => t + Object.values(u).reduce((a, x) => a + x.kac, 0), 0);
export const depoTablo = d => [["Raf", "No", "Ürün", "Kutu"], ...Object.entries(d.raflar).flatMap(([raf, u]) => Object.entries(u).map(([no, x]) => [raf, no, x.ad, x.kac]))];
export const depoMetni = (d, tarih = "") => ["Depo yeri: " + depoAdet(d) + " kutu", tarih, ...Object.entries(d.raflar).flatMap(([raf, u]) => ["", raf, ...Object.entries(u).map(([no, x]) => no + "  " + x.kac + " kutu" + (x.ad ? "  " + x.ad : ""))])].join("\n");

// ---------- sayım: { MDO150: { adet, an, kare } }
/** Raf barkodundaki kod: "mdo150 " -> "MDO150". Ürün barkodu (8-14 rakam) raf sayılmaz, "" döner. */
export const rafKodu = h => { const k = String(h ?? "").trim().toUpperCase().replace(/\s+/g, " "); return /^\d{8,14}$/.test(k) || !/^[A-Z0-9](?:[A-Z0-9 ._\/-]{0,18}[A-Z0-9])$/.test(k) ? "" : k; };
const rafSirala = r => Object.entries(r).sort(([a], [b]) => a.localeCompare(b, "tr", { numeric: true }));
export const sayimAdet = r => Object.values(r).reduce((t, x) => t + x.adet, 0);
/** Raf raf, barkod barkod. bilgi(barkod) -> { no, ad, beden } (bilinmiyorsa boş) */
export const sayimTablo = (r, bilgi = () => ({})) => [["Raf", "Barkod", "Generic", "Ürün", "Numara", "Adet", "Saat"], ...rafSirala(r).flatMap(([k, x]) => { const l = Object.entries(x.kodlar ?? {}), elle = x.adet - l.reduce((t, [, n]) => t + n, 0); return [...l.map(([b, n]) => { const u = bilgi(b); return [k, b, u.no ?? "", u.ad ?? "", u.beden ?? "", n, x.an]; }), ...(elle || !l.length ? [[k, "", "", l.length ? "Elle eklenen" : "", "", elle, x.an]] : [])]; }), ["Toplam", "", "", "", "", sayimAdet(r), ""]];
export const sayimMetni = (r, tarih = "") => [`Sayım: ${Object.keys(r).length} raf, ${sayimAdet(r)} kutu`, tarih, "", ...rafSirala(r).map(([k, x]) => k + ": " + x.adet)].join("\n");
export const sayimSatir = rafSirala;
