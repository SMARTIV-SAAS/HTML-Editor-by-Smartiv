# PROMPT — Pastikan semua font terbawa (CMS → editor → DB → TV)

Kamu adalah engineer yang memverifikasi integrasi **@smartiv.tv/html-editor** di
**Smartiv CMS** (`client.smartiv.tv`) dan di **Android/Google TV player**. Tugasmu:
buktikan — bukan asumsi — bahwa **setiap font yang dipakai operator benar-benar
tampil di TV**, dan tidak diam-diam jatuh ke font sistem.

## Arsitektur yang harus kamu pegang

1. **Katalog font** = font bawaan (12) + font upload. Editor baca via
   `editor.fontCatalog`, yang diisi dari `GET /api/fonts` (atau store milik host).
   Font yang muncul di dropdown TAPI tidak ada di player = jatuh ke fallback
   di TV **tanpa peringatan**. Katalog adalah kontrak antara kedua sisi.
2. **Export TV self-contained.** `exportTv()` meng-embed `@font-face` **base64**
   untuk setiap family yang dipakai. HTML yang tersimpan di DB harus sudah
   membawa font-nya sendiri — TV tidak menarik font dari jaringan.
3. **TV viewport = lebar panel (dp), 1px CSS = 1dp, root 13px.** Tidak ada scaling
   1920. Ini tidak mengubah font, tapi pegang biar tidak salah diagnosa.
4. **⚠️ Font variabel rawan.** 5 dari 12 font bawaan adalah variable font:
   **RobotoFlex, Montserrat, LexendDeca, FunnelSans, Newsreader**. WebView Android
   lama (< Chrome 62-ish) **tidak render variable font** → teks jatuh ke fallback
   walau `@font-face` ada. Ini tersangka utama "beberapa font tidak terbawa di TV".
   7 sisanya statis (GreatVibes, Monsieur, Lavishly, Luxurious, Pacifico, Zap,
   Monbaiti) dan aman.

## Alat yang sudah ada — pakai ini dulu

Repo editor punya checker. Dari root repo editor:

```bash
npm run check-fonts android       # assets Android: fonts.css lengkap? tandai variable font
npm run check-fonts html <file>   # 1 HTML hasil export: tiap family yang dipakai punya @font-face?
npm run check-fonts cms <baseURL> # HEAD tiap .ttf bawaan di server CMS → 200 semua?
npm run check-fonts all
```

Jalankan ketiganya. Checker exit non-zero kalau ada celah — laporkan outputnya apa adanya.

## Yang WAJIB kamu cek di CMS (`client.smartiv.tv`)

1. **Server kirim semua font bawaan.** `npm run check-fonts cms https://client.smartiv.tv`
   (sesuaikan base URL asset font). Semua `.ttf` → **HTTP 200**, `Content-Type`
   font yang benar, dan **CORS** mengizinkan editor memuatnya. Catat yang 404/403.
2. **Font upload benar-benar reachable.** Untuk tiap font yang di-upload operator:
   URL-nya 200, MIME benar, dan masuk ke `GET /api/fonts`. Font yang ada di
   dropdown tapi URL-nya mati = pasti fallback di TV.
3. **Dropdown = katalog penuh.** Buka editor di CMS, buka dropdown Font. Jumlah &
   nama harus sama dengan bawaan (12) + semua upload. Tidak ada yang hilang.
4. **Export membawa font.** Di CMS, buat konten yang memakai **beberapa font
   berbeda** (campur: 1 variable mis. Montserrat, 1 statis mis. Great Vibes, 1
   upload). Simpan. Lalu:
   - Ambil HTML yang **benar-benar tersimpan di DB** (bukan preview).
   - `npm run check-fonts html <file.html>` → tiap family yang dipakai **punya
     `@font-face` base64**. Nol celah.
   - Pastikan tidak ada `@font-face` yang `src: url(...)` ke jaringan (harus base64).
5. **Konten lama.** Ambil beberapa HTML lama dari DB yang sudah dipakai di lapangan,
   jalankan `check-fonts html` juga. Konten lama sering dibuat sebelum embedding —
   bisa jadi tidak membawa font. Tentukan: perlu re-export/migrasi atau tidak.

## Yang WAJIB kamu cek di TV (render sebenarnya)

6. **Tampilkan HTML hasil DB di unit/emulator TV**, bukan hanya di browser desktop.
   Bandingkan tiap baris dengan nama font yang diharapkan.
7. **Fokus ke 5 variable font.** Kalau Montserrat/Roboto Flex/Lexend/Funnel/
   Newsreader tampil beda dari desktop (lebih "polos"/fallback), konfirmasi versi
   **Chrome/WebView** unit tersebut. Kalau < ~62, itu akar masalahnya.
   Opsi mitigasi yang harus kamu usulkan (pilih yang sesuai):
   - sediakan **instance statis** dari variable font (mis. Montserrat-Regular.ttf
     statik) sebagai fallback, atau
   - naikkan versi WebView/Android pada device, atau
   - batasi katalog variable font untuk unit WebView lama.
8. **Beda unit.** Kalau punya beberapa model TV, uji minimal 1 lama + 1 baru.

## Laporkan balik (ringkas, berbasis bukti)

- Output `check-fonts android/html/cms` (tempel apa adanya).
- Daftar font: **terbawa ✓ / fallback ✗** per family, per unit TV yang diuji.
- Versi WebView/Chrome tiap unit yang diuji.
- Untuk setiap font yang gagal: akar sebabnya (URL mati / tidak di-embed / variable
  font di WebView lama / nama family tidak cocok) dan perbaikan yang disarankan.
- Jelas: apakah masalah di **sisi CMS** (serve/embed) atau **sisi TV** (WebView).

Jangan simpulkan "semua font aman" tanpa melihat render TV sebenarnya untuk kelima
variable font itu.
