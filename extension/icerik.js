// Konuş — claude.ai sayfasının içinde: biten cevapları "Bekleyenler"e koyar, tıklanınca sesli okur; okunan kelime
// sayfadaki gerçek metnin üstünde sarı yanar (CSS Highlight API: sayfanın kendi yapısına dokunulmaz).
// Ses, bilgisayardaki yerel Konuş sunucusundan (Microsoft Edge sesi, edge-tts) gelir.
(function () {
  "use strict";
  // eklenti kendini yenileyince sayfadaki ESKİ betik kopyası "öksüz" kalır (sunucuya ulaşamaz) ama dinleyicileri
  // yaşamaya devam eder — sağ tık menüsüne ilk o eklenip okumayı boşa çalıştırıyordu (yalnız tık sesi). Her dinleyici
  // ve zamanlayıcı yalnız en yeni ve canlı kopyada çalışır.
  var NESIL = Date.now() + Math.random(); window.__konusNesil = NESIL;
  function benim() { if (window.__konusNesil !== NESIL) return false; try { return !!(chrome.runtime && chrome.runtime.id); } catch (e) { return false; } }
  function dinle(hedef, tur, fn, sec) { hedef.addEventListener(tur, function () { if (benim()) return fn.apply(this, arguments); }, sec); }
  function aralik(fn, ms) { var z = setInterval(function () { if (!benim()) { clearInterval(z); return; } fn(); }, ms); return z; }
  // yeniden yüklemede eski kopyanın kutusu/şeridi kaldırılır, yenisi kurulur
  ["konus-kutu", "konus-oynatici", "konus-kart", "konus-gizli", "konus-menu", "konus-yer", "konus-oneri"].forEach(function (i) { var e = document.getElementById(i); if (e) e.remove(); });
  if (window.__konusDur) try { window.__konusDur(); } catch (e) {}

  // ── yardımcılar ──
  function api(yol, govde) {
    return new Promise(function (ok) {
      if (!benim()) return ok(null);
      try { chrome.runtime.sendMessage({ tip: "api", yol: yol, govde: govde }, function (c) { ok(c && c.tamam ? c.v : null); }); }
      catch (e) { ok(null); }
    });
  }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function kac(t) { return String(t == null ? "" : t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function nrm(w) { return String(w).toLocaleLowerCase("tr").replace(/[^\p{L}\p{N}]+/gu, ""); }
  function sid() { var m = location.pathname.match(/session_[A-Za-z0-9]+/); return m ? m[0] : ""; }
  function baslik() {
    var s = sid(), a = s && document.querySelector('a[href*="' + s + '"]');
    // kenar listesindeki satırın başında simge (özel yazı tipi karakteri, "□" görünüyordu) var — yalnız ad etiketi
    var lb = a && (a.querySelector("[data-row-label]") || a);
    var t = lb ? ((lb.innerText || "").replace(/[\uE000-\uF8FF\u2733\u2800-\u28FF]/g, "").split("\n").map(function (x) { return x.trim(); })
      .filter(function (x) { return /\p{L}/u.test(x); })[0] || "") : "";
    return t || (document.title || "Claude").replace(/\s*[-|·]\s*Claude.*$/, "") || "Claude";
  }
  function yaziyor(e) {
    var a = e && e.target; if (!a) return false;
    return a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName);
  }

  // ── 1) Biten cevabı yakala → Bekleyenler ──
  var gorulen = new Set();
  function cevapMetni(m) {
    var c = m.cloneNode(true);
    c.querySelectorAll("pre").forEach(function (e) { e.replaceWith("\n[KOD]\n"); });
    c.querySelectorAll("table").forEach(function (e) { e.replaceWith("\n[TABLO]\n"); });
    c.querySelectorAll("button, svg, img").forEach(function (e) { e.remove(); });
    var p = [].slice.call(c.querySelectorAll(".prose")).map(function (x) { return x.innerText; }).join("\n");
    return (p || "").trim();
  }
  function anahtar(t) { return nrm(t).slice(0, 300); }
  function tara(ilk) {
    var ms = [].slice.call(document.querySelectorAll('[data-testid="assistant-message"]'));
    if (!ms.length) return;
    var son = ms[ms.length - 1];
    if (ilk) { ms.forEach(function (m) { gorulen.add(anahtar(cevapMetni(m))); }); return; }
    var calisiyor = !!document.querySelector('[data-testid="code-prompt-stop"]');
    var bitti = !!son.querySelector('[data-testid="epitaxy-read-aloud"]') && !calisiyor;
    if (!bitti) return;
    var t = cevapMetni(son), a = anahtar(t);
    if (!t || gorulen.has(a)) return;
    gorulen.add(a);
    setTimeout(bulutTara, 0);                          // bu sekmede cevap bitti → bekleyenlere hemen düşsün (6 sn tarama beklenmesin)
    // cevap artık sayfadan EKLENMEZ (aynı cevap ara cümleli/kısmi hâlleriyle 3 kez düşüyordu) —
    // bekleyenler aşağıdaki bulutTara()'dan gelir. Burada yalnız sesi önden hazırlanır.
    try {                                              // önden üretim: ilk iki parça
      var pp = parcala(kelimeler([son], null, 0));
      pp.slice(0, 2).forEach(function (p) { api("/tts", { metin: p.map(function (k) { return k.soz || k.w; }).join(" "), ilk: false, onden: true }); });
    } catch (e) {}
  }
  setTimeout(function () { tara(true); aralik(function () { tara(false); }, 700); }, 2500);

  // ── 11.10 (2) Bekleyenler TÜM konuşmalardan: claude.ai'nin kendi konuşma listesi (/v1/code/sessions) okunur; bir
  // konuşmada tur bitince ("result" olayı) son cevap bekleyenlere düşer — o konuşmaya girmen gerekmez. Her tur bir
  // kez (olay kimliğiyle) eklenir; dinlenen bir daha gelmez. Açık claude.ai sekmelerinden yalnız biri tarar.
  var BEN = Math.random().toString(36).slice(2), sonOlay = {}, BH = { credentials: "include", headers: { "anthropic-version": "2023-06-01" } };
  function lider() {
    try {
      var v = JSON.parse(localStorage.getItem("konusBulutLider") || "null");
      if (!v || v.id === BEN || Date.now() - v.z > 30000 || (document.visibilityState === "visible" && Date.now() - v.z > 8000)) {
        localStorage.setItem("konusBulutLider", JSON.stringify({ id: BEN, z: Date.now() })); return true;
      }
      return false;
    } catch (e) { return true; }
  }
  var bulutMesgul = 0, gonderilen = {}, TUR = 0;
  function bulutEkle(v) {
    if (gonderilen[v.olay]) return Promise.resolve(); gonderilen[v.olay] = 1;
    TANI_SON.push(v.baslik + "→" + String(v.olay).slice(0, 8));
    return api("/bulut_ekle", v).then(function (r) { if (!r) delete gonderilen[v.olay]; return r; });   // sunucu yoksa sonra yeniden
  }
  function turMetni(ev, j) {                          // ev[j]'den geriye: araç çağrısına / kullanıcıya kadarki metin blokları
    var parca = [], soru = "";
    for (; j < ev.length; j++) {
      var x = ev[j]; if (x.event_type === "result") break;
      var c = (x.payload.message || {}).content, bl = Array.isArray(c) ? c : [{ type: "text", text: String(c || "") }];
      if (x.event_type === "user") { soru = bl.filter(function (q) { return q.type === "text"; }).map(function (q) { return q.text; }).join(" "); break; }
      if (bl.some(function (q) { return q.type === "tool_use"; })) break;
      // "PostToolUse:Bash says: Tip: …" kanca iletisi cevap sanılıp kutuya 0 birimle
      // düşüyordu → tüm kanca olayları elenir; Claude Code'un yapay "No response requested." mesajı (model <synthetic>) da okunmaz.
      if ((x.payload.message || {}).model === "<synthetic>") continue;
      parca = bl.filter(function (q) { return q.type === "text" && q.text.trim() && !/^(SessionStart|SessionEnd|PreCompact|Stop|SubagentStop|UserPromptSubmit|PreToolUse|PostToolUse|PostToolUseFailure|Notification)\b[^\n]*says:/.test(q.text); })
        .map(function (q) { return q.text; }).concat(parca);
    }
    return { metin: parca.join("\n\n").trim(), soru: soru.replace(/<[^>]+>[\s\S]*?<\/[^>]+>/g, "").trim().slice(0, 600) };
  }
  var TANI_SON = [];
  var domImza = "", domZaman = 0;   // 12.10 QA: /dom tanı satırını seyreltmek için
  // rutinlerin (zamanlanmış tetikler) açtığı yeni konuşmalar /v1/code/sessions listesinde GÖRÜNMÜYOR;
  // tetik listesi ~dakikada bir alınır, son 12 saatte çalışmış her rutinin son koşuları ayrıca listeye katılır.
  var RUTIN = [], rutinZaman = 0, RUTIN_OTURUM = null;
  async function rutinOturumlari() {
    var BT = { credentials: "include", signal: AbortSignal.timeout(15000), headers: { "anthropic-version": "2023-06-01", "anthropic-beta": "ccr-triggers-2026-01-30" } };
    try {
      if (Date.now() - rutinZaman > 60e3) {
        var tj = await (await fetch("/v1/code/triggers?limit=100", BT)).json();
        RUTIN = (tj.data || []).filter(function (t) { return !t.persistent_session_id; }).map(function (t) { return { id: t.id, son: t.last_fired_at || (t.last_run || {}).fired_at || "" }; });
        rutinZaman = Date.now();
      }
      var out = [];
      for (var t of RUTIN) {
        if (!t.son || Date.now() - Date.parse(t.son) > 12 * 3600e3) continue;
        var sj = await (await fetch("/v1/code/sessions?trigger_id=" + encodeURIComponent(t.id) + "&limit=3", BT)).json();
        out = out.concat(sj.data || []);
      }
      return out;
    } catch (e) { return []; }
  }
  async function bulutTara() {
    if (bulutMesgul && Date.now() - bulutMesgul < 60000) { lider(); return; }
    if (!lider()) return;
    var buTur = bulutMesgul = Date.now(); TUR++;   // QA: 60 sn'yi aşan eski tarama yenisinin bayrağını silmesin
    try {
      var TANI = [];
      var j = await (await fetch("/v1/code/sessions?limit=40", Object.assign({ signal: AbortSignal.timeout(15000) }, BH))).json();
      var liste = j.data || [], gor = {};
      liste.forEach(function (q) { gor[q.id] = 1; });
      if (TUR % 3 === 0 || !RUTIN_OTURUM) RUTIN_OTURUM = await rutinOturumlari();   // QA: rutinler ~7,5 sn'de bir (yük)
      RUTIN_OTURUM.forEach(function (q) { if (!gor[q.id]) { gor[q.id] = 1; liste.push(q); } });
      for (var s of liste) {
        if (!s.last_event_at) continue;
        // son 10 dakikada hareketi olan konuşmaya HER taramada bakılır (saat damgası güvenilmez);
        // aynı cevap iki kez gönderilmez (gonderilen), sunucu da her olayı bir kez ekler.
        var taze = Date.now() - Date.parse(s.last_event_at) < 10 * 60e3;
        if (!taze && sonOlay[s.id] === s.last_event_at && TUR % 24) continue;   // ~dakikada bir hepsine yeniden bakılır (2,5 sn × 24)
        // "son hareket" saati, bitiş olayı görünmeden birkaç sn önce güncelleniyor — konuşma ancak cevabı
        // alınınca (ya da 3 dk bitmeden kalırsa) "bakıldı" sayılır; o zamana kadar her taramada yeniden bakılır.
        var bitti = function () { sonOlay[s.id] = s.last_event_at; };
        if (Date.now() - Date.parse(s.last_event_at) > 3 * 60e3) bitti();
        if (Date.now() - Date.parse(s.last_event_at) > 12 * 3600e3) continue;
        var e = await (await fetch("/v1/code/sessions/" + s.id + "/events?limit=" + (taze ? 100 : 40), Object.assign({ signal: AbortSignal.timeout(15000) }, BH))).json();
        // penceredeki HER biten tur ele alınır (yalnız en yeni olay değil). Tur sonu = "result" olayı
        // ya da stop_reason'ı tool_use olmayan ana asistan mesajı. Anahtar her iki durumda da o son asistan mesajının
        // kimliği — böylece aynı tur iki farklı kimlikle iki kez eklenmez.
        var ev = (e.data || []).filter(function (x) { return (x.event_type === "assistant" || x.event_type === "user" || x.event_type === "result") && x.payload && !x.payload.parent_tool_use_id; });
        var sidU = "session_" + s.id.replace(/^(cse|session)_/, ""), islenen = {};
        if (ev[0]) TANI.push(s.id.slice(0, 12) + ":" + ev[0].event_type + "/" + ((ev[0].payload.message || {}).stop_reason || ""));
        for (var i = 0; i < ev.length; i++) {
          var x = ev[i], metin = "", anahtar = "", t;
          if (x.event_type === "result") {
            if (x.payload.is_error) continue;
            var son = ev[i + 1] && ev[i + 1].event_type === "assistant" ? ev[i + 1] : null;
            anahtar = son ? son.event_id : x.event_id;
            t = turMetni(ev, i + 1); metin = String(x.payload.result || "").trim() || t.metin;
          } else if (x.event_type === "assistant") {
            var sr = (x.payload.message || {}).stop_reason;
            if (!sr || sr === "tool_use") continue;
            if (i > 0 && ev[i - 1].event_type === "result") continue;   // result yolu zaten aldı
            anahtar = x.event_id; t = turMetni(ev, i); metin = t.metin;
          } else continue;
          if (!metin || islenen[anahtar]) continue;
          islenen[anahtar] = 1;
          await bulutEkle({ olay: anahtar, sid: sidU, baslik: s.title || "Claude", soru: t.soru,
            metin: metin.slice(0, 20000), zaman: Date.parse(x.created_at) / 1000 });
        }
        bitti();
      }
      bekleyenTazele();
      // 12.10 QA: tanı satırı her taramada değil, yalnız gönderilen listesi değişince ya da dakikada bir yazılır
      var imza = "G:" + TANI_SON.slice(-5).join(" ");
      if (imza !== domImza || Date.now() - domZaman > 60e3) {
        domImza = imza; domZaman = Date.now();
        api("/dom", { yapi: new Date().toISOString() + " tarandi " + liste.length + " oturum (s5 v1510b dikte=" + (O ? (O.dikteDurdu ? "D" : "-") + (O.duraklatildi ? "P" : "-") : "x") + "); taze: " + TANI.join(" ") + "; gönderilen: " + TANI_SON.slice(-5).join(" ") + "; ilk=" + ((j.data || [])[0] || {}).id + "@" + ((j.data || [])[0] || {}).last_event_at });
      }
    } catch (x3) {
      var hImza = "H:" + String(x3 && x3.stack || x3);
      if (hImza !== domImza || Date.now() - domZaman > 60e3) { domImza = hImza; domZaman = Date.now(); api("/dom", { yapi: new Date().toISOString() + " HATA " + String(x3 && x3.stack || x3) }); }
    }
    if (bulutMesgul === buTur) bulutMesgul = 0;
  }
  setTimeout(bulutTara, 3000); aralik(bulutTara, 2500);   // 6 sn → 2,5 sn (kullanıcı beklemeyi hissediyordu)
  // Chrome, küçültülmüş arka plan penceresindeki sekmede zamanlayıcıları tamamen donduruyor (interval hiç çalışmıyor,
  // yalnız dışarıdan tetiklenen JS ve fetch devam ediyor) → bulut cevapları claude.ai sekmesi görünür değilken gelmiyordu.
  // Görünmeyen sekmede zamanlayıcılar donabilir; tarama lider/meşgul kurallarıyla çalışır.
  dinle(document, "konus-tara", function () { bulutTara(); });

  // ── 2) Bekleyenler kutusu ──
  var kutu = el("div", "bos"); kutu.id = "konus-kutu";
  kutu.innerHTML = '<div class="k-bas">Bekleyen cevaplar <span class="k-say">0</span></div><div class="k-liste"></div>';
  document.documentElement.appendChild(kutu);
  try { if (localStorage.getItem("konusKutuKapali") === "1") kutu.classList.add("kapali"); } catch (e) {}
  kutu.querySelector(".k-bas").addEventListener("click", function () {
    kutu.classList.toggle("kapali");
    try { localStorage.setItem("konusKutuKapali", kutu.classList.contains("kapali") ? "1" : "0"); } catch (e) {}
  });
  var LISTE = [], GRUPLAR = [], oncekiSay = null;
  function saat(z) { var d = new Date((+z || 0) * 1000); return ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2); }
  // bekleyenler KONUŞMA bazında tek satır (ad, "3 cevap", ilk–son saat). Tıklayınca o konuşmanın cevapları
  // eskiden yeniye art arda okunur (grupOku → SIRA). Yarım kalanı olan konuşma en üstte, yarım parça grubun başında.
  // anahtar = KONUŞMA KİMLİĞİ (sunucunun verdiği `kimlik`: session_… URL kimliği; eski kayıtlarda sid, yoksa başlık).
  // Aynı başlıklı iki konuşma (iki "Just chat") artık ayrı satır; sunucunun `ayirt` notu (ilk sorunun 3-4 kelimesi ya da ·2) başlığın yanında.
  function grupAnahtar(x) { return x.kimlik || x.sid || x.baslik || "Claude"; }
  function yarimMi(x) { return !!(x && (x.yarim || x.durum === "yarim")); }
  function gruplaListe(l) {
    var m = {}, out = [];
    l.forEach(function (x) { var a = grupAnahtar(x); if (!m[a]) { m[a] = { anahtar: a, ogeler: [] }; out.push(m[a]); } m[a].ogeler.push(x); });
    out.forEach(function (g) {
      g.ogeler.sort(function (a, b) { return (yarimMi(b) ? 1 : 0) - (yarimMi(a) ? 1 : 0) || (+a.zaman || 0) - (+b.zaman || 0); });
      var z = g.ogeler.map(function (x) { return +x.zaman || 0; });
      g.ilk = Math.min.apply(null, z); g.son = Math.max.apply(null, z);
      g.yarim = g.ogeler.some(yarimMi);
      var enYeni = g.ogeler.filter(function (x) { return (+x.zaman || 0) === g.son; })[0] || g.ogeler[0];
      g.ad = enYeni.baslik || "Claude"; g.ayirt = enYeni.ayirt || "";
      g.etiket = g.ad + (g.ayirt ? " · " + g.ayirt : "");
    });
    return out.sort(function (a, b) { return (b.yarim ? 1 : 0) - (a.yarim ? 1 : 0) || b.son - a.son; });
  }
  function bekleyenTazele() {
    api("/bekleyen").then(function (v) {
      if (!v) return;
      LISTE = v.liste || [];
      if (oncekiSay !== null && LISTE.length > oncekiSay) tik();
      oncekiSay = LISTE.length;
      onceden();
      GRUPLAR = gruplaListe(LISTE);
      kutu.classList.toggle("bos", !LISTE.length);
      kutu.querySelector(".k-say").textContent = GRUPLAR.length > 1 ? GRUPLAR.length + " konuşmada " + LISTE.length + " cevap" : LISTE.length + " cevap";
      kutu.querySelector(".k-liste").innerHTML = GRUPLAR.map(function (g, i) {
        var n = g.ogeler.length, ar = saat(g.ilk) + (n > 1 && saat(g.ilk) !== saat(g.son) ? "–" + saat(g.son) : "");
        var ipucu = g.ogeler.map(function (x) { return saat(x.zaman) + (x.yarim ? " (yarım)" : "") + "  " + String(x.metin || "").replace(/\s+/g, " ").slice(0, 90); }).join("\n");
        var okunuyor = SIRA && SIRA.anahtar === g.anahtar;
        return '<div class="k-o k-grup' + (g.yarim ? " yarim" : "") + (okunuyor ? " okunuyor" : "") + '" data-g="' + i + '" title="' + kac(ipucu) +
          '"><span class="k-ic"><span class="k-ust"><span class="k-ad">' + kac(g.etiket || g.ad) + '</span><span class="k-sayi" title="' + n + ' bekleyen cevap">' + n +
          '</span>' + (g.yarim ? '<span class="k-sayi k-devam" title="Yarım kalan cevap: kaldığı yerden sürer">⏸ devam</span>' : "") +
          '</span><span class="k-alt"><span class="k-z">' + ar + '</span></span></span><span class="k-x" data-gsil="' + i + '" title="Bu konuşmanın bekleyenlerini sil">×</span></div>';
      }).join("");
    });
  }
  // tıklayınca ses geç başlıyordu (Microsoft her parçada 2-4 sn). Bekleyen gelir gelmez metni, claude.ai'nin
  // göstereceği biçime çevrilip (markdown → aynı DOM) okumadaki parçalara bölünür ve ilk iki parça önden üretilir;
  // tıklanınca ses önbellekten anında gelir. Yalnız lider sekme yapar, her cevap bir kez.
  var ondenYapildi = {};
  function tirnak(t) {                                // claude.ai'nin "akıllı tırnak" dönüşümü (' → ’, "x" → “x”)
    return t.replace(/(^|[\s(\[{\u2014\u2013-])"/g, "$1\u201c").replace(/"/g, "\u201d")
      .replace(/(^|[\s(\[{\u2014\u2013-])'/g, "$1\u2018").replace(/(\p{L})'/gu, "$1\u2019");   // rakamdan sonra (83'ten) düz kalır
  }
  function satirIci(ust, t) {
    var re = /(\[([^\]]+)\]\(([^)\s]+)\))|(https?:\/\/[^\s<>)]+|www\.[^\s<>)]+)|(`([^`]+)`)|(\*\*([^*]+)\*\*)|(__([^_]+)__)|(\*([^*\s][^*]*)\*)/g, m, son = 0;
    while ((m = re.exec(t))) {
      if (m.index > son) ust.appendChild(document.createTextNode(tirnak(t.slice(son, m.index))));
      var e;
      if (m[1] || m[4]) { e = document.createElement("a"); e.textContent = tirnak(m[2] || m[4]); }
      else if (m[5]) { e = document.createElement("code"); e.textContent = m[6]; }
      else { e = document.createElement(m[7] || m[9] ? "strong" : "em"); satirIci(e, m[8] || m[10] || m[12]); }
      ust.appendChild(e); son = re.lastIndex;
    }
    if (son < t.length) ust.appendChild(document.createTextNode(tirnak(t.slice(son))));
  }
  function mdDom(md) {
    var kok = document.createElement("div"), pr = document.createElement("div"); pr.className = "prose"; kok.appendChild(pr);
    var satir = String(md || "").split("\n"), par = null, liste = null, i = 0;
    function kapat() { par = null; liste = null; }
    while (i < satir.length) {
      var l = satir[i];
      if (/^\s*```/.test(l)) { kapat(); i++; while (i < satir.length && !/^\s*```/.test(satir[i])) i++; i++; pr.appendChild(document.createElement("pre")); continue; }
      if (/^\s*\[(KOD)\]\s*$/.test(l)) { kapat(); pr.appendChild(document.createElement("pre")); i++; continue; }
      if (/^\s*\|/.test(l) || /^\s*\[TABLO\]\s*$/.test(l)) { kapat(); while (i < satir.length && (/^\s*\|/.test(satir[i]) || /^\s*\[TABLO\]\s*$/.test(satir[i]))) i++; pr.appendChild(document.createElement("table")); continue; }
      if (!l.trim() || /^\s*(---+|\*\*\*+)\s*$/.test(l)) { kapat(); i++; continue; }
      var h = l.match(/^\s*#{1,6}\s+(.*)$/), li = l.match(/^\s*(?:[-*+]|\d+[.)])\s+(.*)$/);
      if (h) { kapat(); var he = document.createElement("h3"); satirIci(he, h[1]); pr.appendChild(he); }
      else if (li) { par = null; if (!liste) { liste = document.createElement("ul"); pr.appendChild(liste); } var le = document.createElement("li"); satirIci(le, li[1]); liste.appendChild(le); }
      else if (par) { par.appendChild(document.createTextNode(" ")); satirIci(par, l.trim()); }
      else { liste = null; par = document.createElement("p"); satirIci(par, l.trim()); pr.appendChild(par); }
      i++;
    }
    return kok;
  }
  function onceden() {
    if (!lider()) return;
    LISTE.forEach(function (x) {
      if (!x || ondenYapildi[x.id] || !x.metin) return; ondenYapildi[x.id] = 1;
      try {
        var pp = parcala(kelimeler([mdDom(x.metin)], null, 0));
        pp.slice(0, 2).forEach(function (p) { api("/tts", { metin: p.map(function (k) { return k.soz || k.w; }).join(" "), ilk: false, onden: true }); });
      } catch (e) {}
    });
  }
  kutu.querySelector(".k-liste").addEventListener("click", function (e) {
    var s = e.target.closest("[data-gsil]");
    if (s) { var g0 = GRUPLAR[+s.getAttribute("data-gsil")]; if (g0) Promise.all(g0.ogeler.map(function (x) { return api("/sil", { id: x.id }); })).then(bekleyenTazele); return; }
    var o = e.target.closest(".k-o"); if (!o) return;
    grupOku(GRUPLAR[+o.getAttribute("data-g")]);
  });
  // ── 14.10 sıralı okuma: bir konuşmanın bekleyenleri eskiden yeniye; biri bitince (sona gelince) sıradaki ──
  // Esc / ✕ / Delete / yeni mesaj / başka okuma başlatma sırayı bırakır; okunmamışlar grupta kalır.
  var SIRA = null;
  try { SIRA = JSON.parse(sessionStorage.getItem("konusSira") || "null"); if (SIRA && Date.now() - SIRA.z > 120000) SIRA = null; } catch (e) { SIRA = null; }
  function siraKaydet() { try { if (SIRA) sessionStorage.setItem("konusSira", JSON.stringify(SIRA)); else sessionStorage.removeItem("konusSira"); } catch (e) {} }
  function siraTani(m) { api("/dom", { yapi: new Date().toISOString() + " sira: " + m + (TEST ? " (deneme)" : "") }); }
  function siraBirak(neden) {
    devamKelime = null;
    if (SIRA) siraTani("bırakıldı (" + (neden || "") + "), kalan " + SIRA.ogeler.length); SIRA = null; siraKaydet();
    if (okunacakZ && neden !== "başka okuma") { clearInterval(okunacakZ); okunacakZ = null; try { sessionStorage.removeItem("konusOkunacak"); } catch (e) {} aramaBitir(false); }
  }
  function grupOku(g) {
    if (!g) return;
    SIRA = { anahtar: g.anahtar, ogeler: g.ogeler.slice(), okunan: [], z: Date.now() };
    siraTani("başladı " + g.ad + " — " + g.ogeler.length + " cevap: " + g.ogeler.map(function (x) { return saat(x.zaman); }).join(", "));
    siraSonraki();
  }
  function siraSonraki() {
    if (!SIRA) return false;
    if (!SIRA.ogeler.length) {                         // okurken aynı konuşmaya yeni cevap geldiyse o da okunur
      SIRA.ogeler = LISTE.filter(function (x) { return grupAnahtar(x) === SIRA.anahtar && SIRA.okunan.indexOf(x.id) < 0; })
        .sort(function (a, b) { return (+a.zaman || 0) - (+b.zaman || 0); });
    }
    var x = SIRA.ogeler.shift();
    if (!x) { siraTani("bitti " + SIRA.okunan.length + " cevap"); SIRA = null; siraKaydet(); bekleyenTazele(); return false; }
    SIRA.okunan.push(x.id); SIRA.simdiki = x.id; SIRA.bekliyor = true; SIRA.z = Date.now(); siraKaydet();
    siraTani("okunuyor " + SIRA.okunan.length + ". " + saat(x.zaman) + " id=" + x.id + " «" + String(x.metin || "").replace(/\s+/g, " ").slice(0, 60) + "»");
    bekleyenOku(x);
    return true;
  }
  function siraDevamVar() { return !!(SIRA && (SIRA.ogeler.length || LISTE.some(function (x) { return grupAnahtar(x) === SIRA.anahtar && SIRA.okunan.indexOf(x.id) < 0; }))); }
  bekleyenTazele();
  aralik(function () { bekleyenTazele(); }, document.hidden ? 8000 : 2500);

  var sesBaglam = null;
  function tik() {                                   // kısa "tık": yeni cevap bekliyor
    try {
      sesBaglam = sesBaglam || new AudioContext();
      var o = sesBaglam.createOscillator(), g = sesBaglam.createGain(), t = sesBaglam.currentTime;
      o.type = "sine"; o.frequency.setValueAtTime(1500, t);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      o.connect(g).connect(sesBaglam.destination); o.start(t); o.stop(t + 0.1);
    } catch (e) {}
  }

  // Kaldığı yer sözleşmesi (sunucu /yarim): kaldigi = okunan KELİME sırası (cevap metninde
  // 0'dan; {kelime:N} biçimi de kabul). Cevap artık okuma başlarken silinmez: sona gelince /okundu {id}, Esc/⌘I/yeni mesajla
  // kesilince /yarim {id, kaldigi} → listede "⏸ devam" rozeti; tıklayınca o kelimeyi içeren parçadan sürer. Delete → /okundu {id}.
  var devamKelime = null;
  function okunanKelime() {                           // şu an okunan kelimenin cevap içindeki sırası
    if (!O) return null;
    var n = 0; for (var q = 0; q < O.i && q < O.parcalar.length; q++) n += O.parcalar[q].length;
    return n + (O.cur >= 0 ? O.cur : 0);
  }
  function bekleyenOku(x) {
    if (!x) return;
    devamKelime = (x.kaldigi != null && typeof x.kaldigi === "object") ? x.kaldigi.kelime : x.kaldigi;
    if (devamKelime != null && !(+devamKelime > 0)) devamKelime = null;
    // Ayrı kart / pencere / arayüz yok: okuma sayfanın içinde yapılır.
    // Bekleyen cevap HER ZAMAN aynı sekmede, claude.ai'nin kendi konuşma sayfasında, KENDİ mesajının üstünde sarı vurguyla okunur.
    // Başka konuşmadaysa: sol listedeki bağlantıya tıklanır, yoksa pushState+popstate (sayfa yenilenmez, yeni sekme AÇILMAZ).
    var hedef = (x.sid && /^session_/.test(x.sid)) ? x.sid : (x.kimlik && /^session_/.test(x.kimlik)) ? x.kimlik : kenardanSid(x.baslik);   // kimlikle doğru konuşma
    if (!hedef || hedef === sid()) {
      var bu = sayfadaBul(x.metin);
      if (bu && gorunur(ilkOge(bu))) { siraTani("sayfada bulundu id=" + x.id); bulunanOku(bu, x.baslik); return; }
    }
    var kayit = { sid: hedef || sid(), z: Date.now(), id: x.id, metin: String(x.metin || "").slice(0, 20000), baslik: x.baslik || "", soru: x.soru || "", zaman: x.zaman };
    try { sessionStorage.setItem("konusOkunacak", JSON.stringify(kayit)); } catch (e) {}
    if (hedef && hedef !== sid()) konusmayaGec(hedef);
    okunacakVarMi();
  }
  function konusmayaGec(hedef) {                      // AYNI sekmede claude.ai içi geçiş (13.10 okunanaGit yolu)
    kulaklikUyandir();
    var bag = document.querySelector('a[href*="/code/' + hedef + '"]');
    if (bag) { bag.click(); siraTani("konuşmaya geçiş (sol liste, aynı sekme) " + hedef); }
    else {
      try { history.pushState(history.state, "", "/code/" + hedef); dispatchEvent(new PopStateEvent("popstate", { state: history.state })); siraTani("konuşmaya geçiş (pushState, aynı sekme) " + hedef); } catch (e) {}
    }
    setTimeout(function () { if (sid() !== hedef) { siraTani("SPA geçişi olmadı, aynı sekmede açılıyor " + hedef); location.href = "/code/" + hedef; } }, 2500);
  }
  function bulunanOku(bu, ad) {
    elementOku(bu.kokler, bu.dugum, ad || baslik(), bu.ofset, bu.bitis);
    if (O && O.sayfada) gitIste("bekleyen");
  }
  function anahtarlar(metin) {
    var t = String(metin || "").replace(/\[(KOD|TABLO|GORSEL)\]/g, " "), n = nrm(t);
    return { bas: n.slice(0, 40), son: n.slice(-40) };
  }
  var ARA_ONB = new WeakMap();
  function aramaMetni(m) {                            // önbellekli (mesaj metni değişmedikçe her 120 ms'de yeniden klonlanmaz)
    var tc = m.textContent || "", o = ARA_ONB.get(m);
    if (o && o.len === tc.length) return o.n;
    var n = nrm(cevapMetni(m)); ARA_ONB.set(m, { len: tc.length, n: n }); return n;
  }
  function nrmHarita(kok) {                           // kökün metin düğümleri → normalize metin + her harfin (düğüm, ofset) yeri
    var s = "", yer = [], yur = document.createTreeWalker(kok, NodeFilter.SHOW_TEXT), n;
    while ((n = yur.nextNode())) {
      var t = n.nodeValue;
      for (var i = 0; i < t.length; i++) { var c = nrm(t.charAt(i)); for (var j = 0; j < c.length; j++) { s += c.charAt(j); yer.push([n, i]); } }
    }
    return { s: s, yer: yer };
  }
  function konumla(kokler, a, sonVar) {               // okuma cevabın KENDİ ilk kelimesinden başlar, kendi son kelimesinde biter
    var r = { kokler: kokler, dugum: null, ofset: 0, bitis: null };
    try {
      if (a.bas) { var h = nrmHarita(kokler[0]), p = h.s.indexOf(a.bas); if (p > 0) { r.dugum = h.yer[p][0]; r.ofset = h.yer[p][1]; } }
      if (sonVar && a.son) {
        var h2 = nrmHarita(kokler[kokler.length - 1]), q = h2.s.lastIndexOf(a.son);
        if (q >= 0 && q + a.son.length < h2.s.length) { var y = h2.yer[q + a.son.length - 1]; r.bitis = { n: y[0], o: y[1] + 1 }; }
      }
    } catch (e) {}
    return r;
  }
  function sayfadaBul(metin) {                        // → { kokler, dugum, ofset, bitis } | null
    // ham markdown ([ad](url), **…**) sayfadaki çizilmiş metinden farklı → çizilmiş hâlinin anahtarları da denenir;
    // son ek yalnız başlangıç mesajının hemen ardındaki birkaç mesajda aranır (başka cevaba taşmasın).
    var ad = [anahtarlar(metin)];
    try { ad.push(anahtarlar(cevapMetni(mdDom(metin)))); } catch (e) {}
    var ms = [].slice.call(document.querySelectorAll('[data-testid="assistant-message"]'));
    var nm = ms.map(aramaMetni);
    for (var c = 0; c < ad.length; c++) {
      var a = ad[c], bi = -1, si = -1, i;
      if (a.bas.length < 15) continue;
      for (i = ms.length - 1; i >= 0; i--) if (nm[i].indexOf(a.bas) >= 0) { bi = i; break; }
      if (bi >= 0) {
        for (i = Math.min(ms.length - 1, bi + 4); i >= bi; i--) if (nm[i].indexOf(a.son, i === bi ? nm[i].indexOf(a.bas) : 0) >= 0) { si = i; break; }
        return konumla(ms.slice(bi, Math.max(bi, si) + 1), a, si >= 0);
      }
      for (i = ms.length - 1; i >= 0; i--) if (nm[i].indexOf(a.son) >= 0) return konumla([ms[i]], { bas: "", son: a.son }, true);
    }
    return null;
  }
  function kenardanSid(ad) {                          // kenar çubuğunda bu adlı konuşmanın bağlantısı
    if (!ad) return "";
    var as = document.querySelectorAll('a[href*="/code/session_"]');
    for (var i = 0; i < as.length; i++) {
      var t = (as[i].innerText || "").trim().split("\n")[0].trim();
      if (t === ad || (nrm(t) && nrm(t) === nrm(ad))) { var m = as[i].getAttribute("href").match(/session_[A-Za-z0-9]+/); if (m) return m[0]; }
    }
    return "";
  }
  function sonCevap() { var ms = document.querySelectorAll('[data-testid="assistant-message"]'); return ms.length ? ms[ms.length - 1] : null; }
  // 14.10p BULUNAMAMA KÖKÜ (canlı log 14:51, "Just chat" ~125 bin px): 17:23 ve 17:27 cevapları 9 sn'de bulunamadı, 17:30'daki
  // anında bulundu. Uzun sohbette claude.ai ekrandan uzak mesajları DOM'da tutmuyor/çizmiyor; eski eskiyiYukle her 450 ms'de
  // EN ÜSTE sıçrıyordu → ortadaki (birkaç ekran yukarıdaki) mesajlar hiç çizilmiyordu. Yeni arama (ARA):
  //  (1) metin DOM'da ama katlı/gizli bir bölümdeyse o bölüm açılır; (2) sohbet aşağıdan yukarı EKRAN EKRAN taranır (her adımda
  //  claude.ai o bölgeyi çizer), en üstte eskiler yüklenene kadar beklenir; bulunduğu an orada okunur (gitIste ile tek hareket).
  //  Bulunamazsa AYRI KART YOK: kullanıcının durduğu yere dönülür, ses yine okunur, yalnız şeritteki adda kısa not.
  var okunacakZ = null, ARA = null;
  function okunacakVarMi() {
    var v = null; try { v = JSON.parse(sessionStorage.getItem("konusOkunacak") || "null"); } catch (e) {}
    if (!v || Date.now() - v.z > 60000) return;
    if (okunacakZ) clearInterval(okunacakZ);
    aramaBitir(false);
    var t0 = Date.now();
    ARA = { t0: t0, v: v, adim: 0, acilan: [], kap: null, basTop: null, elleT0: performance.now(), sonAdim: 0, ustT: 0, ustH: 0, ustN: 0 };
    var z = okunacakZ = aralik(function () {
      var gecen = Date.now() - t0, A = ARA;
      var bitti = function () { clearInterval(z); okunacakZ = null; try { sessionStorage.removeItem("konusOkunacak"); } catch (e) {} };
      if (!A) { bitti(); return; }
      if (v.sid && v.sid !== sid()) { if (gecen > 20000) { bitti(); bulunamadi(v, "konuşma açılmadı"); } return; }
      var bu = v.metin && sayfadaBul(v.metin);
      if (!bu && v.metin) { var g = gizliAra(v.metin, A); if (g === "acildi") return; bu = g; }
      if (bu && !gorunur(ilkOge(bu))) {              // DOM'da ama katlı bölümde: önce aç, sonraki turda görünür hâliyle oku
        if (!A.acmaT || Date.now() - A.acmaT > 1500) { A.acmaT = Date.now(); if (katliAc(ilkOge(bu), A)) return; }
        if (gecen < 45000) return;
      }
      if (bu) {
        bitti(); var oz = " adım=" + A.adim + " açılan=" + A.acilan.length + (bu.genis ? " genis" : "");
        aramaBitir(true, bu.kokler); siraTani("sayfada bulundu id=" + v.id + " (" + gecen + " ms" + oz + ")"); bulunanOku(bu, v.baslik || baslik()); return;
      }
      if (gecen > 45000 || (A.ustBitti && Date.now() - A.ustT > 2100)) { bitti(); bulunamadi(v, "sayfada bulunamadı"); return; }
      if (gecen < 700) return;                         // konuşma yeni açıldıysa ilk çizim otursun
      yukariTara(A);
    }, 80);
  }
  function enUstte(kap) { return Math.abs(kap.scrollTop - sinirla(kap, -1e9)) <= 2; }
  function enAltta(kap) { return Math.abs(kap.scrollTop - sinirla(kap, 1e9)) <= 2; }
  // Ekran ekran tarama: ÖNCE bulunduğun yerden AŞAĞI (sıradaki cevap hep bir öncekinin altında; en alttaysan hemen biter),
  // sonra başladığın yerden YUKARI en üste kadar (claude.ai eskileri yüklüyorsa sürer). Kullanıcı kendisi kaydırırsa ekrana dokunmaz.
  function yukariTara(A) {
    if (elleKaydirma > A.elleT0 || A.bitti) return;
    var simdi = Date.now(); if (simdi - A.sonAdim < 150) return;
    var kap = A.kap || sohbetKabi(); if (!kap) return;
    if (!A.kap) { A.kap = kap; A.basTop = kap.scrollTop; A.altta = enAltta(kap) && !tersMi(kap); A.yon = "asagi"; kilitBirak(kap); }
    var adim = kap.clientHeight * 0.9;
    if (A.yon === "asagi") {
      if (!enAltta(kap)) { A.sonAdim = simdi; A.adim++; kap.scrollTop = sinirla(kap, kap.scrollTop + adim); return; }
      if (!A.altT) { A.altT = simdi; return; }
      if (simdi - A.altT < 250) return;
      A.yon = "yukari"; A.sonAdim = simdi; kilitBirak(kap); kap.scrollTop = A.basTop; return;
    }
    if (!enUstte(kap)) { A.sonAdim = simdi; A.adim++; A.ustT = 0; kap.scrollTop = sinirla(kap, kap.scrollTop - adim); return; }
    var h = kap.scrollHeight, n = mesajSay();          // en üstte: claude.ai eskileri yüklüyorsa (yükseklik/mesaj artarsa) sürdür
    if (!A.ustT || h !== A.ustH || n !== A.ustN) { A.ustT = simdi; A.ustH = h; A.ustN = n; A.sonAdim = simdi; kilitBirak(kap); kap.scrollTop = sinirla(kap, -1e9); return; }
    if (!A.ustBitti && simdi - A.ustT > 1500) { A.ustBitti = true; siraTani("arama: sohbetin tamamı tarandı (" + n + " mesaj DOM'da, " + h + " px, " + A.adim + " adım)"); }
  }
  function gorunur(e) { try { return e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden"; } catch (x) { return false; } }
  function katliAc(E, A) {                            // E görünmüyorsa: içinde durduğu katlı bölümü (kendi düğmesiyle) aç
    for (var e = E; e && e !== document.body; e = e.parentElement) {
      if (e.tagName === "DETAILS" && !e.open) { e.open = true; A.acilan.push({ d: e }); siraTani("arama: katlı bölüm açıldı (details)"); return true; }
      var b = e.previousElementSibling, dug = b && (b.matches('[aria-expanded="false"]') ? b : b.querySelector('[aria-expanded="false"]'));
      if (!dug && e.id) dug = document.querySelector('[aria-controls="' + CSS.escape(e.id) + '"][aria-expanded="false"]');
      if (dug) { dug.click(); A.acilan.push({ b: dug }); siraTani("arama: katlı bölüm açıldı («" + (dug.innerText || "").trim().slice(0, 40) + "»)"); return true; }
      if (e.matches('[data-testid="assistant-message"]')) break;
    }
    return false;
  }
  function ilkOge(bu) { return bu.dugum ? bu.dugum.parentElement : (bu.kokler[0].querySelector(".prose") || bu.kokler[0]); }
  function gizliAra(metin, A) {                        // .prose dışında / katlı bölümde duran metin: 600 ms'de bir, metin değiştiyse
    var simdi = Date.now(); if (simdi - (A.gizliT || 0) < 600) return null; A.gizliT = simdi;
    var a = anahtarlar(metin); if (a.bas.length < 15) return null;
    var m0 = document.querySelector('[data-testid="assistant-message"], [data-testid="user-message"]');
    var kok = m0 ? kaydirilabilir(m0) : null; if (!kok || kok === document.scrollingElement) kok = document.querySelector("main") || document.body;
    var tc = kok.textContent || ""; if (tc.length === A.gizliLen) return null; A.gizliLen = tc.length;
    if (nrm(tc).indexOf(a.bas) < 0) return null;
    var E = kok;                                       // anahtarı içeren en derin öğe
    for (var dal = true; dal;) {
      dal = false;
      for (var c = E.firstElementChild; c; c = c.nextElementSibling) {
        if (c.id && /^konus-/.test(c.id)) continue;
        if (nrm(c.textContent || "").indexOf(a.bas) >= 0) { E = c; dal = true; break; }
      }
    }
    if (E === kok || E.closest('[id^="konus-"]') || E.closest('[data-testid="user-message"]')) return null;
    if (!gorunur(E)) return katliAc(E, A) ? "acildi" : null;   // katlı: kendi açma düğmesine bas / <details> aç
    var mesaj = E.closest('[data-testid="assistant-message"]');
    var r = konumla([E], a, true); r.genis = true;    // .prose dışında ama görünür: o öğe okunur (kendi mesajı içinde)
    if (mesaj && mesaj !== E && !E.querySelector(".prose") && !E.closest(".prose")) r.kokler = [E];
    return r;
  }
  function aramaBitir(bulundu, kokler) {
    var A = ARA; ARA = null; if (!A) return;
    A.acilan.forEach(function (o) {                   // bulunan cevabı içermeyen, bizim açtığımız katlı bölümler eski hâline
      var el0 = o.d || (o.b && o.b.parentElement);
      if (bulundu && kokler && el0 && kokler.some(function (k) { return el0.contains(k) || k.contains(el0); })) return;
      try { if (o.d) o.d.open = false; else if (o.b.getAttribute("aria-expanded") === "true") o.b.click(); } catch (e) {}
    });
    if (!bulundu && A.kap && A.basTop != null && !(elleKaydirma > A.elleT0)) {   // kullanıcının durduğu yere dön
      try { A.kap.scrollTop = A.altta ? sinirla(A.kap, 1e9) : A.basTop; } catch (e) {}
    }
  }
  function aramaTani(v, A) {
    var a = anahtarlar(v.metin), ms = document.querySelectorAll('[data-testid="assistant-message"]'), kap = (A && A.kap) || sohbetKabi();
    var belge = nrm(document.body.textContent || "");
    return "ms=" + ms.length + " px=" + (kap ? kap.scrollHeight : "?") + " adım=" + (A ? A.adim : 0) + " üst=" + !!(A && A.ustBitti) +
      " belgede=" + (a.bas.length >= 15 && belge.indexOf(a.bas) >= 0 ? "evet" : "hayır") + " katlı=" + document.querySelectorAll('[data-testid="assistant-message"] [aria-expanded="false"]').length +
      " elle=" + !!(A && elleKaydirma > A.elleT0);
  }
  function temizMetin(t) {
    return String(t || "").replace(/\[([^\]]+)\]\([^)\s]+\)/g, "$1").replace(/(\*\*|__|`)/g, "").replace(/^\s*#{1,6}\s+/gm, "")   // markdown işaretleri okunmasın
      .replace(/\[KOD\]/g, "Burada bir kod bloğu var.").replace(/\[TABLO\]/g, "Burada bir tablo var.").replace(/\[GORSEL\]/g, "Burada bir görsel var.");
  }
  function bulunamadi(v, neden) {                      // AYRI KART YOK: ekranda konuşma olduğu gibi kalır, ses okunur, şeritte kısa not
    var tani = aramaTani(v, ARA); aramaBitir(false);
    siraTani(neden + " id=" + v.id + " — ayrı kart yok, konuşmada kalındı, yalnız ses; " + tani);
    gizliKok.textContent = temizMetin(v.metin);
    elementOku([gizliKok], null, (v.baslik || baslik()) + " · sayfada bulunamadı");
  }
  okunacakVarMi();

  // ── 3) Okuma: sayfadaki metinden kelimeler (Range), parça parça ses, kelime vurgusu ──
  var HIZ = 1.0; try { HIZ = parseFloat(localStorage.getItem("konusHiz") || "1") || 1; } catch (e) {}
  var O = null;                                       // süren okuma
  var TEST = false;                                   // Claude'un sessiz denemesi (arka pencerede): ses kısık, video durmaz, "yarım" yazılmaz
  var ses = new Audio();
  var vurgu = (window.CSS && CSS.highlights) ? new Highlight() : null;
  if (vurgu) CSS.highlights.set("konus-simdi", vurgu);
  // okunan cümlenin tamamı da açık sarı — göz kelimeyi kaçırsa bile cümleden hemen bulur
  var cumleV = vurgu ? new Highlight() : null;
  if (cumleV) { vurgu.priority = 1; CSS.highlights.set("konus-cumle", cumleV); }
  // claude.ai konuşmaya dönünce eski metin düğümlerini SİLMİYOR, içine başka yazı koyup yeniden kullanıyor —
  // "bağlı mı" bakmak yetmez; kelimenin yeri hâlâ o kelimeyi mi gösteriyor, ona bakılır (arka pencerede denendi).
  function gecerli(k) { try { return !!(k && k.r && k.r.startContainer.isConnected && k.r.toString() === k.w); } catch (e) { return false; } }
  // okunmuş kısım soluk — tek bakışta nerede kalındığı görünür
  var okunduV = vurgu ? new Highlight() : null;
  if (okunduV) { okunduV.priority = 0; CSS.highlights.set("konus-okundu", okunduV); }
  function okunduCiz(k2) {
    if (!okunduV || !O) return;
    var ilk = null;
    for (var i = 0; i < O.parcalar.length && !ilk; i++) for (var j = 0; j < O.parcalar[i].length; j++) { if (gecerli(O.parcalar[i][j])) { ilk = O.parcalar[i][j]; break; } }
    if (!ilk || ilk === k2) return;
    try { var r = document.createRange(); r.setStart(ilk.r.startContainer, ilk.r.startOffset); r.setEnd(k2.r.startContainer, k2.r.startOffset); okunduV.add(r); } catch (e) {}
  }
  var CUMLE_SONU = /[.!?…:]["”’)]?$/;
  function sinir(k) { return k.son || !k.r || CUMLE_SONU.test(k.w); }   // paragraf/başlık/liste sonu ve kod bloğu da sınır
  function cumleSiniri(p, cur) {                     // [cümlenin ilk, son kelimesi] (parça içinde)
    var a = cur, b = cur, n = 0;
    while (a > 0 && n++ < 60 && !sinir(p[a - 1])) a--;
    n = 0; while (b < p.length - 1 && n++ < 60 && !sinir(p[b])) b++;
    return [a, b];
  }
  function cumleAraligi(p, cur) {
    var ab = cumleSiniri(p, cur), a = ab[0], b = ab[1];
    while (a < cur && !gecerli(p[a])) a++;
    while (b > cur && !gecerli(p[b])) b--;
    try { var r = document.createRange(); r.setStart(p[a].r.startContainer, p[a].r.startOffset); r.setEnd(p[b].r.endContainer, p[b].r.endOffset); return r; }
    catch (e) { return null; }
  }

  function kaynakBasligi(e) {
    if (!(e && /^(P|H[1-6]|STRONG|B)$/.test(e.tagName) && /^\s*(kaynaklar|kaynak|sources|referanslar|bağlantılar)\s*:?\s*$/i.test(e.textContent || ""))) return false;
    // 16.10 QA: satır içindeki kalın etiket ("… **Kaynak:** https://… devam") başlık değil — ardından aynı satırda metin geliyorsa
    if (/^(STRONG|B)$/.test(e.tagName) && e.parentNode) {
      try { var rr = document.createRange(); rr.setStartAfter(e); rr.setEnd(e.parentNode, e.parentNode.childNodes.length); if (/\S/.test(rr.toString().split("\n")[0])) return false; } catch (x) {}
    }
    return true;
  }
  function salt_baglanti(l) {                        // her maddesi yalnız bir bağlantıdan ibaret liste (kaynak listesi)
    var li = [].slice.call(l.children); if (!li.length) return false;
    return li.every(function (x) { var a = x.querySelector("a"); if (!a) return false; var d = (x.textContent || "").replace(a.textContent || "", "").replace(/[\s\-–—:()\[\].,]/g, ""); return d.length < 25; });
  }
  // Kaynak bloğu → tek "Burada kaynaklar var."
  var KAYNAK_NOT = "Burada kaynaklar var.";
  function kaynakSatirBasi(e) {                      // "Kaynaklar: [a](u), [b](u)" — başlık ile devamı aynı satırda
    return !!(e && e.tagName === "P" && /^\s*(kaynaklar|kaynak|sources|referanslar)\s*:\s*\S/i.test(e.textContent || ""));
  }
  function baglantiSatiri(e) {                       // satırın çoğu bağlantı: ≥2 bağlantı + <25 harf, ya da tek bağlantıdan ibaret
    if (!e || e.tagName !== "P") return false;
    var as = [].slice.call(e.querySelectorAll("a")).filter(function (a) { var h = a.getAttribute("href"); return !h || /^(https?:|www\.)/i.test(h); });
    if (!as.length) return false;
    var d = e.textContent || "";
    as.forEach(function (a) { d = d.replace(a.textContent || "", " "); });
    var n = as.length + (d.match(/(https?:\/\/|www\.)\S+/gi) || []).length;
    d = d.replace(/(https?:\/\/|www\.)\S+/gi, " ").replace(/[^\p{L}\p{N}]/gu, "");
    return (n >= 2 && d.length < 25) || (n === 1 && d.length <= 3);
  }
  function kaynakEtiketiAdresli(n, o) {              // 16.10 QA: etiketten sonra (aynı paragrafta) ilk şey adres mi
    try {
      var blk = n.parentElement && n.parentElement.closest("p,li,h1,h2,h3,h4,h5,h6,td,th,blockquote,.prose") || n.parentElement;
      if (!blk) return false;
      var rr = document.createRange(); rr.setStart(n, o); rr.setEnd(blk, blk.childNodes.length);
      return /^[\s*_]*[(\[<"“]*(https?:\/\/|www\.)/i.test(rr.toString());
    } catch (e) { return false; }
  }
  // Parantez içi kaynak atıfları (ör. "(Yazar 2007)", "(Kitap 7, s. 24)") okunmaz.
  // okuma_ortak.atif_mi / atif_sil ve Lua atifMi / atifSil ile aynı kural (metin düğümü içinde dengeli parantez).
  var ATIF_AYLAR = { Ocak: 1, Mart: 1, Nisan: 1, "Mayıs": 1, Haziran: 1, Temmuz: 1, "Ağustos": 1, "Eylül": 1, Ekim: 1, "Kasım": 1, "Aralık": 1,
    January: 1, February: 1, March: 1, April: 1, May: 1, June: 1, July: 1, August: 1, September: 1, October: 1, November: 1, December: 1 };
  function atifMi(ic) {
    if (/PMID|pmid|DOI|doi:|doi\.org/.test(ic)) return true;
    if (/Bl\. ?[0-9]/.test(ic) || /(^|[^A-Za-z0-9])ss?\. ?[0-9]/.test(ic)) return true;
    if (/(ark|al)\.,?[ \t\n\r\f\v]+[12][089][0-9][0-9]/.test(ic)) return true;
    var re = /([A-Za-z0-9\u0080-\uFFFF]+)[ \t\n\r\f\v]+[12][089][0-9][0-9](?![0-9])/g, m;
    while ((m = re.exec(ic))) if ("ABCDEFGHIJKLMNOPQRSTUVWXYZÇÖÜĞİŞ".indexOf(m[1][0]) >= 0 && !ATIF_AYLAR[m[1]]) return true;
    return false;
  }
  function atifAraliklari(t) {                       // [[baş, son), …] — bu aralıktaki kelimeler okunmaz
    var out = [], i = 0, n = t.length;
    while (i < n) {
      var bas = (/[ \t\n\r\f\v]/.test(t[i]) && t[i + 1] === "(") ? i + 1 : i;
      if (t[bas] === "(") {
        var d = 0, j = bas;
        for (; j < n; j++) { if (t[j] === "(") d++; else if (t[j] === ")") { d--; if (d === 0) break; } }
        if (j < n) { if (atifMi(t.slice(bas + 1, j))) out.push([i, j + 1]); i = j + 1; continue; }
      }
      i++;
    }
    return out;
  }
  function kelimeler(kokler, baslaDugum, baslaOfset, bitis) {
    // kökler: okunacak öğeler (mesajlar). Kod bloğu / tablo / görsel atlanır, yerine söylenecek kısa bir not konur.
    // bitis {n, o} verilirse orada durulur (cevabın kendi son kelimesi; aynı mesajdaki sonraki metin okunmaz)
    var out = [], basladi = !baslaDugum, durdu = false;
    kokler.forEach(function (kok) {
      if (durdu) return;
      var alanlar = kok.matches && kok.matches('[data-testid="user-message"]') ? [kok] : [].slice.call(kok.querySelectorAll(".prose"));
      // cevap metni yalnız .prose içinde; "Ran 6 commands" durum satırı ve gizli "Claude responds"
      // başlığı .prose dışında — prose'u olmayan (yalnız komut satırı olan) mesaj hiç okunmaz
      if (!alanlar.length) alanlar = kok.matches && kok.matches('[data-testid="assistant-message"]') ? [] : [kok];
      alanlar.forEach(function (alan) {
        if (durdu) return;
        var yur = document.createTreeWalker(alan, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
          acceptNode: function (n) {
            if (n.nodeType === 1) {
              // "burada bir bağlantı var" demek gereksiz — bağlantının yazısı cümlenin parçasıysa
              // okunur, adres gibi görünen bağlantı sessizce atlanır; "Kaynaklar:" başlığı ve altındaki liste hiç okunmaz.
              if (n.tagName === "A") return /^\s*(https?:\/\/|www\.)/i.test(n.textContent || "") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
              // kaynak başlığı/listesi sessizce atlanmaz, yerine bir kez "Burada kaynaklar var." (sayfada vurgu yok: r=null)
              var kaynakNotu = function () { if (!basladi) return; var son = out[out.length - 1]; if (!(son && son.w === KAYNAK_NOT)) out.push({ w: KAYNAK_NOT, r: null }); };
              if (kaynakBasligi(n) || kaynakSatirBasi(n) || baglantiSatiri(n)) { kaynakNotu(); return NodeFilter.FILTER_REJECT; }
              if (/^(UL|OL)$/.test(n.tagName) && (kaynakBasligi(n.previousElementSibling) || kaynakSatirBasi(n.previousElementSibling))) { kaynakNotu(); return NodeFilter.FILTER_REJECT; }
              if (/^(UL|OL)$/.test(n.tagName) && salt_baglanti(n) && !/:\s*$/.test((n.previousElementSibling && n.previousElementSibling.textContent) || "")) { kaynakNotu(); return NodeFilter.FILTER_REJECT; }   // QA: "…şunlar:" ile tanıtılan bağlantı listesi içeriktir, okunur
              if (n.matches && n.matches('.sr-only, [aria-hidden="true"], [role="status"], [data-testid="message-actions"], details, summary, [aria-expanded], [role="button"], [data-testid*="tool"], [class*="tool-"], [class*="ToolUse"]')) return NodeFilter.FILTER_REJECT;
              if (/^(PRE|TABLE|BUTTON|SVG|IMG|STYLE|SCRIPT)$/i.test(n.tagName)) {
                if (basladi) out.push({ w: n.tagName === "TABLE" ? "Burada bir tablo var, ekranda görebilirsin." : n.tagName === "PRE" ? "Burada bir kod bloğu var, ekranda görebilirsin." : "", r: null });
                return NodeFilter.FILTER_REJECT;
              }
              return NodeFilter.FILTER_SKIP;
            }
            return NodeFilter.FILTER_ACCEPT;
          }
        });
        var n;
        while (!durdu && (n = yur.nextNode())) {
          var t = n.nodeValue, re = /\S+/g, m, atif = atifAraliklari(t);
          while ((m = re.exec(t))) {
            if (bitis && basladi && (n === bitis.n ? m.index >= bitis.o : (bitis.n.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING))) { durdu = true; break; }
            if (!basladi) {
              if (n === baslaDugum && m.index + m[0].length > baslaOfset) basladi = true;
              else if ((baslaDugum.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING) && !baslaDugum.contains(n)) basladi = true;
              if (!basladi) continue;
            }
            // parantez içi atıf okunmaz; "2007)." gibi atıftan sonra yapışık noktalama kalır (cümle sonu kaybolmasın)
            var atifA = atif.filter(function (a) { return m.index >= a[0] && m.index < a[1]; })[0];
            if (atifA) {
              if (m.index + m[0].length <= atifA[1]) continue;
              var kes = atifA[1] - m.index; m = { index: atifA[1], 0: m[0].slice(kes) };
            }
            var r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
            if (/^[(\[<"“]*(https?:\/\/|www\.)/i.test(m[0])) continue;   // açık yazılmış adres hiç okunmaz
            // 16.10 QA: "… Kaynak: https://…" → "Kaynak:" etiketi de okunmaz (yalnız ardından adres geliyorsa; okuma_ortak.kaynak_etiketi_sil)
            if (/^[*_(\[<"“]*([Kk]aynaklar|[Kk]aynak|[Ss]ources|[Ss]ource|[Rr]eferanslar|[Rr]eferans)[*_]*:[*_]*$/.test(m[0]) && kaynakEtiketiAdresli(n, m.index + m[0].length)) continue;
            out.push({ w: m[0], r: r, kok: kok, soz: null });
          }
        }
        if (basladi) out.push({ w: "", r: null, ayrac: true });   // paragraf/mesaj sonu: parça sınırı olabilir
      });
    });
    return out.filter(function (k) { return k.w || k.ayrac; });
  }
  function parcala(kel) {                              // ~300 karakterlik, cümle sonunda biten parçalar (ilki kısa)
    var parcalar = [], cur = [], uz = 0;
    kel.forEach(function (k) {
      if (k.ayrac) { if (cur.length) cur[cur.length - 1].son = true; if (uz > 120) { parcalar.push(cur); cur = []; uz = 0; } return; }
      cur.push(k); uz += k.w.length + 1;
      var sinir = parcalar.length ? 320 : 70;        // ilk parça kısa → ses ~1 sn içinde başlar
      if (uz >= sinir && /[.!?…:;,]["”’)]?$/.test(k.w)) { parcalar.push(cur); cur = []; uz = 0; }
      else if (uz >= sinir * (parcalar.length ? 1.8 : 1.4)) { parcalar.push(cur); cur = []; uz = 0; }
    });
    if (cur.length) parcalar.push(cur);
    return parcalar.filter(function (p) { return p.length; });
  }
  function sesAl(p, i) {
    if (!O) return Promise.resolve(null);
    if (O.ses[i]) return O.ses[i];
    var metin = p.map(function (k) { return k.soz || k.w; }).join(" ");
    O.ses[i] = api("/tts", { metin: metin, ilk: false }).then(function (v) {
      if (!v || !v.ses) return null;
      var b = atob(v.ses), a = new Uint8Array(b.length); for (var j = 0; j < b.length; j++) a[j] = b.charCodeAt(j);
      var url = URL.createObjectURL(new Blob([a], { type: v.tur || "audio/mpeg" }));
      // ses kelimelerini sayfadaki kelimelere eşle
      // eski eşleme "o", "bu", "bir" gibi kısa sesleri ileride "okuma", "bunu", "birlikte"ye bağlayıp vurguyu
      // 2-3 kelime ÖNE kaçırıyordu. Şimdi: önce sıradaki 2 kelime (ön ek de olur), daha ileri atlamak için tam eşleşme
      // + sonraki sesin de sonraki kelimeyle tutması gerekir. Tutmayan ses (sayı, kısaltma) sıradaki kelimede bekler.
      // söylenen sözler (k.soz dahil) sayfa kelimesine geri bağlanır; ön ek eşlemesi en az 3 harf;
      // tutmayan ses -1 (vurgu son kelimede bekler — öne kaçmaz).
      var esle = [], kl = v.kelime || [], sw = [], j2 = 0;
      p.forEach(function (k, ix) { String(k.soz || k.w).split(/\s+/).forEach(function (x) { var n = nrm(x); if (n) sw.push({ n: n, ix: ix }); }); });
      function tutar(n, w, onEk) { return w === n || (onEk && Math.min(n.length, w.length) >= 3 && (w.indexOf(n) === 0 || n.indexOf(w) === 0)); }
      kl.forEach(function (kz, ix) {
        var n = nrm(kz[0]); if (!n) { esle.push(-1); return; }
        var bul = -1, q;
        for (q = j2; q < Math.min(sw.length, j2 + 2) && bul < 0; q++) if (tutar(n, sw[q].n, true)) bul = q;
        for (q = j2 + 2; q < Math.min(sw.length, j2 + 8) && bul < 0; q++) {
          if (!tutar(n, sw[q].n, false)) continue;
          var sn = ix + 1 < kl.length ? nrm(kl[ix + 1][0]) : "";
          if (!sn || (sw[q + 1] && tutar(sn, sw[q + 1].n, true))) bul = q;
        }
        if (bul >= 0) { j2 = bul + 1; esle.push(sw[bul].ix); } else esle.push(-1);
      });
      return { url: url, kel: v.kelime || [], esle: esle };
    });
    return O.ses[i];
  }
  var uyandirici = null;
  function kulaklikUyandir() {                       // Bluetooth kulaklık, ses hazırlanırken uyansın (ilk kelimeler yutulmasın)
    try {
      sesBaglam = sesBaglam || new AudioContext(); if (sesBaglam.state === "suspended") sesBaglam.resume();
      if (uyandirici) return;
      var o = sesBaglam.createOscillator(), g = sesBaglam.createGain();
      o.frequency.value = 30; g.gain.value = 0.0008; o.connect(g).connect(sesBaglam.destination); o.start();
      uyandirici = o; setTimeout(function () { try { o.stop(); } catch (e) {} uyandirici = null; }, 4000);
    } catch (e) {}
  }
  // okuma başlayınca yandaki video/müzik durur; okuma bitince (ya da Esc/Delete/✕) kaldığı yerden devam eder
  var medyaDurdu = false;
  function medyaGonder(k) { api("/medya", { k: k }); try { chrome.runtime.sendMessage({ tip: "medya", k: k }, function () { void chrome.runtime.lastError; }); } catch (e) {} }
  function medyaDuraklat() { if (!medyaDurdu) { medyaDurdu = true; medyaGonder("duraklat"); } }
  function medyaDevam() { if (medyaDurdu) { medyaDurdu = false; medyaGonder("devam"); } }
  function elementOku(kokler, baslaDugum, ad, baslaOfset, bitis) {
    kulaklikUyandir(); if (!TEST) medyaDuraklat();
    dur();
    var kel = kelimeler(kokler, baslaDugum, baslaOfset || 0, bitis);
    var parcalar = parcala(kel);
    if (!parcalar.length) { if (SIRA && SIRA.bekliyor) { SIRA.bekliyor = false; siraTani("boş metin, atlandı"); setTimeout(siraSonraki, 0); return; } medyaDevam(); return; }
    sonVurgu = -1;
    var siradan = SIRA && SIRA.bekliyor ? SIRA.simdiki : null;
    if (SIRA) { if (siradan) { SIRA.bekliyor = false; siraKaydet(); } else siraBirak("başka okuma"); }
    O = { parcalar: parcalar, i: 0, ses: {}, ad: ad || baslik(), duraklatildi: false, sayfada: !gizliKok.contains(kokler[0]), sid: sid(), sira: siradan };
    if (O.sayfada) {                                   // sayfada dinlenen cevap bekleyenlerde kalmasın
      var okunan = kokler.map(function (k) { return nrm(cevapMetni(k) || k.innerText || ""); }).join("");
      LISTE.forEach(function (x) { var a = anahtarlar(x.metin); if (x.id !== siradan && a.bas.length >= 15 && okunan.indexOf(a.bas) >= 0) api("/sil", { id: x.id }).then(bekleyenTazele); });
    }
    if (O.sayfada) konumlariKaydet(kel);
    oynaticiGoster();
    var basP = 0;                                      // yarım kalan cevap kaldığı kelimeyi içeren parçadan sürer
    if (siradan && devamKelime != null) {
      var dk = +devamKelime || 0, say = 0, q = 0;
      for (; q < parcalar.length - 1; q++) { if (say + parcalar[q].length > dk) break; say += parcalar[q].length; }
      basP = q; siraTani("devam: kelime " + dk + " → parça " + basP + "/" + parcalar.length);
    }
    devamKelime = null;
    parcaCal(basP);
  }
  function parcaCal(i) {
    if (!O) return;
    if (i >= O.parcalar.length) { bitir(true); return; }
    try { ses.pause(); } catch (e) {}
    O.i = i; O.calan = -1; sonVurgu = -1;
    var mevcut = O;
    sesAl(O.parcalar[i], i).then(function (s) {
      if (O !== mevcut || O.i !== i) return;
      if (!s) {                                       // ses gelmedi: tekrar denenebilsin; üst üste 3 kez olursa dur (bitti sanma)
        delete O.ses[i]; O.hata = (O.hata || 0) + 1;
        if (O.hata > 2) { bitir(false); return; }
        parcaCal(i + 1); return;
      }
      O.hata = 0; O.calan = i;
      ses.src = s.url; ses.playbackRate = HIZ; ses.defaultPlaybackRate = HIZ;
      if (!O.duraklatildi) ses.play().catch(function () {});
      [i - 2, i - 3].forEach(function (e) { var x = O.ses[e]; if (x && x.then) { delete O.ses[e]; x.then(function (q) { if (q) URL.revokeObjectURL(q.url); }); } });
      sesAl(O.parcalar[i + 1], i + 1);              // sonrakini önden hazırla
    });
  }
  ses.addEventListener("ended", function () { if (O && !O.duraklatildi && O.calan === O.i) parcaCal(O.i + 1); });
  var sonVurgu = -1;
  function kare() { if (!benim()) return; requestAnimationFrame(kare); kareAdim(); }
  function kareAdim() {
    if (!O || !vurgu || O.calan !== O.i) return;
    var p = O.parcalar[O.i], sp = O.ses[O.i];
    if (!p || !sp || !sp.then) return;
    sp.then(function (s) {
      if (!s || !O || O.parcalar[O.i] !== p) return;
      var t = ses.currentTime, cur = -1;
      for (var k = 0; k < s.kel.length; k++) { if (s.kel[k][1] <= t + 0.04 && s.esle[k] >= 0) cur = s.esle[k]; }
      var anah = O.i * 100000 + cur;
      if (anah === sonVurgu) return;
      sonVurgu = anah;
      vurgu.clear(); if (cumleV) cumleV.clear(); if (okunduV) okunduV.clear();
      O.cur = cur; altyaziCiz(p, cur);
      var k2 = cur >= 0 ? p[cur] : null, buSayfa = !O.sayfada || O.sid === sid();
      if (!buSayfa) { sonVurgu = -1; return; }          // başka konuşmadayken o sayfayı boyama/kaydırma
      if (k2 && k2.r && (O.tazele || !gecerli(k2))) { yenidenBagla(); }
      if (k2 && k2.r && gecerli(k2)) {
        vurgu.add(k2.r);
        var cr = cumleV && cumleAraligi(p, cur); if (cr) cumleV.add(cr);
        okunduCiz(k2);
        yumusakTakip(k2.r);
      } else sonVurgu = -1;                          // bağlanamadı: sonraki karede yeniden dene
    });
  }
  requestAnimationFrame(kare);
  // ── kaydırma başı (14.10 v1410k) ──
  // 14.10 kök sebep: "Okunan yer"/konuşmaya dönüşte sayfa yukarı "tık tık" çarpa çarpa gidiyordu. Sebepler:
  //  (1) anlikGit her karede yeniden ölçüp 8 kareye kadar ayrı ayrı scrollBy sıçraması yapıyordu — claude.ai mesajları
  //      geç çizdiği (yükseklik oturmadan) her kare yeni bir sıçrama oluyordu;
  //  (2) yenidenBagla() her çağrıda (700 ms'de bir, 6 kereye kadar) O.zorla=true yapıp gidişi BAŞTAN tetikliyordu;
  //  (3) konuşma açılırken claude.ai'nin kendi "en alta yapış" davranışı, içerik büyürken yapılan kaydırmayı geri çekiyordu.
  // Yeni düzen: tek gidiş denetleyicisi (GIT). Hedef bağlanana ve sayfa yüksekliği/konumu ~150 ms oynamayana kadar
  // EKRANA DOKUNMADAN bekler, sonra TEK hareket (260 ms pürüzsüz; hedef DOM'da yoksa kap gizlenip yüklenir, anlık).
  // Varıştan sonra en fazla 1 düzeltme. Takip yalnız aşağı ve seyrek (cümle alt üçte bire inince). Kare kare düzeltme YOK.
  var elleKaydirma = -1e9, kayma = null, GIT = null, sonKayip = 0;
  function elle(e) { if (e && e.isTrusted === false) return;                         // kendi yapay tekerlek olayımız sayılmaz
    elleKaydirma = performance.now(); sabitBirak(); if (kayma) { cancelAnimationFrame(kayma); kayma = null; } if (GIT) gitBitir("elle"); }
  dinle(window, "wheel", elle, { passive: true, capture: true });
  dinle(window, "touchmove", elle, { passive: true, capture: true });
  dinle(window, "keydown", function (e) {
    if (/^(PageUp|PageDown|Home|End)$/.test(e.key) && !(e.target && e.target.closest && e.target.closest("input,textarea,[contenteditable]"))) elle();
  }, { capture: true });
  (function () {                                       // geç çizim (content-visibility) yüzünden yükseklik oynamasın
    var st = document.getElementById("konus-kaydir-stil") || el("style"); st.id = "konus-kaydir-stil";
    st.textContent = '[data-testid="assistant-message"],[data-testid="user-message"]{content-visibility:visible!important}';
    (document.head || document.documentElement).appendChild(st);
  })();
  function kaydirilabilir(n) {
    for (var e = n && (n.nodeType === 1 ? n : n.parentElement); e && e !== document.body; e = e.parentElement) {
      var s = getComputedStyle(e); if (/(auto|scroll)/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 5) return e;
    }
    return document.scrollingElement;
  }
  function kapOlc(kap) { return kap === document.scrollingElement ? { top: 0, height: innerHeight } : kap.getBoundingClientRect(); }
  function mesajSay() { return document.querySelectorAll('[data-testid="assistant-message"], [data-testid="user-message"]').length; }
  function sohbetKabi() { var m = document.querySelector('[data-testid="assistant-message"], [data-testid="user-message"]'); return m ? kaydirilabilir(m) : null; }
  function tersMi(k) { if (!k || k === document.scrollingElement) return false; var c = getComputedStyle(k); return /flex/.test(c.display) && /column-reverse/.test(c.flexDirection); }
  function sinirla(kap, deger) {                      // column-reverse kapta scrollTop ≤ 0 (0 = en alt); normalde ≥ 0
    var enCok = Math.max(0, kap.scrollHeight - kap.clientHeight);
    return tersMi(kap) ? Math.min(0, Math.max(-enCok, deger)) : Math.max(0, Math.min(enCok, deger));
  }
  // 14.10 canlı log: varıştan ~1 sn sonra claude.ai görünümü kendisi EN ALTA çekti (8017→9033; "alta yapış" kilidi).
  // Kullanıcı yukarı tekerlek çevirince bu kilit bırakılıyor; yukarı gitmeden önce kaba yapay (kaydırmayan) bir yukarı
  // tekerlek olayı gönderip kilidi bırakıyoruz. Bizim elle() dinleyicimiz isTrusted=false olayı saymaz.
  function kilitBirak(k) { try { k.dispatchEvent(new WheelEvent("wheel", { deltaY: -1, deltaMode: 0, bubbles: true, cancelable: true })); } catch (e) {} }
  // Okunan yere tek hareketle git (konuşmaya dönüş, "Okunan yer", şerit adı, kayıp vurgu)
  function gitIste(neden) {
    if (kayma) { cancelAnimationFrame(kayma); kayma = null; } sabitBirak();
    elleKaydirma = -1e9;
    if (GIT) { GIT.neden += "+" + neden; return; }
    GIT = { neden: neden, t0: performance.now(), faz: "bekle", son: null, sabitT: 0, kareler: [], duzeltme: 0, gizli: null, yukT: 0 };
    var g = GIT; (function izle() {                     // tanı: her karede scrollTop (gidiş + sonrası 800 ms)
      if (!benim()) return;
      var k = g.kap || sohbetKabi(); if (k) g.kareler.push(Math.round(k.scrollTop));
      if (GIT === g || performance.now() - (g.bitT || 0) < 800) requestAnimationFrame(izle); else gitTani(g);
    })();
    requestAnimationFrame(gitAdim);
  }
  // varıştan sonra 2,5 sn okunan satırı ekranda SABİT tut — üstte geç yüklenen/çizilen mesajlar yüksekliği
  // değiştirince ResizeObserver (çizimden ÖNCE çalışır) aynı karede scrollTop'u telafi eder; göze sıçrama görünmez.
  // (canlı log: claude.ai kabı overflow-anchor:none, flex 'row', scrollTop pozitif — tarayıcı çapası yok.) Kullanıcı kaydırırsa bırakır.
  var SABIT = null;
  function sabitle(kap) {
    sabitBirak();
    var r = hedefAralik(); if (!r || !kap || kap === document.scrollingElement) return;
    var s = SABIT = { kap: kap, y: r.getBoundingClientRect().top - kapOlc(kap).top, say: 0 };
    s.ro = new ResizeObserver(function () {
      if (SABIT !== s || performance.now() - elleKaydirma < 3000) return;
      var r2 = hedefAralik(); if (!r2) return;
      var d = r2.getBoundingClientRect().top - kapOlc(kap).top - s.y;
      if (Math.abs(d) > 1) { kap.scrollTop += d; s.say++; }
    });
    [].forEach.call(kap.children, function (c) { s.ro.observe(c); });
    [].forEach.call(kap.querySelectorAll('[data-testid="assistant-message"], [data-testid="user-message"]'), function (m) { s.ro.observe(m); });
    s.zaman = setTimeout(function () { if (SABIT === s) sabitBirak(); }, 2500);
  }
  function sabitBirak() { if (SABIT) { try { SABIT.ro.disconnect(); } catch (e) {} clearTimeout(SABIT.zaman); SABIT = null; } }
  function gitBitir(sonuc) {
    var g = GIT; if (!g) return;
    GIT = null; g.sonuc = sonuc; g.bitT = performance.now();
    if (g.gizli) { g.gizli.k.style.opacity = g.gizli.op; if (sonuc !== "vardi") g.gizli.k.scrollTop = g.gizli.top; }
  }
  function gitAdim() {
    var g = GIT; if (!g || !benim()) return;
    var simdi = performance.now(), r = O ? hedefAralik() : null;
    if (!O || !O.sayfada) { gitBitir("okuma yok"); return; }
    if (!r) {                                          // hedef henüz DOM'da değil / bağlanamadı
      var kap0 = sohbetKabi();
      if (kap0 && !g.gizli && simdi - g.t0 > 900) {   // eski mesaj yüklenmemiş: kabı gizleyip en üste çek (claude.ai eskileri yükler)
        g.gizli = { k: kap0, op: kap0.style.opacity, top: kap0.scrollTop, t: simdi, n: mesajSay() }; kap0.style.opacity = "0";
      }
      // claude.ai eskileri yüklemiyorsa uzun süre boş ekran kalmasın: 1,3 sn'de mesaj sayısı artmadıysa vazgeç
      if (g.gizli && simdi - g.gizli.t > 1300 && mesajSay() === g.gizli.n) { gitBitir("hedef yok"); return; }
      if (g.gizli && simdi - g.yukT > 350) { g.yukT = simdi; g.gizli.k.scrollTop = sinirla(g.gizli.k, -1e9); }   // en üst
      if (simdi - g.t0 > 3500) { gitBitir("hedef yok"); return; }
      requestAnimationFrame(gitAdim); return;
    }
    var kap = g.kap = kaydirilabilir(r.startContainer), kr = kapOlc(kap), h = kr.height || innerHeight;
    var y = r.getBoundingClientRect().top - kr.top, icerik = y + kap.scrollTop;   // içerik konumu kaydırmadan bağımsız
    var olcu = [icerik, kap.scrollHeight, kap.scrollTop];
    var sabit = g.son && Math.abs(olcu[0] - g.son[0]) <= 2 && olcu[1] === g.son[1] && Math.abs(olcu[2] - g.son[2]) <= 1;
    g.son = olcu; if (!sabit) g.sabitT = 0; else if (!g.sabitT) g.sabitT = simdi;
    var oturdu = g.sabitT && simdi - g.sabitT >= 150;
    if (g.faz === "bekle") {
      if (!oturdu && simdi - g.t0 < 1600) { requestAnimationFrame(gitAdim); return; }   // sessizce bekle: ekran oynamaz
      g.bekleme = Math.round(simdi - g.t0);
      var hedef = sinirla(kap, kap.scrollTop + y - h * 0.35), bas = kap.scrollTop;
      if (g.gizli) { kilitBirak(kap); kap.scrollTop = hedef; g.faz = "gizliOtur"; g.varT = simdi; g.sabitT = 0; requestAnimationFrame(gitAdim); return; }
      if (Math.abs(hedef - bas) < 4) { g.faz = "kontrol"; g.varT = simdi; requestAnimationFrame(gitAdim); return; }
      if (hedef < bas) kilitBirak(kap);
      g.faz = "kay"; g.anim = { bas: bas, hedef: hedef, t0: simdi, son: bas };
    }
    if (g.faz === "gizliOtur") {                       // gizliyken yerleşti; yükleme dalgası bitsin, son ayarı görünmeden yap, sonra göster
      if (!oturdu && simdi - g.varT < 900) { requestAnimationFrame(gitAdim); return; }
      kap.scrollTop = sinirla(kap, kap.scrollTop + y - h * 0.35);
      g.gizli.k.style.opacity = g.gizli.op; g.gizli = null; g.faz = "kontrol"; g.varT = simdi; g.sabitT = 0;
      requestAnimationFrame(gitAdim); return;
    }
    if (g.faz === "kay") {                             // tek pürüzsüz hareket (260 ms); başkası kaydırırsa bırak
      var a = g.anim;
      if (Math.abs(kap.scrollTop - a.son) > 3) { g.faz = "kontrol"; g.varT = simdi; g.sabitT = 0; requestAnimationFrame(gitAdim); return; }
      var x = Math.min(1, (simdi - a.t0) / 260), e = x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
      kap.scrollTop = a.bas + (a.hedef - a.bas) * e; a.son = kap.scrollTop;
      if (x >= 1) { g.faz = "kontrol"; g.varT = simdi; g.sabitT = 0; }
      requestAnimationFrame(gitAdim); return;
    }
    // kontrol: varıştan sonra 1 sn bak; yer çok kaydıysa (claude.ai geri çektiyse) sayfa oturunca EN FAZLA 1 düzeltme
    // görünür banttaysa dokunma; kenara dayalıysa (gidilemiyorsa) düzeltme sayılmaz
    var dz = sinirla(kap, kap.scrollTop + y - h * 0.35);
    if (!g.sabitlendi) { g.sabitlendi = true; sabitle(kap); }
    if ((y < h * 0.08 || y > h * 0.8) && Math.abs(dz - kap.scrollTop) > 80 && g.duzeltme < 1 && oturdu) { g.duzeltme++; kap.scrollTop = dz; g.sabitT = 0; sabitle(kap); }
    if (simdi - g.varT > 1000) { gitBitir("vardi"); return; }
    requestAnimationFrame(gitAdim);
  }
  function gitTani(g) {                               // "tık tık" ölçüsü: patlama = ayrı kaydırma hamlesi sayısı, yon = yön değişimi
    var l = g.kareler, patlama = 0, yon = 0, onceki = 0, hareketli = false, ozet = [];
    for (var i = 1; i < l.length; i++) {
      var d = l[i] - l[i - 1], s = d > 1 ? 1 : d < -1 ? -1 : 0;
      if (s && !hareketli) patlama++;
      if (s && onceki && s !== onceki) yon++;
      if (s) onceki = s; hareketli = !!s;
      if (d && ozet.length < 70) ozet.push(l[i]);
    }
    var k = g.kap, cs = k && k !== document.scrollingElement ? getComputedStyle(k) : null;
    api("/dom", { yapi: new Date().toISOString() + " kaydir: v1410k neden=" + g.neden + " sonuc=" + g.sonuc + " bekleme=" + g.bekleme + "ms sure=" +
      Math.round(g.bitT - g.t0) + "ms patlama=" + patlama + " yon=" + yon + " duzeltme=" + g.duzeltme +
      (cs ? " kap=" + cs.flexDirection + "/" + cs.overflowAnchor + "/" + cs.scrollBehavior : "") + " kareler=" + (l[0] != null ? l[0] : "") + ">" + ozet.join(",") });
  }
  // Okuma ilerlerken takip — 16.10 (kullanıcı): okunan satır kabın DİKEY ORTASINDA kalsın, sayfa yavaş ve sürekli kaysın.
  // Sapma ±%8'i aşınca rAF denetleyicisi her karede farkın bir kısmını kapatır (zaman sabiti ~0,22 sn → 0,4–0,8 sn'de
  // oturur), tek karede en çok 40 px; fark %1,5'in altına inince durur. Elle kaydırınca 3 sn dokunulmaz; vurgu ekrandan
  // çıktıysa tek gidiş (gitIste "kayip").
  var takipR = null, takipAktif = false, takipSonT = 0;
  function takipFark(r) {
    var kap = kaydirilabilir(r.startContainer), kr = kapOlc(kap), h = kr.height || innerHeight;
    var b = r.getBoundingClientRect(), y = b.top - kr.top;
    return { kap: kap, h: h, y: y, bh: b.height, fark: (y + b.height / 2) - h / 2 };
  }
  function takipKare() {
    kayma = null;
    if (!takipR || !benim() || GIT || performance.now() - elleKaydirma < 3000) { takipAktif = false; return; }
    var f = takipFark(takipR), simdi = performance.now(), dt = Math.min(100, Math.max(1, simdi - (takipSonT || simdi - 16)));
    takipSonT = simdi;
    if (f.y + f.bh < 0 || f.y > f.h) { takipAktif = false; return; }
    if (!takipAktif && Math.abs(f.fark) > Math.max(f.h * 0.04, f.h * 0.08 - f.bh)) takipAktif = true;   // ±%8 (bir satırlık sıçrama payı düşülür)
    if (!takipAktif) return;
    if (Math.abs(f.fark) < f.h * 0.015) { takipAktif = false; return; }
    var adim = f.fark * (1 - Math.exp(-dt / 220));
    if (Math.abs(adim) < 1) adim = f.fark > 0 ? 1 : -1;
    adim = Math.max(-40, Math.min(40, adim));
    var once = f.kap.scrollTop; f.kap.scrollBy({ top: adim, behavior: "instant" });
    if (f.kap.scrollTop === once) { takipAktif = false; return; }   // kabın ucu
    kayma = requestAnimationFrame(takipKare);
  }
  function yumusakTakip(r) {
    if (GIT || performance.now() - elleKaydirma < 3000) return;
    var f = takipFark(r);
    if (f.y + f.bh < 0 || f.y > f.h) { if (O && O.sayfada && performance.now() - sonKayip > 4000) { sonKayip = performance.now(); gitIste("kayip"); } return; }
    takipR = r;
    if (!kayma) { takipSonT = 0; kayma = requestAnimationFrame(takipKare); }
  }
  // ── kaydırma sonu ──
  // başka konuşmaya geçip dönünce claude.ai mesajları yeniden çizer; eski kelime yerleri boşa düşer.
  // Her kelimenin yeri (mesaj sırası + mesaj içi karakter) saklanır, dönüşte yeni sayfaya yeniden bağlanır.
  function metinDugumleri(kok) {
    var yur = document.createTreeWalker(kok, NodeFilter.SHOW_TEXT), n, say = 0, l = [];
    while ((n = yur.nextNode())) { l.push({ n: n, b: say }); say += n.nodeValue.length; }
    return l;
  }
  // mesaj SIRASI ve karakter konumu dönüşte kayabiliyor (claude.ai eski mesajları geç yükler, "Ran 3
  // commands" gibi satırlar farklı çizilir) — mesaj kendi metninin başıyla (imza) bulunur, kelime de kayıtlı
  // konumun çevresinde kendi yazılışıyla aranır.
  function imza(m) { return nrm((m.querySelector(".prose") || m).textContent).slice(0, 80); }
  function konumlariKaydet(kel) {
    var ms = mesajlar(), onb = new Map();
    kel.forEach(function (k) {
      if (!k.r || !k.kok) return;
      var mi = ms.indexOf(k.kok); if (mi < 0) return;
      if (!onb.has(k.kok)) { var m = new Map(); metinDugumleri(k.kok).forEach(function (x) { m.set(x.n, x.b); }); m.imza = imza(k.kok); onb.set(k.kok, m); }
      var b = onb.get(k.kok).get(k.r.startContainer); if (b == null) return;
      k.mi = mi; k.ko = b + k.r.startOffset; k.uz = k.w.length; k.imza = onb.get(k.kok).imza;
    });
  }
  var sonBag = 0;
  function yenidenBagla() {
    if (!O || !O.sayfada || O.sid !== sid() || performance.now() - sonBag < 700) return;
    sonBag = performance.now();
    var ms = mesajlar(), imzalar = ms.map(imza), bulunan = {}, eksik = false;
    function mesajBul(k) {
      var key = k.mi + "|" + k.imza;
      if (key in bulunan) return bulunan[key];
      var en = -1;
      imzalar.forEach(function (x, i) { if (x && x === k.imza && (en < 0 || Math.abs(i - k.mi) < Math.abs(en - k.mi))) en = i; });
      if (en < 0) return (bulunan[key] = null);
      var l = metinDugumleri(ms[en]);
      return (bulunan[key] = { m: ms[en], l: l, s: l.map(function (x) { return x.n.nodeValue; }).join(""), kay: 0 });
    }
    O.parcalar.forEach(function (p) { p.forEach(function (k) {
      if (k.mi == null || !k.r || (!O.tazele && gecerli(k))) return;
      var b = mesajBul(k); if (!b) { eksik = true; return; }
      var hedef = k.ko + b.kay, pos = -1;
      if (b.s.substr(hedef, k.uz) === k.w) pos = hedef;
      else {
        var bas = Math.max(0, hedef - 3000), ara = b.s.slice(bas, hedef + 3000), i = -1;
        while ((i = ara.indexOf(k.w, i + 1)) >= 0) { if (pos < 0 || Math.abs(bas + i - hedef) < Math.abs(pos - hedef)) pos = bas + i; }
      }
      if (pos < 0) return;
      b.kay = pos - k.ko;
      for (var j = b.l.length - 1; j >= 0; j--) {
        if (b.l[j].b <= pos) {
          var o = pos - b.l[j].b; if (o + k.uz > b.l[j].n.nodeValue.length) break;
          var r = document.createRange(); r.setStart(b.l[j].n, o); r.setEnd(b.l[j].n, o + k.uz); k.r = r; k.kok = b.m; break;
        }
      }
    }); });
    O.tazeDeneme = (O.tazeDeneme || 0) + 1;
    if (!eksik || O.tazeDeneme > 5) { O.tazele = false; O.tazeDeneme = 0; }                    // eski mesajlar henüz yüklenmediyse sonra yeniden denenir
    sonVurgu = -1;                                    // gidiş burada tetiklenmez (eskiden her çağrıda yeniden sıçratıyordu)
  }
  // Okunan konuşmaya geri gelince vurgu yeni sayfaya bağlanır ve oraya kaydırılır
  var sonSidOku = sid();
  aralik(function () {
    var s = sid();
    if (O && O.sayfada && s === O.sid && s !== sonSidOku) { O.tazele = true; sonBag = 0; sonVurgu = -1; gitIste("donus"); }
    sonSidOku = s;
  }, 300);
  // Şeritteki konuşma adına tıklayınca: başka konuşmadaysan okunan konuşmaya geç (ses kesilmeden), aynı konuşmadaysan okunan yere kaydır
  function hedefAralik() {                             // okunan kelimenin aralığı (geçersizse yeniden bağlamayı dener)
    if (!O || !O.sayfada || O.sid !== sid()) return null;
    var p = O.parcalar[O.i]; if (!p) return null;
    var k = p[O.cur >= 0 ? O.cur : 0] || p[0]; if (!k || !k.r) return null;
    if (O.tazele || !gecerli(k)) yenidenBagla();
    return gecerli(k) ? k.r : null;
  }
  function okunanaGit() {
    if (!O) return;
    if (O.sayfada && O.sid && O.sid !== sid()) {
      elleKaydirma = -1e9;                                 // varınca sid değişimi gitIste("donus") yapar
      var a = document.querySelector('a[href*="/code/' + O.sid + '"]');
      if (a) { a.click(); return; }
      // konuşma sol listede görünmüyorsa (kapalı grup / aşağıda) ses kesilmeden SPA geçişi
      try { history.pushState(history.state, "", "/code/" + O.sid); dispatchEvent(new PopStateEvent("popstate", { state: history.state })); } catch (e) {}
      setTimeout(function () { if (O && O.sid !== sid()) location.href = "/code/" + O.sid; }, 2500);
      return;
    }
    sonVurgu = -1; if (O.sayfada) gitIste("okunan yer");
  }
  function dur() {
    var e0 = O; O = null;
    if (GIT) gitBitir("dur"); sabitBirak();
    if (e0) Object.keys(e0.ses).forEach(function (k) { var x = e0.ses[k]; if (x && x.then) x.then(function (q) { if (q) URL.revokeObjectURL(q.url); }); });
    try { ses.pause(); } catch (e) {} if (vurgu) vurgu.clear(); if (cumleV) cumleV.clear(); if (okunduV) okunduV.clear(); if (yerDugme) yerDugme.style.display = "none"; oynaticiGizle();
    // Okuma gerçekten bittiyse (hemen yenisi başlamadıysa) sunucuya bildir
    if (e0) setTimeout(function () { if (!O) api("/durum?okuyor=0"); }, 0);
  }
  window.__konusDur = dur;
  function bitir(sonaGeldi) {
    if (O && O.sira) {                                 // bekleyenden okunan cevap: bitti → düşer; kesildi → yarım + kaldığı yer
      if (sonaGeldi) api("/okundu", { id: O.sira }).then(bekleyenTazele);
      else { var kk = okunanKelime(); api("/yarim", { id: O.sira, kaldigi: kk }).then(bekleyenTazele); siraTani("yarım id=" + O.sira + " kelime=" + kk); yarimSil(); }
    }
    // sıradaki cevap varsa video kapalı kalır, tık çalmaz, 0,35 sn sonra sıradaki başlar
    if (sonaGeldi && O && O.sira && SIRA && O.sira === SIRA.simdiki && siraDevamVar()) {
      yarimSil(); dur(); siraTani("bitti id=" + SIRA.simdiki + " → sıradaki"); setTimeout(siraSonraki, 350); return;
    }
    if (sonaGeldi && O && O.sira && SIRA && O.sira === SIRA.simdiki) { siraTani("bitti id=" + SIRA.simdiki + " (son)"); siraSonraki(); }
    else if (!sonaGeldi) { var sr = O && O.sira; siraBirak("kesildi"); if (sr) { yarimSil(); dur(); medyaDevam(); yarimCiz(); return; } }   // yerel "Devam" satırı yerine listedeki rozet
    medyaDevam(); if (sonaGeldi) yarimSil(); dur(); if (sonaGeldi) tik(); yarimCiz();
  }
  function durdurDevam() {
    if (!O) return;
    O.duraklatildi = !O.duraklatildi;
    if (O.duraklatildi) ses.pause();
    else if (O.calan === O.i && !ses.ended) ses.play().catch(function () {});
    else if (O.calan === O.i) parcaCal(O.i + 1);       // parçanın tam sonunda durmuştu → aynı parçayı baştan okuma
    else if (!O.ses[O.i]) parcaCal(O.i);               // parça hâlâ hazırlanıyorsa hazır olunca kendisi çalar
    oynaticiGoster();
  }
  // ⌘Q/⌘I ile duraklatılan okuma, kesildiği CÜMLENİN başından sürer (baştan ya da ileriden değil).
  function surdur() {
    if (!O) return;
    O.duraklatildi = false; oynaticiGoster();
    var mevcut = O, i = O.i, sp = O.ses[i];
    if (O.calan !== i) { if (!sp) parcaCal(i); return; }   // parça hazırlanıyordu: hazır olunca kendisi çalar
    if (ses.ended) { parcaCal(i + 1); return; }               // tam parça sonunda durmuştu: sonrakine geç
    if (!sp || !sp.then) { ses.play().catch(function () {}); return; }
    sp.then(function (s) {
      if (O !== mevcut || O.i !== i || O.duraklatildi) return;
      if (s) {
        var t = ses.currentTime, cur = -1, k;
        for (k = 0; k < s.kel.length; k++) if (s.kel[k][1] <= t + 0.04 && s.esle[k] >= 0) cur = s.esle[k];
        if (cur >= 0) {
          var bas = cumleSiniri(O.parcalar[i], cur)[0];
          for (k = 0; k < s.kel.length; k++) if (s.esle[k] >= bas) { ses.currentTime = Math.max(0, s.kel[k][1] - 0.05); break; }
        }
      }
      sonVurgu = -1;
      ses.play().catch(function () {});
    });
  }
  // ← bir cümle geri, → bir cümle ileri (parça sınırında önceki/sonraki parçaya geçer)
  function kelimeyeGit(i) {
    if (!O) return;
    var sp = O.ses[O.i]; if (!sp || !sp.then) return;
    sp.then(function (s2) {
      if (!s2 || !O) return;
      for (var k = 0; k < s2.kel.length; k++) if (s2.esle[k] >= i) { ses.currentTime = Math.max(0, s2.kel[k][1] - 0.02); sonVurgu = -1; return; }
    });
  }
  function cumleAtla(yon) {
    if (!O) return;
    var p = O.parcalar[O.i], cur = O.cur >= 0 ? O.cur : 0;
    if (!p || O.calan !== O.i) { parcaCal(Math.max(0, O.i + yon)); return; }
    var ab = cumleSiniri(p, cur);
    if (yon > 0) { if (ab[1] + 1 < p.length) kelimeyeGit(ab[1] + 1); else parcaCal(O.i + 1); return; }
    var hedef = ab[0];
    if (cur - ab[0] <= 2) { if (ab[0] > 0) hedef = cumleSiniri(p, ab[0] - 1)[0]; else { parcaCal(Math.max(0, O.i - 1)); return; } }
    kelimeyeGit(hedef);
  }
  function hizDegis(d) {
    HIZ = Math.round(Math.min(2, Math.max(0.5, HIZ + d)) * 10) / 10;
    ses.playbackRate = HIZ; try { localStorage.setItem("konusHiz", String(HIZ)); } catch (e) {}
    oynaticiGoster();
  }

  // ── Dış dikte durumu (sunucu bildirir; bu pakette dikte yok, hep kapalı döner) ──
  aralik(function () {
    if (!O) return;
    // Dikte bitince okuma kaldığı yerden sürer.
    // sürerken dikte bitişinde videoyu başlatmasın diye sunucu okuma_aktif dosyasını tazeler.
    // asıl sinyal artık olayBekle() uzun yoklamasından (~0,1 sn) gelir; bu 700 ms'lik yoklama yedektir.
    olayBekle();
    api("/durum?okuyor=1").then(function (v) {
      if (!v || !O) return;
      SON_DIKTE = !!v.dikte; dikteUygula(SON_DIKTE);
    });
  }, 700);
  var SON_DIKTE = false, KOMUT_SON = "", olayBekliyor = false;
  function dikteTani(m, gecikme) {                     // tanı kaydı
    api("/dom", { yapi: new Date().toISOString() + " dikte: " + m + " t=" + ses.currentTime.toFixed(2) + " i=" + (O ? O.i : "-") +
      (gecikme != null ? " gecikme=" + Math.round(gecikme * 1000) + "ms" : "") + (TEST ? " (deneme)" : "") });
  }
  function dikteUygula(dk, dz) {
    if (!O) return;
    if (dk && !O.duraklatildi && !O.dikteAtla) {
      O.duraklatildi = true; O.dikteDurdu = true; ses.pause(); oynaticiGoster();
      dikteTani("dikte başladı → duraklat", dz ? Date.now() / 1000 - dz : null);
    }
    else if (!dk) { O.dikteAtla = false; if (O.dikteDurdu) { O.dikteDurdu = false; surdur(); dikteTani("dikte bitti → cümle başından sür"); } }
  }
  // Dış komut (sunucu /olay_bekle): okuma sürüyorsa durur, duraklatılmışsa kaldığı cümleden sürer
  function komutUygula(km) {
    if (!km || !km.id || km.id === KOMUT_SON) return;
    KOMUT_SON = km.id;
    if (!O || !(km.yas < 2)) return;                   // eski komut (okuma başlamadan önceki) uygulanmaz
    if (km.k === "dd") {
      if (O.duraklatildi) { if (O.dikteDurdu) { O.dikteDurdu = false; O.dikteAtla = true; } surdur(); dikteTani("⌘I → sür", km.yas); }
      else { O.duraklatildi = true; ses.pause(); oynaticiGoster(); dikteTani("⌘I → duraklat", km.yas); }
    }
    // Başka bir okuyucu okumaya başladı → ikisi aynı anda okumasın; burası kapanır
    else if (km.k === "kapat") { siraBirak("başka okuma"); bitir(false); dikteTani("başka okuma başladı → kapat", km.yas); }
  }
  function olayBekle() {
    if (olayBekliyor || !O || !benim()) return;
    olayBekliyor = true;
    api("/olay_bekle?dikte=" + (SON_DIKTE ? 1 : 0) + "&komut=" + encodeURIComponent(KOMUT_SON)).then(function (v) {
      olayBekliyor = false;
      if (v) { SON_DIKTE = !!v.dikte; dikteUygula(SON_DIKTE, v.dz); komutUygula(v.komut); }
      if (O) { if (v) olayBekle(); else setTimeout(olayBekle, 1000); }
    });
  }

  // ── oynatıcı (alt ortada küçük şerit) ──
  var oyn = el("div"); oyn.id = "konus-oynatici";
  oyn.innerHTML = '<span class="o-tut" title="Basılı tutup sürükle">⋮⋮</span><span class="o-ad"></span><button data-k="geri" title="Önceki cümle (←)">⏮</button><button data-k="dd" title="Durdur / sürdür (Boşluk)">⏸</button>' +
    '<button data-k="ileri" title="Sonraki cümle (→)">⏭</button><button data-k="yavas" title="Yavaş (↓)">−</button><span class="o-hiz"></span>' +
    '<button data-k="hizli" title="Hızlı (↑)">+</button><button data-k="kapat" title="Kapat (Esc)">✕</button><span class="o-boyut" title="Kenarından tutup büyüt / küçült">◢</span>';
  document.documentElement.appendChild(oyn);
  var OLCEK = 1; try { OLCEK = parseFloat(localStorage.getItem("konusOynOlcek") || "1") || 1; } catch (e) {}
  function olcekUygula() {
    if (oyn.style.left) { oyn.style.transformOrigin = "0 0"; oyn.style.transform = "scale(" + OLCEK + ")"; }
    else { oyn.style.transformOrigin = "50% 100%"; oyn.style.transform = "translateX(-50%) scale(" + OLCEK + ")"; }
  }
  olcekUygula();
  oyn.addEventListener("click", function (e) {
    if (e.target.closest(".o-ad")) { okunanaGit(); return; }
    var b = e.target.closest("button"); if (!b) return;
    var k = b.getAttribute("data-k");
    if (k === "dd") durdurDevam(); else if (k === "kapat") bitir(false);
    else if (k === "ileri" && O) cumleAtla(1); else if (k === "geri" && O) cumleAtla(-1);
    else if (k === "hizli") hizDegis(0.1); else if (k === "yavas") hizDegis(-0.1);
  });
  // şerit basılı tutup sürüklenebilir; yeri hatırlanır (düğmeler hariç her yerinden)
  (function () {
    try { var k = JSON.parse(localStorage.getItem("konusOynKonum") || "null"); if (k) { oyn.style.left = k.x + "px"; oyn.style.top = k.y + "px"; oyn.style.bottom = "auto"; olcekUygula(); } } catch (e) {}
    var bas = null;
    // sağ kenardaki ◢ tutamağından çekerek büyüt/küçült (0.7×–2.2×), boyut hatırlanır
    var boy = null, gn = oyn.querySelector(".o-boyut");
    gn.addEventListener("pointerdown", function (e) {
      if (e.button !== 0) return;
      boy = { x: e.clientX, s: OLCEK, w: oyn.getBoundingClientRect().width };
      try { gn.setPointerCapture(e.pointerId); } catch (x) {}
      e.preventDefault(); e.stopPropagation();
    }, true);
    gn.addEventListener("pointermove", function (e) {
      if (!boy) return;
      var yeni = boy.s * (boy.w + (oyn.style.left ? 1 : 2) * (e.clientX - boy.x)) / boy.w;
      OLCEK = Math.round(Math.min(2.2, Math.max(0.7, yeni)) * 100) / 100; olcekUygula();
    });
    gn.addEventListener("pointerup", function () {
      if (!boy) return; boy = null;
      try { localStorage.setItem("konusOynOlcek", String(OLCEK)); } catch (e) {}
    });
    // pointer olayları + yakalama: fare hızlı çekilse ya da sayfa olayları yutsa da sürükleme kopmaz
    oyn.addEventListener("pointerdown", function (e) {
      if (e.button !== 0 || e.target.closest("button, .o-boyut")) return;
      var r = oyn.getBoundingClientRect(); bas = { dx: e.clientX - r.left, dy: e.clientY - r.top };
      try { oyn.setPointerCapture(e.pointerId); } catch (x) {}
      e.preventDefault(); e.stopPropagation();
    }, true);
    oyn.addEventListener("pointermove", function (e) {
      if (!bas) return;
      var x = Math.max(0, Math.min(innerWidth - oyn.offsetWidth, e.clientX - bas.dx)), y = Math.max(0, Math.min(innerHeight - oyn.offsetHeight, e.clientY - bas.dy));
      oyn.style.left = x + "px"; oyn.style.top = y + "px"; oyn.style.bottom = "auto"; olcekUygula();
    });
    oyn.addEventListener("pointerup", function () {
      if (!bas) return; bas = null;
      try { localStorage.setItem("konusOynKonum", JSON.stringify({ x: parseInt(oyn.style.left), y: parseInt(oyn.style.top) })); } catch (e) {}
    });
  })();
  // oynatıcının üstünde o an okunan cümle (söylenen kelime sarı) + altında ince ilerleme çubuğu
  var altyazi = el("div", "o-altyazi"), ilerleme = el("div", "o-ilerleme", "<i></i>");
  oyn.appendChild(ilerleme);   // altyazı balonu kullanıcı istemedi (yalnız ilerleme çubuğu kaldı)
  var sonAltyazi = "";
  function altyaziCiz(p, cur) {
    if (!O) return;
    var toplam = 0, once = 0;
    O.parcalar.forEach(function (q, i) { toplam += q.length; if (i < O.i) once += q.length; });
    ilerleme.firstChild.style.width = (toplam ? Math.min(100, 100 * (once + Math.max(0, cur)) / toplam) : 0) + "%";
    if (cur < 0) return;
    var ab = cumleSiniri(p, cur), h = "";
    for (var i = ab[0]; i <= ab[1]; i++) { var w = kac(p[i].w); h += (i === cur ? "<b>" + w + "</b>" : w) + " "; }
    if (h !== sonAltyazi) { altyazi.innerHTML = h; sonAltyazi = h; }
    altyazi.classList.toggle("asagi", oyn.getBoundingClientRect().top < 140);   // şerit üstteyse yazı altına
  }
  // okunan yer ekranın dışındaysa kenarda "↑/↓ Okunan yer" düğmesi; basınca oraya gider
  var yerDugme = el("div"); yerDugme.id = "konus-yer"; yerDugme.style.display = "none";
  document.documentElement.appendChild(yerDugme);
  yerDugme.addEventListener("click", function () { okunanaGit(); yerDugme.style.display = "none"; });
  aralik(function () {
    var k2 = O && O.cur >= 0 && O.parcalar[O.i] && O.parcalar[O.i][O.cur];
    // başka konuşmadayken de düğme görünür; basınca okunan konuşmaya geçip okunan yere gider
    if (O && O.sayfada && O.sid && O.sid !== sid()) { yerDugme.textContent = "↗ Okunan yer"; yerDugme.className = "alt"; yerDugme.style.display = "block"; return; }
    if (!O || !O.sayfada || O.sid !== sid() || !k2 || !gecerli(k2)) { yerDugme.style.display = "none"; return; }
    var b = k2.r.getBoundingClientRect(), ust = b.bottom < 70, alt = b.top > innerHeight - 90;
    if (!ust && !alt) { yerDugme.style.display = "none"; return; }
    yerDugme.textContent = (ust ? "↑" : "↓") + " Okunan yer";
    yerDugme.className = ust ? "ust" : "alt"; yerDugme.style.display = "block";
  }, 300);
  function oynaticiGoster() {
    if (!O) return;
    oyn.querySelector(".o-ad").textContent = O.ad || "Claude";
    oyn.querySelector('[data-k="dd"]').textContent = O.duraklatildi ? "▶" : "⏸";
    oyn.querySelector(".o-hiz").textContent = "×" + HIZ.toFixed(1);
    oyn.classList.add("acik");
  }
  function oynaticiGizle() { oyn.classList.remove("acik"); }

  // ── tuşlar (yazı alanında değilken, okuma sürerken) ──
  dinle(document, "keydown", function (e) {
    if (!O || e.metaKey || e.ctrlKey || e.altKey) return;
    // okuma duraklatılmışken (dikte/⌘I) yeni mesaj gönderilirse eski okuma tamamen biter (sürmez)
    // Enter ile mesaj gönderilince okuma KESİLMEZ (yalnız ⌘Q/Esc/⌘I/Delete durdurur)
    // claude.ai'de yazı kutusu hep odakta: kutu BOŞSA tuşlar okumayı yönetir; içinde yazı varsa kullanıcı yazıyordur
    if (yaziyor(e)) {
      var t = e.target, bos = !((t.isContentEditable ? t.innerText : t.value) || "").trim();
      if (!bos) return;
      if (e.key !== " " && e.key !== "Escape" && e.key !== "Backspace" && e.key !== "Delete") return;   // boş kutuda yalnız Boşluk/Esc okumayı yönetir (oklar kutuda kalsın)
    }
    if (e.key === " ") { e.preventDefault(); e.stopPropagation(); durdurDevam(); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); bitir(false); }
    else if (e.key === "Backspace" || e.key === "Delete") {   // okunmuş say: kapat, "Devam" bırakma
      e.preventDefault(); e.stopPropagation();
      if (O && O.sira) { api("/okundu", { id: O.sira }).then(bekleyenTazele); siraTani("Delete → okundu id=" + O.sira); }   // yalnız bu cevap düşer
      siraBirak("Delete"); yarimSil(); dur(); yarimCiz(); medyaDevam();
    }
    else if (e.key === "ArrowUp") { e.preventDefault(); hizDegis(0.1); }
    else if (e.key === "ArrowDown") { e.preventDefault(); hizDegis(-0.1); }
    else if (e.key === "ArrowRight") { e.preventDefault(); cumleAtla(1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); cumleAtla(-1); }
  }, true);

  // ── Ayrı kart yok. Sayfada bulunamayan cevabın metni yalnız SES için bu
  // görünmez kökten okunur; ekranda hiçbir şey açılmaz, konuşma olduğu gibi kalır.
  var gizliKok = el("div"); gizliKok.id = "konus-gizli"; gizliKok.style.display = "none"; document.documentElement.appendChild(gizliKok);

  // ── sağ tık: "Buradan itibaren sesli oku" — claude.ai'nin kendi sağ tık menüsüne eklenir ──
  // (claude.ai mesajlarda kendi menüsünü açıyor; o menü çıkmazsa bizim küçük menümüz gösterilir)
  var menu = el("div"); menu.id = "konus-menu"; menu.innerHTML = '<div data-k="buradan">🔊 Buradan itibaren sesli oku</div>';
  document.documentElement.appendChild(menu);
  var sagNokta = null, sagZaman = 0, sagKonum = null;
  function buradanBasla() {
    if (!sagNokta) return;
    var hepsi = [].slice.call(document.querySelectorAll('[data-testid="assistant-message"]'));   // yalnız Claude'un cevapları
    var n = sagNokta.startContainer, off = sagNokta.startOffset;
    if (n.nodeType === 3) { while (off > 0 && !/\s/.test(n.nodeValue.charAt(off - 1))) off--; }
    var bas = hepsi.findIndex(function (m) { return m.contains(n); });
    if (bas < 0) {                                    // kullanıcı mesajına tıklandı: ondan sonraki ilk cevaptan başla
      bas = hepsi.findIndex(function (m) { return n.compareDocumentPosition(m) & Node.DOCUMENT_POSITION_FOLLOWING; });
      if (bas < 0) return;
      return elementOku(hepsi.slice(bas), null, baslik());
    }
    elementOku(hepsi.slice(bas), n, baslik(), off);
  }
  function menuKapat(m) {                             // claude.ai menüsünü yalnız menünün kendisine Esc göndererek kapat
    try { m.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", keyCode: 27, bubbles: true })); } catch (e) {}
  }
  function claudeMenusuneEkle(m) {
    if (!m) return;
    var eski = m.querySelector(".konus-oge");
    if (eski && eski.__konusNesil === NESIL) return;
    m.querySelectorAll(".konus-oge, .konus-hat").forEach(function (x) { x.remove(); });   // eski kopyanın öğesi
    var ilk = m.querySelector('[role="menuitem"]');
    var oge = document.createElement("div");
    oge.className = (ilk ? ilk.className : "") + " konus-oge";
    oge.setAttribute("role", "menuitem"); oge.tabIndex = -1; oge.__konusNesil = NESIL;
    oge.textContent = "🔊 Buradan itibaren sesli oku";
    oge.addEventListener("pointerdown", function (e) { e.preventDefault(); e.stopPropagation(); }, true);
    oge.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); menuKapat(m); setTimeout(buradanBasla, 60); }, true);
    var hat = document.createElement("div"); hat.className = "konus-hat";
    m.insertBefore(hat, m.firstChild); m.insertBefore(oge, m.firstChild);
    menu.style.display = "none";
  }
  new MutationObserver(function (deg) {
    if (!benim()) return;
    if (performance.now() - sagZaman > 1200) return;
    deg.forEach(function (d) { d.addedNodes.forEach(function (n) {
      if (n.nodeType !== 1) return;
      var m = n.matches('[role="menu"]') ? n : n.querySelector && n.querySelector('[role="menu"]');
      if (m) claudeMenusuneEkle(m);
    }); });
  }).observe(document.body, { childList: true, subtree: true });
  dinle(window, "contextmenu", function (e) {
    var m = e.target.closest && e.target.closest('[data-testid="assistant-message"], [data-testid="user-message"]');
    if (!m) return;
    sagNokta = document.caretRangeFromPoint ? document.caretRangeFromPoint(e.clientX, e.clientY) : null;
    sagZaman = performance.now(); sagKonum = { x: e.clientX, y: e.clientY };
    setTimeout(function () {                          // claude.ai menüsü çıkmadıysa bizimkini göster
      var acik = [].slice.call(document.querySelectorAll('[role="menu"]')).some(function (x) { return x.querySelector(".konus-oge"); });
      if (acik || !e.defaultPrevented) return;        // Chrome'un kendi menüsü açıldıysa ikinci menü gösterme
      menu.style.left = Math.min(sagKonum.x, innerWidth - 240) + "px"; menu.style.top = Math.min(sagKonum.y, innerHeight - 50) + "px";
      menu.style.display = "block";
    }, 150);
  }, true);
  dinle(document, "mousedown", function (e) {
    if (menu.style.display !== "block") return;
    var o = e.target.closest && e.target.closest("#konus-menu div");
    menu.style.display = "none";
    if (!o) return;
    e.preventDefault(); e.stopPropagation(); buradanBasla();
  }, true);
  // ── 11.10 Yarım kalan okuma: sayfa yenilense / Esc ile kapansa da kaldığı yerden "devam" edilebilsin ──
  // Her saniye okunan kelimenin yeri kaydedilir: konuşma, mesaj sırası ve mesaj içindeki karakter konumu.
  var YARIM_ANAHTAR = "konusYarim";
  function mesajlar() { return [].slice.call(document.querySelectorAll('[data-testid="assistant-message"], [data-testid="user-message"]')); }
  function karakterKonumu(kok, dugum, ofs) {
    var yur = document.createTreeWalker(kok, NodeFilter.SHOW_TEXT), n, say = 0;
    while ((n = yur.nextNode())) { if (n === dugum) return say + ofs; say += n.nodeValue.length; }
    return -1;
  }
  function konumdanDugum(kok, k) {
    var yur = document.createTreeWalker(kok, NodeFilter.SHOW_TEXT), n, say = 0;
    while ((n = yur.nextNode())) { if (say + n.nodeValue.length > k) return { n: n, o: k - say }; say += n.nodeValue.length; }
    return null;
  }
  aralik(function () {
    if (!O || !O.sayfada || TEST || O.sid !== sid()) return;
    var p = O.parcalar[O.i]; if (!p) return;
    var kel = p[O.cur >= 0 ? O.cur : 0] || p[0];
    if (!kel || !kel.r || !kel.kok) return;
    var ms = mesajlar(), mi = ms.indexOf(kel.kok), k = karakterKonumu(kel.kok, kel.r.startContainer, kel.r.startOffset);
    if (mi < 0 || k < 0) return;
    try { localStorage.setItem(YARIM_ANAHTAR, JSON.stringify({ sid: O.sid, mi: mi, im: imza(kel.kok), k: k, ad: O.ad, z: Date.now(), on: kel.w })); } catch (e) {}
  }, 1000);
  function yarimAl() { try { var v = JSON.parse(localStorage.getItem(YARIM_ANAHTAR) || "null"); return v && Date.now() - v.z < 6 * 3600 * 1000 ? v : null; } catch (e) { return null; } }
  function yarimSil() { try { localStorage.removeItem(YARIM_ANAHTAR); } catch (e) {} }
  function yarimDevam(v) {
    if (!v) return;
    if (v.sid && v.sid !== sid()) {
      try { sessionStorage.setItem("konusDevam", JSON.stringify({ sid: v.sid, z: Date.now() })); } catch (e) {}
      location.href = "/code/" + v.sid; return;
    }
    var n = 0, z = aralik(function () {
      var ms = mesajlar(), mi = v.im ? ms.findIndex(function (x) { return imza(x) === v.im; }) : v.mi; n++;
      if (mi < 0 && n > 10) mi = v.mi;
      var m = ms[mi];
      if (m) {
        clearInterval(z);
        var d = konumdanDugum(m, v.k);
        elementOku(ms.slice(mi).filter(function (x) { return x.matches('[data-testid="assistant-message"]'); }), d ? d.n : null, v.ad || baslik(), d ? d.o : 0);
      }
      if (n > 40) clearInterval(z);
    }, 400);
  }
  // Bekleyenler kutusunun en üstünde "Yarım kaldı — devam" satırı
  var yarimSatir = el("div", "k-o yarim"); yarimSatir.style.display = "none";
  kutu.insertBefore(yarimSatir, kutu.querySelector(".k-liste"));
  function yarimCiz() {
    var v = yarimAl();
    if (!v || O) { yarimSatir.style.display = "none"; kutu.classList.toggle("bos", !LISTE.length); return; }
    yarimSatir.innerHTML = '<span class="k-ad">▶ Devam: ' + kac(v.ad || "Claude") + '</span><span class="k-z">yarım</span><span class="k-x" data-yarimsil="1">×</span>';
    yarimSatir.title = "Kaldığı yer: “" + (v.on || "") + "…”";
    yarimSatir.style.display = "flex";
    kutu.classList.remove("bos");
  }
  yarimSatir.addEventListener("click", function (e) {
    if (e.target.closest("[data-yarimsil]")) { yarimSil(); yarimCiz(); return; }
    var v = yarimAl(); yarimSatir.style.display = "none"; yarimDevam(v);
  });
  aralik(yarimCiz, 2000); setTimeout(yarimCiz, 1500);
  (function devamIstegi() {                         // başka konuşmadan "devam" ile gelindi
    var v = null; try { v = JSON.parse(sessionStorage.getItem("konusDevam") || "null"); } catch (e) {}
    if (!v || Date.now() - v.z > 60000 || v.sid !== sid()) return;
    sessionStorage.removeItem("konusDevam");
    setTimeout(function () { yarimDevam(yarimAl()); }, 1500);
  })();

  // ── 11.10 Önerilen sıradaki mesaj: yazı kutusu boşken silik yazı; Tab (ya da tıklama) ile kutuya gelir ──
  var hayalet = el("div"); hayalet.id = "konus-oneri"; document.documentElement.appendChild(hayalet);
  var ONERI = "", oneriKapali = "", ONERI_SID = "";
  function kutuBul() { return document.querySelector('[data-testid="code-prompt-input"] [contenteditable="true"], [data-testid="code-prompt-input"] textarea, [data-testid="code-prompt-input"]'); }
  function kutuBos(k) { return k && !((k.isContentEditable ? k.innerText : k.value) || "").trim(); }
  function oneriCiz() {
    var k = kutuBul();
    if (!ONERI || ONERI_SID !== sid() || ONERI === oneriKapali || !kutuBos(k) || document.querySelector('[data-testid="code-prompt-stop"]')) { hayalet.style.display = "none"; document.documentElement.classList.remove("konus-oneri-var"); return; }
    // öneri, kutunun "Type / for commands" yazısının tam yerine konur; o yazı gizlenir (üst üste binmesin)
    // claude.ai'nin "Type / for commands" yazısı ayrı bir öğe (span[data-composer-placeholder]): öneri onun yerine,
    // aynı yazı tipi/boşlukla konur, kendisi saydamlaştırılır
    var kap = k.closest('[data-testid="code-prompt-input"]') || k;
    // 11.10 akşam: claude.ai yer tutucuyu artık [data-cds=ChatComposerOverlay] içinde gösteriyor (kendi öneri yazısı da orada);
    // eski span[data-composer-placeholder] de olabilir. İkisi de saydamlaştırılır, öneri ilk yazının tam yerine konur.
    var YT = '[data-composer-placeholder], [data-cds="ChatComposerOverlay"]', sat = null;
    for (var up = kap, n = 0; up && n < 5 && !sat; up = up.parentElement, n++) sat = up.querySelector(YT);
    sat = sat || document.querySelector(YT) || k;
    var r = sat.getBoundingClientRect(), cs = getComputedStyle(sat), sol = r.left + parseFloat(cs.paddingLeft), ust = r.top + parseFloat(cs.paddingTop);
    var tw = document.createTreeWalker(sat, NodeFilter.SHOW_TEXT, { acceptNode: function (d) { return d.nodeValue.trim() ? 1 : 3; } }), tn = tw.nextNode();
    if (tn) {                                              // yazının kendisinin yeri ve yazı tipi
      var rg = document.createRange(); rg.selectNodeContents(tn); var rr = rg.getClientRects()[0];
      if (rr) { sol = rr.left; ust = rr.top + (rr.height - parseFloat(getComputedStyle(tn.parentElement).lineHeight || rr.height)) / 2; }
      cs = getComputedStyle(tn.parentElement);
    }
    if (!r.width) { hayalet.style.display = "none"; document.documentElement.classList.remove("konus-oneri-var"); return; }
    document.documentElement.classList.add("konus-oneri-var");
    hayalet.style.left = sol + "px";
    hayalet.style.top = ust + "px";
    var kr = kap.getBoundingClientRect();             // gönder düğmesinin altına taşmasın
    hayalet.style.width = Math.max(60, Math.min(kr.right - 90, k.getBoundingClientRect().right - 40) - sol) + "px";
    hayalet.style.font = cs.font; hayalet.style.lineHeight = cs.lineHeight;
    hayalet.style.fontSize = (parseFloat(cs.fontSize) * 0.86) + "px";   // kullanıcı ~%20-25 küçük istedi (satır yüksekliği aynı: dikey ortada kalır)
    hayalet.innerHTML = kac(ONERI);
    hayalet.style.display = "block";
  }
  function oneriAl() {
    var s = sid(); if (!s) { ONERI = ""; return oneriCiz(); }
    if (document.querySelector('[data-testid="code-prompt-stop"]')) { ONERI = ""; return oneriCiz(); }   // çalışırken yok
    api("/oneri?anahtar=" + encodeURIComponent(s) + "&baslik=" + encodeURIComponent(baslik())).then(function (v) {
      if (s !== sid()) return;                       // cevap gelene kadar başka konuşmaya geçildi: eskisini gösterme
      var m = (v && v.metin) || ""; ONERI_SID = s;
      // öneri yalnız son cevaptan sonra üretildiyse geçerli (eski konuşmada eski öneri çıkmasın)
      ONERI = m; oneriCiz();
    });
  }
  function oneriKabul() {
    var k = kutuBul(); if (!k || !ONERI) return;
    k.focus();
    if (k.isContentEditable) document.execCommand("insertText", false, ONERI);
    else { k.value = ONERI; k.dispatchEvent(new Event("input", { bubbles: true })); }
    hayalet.style.display = "none"; document.documentElement.classList.remove("konus-oneri-var");   // kutu yeniden boşalırsa öneri yine görünür
  }
  dinle(document, "keydown", function (e) {
    if (e.key === "Escape" && !O && hayalet.style.display === "block") { oneriKapali = ONERI; oneriCiz(); return; }   // Esc: bu öneriyi kapat
    if (e.key !== "Tab" || e.shiftKey || hayalet.style.display !== "block") return;
    var k = kutuBul(); if (!k || !(k === e.target || k.contains(e.target))) return;
    e.preventDefault(); e.stopPropagation(); oneriKabul();
  }, true);
  dinle(document, "input", function () { oneriCiz(); }, true);
  dinle(window, "resize", oneriCiz); dinle(window, "scroll", oneriCiz, true);
  var sonSidOneri = "";
  aralik(function () { if (sid() !== sonSidOneri) { sonSidOneri = sid(); oneriKapali = ""; } oneriAl(); }, 2500);
  // başka konuşmaya geçince önceki konuşmanın önerisi bir an bile görünmesin (2 sn kalıyordu)
  aralik(function () { if (sid() !== ONERI_SID && hayalet.style.display !== "none") { ONERI = ""; oneriCiz(); oneriAl(); } }, 150);
  setTimeout(oneriAl, 1500);





  // ── deneme kancası: Claude arka plandaki sekmede sessiz okuma başlatıp vurgunun durumunu okur ──
  dinle(document, "konus-test", function () {
    var k = document.documentElement.getAttribute("data-konus-komut") || "";
    if (k === "oku") { TEST = true; ses.muted = true; var m = sonCevap(); if (m) elementOku([m], null, "deneme");
      setTimeout(function () { if (TEST) { dur(); TEST = false; ses.muted = false; } }, 60000); }
    else if (k === "dur") { dur(); TEST = false; ses.muted = false; }
    else if (k.indexOf("medya:") === 0) medyaGonder(k.slice(6));
    else if (k === "esles") {                          // önden üretim denemesi: markdown'dan çıkan parça sayfadakiyle aynı mı
      var md = document.documentElement.getAttribute("data-konus-md") || "", yaz = function (p) { return p ? p.map(function (q) { return q.soz || q.w; }).join(" ") : ""; };
      var a1 = parcala(kelimeler([mdDom(md)], null, 0)), bul = sayfadaBul(md), a2 = bul ? parcala(kelimeler(bul.kokler, bul.dugum, bul.ofset, bul.bitis)) : [];
      document.documentElement.setAttribute("data-konus-esles", JSON.stringify({ md0: yaz(a1[0]), sy0: yaz(a2[0]), md1: yaz(a1[1]), sy1: yaz(a2[1]), bulundu: !!bul, son: a2.length ? yaz(a2[a2.length - 1]).slice(-300) : "" }));
    }
    else if (k.indexOf("git:") === 0) { var a = document.querySelector('a[href*="' + k.slice(4) + '"]'); if (a) a.click(); }
    if (O) { sonVurgu = -1; kareAdim(); }
    setTimeout(function () {
      var b = { O: !!O, Osid: O && O.sid, sid: sid(), vurgu: vurgu ? vurgu.size : -1, cumle: cumleV ? cumleV.size : -1, t: ses.currentTime, paused: ses.paused, i: O && O.i, dd: O && O.duraklatildi, dk: O && O.dikteDurdu };
      if (vurgu && vurgu.size) { var r = Array.from(vurgu)[0]; b.bagli = r.startContainer.isConnected; var q = r.getBoundingClientRect(); b.rect = [Math.round(q.top), Math.round(q.height), innerHeight]; b.kelime = r.toString(); }
      document.documentElement.setAttribute("data-konus-durum", JSON.stringify(b));
    }, 150);
  });
})();
