# Konuş — Claude cevaplarını Türkçe sesli okuyan Chrome eklentisi

Konuş, **claude.ai**'yi Chrome'da kullanırken Claude'un cevaplarını doğal bir Türkçe sesle (Microsoft Edge sesi) okur.
Okunan kelime sayfanın içinde sarıyla yanar, okunan satır ekranın ortasında kalır.

## En kolay kurulum: Claude'a kurdur

Claude Code (ya da bilgisayarında komut çalıştırabilen Claude) kullanıyorsan şunu yapıştırman yeterli:

> Bu repoyu bilgisayarıma kur ve çalıştır: https://github.com/alpercil/konus-okuyucu — README'deki adımları izle, işletim sistemime uygun kurulum betiğini çalıştır, sonra Chrome eklentisini yüklemem için neyi tıklamam gerektiğini söyle.

Claude sunucuyu kurar. Eklentiyi Chrome'a yükleme adımını (3 tık) sana bırakır.

## Ne yapar

- **Sağ tık → "🔊 Buradan itibaren sesli oku"**: claude.ai'de bir cevabın üstünde sağ tıklayıp oradan itibaren dinlersin.
- **Bekleyenler**: biten cevaplar sayfadaki küçük "Bekleyenler" kutusuna düşer; tıklayınca o konuşmanın cevapları sırayla okunur.
  Yarıda bıraktığın cevap "⏸ devam" olarak kalır, kaldığın yerden sürer.
- Tablo ve kod blokları, adres gibi görünen bağlantılar, "Kaynaklar" listeleri ve parantez içi kaynak atıfları okunmaz.
- Okuma başlayınca diğer sekmelerde çalan video/müzik durur, bitince devam eder.

### Okurken tuşlar (yazı kutusu boşken)

| Tuş | İş |
|---|---|
| Boşluk | Duraklat / devam |
| Esc | Okumayı kapat |
| ← / → | Önceki / sonraki cümle |
| ↑ / ↓ | Hızlandır / yavaşlat |
| Delete | Okundu say ve kapat |

## Elle kurulum

Gerekenler: **Google Chrome**, **Python 3.9+**, internet (ses Microsoft'un sunucusunda üretilir).

### 1) Yerel ses sunucusu

**macOS**

```bash
git clone https://github.com/alpercil/konus-okuyucu.git ~/konus-okuyucu
cd ~/konus-okuyucu && ./install-mac.sh
```

**Windows** (PowerShell)

```powershell
git clone https://github.com/alpercil/konus-okuyucu.git $env:USERPROFILE\konus-okuyucu
cd $env:USERPROFILE\konus-okuyucu
powershell -ExecutionPolicy Bypass -File install-windows.ps1
```

Sunucu yalnız bu bilgisayardan erişilebilir (`127.0.0.1:47310`) ve oturum açılınca kendiliğinden başlar.

### 2) Chrome eklentisi

1. Chrome'da `chrome://extensions` adresini aç, sağ üstten **Geliştirici modu**'nu aç.
2. **Paketlenmemiş öğe yükle** → repodaki `extension` klasörünü seç.
3. claude.ai sekmesini yenile.

## Ayarlar

`~/.konus/ayar.json` dosyası (yoksa oluştur), sonra sunucuyu yeniden başlat:

```json
{ "ses": "tr-TR-EmelNeural", "hiz": "+30%" }
```

- Erkek ses: `"tr-TR-AhmetNeural"`. İngilizce için örn. `"en-AU-NatashaNeural"`.
- Hız: `"+0%"` normal, `"+50%"` hızlı. Okurken ↑/↓ ile de değişir.

Sunucuyu yeniden başlatma — macOS: `launchctl kickstart -k gui/$(id -u)/com.konus.sunucu`;
Windows: oturumu kapatıp aç ya da Görev Yöneticisi'nden `pythonw` sürecini bitirip Başlangıç klasöründeki "Konus sunucu" kısayolunu çalıştır.

## Kaldırma

- macOS: `./uninstall-mac.sh`
- Windows: Başlangıç klasöründen (`shell:startup`) "Konus sunucu" kısayolunu ve `%USERPROFILE%\.konus` klasörünü sil.
- Eklentiyi `chrome://extensions`'tan kaldır.

## Gizlilik

- Eklenti yalnız `claude.ai` sayfasında çalışır ve yalnız kendi bilgisayarındaki sunucuyla konuşur.
- Okunacak metin, sese çevrilmek için Microsoft Edge'in sesli okuma hizmetine gider (Edge'in "Sesli oku" özelliğiyle aynı hizmet).
- Bekleyen cevaplar ve ses önbelleği yalnız `~/.konus` klasöründe durur; ses önbelleği 3 günde silinir.

## Sorun giderme

- **Ses gelmiyor**: `http://127.0.0.1:47310/saglik` adresi `{"tamam": true}` göstermeli. Göstermiyorsa sunucu çalışmıyor;
  kurulum betiğini yeniden çalıştır. Kayıt: `~/.konus/sunucu.log`.
- **Sağ tık menüsünde "Buradan itibaren sesli oku" yok**: claude.ai sekmesini yenile; eklentinin açık olduğunu kontrol et.

Lisans: MIT
