#!/usr/bin/env python3
"""Konuş — Chrome eklentisinin yerel sunucusu.

Yalnız 127.0.0.1'i dinler; eklentinin tarayıcıda yapamadığı işleri yapar:
  POST /tts        {metin, onden}  → {ses: base64 mp3, kelime: [[kelime, başlangıç_sn, bitiş_sn], ...], tur}
                   (Microsoft Edge sesi, edge-tts; önden=true ise yalnız önbelleğe alır)
  GET  /bekleyen   → okunmayı bekleyen cevaplar
  POST /bulut_ekle → claude.ai'de biten bir cevabı listeye ekler (aynı cevap iki kez eklenmez)
  POST /okundu, /yarim, /sil → listeyi günceller

Ayarlar (isteğe bağlı) ~/.konus/ayar.json: {"ses": "tr-TR-EmelNeural", "hiz": "+30%", "port": 47310}
Türkçe erkek ses için "tr-TR-AhmetNeural". Hız "+0%" normal, "+50%" hızlı.
"""
import asyncio, base64, hashlib, json, os, re, sys, threading, time, urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import edge_tts

KLASOR = os.path.join(os.path.expanduser("~"), ".konus")
os.makedirs(os.path.join(KLASOR, "onbellek"), exist_ok=True)
GELEN = os.path.join(KLASOR, "bekleyen.json")
GORULEN = os.path.join(KLASOR, "gorulen.json")
LOG = os.path.join(KLASOR, "sunucu.log")


def _ayar():
    try:
        return json.load(open(os.path.join(KLASOR, "ayar.json"), encoding="utf-8"))
    except Exception:
        return {}


A = _ayar()
SES = A.get("ses", "tr-TR-EmelNeural")
HIZ = A.get("hiz", "+30%")
PORT = int(os.environ.get("KONUS_PORT") or A.get("port", 47310))
ONBELLEK_GUN = 3

_kilit = threading.Lock()
_tts_sira = threading.BoundedSemaphore(4)
_uretiliyor = set()


def logla(m):
    try:
        if os.path.exists(LOG) and os.path.getsize(LOG) > 1_000_000:
            os.replace(LOG, LOG + ".1")
        with open(LOG, "a", encoding="utf-8") as f:
            f.write(time.strftime("%Y-%m-%d %H:%M:%S ") + m + "\n")
    except Exception:
        pass


# ── ses üretimi ──
def _anahtar(metin):
    return hashlib.sha1(f"{SES}|{HIZ}|{metin}".encode()).hexdigest()


def _onbellek_yol(metin):
    return os.path.join(KLASOR, "onbellek", _anahtar(metin))


async def _uret(metin):
    for deneme in range(3):
        try:
            ses, kel = bytearray(), []
            c = edge_tts.Communicate(metin, SES, rate=HIZ, boundary="WordBoundary")
            async for ch in c.stream():
                if ch["type"] == "audio":
                    ses.extend(ch["data"])
                elif ch["type"] == "WordBoundary":
                    kel.append([ch["text"], ch["offset"] / 1e7, (ch["offset"] + ch["duration"]) / 1e7])
            if ses:
                return bytes(ses), kel
        except Exception as e:
            logla(f"edge-tts hata ({deneme + 1}): {e!r}"[:200])
            await asyncio.sleep(0.4 + 0.5 * deneme)
    raise RuntimeError("ses üretilemedi (internet bağlantısını kontrol edin)")


def tts(metin):
    yol = _onbellek_yol(metin)
    if os.path.exists(yol + ".mp3") and os.path.exists(yol + ".json"):
        return open(yol + ".mp3", "rb").read(), json.load(open(yol + ".json"))
    with _tts_sira:
        veri, kel = asyncio.run(_uret(metin))
    with open(yol + ".mp3", "wb") as f:
        f.write(veri)
    with open(yol + ".json", "w") as f:
        json.dump(kel, f, ensure_ascii=False)
    return veri, kel


def onbellek_temizle():
    while True:
        sinir = time.time() - ONBELLEK_GUN * 86400
        d = os.path.join(KLASOR, "onbellek")
        for ad in os.listdir(d):
            try:
                if os.path.getmtime(os.path.join(d, ad)) < sinir:
                    os.remove(os.path.join(d, ad))
            except OSError:
                pass
        time.sleep(3600)


# ── bekleyen cevaplar ──
def gelen_oku():
    try:
        return json.load(open(GELEN, encoding="utf-8"))
    except Exception:
        return []


def gelen_yaz(liste):
    liste = sorted(liste, key=lambda x: x.get("zaman", 0))[-200:]
    with open(GELEN + ".tmp", "w", encoding="utf-8") as f:
        json.dump(liste, f, ensure_ascii=False)
    os.replace(GELEN + ".tmp", GELEN)


def sade(t):
    return re.sub(r"[^\w]", "", (t or "").lower())


def ayni_cevap(a, b):
    """İki metin aynı cevap mı: baştaki 60 harf ötekinde geçiyor ve uzunluklar birbirine yakın."""
    ta, tb = sade(a), sade(b)
    ia, ib = ta[:60], tb[:60]
    if len(ia) < 15 or len(ib) < 15:
        return False
    if ta == tb:
        return True
    if not (ia in tb or ib in ta):
        return False
    kisa, uzun = sorted((len(ta), len(tb)))
    return kisa >= 0.7 * uzun


def kimlik_coz(x):
    k = x.get("kimlik") or x.get("sid") or ""
    m = re.search(r"(session_[A-Za-z0-9]+)", k)
    return m.group(1) if m else (k or x.get("baslik", ""))


def ayirt_hesapla(liste):
    """Aynı başlıklı birden çok konuşma varsa her birine ilk sorusundan kısa bir ayırt edici not."""
    basliklar = {}
    for x in liste:
        basliklar.setdefault(x.get("baslik", ""), set()).add(x["kimlik"])
    ayirt = {}
    for b, kimlikler in basliklar.items():
        if len(kimlikler) < 2:
            continue
        for i, k in enumerate(sorted(kimlikler)):
            soru = next((x.get("soru", "") for x in liste if x["kimlik"] == k and x.get("soru")), "")
            ayirt[k] = " ".join(soru.split()[:4]) or f"·{i + 1}"
    return ayirt


def bulut_zaman(z):
    try:
        z = float(z)
        if 1e9 < z <= time.time() + 5:
            return z
    except Exception:
        pass
    return time.time()


class Y(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _origin_izinli(self):
        # Yalnız claude.ai sayfası ve Chrome eklentileri (ya da tarayıcı dışı yerel istek) kabul edilir.
        o = self.headers.get("Origin")
        return o is None or o == "https://claude.ai" or o.startswith("chrome-extension://")

    def _cors(self):
        o = self.headers.get("Origin")
        if o and self._origin_izinli():
            self.send_header("Access-Control-Allow-Origin", o)
            self.send_header("Vary", "Origin")

    def _json(self, o, kod=200):
        b = json.dumps(o, ensure_ascii=False).encode()
        self.send_response(kod)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self._cors()
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def _reddet(self):
        if self._origin_izinli():
            return False
        self.send_response(403)
        self.send_header("Content-Length", "0")
        self.end_headers()
        return True

    def do_OPTIONS(self):
        if self._reddet():
            return
        self.send_response(204)
        self._cors()
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        if self._reddet():
            return
        u = urllib.parse.urlparse(self.path)
        if u.path == "/bekleyen":
            ham = gelen_oku()
            for x in ham:
                x["kimlik"] = kimlik_coz(x)
            ayirt = ayirt_hesapla(ham)
            l = []
            for x in ham:
                k = {a: x.get(a, "") for a in ("id", "baslik", "soru", "sid", "metin", "zaman", "yarim", "kimlik", "durum")}
                k["kaldigi"] = x.get("kaldigi")
                k["ayirt"] = ayirt.get(x["kimlik"], "")
                l.append(k)
            return self._json({"liste": l})
        if u.path == "/durum":
            if "okuyor=0" in (u.query or ""):
                OKUMA_BITTI[0] = time.time()
            return self._json({"tamam": True, "ses_engelli": False, "dikte": False})
        if u.path == "/olay_bekle":
            # Uzun yoklama: bu pakette dış komut ya da dikte yok; okuma bitene ya da 15 sn dolana kadar bekler.
            bas = time.time()
            while time.time() - bas < 15:
                if OKUMA_BITTI[0] > bas:
                    return self._json({"tamam": True, "dikte": False, "komut": {}, "bitti": True})
                time.sleep(0.2)
            return self._json({"tamam": True, "dikte": False, "komut": {}, "dz": 0})
        if u.path == "/oneri":
            return self._json({"metin": "", "zaman": 0})
        if u.path in ("/eklenti_surum", "/sekme_komut", "/saglik"):
            return self._json({"tamam": True})
        self.send_error(404)

    def do_POST(self):
        if self._reddet():
            return
        u = urllib.parse.urlparse(self.path)
        try:
            n = int(self.headers.get("Content-Length") or 0)
            d = json.loads(self.rfile.read(n) or b"{}")
            if u.path == "/tts":
                m_ = (d.get("metin") or "").strip()
                if not m_:
                    return self._json({"hata": "boş metin"}, 400)
                t0 = time.time()
                if d.get("onden"):
                    with _kilit:
                        if m_ in _uretiliyor:
                            return self._json({"tamam": True, "zaten": True})
                        _uretiliyor.add(m_)
                    try:
                        tts(m_)
                    finally:
                        with _kilit:
                            _uretiliyor.discard(m_)
                    return self._json({"tamam": True})
                while m_ in _uretiliyor and time.time() - t0 < 10:   # aynı parça önden üretiliyorsa onu bekle
                    time.sleep(0.01)
                veri, kel = tts(m_)
                logla(f"tts {len(m_)} kr, {time.time() - t0:.2f} sn")
                return self._json({"ses": base64.b64encode(veri).decode(), "kelime": kel, "tur": "audio/mpeg"})
            if u.path in ("/bulut_ekle", "/ekle"):
                metin = (d.get("metin") or "").strip()
                olay = d.get("olay") or ""
                if not metin:
                    return self._json({"tamam": False})
                with _kilit:
                    try:
                        g = json.load(open(GORULEN))
                    except Exception:
                        g = {"basla": time.time(), "olaylar": []}
                    if olay and olay in g["olaylar"]:
                        return self._json({"tamam": False, "neden": "görüldü"})
                    if olay:
                        g["olaylar"] = (g["olaylar"] + [olay])[-3000:]
                    with open(GORULEN + ".tmp", "w") as f:
                        json.dump(g, f)
                    os.replace(GORULEN + ".tmp", GORULEN)
                    if olay and float(d.get("zaman") or 0) < g["basla"]:
                        return self._json({"tamam": False, "neden": "kurulumdan eski"})
                    liste = gelen_oku()
                    if any(ayni_cevap(x.get("metin", ""), metin) for x in liste):
                        return self._json({"tamam": False, "neden": "aynı cevap"})
                    baslik = re.sub(r"[-✳⠀-⣿]", "", d.get("baslik") or "").strip() or "Claude"
                    liste.append({"id": ("bulut-" + olay) if olay else f"eklenti-{time.time_ns()}", "baslik": baslik,
                                  "soru": d.get("soru", ""), "sid": d.get("sid", ""), "metin": metin,
                                  "zaman": bulut_zaman(d.get("zaman")) if olay else time.time(), "yarim": False})
                    gelen_yaz(liste)
                logla(f"eklendi {baslik!r}: {len(metin)} harf")
                return self._json({"tamam": True})
            if u.path == "/okundu":
                metin = (d.get("metin") or "").strip()
                with _kilit:
                    liste = gelen_oku()
                    if d.get("id"):
                        kalan = [x for x in liste if x.get("id") != d.get("id")]
                    else:
                        kalan = [x for x in liste if x.get("yarim") or not ayni_cevap(x.get("metin", ""), metin)]
                    gelen_yaz(kalan)
                return self._json({"tamam": True, "dusen": len(liste) - len(kalan)})
            if u.path == "/yarim":
                hid = d.get("id") or ""
                with _kilit:
                    liste = gelen_oku()
                    bulundu = False
                    for x in liste:
                        if x.get("id") == hid:
                            x.update({"yarim": True, "durum": "yarim", "kaldigi": d.get("kaldigi")})
                            bulundu = True
                    if bulundu:
                        gelen_yaz(liste)
                return self._json({"tamam": bulundu})
            if u.path == "/sil":
                with _kilit:
                    gelen_yaz([x for x in gelen_oku() if x.get("id") != d.get("id")])
                return self._json({"tamam": True})
            if u.path in ("/dom", "/medya", "/sekme_sonuc"):
                return self._json({"tamam": True})
            self.send_error(404)
        except Exception as e:
            logla(f"POST {u.path}: {e!r}"[:200])
            self._json({"hata": str(e)}, 500)


OKUMA_BITTI = [0.0]

if __name__ == "__main__":
    threading.Thread(target=onbellek_temizle, daemon=True).start()
    if not os.path.exists(GORULEN):              # kurulumdan önceki eski cevaplar listeye dökülmesin
        with open(GORULEN, "w") as f:
            json.dump({"basla": time.time(), "olaylar": []}, f)
    logla(f"başladı :{PORT} ses={SES} hız={HIZ}")
    print(f"Konuş sunucusu çalışıyor: http://127.0.0.1:{PORT}  (ses {SES}, hız {HIZ})", flush=True)
    ThreadingHTTPServer(("127.0.0.1", PORT), Y).serve_forever()
