// EAN-13 barkod deseni üretir. Yalnız deneme içindir (test, sahte kamera görüntüsü, ekrandan okutma sayfası);
// uygulamanın kendisi bunu kullanmaz.
const L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const R = L.map(s => [...s].map(c => (c === "0" ? "1" : "0")).join(""));
const G = R.map(s => [...s].reverse().join(""));
const SIRA = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];

export function kontrolHanesi(on2) {
  const t = [...on2].reduce((a, c, i) => a + Number(c) * (i % 2 ? 3 : 1), 0);
  return (10 - (t % 10)) % 10;
}
export const eanTamamla = on2 => on2 + kontrolHanesi(on2);

/** 95 modüllük desen; "1" siyah çizgi. */
export function eanModul(kod) {
  if (!/^\d{13}$/.test(kod) || kontrolHanesi(kod.slice(0, 12)) !== Number(kod[12])) throw new Error("Geçersiz EAN-13: " + kod);
  const s = SIRA[Number(kod[0])];
  let m = "101";
  for (let i = 0; i < 6; i++) m += (s[i] === "L" ? L : G)[Number(kod[i + 1])];
  m += "01010";
  for (let i = 0; i < 6; i++) m += R[Number(kod[i + 7])];
  return m + "101";
}

/** Beyaz zeminde barkod, RGBA resim olarak. */
export function eanResim(kod, { modul = 3, yukseklik = 120, bosluk = 12 } = {}) {
  const m = eanModul(kod), w = (m.length + bosluk * 2) * modul, h = yukseklik + bosluk * modul * 2;
  const data = new Uint8ClampedArray(w * h * 4).fill(255);
  for (let i = 0; i < m.length; i++) {
    if (m[i] !== "1") continue;
    for (let x = (i + bosluk) * modul; x < (i + bosluk + 1) * modul; x++)
      for (let y = bosluk * modul; y < h - bosluk * modul; y++) { const p = (y * w + x) * 4; data[p] = data[p + 1] = data[p + 2] = 0; }
  }
  return { data, width: w, height: h };
}
