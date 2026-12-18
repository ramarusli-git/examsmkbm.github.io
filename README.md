# Secure Exam Browser (Struktur Terpisah)

Proyek ini memisahkan antarmuka siswa, generator QR pengawas, gaya CSS, logika JS, dan aset logo sekolah.

## Struktur Folder
- `index.html` — Portal ujian siswa (scanner QR, iframe Google Form, deteksi pindah tab/fullscreen, alarm, modal PIN keluar).
- `proctor.html` — Generator payload QR khusus pengawas (simpan terpisah dari perangkat siswa).
- `styles.css` — Gaya tampilan termasuk pengganti ikon perisai biru menjadi logo sekolah.
- `app.js` — Logika verifikasi payload, kamera/BarcodeDetector, alarm, dan kunci keluar.
- `proctor.js` — Logika pembuatan payload `EXM1:` dengan masa berlaku (TTL) dan hash SHA-256.
- `assets/logo-sekolah.png` — Logo placeholder (ganti dengan logo resmi sekolah Anda).

## Catatan Keamanan
- Aplikasi web tetap tidak dapat mengunci tombol fisik volume atau navigasi sistem Android.
- Untuk penguncian layar/volume tingkat sistem, bungkus folder ini ke WebView Android Studio dan tambahkan `Lock Task Mode` / kontrol audio native.
"# examsmkbm.github.io" 
