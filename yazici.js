// Siteden doğrudan basma: tarayıcı Bluetooth veriyorsa (Android'de Chrome; iPhone'da Bluefy gibi bir tarayıcı) Zebra'ya kendimiz bağlanırız. Safari vermez.
// Yazıcının HİÇBİR ayarı değişmez: önce kapak, kâğıt ve dil SORULUR (yalnız okuyan getvar), sonra o dildeki etiket gider. iphone/Kaynak/Yazici.swift ile aynı sıra.
const SERVIS = "38eb4a80-c570-11e3-9507-0002a5d5c51b", OKUMA = "38eb4a81-c570-11e3-9507-0002a5d5c51b", YAZMA = "38eb4a82-c570-11e3-9507-0002a5d5c51b";
const PARCA = 180; // tek seferde yazılan bayt: telefonların ortak en küçük paketine sığar
const bt = () => globalThis.navigator?.bluetooth;
let aygit = null, mesgul = false, bilgi = "";
export const yaziciBilgi = () => bilgi;

export const bluetoothVar = () => typeof bt()?.requestDevice === "function";
export const yaziciHazir = () => !!aygit;
/** Tarayıcının kendi cihaz listesini açar (dokunuştan hemen sonra çağrılmalı). hepsi: süzmeden bütün cihazlar. Dönen: { id, ad } ya da { hata } */
export async function yaziciSec(hepsi = false) {
  try {
    aygit = await bt().requestDevice(hepsi ? { acceptAllDevices: true, optionalServices: [SERVIS] } : { filters: [{ services: [SERVIS] }, { services: [0xfe79] }, { namePrefix: "XX" }, { namePrefix: "ZQ" }, { namePrefix: "Zebra" }], optionalServices: [SERVIS] }); // fabrika adı seri numarasıdır (XX...)
    return { id: "web:" + aygit.id, ad: aygit.name || "Zebra yazıcı" };
  } catch (h) { return { hata: h?.name === "NotFoundError" ? "Yazıcı seçilmedi." : h?.name === "NotAllowedError" || h?.name === "SecurityError" ? "Bluetooth izni verilmedi. Telefonun ayarlarından bu tarayıcıya izin ver." : "Bluetooth açılamadı. Telefonun Bluetooth'u açık mı?" }; }
}
/** Daha önce izin verilen yazıcı, tarayıcı hatırlıyorsa sormadan geri gelir. */
export async function yaziciHatirla(id) { try { aygit ??= (await bt()?.getDevices?.())?.find(a => "web:" + a.id === id) ?? null; } catch { /* tarayıcı hatırlamıyor: yeniden seçilir */ } return !!aygit; }
const Hata = class extends Error {};
const sureli = (is, ms, yazi) => { let z; return Promise.race([is, new Promise((_, r) => { z = setTimeout(() => r(new Hata(yazi)), ms); })]).finally(() => clearTimeout(z)); };

/** Bağlanıp yazıcının durumunu sorar, hiçbir şey basmaz. Dönen: "" = hazır, yoksa neden */
export const yaziciDene = () => yazdir(null, null);
/** Dönen: "" = yazıcıya gitti, yoksa hata yazısı. ilerleme(0..100). zpl null ise yalnız durum sorulur. */
export async function yazdir(zpl, cpcl, ilerleme = () => {}) {
  if (!aygit) return "Önce yazıcıyı seç."; for (let i = 0; mesgul && i < 100; i++) await new Promise(t => setTimeout(t, 100)); // bağlantı denemesi ya da önceki etiket bitsin: en çok 10 sn beklenir
  if (mesgul) return "Önceki etiket hâlâ gönderiliyor.";
  mesgul = true; const a = aygit; let gonderiyor = false, adim = "bağlanma";
  try {
    const g = await sureli(a.gatt.connect(), 15000, "Yazıcıya bağlanamadım. Açık ve yakında olduğuna, başka telefona bağlı olmadığına bak."), s = await sureli((adim = "servis", 0) || g.getPrimaryService(SERVIS), 45000, "Eşleşme tamamlanmadı. Yazıcıda FEED düğmesini 5 saniye basılı tut, yeniden bağlan, çıkan onayı kabul et.").catch(h => { throw h instanceof Hata ? h : new Hata("Bu cihaz Bluetooth LE ile etiket almıyor. Doğru yazıcıyı seçtiğine bak."); });
    adim = "eşleşme"; const oku = await s.getCharacteristic(OKUMA), yaz = await s.getCharacteristic(YAZMA), kod = new TextEncoder(), coz = new TextDecoder(); let gelen = null;
    oku.addEventListener("characteristicvaluechanged", o => gelen?.(coz.decode(o.target.value))); await sureli(oku.startNotifications(), 45000, "Yazıcı eşleşme onayı bekliyor olabilir. FEED düğmesini 5 saniye basılı tutup yeniden bağlan.");
    const gonder = async (t, say) => { const d = kod.encode(t); for (let i = 0; i < d.length; i += PARCA) { const p = d.slice(i, i + PARCA); await sureli(yaz.writeValueWithResponse ? yaz.writeValueWithResponse(p) : yaz.writeValue(p), 20000, "Gönderirken yazıcı cevap vermedi."); say?.(Math.round((100 * Math.min(d.length, i + PARCA)) / d.length)); } };
    /** Cevap tırnak içinde gelir: "zpl". 3 saniyede gelmezse null. */
    const sor = async ad => { let b = "", z; const c = new Promise(t => { z = setTimeout(() => t(null), 3000); gelen = x => { b += x; const p = b.split('"'); if (p.length >= 3) t(p[1].toLowerCase()); }; }); await gonder(`! U1 getvar "${ad}"\r\n`); const v = await c; clearTimeout(z); gelen = null; return v; };
    adim = "durum sorma"; if ((await sor("head.latch")) === "open") return "Yazıcının kapağı açık."; if ((await sor("media.status")) === "out") return "Yazıcıda kâğıt bitmiş.";
    const dil = await sor("device.languages"); if (!dil) return "Yazıcının dilini okuyamadım, yanlış basmasın diye durdum.";
    const v = dil.includes("zpl") ? zpl : /line_print|cpcl/.test(dil) ? cpcl : undefined; if (v === undefined) return "Yazıcı tanımadığım bir dilde: " + dil;
    if (v === null) { // yalnız bağlanırken, yalnız SORARAK: kâğıt ve genişlik ayarı ekranda görünsün, etiket kayarsa sebebi bilinsin
      const l = ["dil " + dil]; for (const [ad, k] of [["boy", "zpl.label_length"], ["genişlik", "ezpl.print_width"], ["kâğıt", "ezpl.media_type"], ["algılayıcı", "media.sense_mode"], ["tür", "media.type"], ["mod", "media.printmode"], ["yön", "zpl.print_orientation"], ["döndürme", "zpl.label_orientation"], ["sol", "zpl.left_position"], ["üst", "zpl.label_top"], ["işaret payı", "media.tof"], ["yırtma", "ezpl.tear_off"], ["cihaz", "device.product_name"]]) { const c = await sor(k); if (c == null) break; l.push(ad + " " + c); } bilgi = l.join(", "); return ""; }
    gonderiyor = true; adim = "gönderme"; await gonder(v, ilerleme); await new Promise(t => setTimeout(t, 1200)); return "";
  } catch (h) { return h instanceof Hata ? h.message : (gonderiyor ? "Gönderirken bağlantı koptu." : /auth|encrypt|insufficient|security|pair/i.test(`${h?.name} ${h?.message}`) || adim === "eşleşme" || adim === "durum sorma" ? "Yazıcı eşleşme istiyor. FEED düğmesini 5 saniye basılı tut, yeniden bağlan, çıkan onayı kabul et." : "Yazıcıya bağlanamadım. Açık ve yakında olduğuna, başka telefona bağlı olmadığına bak.") + ` (${adim}: ${String(h?.message || h?.name || h).slice(0, 90)})`; } // parantez içi: ekran görüntüsünden sebep anlaşılsın
  finally { mesgul = false; try { a.gatt.disconnect(); } catch { /* zaten kopuk */ } } // mağazada yazıcı ortak: iş bitince başkasına bırak
}
