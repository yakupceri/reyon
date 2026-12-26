// Uygulamanın kendi parçalarını bu tarayıcıda dener ve sonucu ekrana yazar. Liste ya da görüntü hiçbir yere gitmez.
// Adreste ?rapor=1 varsa yalnız bu sonuç satırları deneme sunucusuna (aynı adres, kendi bilgisayarın) yollanır.
import { dosyaOku } from "../oku.js";
import { okuyucuKur, Tarayici } from "../tara.js";
import { eanResim } from "./ean.js";
// Yalnız yerel deneme sunucusunda (bilgisayar ya da ev ağı) rapor yollanır; yayındaki adreste asla.
const yerel = /^(localhost$|127\.|192\.168\.|10\.)/.test(location.hostname);
const rapor = yerel && new URLSearchParams(location.search).has("rapor"), sonuclar = [];
document.getElementById("not").textContent = rapor ? "Sonuçlar yalnız deneme için kendi bilgisayarına yollanır (liste ve görüntü yollanmaz)." : "Sonuçlar yalnız bu ekranda kalır.";
function yaz(ad, durum, ek = "") {
  const li = document.createElement("li"), b = document.createElement("b");
  li.className = durum === "TAMAM" ? "iyi" : durum === "HATA" ? "kotu" : "bilgi"; b.textContent = durum; li.append(b, " " + ad + (ek ? ": " + ek : ""));
  document.getElementById("liste").append(li); sonuclar.push([ad, durum, ek]);
}
async function dene(ad, is) { try { const r = await is(); yaz(ad, r === false ? "HATA" : "TAMAM", typeof r === "string" ? r : ""); } catch (h) { yaz(ad, "HATA", String(h?.message ?? h)); } }
const gonder = () => rapor && fetch("/__deneme", { method: "POST", body: JSON.stringify({ tarayici: navigator.userAgent, sonuclar }) }).catch(() => {});

yaz("Telefonun kendi barkod okuyucusu", "BarcodeDetector" in window ? "VAR" : "YOK", "BarcodeDetector" in window ? "önce o kullanılır" : "eklenen okuyucu (zxing) kullanılacak");
await dene("Eklenen okuyucu yükleniyor ve barkod okuyor", async () => {
  const r = eanResim("8690000001019", { modul: 4, yukseklik: 150 }), t = document.createElement("canvas");
  t.width = r.width; t.height = r.height; t.getContext("2d").putImageData(new ImageData(r.data, r.width, r.height), 0, 0);
  const o = await okuyucuKur("zxing"), b = await o.oku(t, { x: 0, y: 0, en: t.width, boy: t.height });
  if (b[0]?.kod !== "8690000001019") throw new Error("okunan: " + JSON.stringify(b));
  return "8690000001019 okundu";
});
await dene("Excel (.xlsx) listesi okunuyor", async () => { const y = await fetch("../ornek/ornek-liste.xlsx"); const s = await dosyaOku("ornek-liste.xlsx", new Uint8Array(await y.arrayBuffer())); if (s.urunler.size !== 3) throw new Error(s.urunler.size + " ürün"); return "3 ürün"; });
await dene("Excel'in Türkçe CSV kaydı okunuyor", () => new TextDecoder("windows-1254").decode(new Uint8Array([0xde])) === "Ş");
yaz("Güvenli adres (kamera için şart)", isSecureContext ? "TAMAM" : "HATA", location.protocol);
yaz("Kamera izni istenebiliyor", navigator.mediaDevices?.getUserMedia ? "TAMAM" : "HATA");
yaz("İnternetsiz çalışma", "serviceWorker" in navigator ? "VAR" : "YOK");
yaz("Titreşim", "vibrate" in navigator ? "VAR" : "YOK", "vibrate" in navigator ? "" : "iPhone'da tarayıcı titretemez; ses ve ekran var");
yaz("Ses", window.AudioContext || window.webkitAudioContext ? "VAR" : "YOK");
yaz("Ekranı açık tutma", "wakeLock" in navigator ? "VAR" : "YOK");
yaz("Paylaş menüsü", navigator.share ? "VAR" : "YOK", navigator.share ? "" : "liste panoya kopyalanır");
gonder();

const video = document.querySelector("video"), gorulen = new Set();
const tarayici = new Tarayici(video, {
  zorla: new URLSearchParams(location.search).get("okuyucu"),
  bulundu(kodlar) { const k = kodlar[0].kod; if (gorulen.has(k)) return; gorulen.add(k); document.getElementById("okunan").textContent = "Okunan: " + [...gorulen].join(", "); yaz("Kameradan okundu", "TAMAM", k); gonder(); },
  durum(d) { if (d.hata) { yaz("Kamera", "HATA", d.hata); gonder(); } else if (d.acik) { yaz("Kamera açıldı", "TAMAM", (d.okuyucu === "yerel" ? "telefonun kendi okuyucusu" : "eklenen okuyucu") + (d.isik != null ? ", ışık var" : "") + (d.yakin != null ? ", yakınlaştırma var" : "")); gonder(); } },
});
document.getElementById("kameraDugme").addEventListener("click", () => { video.hidden = false; tarayici.ac(); });
