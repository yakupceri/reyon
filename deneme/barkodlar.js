// Deneme barkodlarını çizer (uydurma).
import { eanResim } from "./ean.js";
const liste = [
  ["8690000001019", "Deneme Sneaker Beyaz 42", "ETİKET DEĞİŞECEK: 1.299,90 TL yerine 949,90 TL"],
  ["8690000001026", "Deneme Bot Siyah 40", "ETİKET DEĞİŞECEK (revize): 1.899 TL yerine 2.099 TL"],
  ["8690000001033", "Deneme Terlik Lacivert 38", "Fiyat aynı: 349 TL"],
  ["8690000001040", "Deneme Babet Bej 37", "ETİKET DEĞİŞECEK: 799,90 TL yerine 599,90 TL"],
  ["8690000001057", "Deneme Koşu Ayakkabısı Gri 44", "ETİKET DEĞİŞECEK: 2.150 TL yerine 1.790 TL"],
  ["8690000001996", "Listede olmayan ürün", "Listede yok"],
];
for (const [kod, ad, cevap] of liste) {
  const r = eanResim(kod, { modul: 4, yukseklik: 150, bosluk: 10 }), t = document.createElement("canvas");
  t.width = r.width; t.height = r.height; t.getContext("2d").putImageData(new ImageData(r.data, r.width, r.height), 0, 0);
  const f = document.createElement("figure"), c = document.createElement("figcaption"), b = document.createElement("b");
  b.textContent = kod + " " + ad; c.append(b, cevap); f.append(t, c); document.getElementById("izgara").append(f);
}
