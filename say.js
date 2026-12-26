// Sayım: raftaki kutuların barkodlarını sayar. Kamera kutuların önünden geçerken her barkodun YERİ de tutulur:
// aynı kutu yeniden görülünce sayılmaz, aynı barkodlu başka kutu (aynı ürün, aynı numara) ayrıca sayılır. Görüntü saklanmaz, telefondan çıkmaz.
// Ölçü birimi barkodun kendi genişliğidir: telefon yaklaşsa da uzaklaşsa da kutuların arası aynı kalır (kutular arası en az ~3 barkod genişliği).
const YAKIN = 1.4, GENIS = 2.2, TAZE = 700, orta = l => [...l].sort((a, b) => a - b)[l.length >> 1], uzak = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export class Duvar {
  constructor() { this.kutular = []; this.adaylar = []; this.kay = null; this.an = -1e9; this.ada = 0; this.hiz = { x: 0, y: 0 }; this.kayip = null; }
  get adet() { return this.kutular.length; }
  get kodlar() { const k = {}; for (const b of this.kutular) k[b.kod] = (k[b.kod] ?? 0) + 1; return k; }
  /** Bir karede görülenler: [{ kod, x, y, en }] (en = barkodun genişliği, aynı birimde). kesin: fotoğraf, ikinci kez görmeyi beklemez. Dönen: her biri için "yeni" | "sayili" | "aday" */
  gor(l, an, kesin = false) {
    if (!l.length) return [];
    const s = orta(l.map(o => o.en)) || 1, g = l.map(o => ({ kod: o.kod, x: o.x / s, y: o.y / s })), taze = this.kay && an - this.an < TAZE && !kesin;
    const kayma = (b, o) => ({ x: b.x - o.x, y: b.y - o.y, ada: b.ada }), yer = (o, d) => ({ x: o.x + d.x, y: o.y + d.y }), bilinen = [...this.kutular, ...this.adaylar];
    const uyan = d => g.reduce((n, o) => n + (bilinen.some(b => b.kod === o.kod && b.ada === d.ada && uzak(b, yer(o, d)) < YAKIN) ? 1 : 0), 0);
    let en = null, genel = null; /* beklenen yerden uzaklaştıkça puan düşer: üst üste aynı numaralarda bir sıra kaymasın */ const iyi = (a, b) => !b || a.n - a.u * 0.6 > b.n - b.u * 0.6;
    for (const o of g) for (const b of bilinen) if (b.kod === o.kod) { const d = kayma(b, o), a = { d, u: taze ? uzak(d, { x: this.kay.x + this.hiz.x * 0.7, y: this.kay.y + this.hiz.y * 0.7 }) : 0, n: uyan(d) }; if (!genel || a.n > genel.n || (a.n === genel.n && a.u < genel.u)) genel = a; if ((!taze || (a.u <= 4 && d.ada === this.kay.ada)) && iyi(a, en)) en = a; }
    // telefon bir anda başka yere çevrildi: birkaç kutu birden orayı gösteriyorsa oraya geç; tek kutu yetmez (aynı barkod başka yerde de olur), beklenir
    if (genel && genel !== en && genel.n >= 2 && genel.n > (en?.n ?? 0) + 1) en = genel; else if (genel && !en) return g.map(() => "aday");
    if (kesin && en && en.n < 2) en = null; // fotoğraf ya da "hemen say": tek ortak barkod aynı kutu demek değil (aynı üründen başka kutu olabilir), yeri bağlamaz
    // ara verildikten sonra yer ancak iki kutu birden ve tek yere uyunca kesinleşir; o ana kadar sayılmaz (en çok 1,5 sn beklenir)
    if (!kesin && en && !taze) { const tek = (en.n >= 2 && !g.some(o => bilinen.some(b => { if (b.kod !== o.kod) return false; const d = kayma(b, o); return (d.ada !== en.d.ada || uzak(d, en.d) > YAKIN * 1.5) && uyan(d) >= en.n; }))); if (!tek) { this.kayip ??= an; if (an - this.kayip < 1500) return g.map(() => "aday"); } }
    this.kayip = null;
    // tanıdık yoksa: hareket sürüyorsa son yer geçerli, ara verildiyse ayrı bir "ada" (ortak kutu görülünce birleşir)
    let d = en?.d ?? (taze ? this.kay : { x: 0, y: 0, ada: ++this.ada });
    if (en) { const f = g.flatMap(o => bilinen.filter(b => b.kod === o.kod && b.ada === d.ada && uzak(b, yer(o, d)) < YAKIN).map(b => kayma(b, o))); d = { x: f.reduce((t, x) => t + x.x, 0) / f.length, y: f.reduce((t, x) => t + x.y, 0) / f.length, ada: d.ada }; }
    this.hiz = taze && this.kay.ada === d.ada ? { x: d.x - this.kay.x, y: d.y - this.kay.y } : { x: 0, y: 0 }; this.kay = d; this.an = an;
    if (en || taze) for (const o of g) { const p = yer(o, d), b = this.kutular.find(b => b.kod === o.kod && b.ada !== d.ada); if (b && !this.kutular.some(x => x.kod === o.kod && x.ada === d.ada)) { const e = b.ada, k = { x: p.x - b.x, y: p.y - b.y }; for (const x of [...this.kutular, ...this.adaylar]) if (x.ada === e) { x.x += k.x; x.y += k.y; x.ada = d.ada; } } }
    this.adaylar = this.adaylar.filter(a => an - a.an < 4000);
    // karedeki her barkod en yakın ayrı kutuya eşlenir: aynı barkodlu iki kutu yan yana görünüyorsa ikisi de sayılır
    const es = new Map(), dolu = new Set(); for (const [o, b] of g.flatMap(o => this.kutular.filter(b => b.kod === o.kod && b.ada === d.ada && uzak(b, yer(o, d)) < GENIS).map(b => [o, b, uzak(b, yer(o, d))])).sort((p, q) => p[2] - q[2])) if (!es.has(o) && !dolu.has(b)) { es.set(o, b); dolu.add(b); }
    const cikti = g.map(o => {
      const p = yer(o, d), b = es.get(o);
      if (b) { b.x += (p.x - b.x) * 0.2; b.y += (p.y - b.y) * 0.2; return "sayili"; }
      const i = this.adaylar.findIndex(a => a.kod === o.kod && a.ada === d.ada && uzak(a, p) < YAKIN);
      if (i < 0 && !kesin) { this.adaylar.push({ kod: o.kod, ...p, ada: d.ada, an }); return "aday"; } // tek karelik yanlış okuma sayılmasın
      if (i >= 0) this.adaylar.splice(i, 1); this.kutular.push({ kod: o.kod, ...p, ada: d.ada, sira: this.kutular.length }); return "yeni";
    });
    return cikti;
  }
  /** Son sayılan kutuyu çıkarır */
  geri() { return this.kutular.pop() ?? null; }
}

/** Kasadaki okuyucu gibi: barkodlar görüşte kaldıkça yerine göre bir kez sayılır (Duvar); 1 sn hiç barkod görünmeyip yeniden gösterilirse yeni kutu sayılır. */
export class Sayac {
  constructor(ara = 1000) { this.ara = ara; this.duvar = new Duvar(); this.eski = []; this.son = -1e9; }
  get adet() { return this.eski.length + this.duvar.adet; }
  get kodlar() { const k = this.duvar.kodlar; for (const x of this.eski) k[x] = (k[x] ?? 0) + 1; return k; }
  /** Bakılmayan süre (açık panel, arka plan) "kutu görüşten çıktı" sayılmasın: sıradaki kare eski kutularla karşılaştırılır. */
  duraklat() { this.son = Infinity; }
  /** kesin: tek görüşte say (turuncu düğme, fotoğraf). foto: fotoğraflar birbirinin devamıdır, araya süre girdi diye baştan başlanmaz. */
  gor(l, an, kesin = false, foto = false) { if (!l.length) return []; if (!foto && this.duvar.adet && an - this.son > this.ara) { this.eski.push(...this.duvar.kutular.map(b => b.kod)); this.duvar = new Duvar(); } this.son = an; return this.duvar.gor(l, an, kesin); }
}

/** Aynı karede iki parçada da görülen barkodu teke indirir. */
export const tekle = l => l.reduce((t, o) => (t.some(x => x.kod === o.kod && uzak(x, o) < Math.max(x.en, o.en) * 0.8) ? t : [...t, o]), []);

/** Telefonun kendi kamerasıyla çekilen büyük fotoğraf parça parça, tam çözünürlükte okunur. */
export async function fotoBarkodlari(dosya, okuyucu) {
  const resim = await createImageBitmap(dosya), W = resim.width, H = resim.height, s = Math.max(1, Math.ceil(W / 1800)), t = Math.max(1, Math.ceil(H / 1800)), pay = 0.2, en = W / (s - (s - 1) * pay), boy = H / (t - (t - 1) * pay), l = [];
  for (let j = 0; j < t; j++) for (let i = 0; i < s; i++) { const a = { x: i * en * (1 - pay), y: j * boy * (1 - pay), en, boy }; for (const duz of [false, true]) for (const b of await okuyucu.oku(resim, a, { hepsi: true, duz })) l.push({ kod: b.kod, x: a.x + b.x * a.en, y: a.y + b.y * a.boy, en: b.en * a.en }); }
  resim.close?.(); return tekle(l);
}
