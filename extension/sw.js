// Konuş — arka plan: sayfadaki betik yerel sunucuya (127.0.0.1:47310) buradan ulaşır (sayfa kendi adına erişemez).
const SUNUCU = "http://127.0.0.1:47310";
// Okuma başlarken diğer sekmelerde çalan video/müzik durur, okuma bitince yalnız durdurulanlar devam eder.
async function medya(k) {
  for (const t of await chrome.tabs.query({})) {
    if (t.discarded || !/^https?:/.test(t.url || "") || (t.url || "").startsWith("https://claude.ai")) continue;
    try {
      await chrome.scripting.executeScript({ target: { tabId: t.id, allFrames: true }, args: [k], func: (k) => {
        const l = [...document.querySelectorAll("video,audio")];
        if (k === "duraklat") l.filter((e) => !e.paused && !e.ended).forEach((e) => { e.pause(); e.setAttribute("data-konus-durdu", "1"); });
        else l.filter((e) => e.getAttribute("data-konus-durdu")).forEach((e) => { e.removeAttribute("data-konus-durdu"); e.play().catch(() => {}); });
      } });
    } catch (e) {}
  }
}
chrome.runtime.onMessage.addListener((m, _g, cevap) => {
  if (m && m.tip === "medya") { medya(m.k).then(() => cevap({ tamam: true })); return true; }
  if (!m || m.tip !== "api") return;
  const secenek = m.govde ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(m.govde) } : {};
  fetch(SUNUCU + m.yol, secenek)
    .then((r) => r.json())
    .then((v) => cevap({ tamam: true, v }))
    .catch((e) => cevap({ tamam: false, hata: String(e) }));
  return true;   // cevap eşzamansız
});
// Eklenti kurulunca/yenilenince açık claude.ai sekmelerine betik hemen yüklenir (sayfayı yenilemeye gerek kalmaz).
chrome.runtime.onInstalled.addListener(async () => {
  for (const t of await chrome.tabs.query({ url: "https://claude.ai/*" })) {
    try {
      await chrome.scripting.insertCSS({ target: { tabId: t.id }, files: ["icerik.css"] });
      await chrome.scripting.executeScript({ target: { tabId: t.id }, files: ["icerik.js"] });
    } catch (e) {}
  }
});
