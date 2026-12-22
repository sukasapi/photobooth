# Photobooth

Photobooth untuk acara pribadi. Berjalan di browser, di komputer maupun tablet. Tamu langsung mendapat strip 4 foto dan satu foto sekaligus, atau memilih salah satunya, lalu mencetak atau mengambil fotonya lewat QR menuju Google Drive.

- Foto selalu disimpan dulu di perangkat, lalu diunggah ke Google Drive. Internet putus tidak menghentikan booth.
- Foto dikirim langsung dari browser ke Google Drive. Server hanya mengurus izin Google, tanpa database.
- Halaman tamu: `/`. Halaman penyelenggara: `/pengaturan`, dijaga PIN dan tidak ditautkan dari layar tamu.

## Menjalankan di komputer

Butuh Node.js 22 atau lebih baru.

```bash
npm install
npm run build
npm start
```

Buka <http://localhost:8107/pengaturan>, buat PIN, lalu atur acara. Booth ada di <http://localhost:8107/>.

Kamera hanya boleh dipakai browser di `http://localhost` atau alamat `https://`. Karena itu tablet tidak bisa membuka `http://192.168.x.x:8107`. Untuk tablet, pakai Vercel.

### Cetak tanpa dialog di Windows

Klik dua kali `buka-booth.bat`. Berkas ini menyalakan server, lalu membuka Chrome dengan cetak langsung ke printer default Windows. Atur dulu printer default, ukuran kertas, dan mode tanpa tepi di pengaturan printer Windows.

Jendela ini memakai profil Chrome tersendiri, jadi pengaturan dan fotonya terpisah dari Chrome biasa. Pakai salah satu saja selama acara.

## Memasang di Vercel

1. Simpan proyek ini ke repositori Git milikmu, lalu impor di Vercel. Preset Vite terbaca otomatis.
2. Isi tiga environment variable dari bagian Google Drive di bawah, lalu deploy ulang.
3. Buka alamat Vercel di Chrome tablet, lalu pilih "Tambahkan ke layar utama" supaya tampil penuh.

PIN, foto, dan sambungan Drive tersimpan per browser dan per alamat. Setelah pindah dari localhost ke Vercel, buat PIN dan sambungkan Drive sekali lagi. Pengaturannya terambil sendiri, lihat [Satu pengaturan untuk semua browser](#satu-pengaturan-untuk-semua-browser).

## Menyambungkan Google Drive

Dilakukan sekali, dengan akun Google yang Drive-nya dipakai menyimpan foto. Aplikasi mode Personal hanya bisa disambungkan oleh akun pembuatnya, tidak perlu verifikasi Google, dan sambungannya tidak putus tiap 7 hari.

1. Buka [halaman mode Personal](https://console.cloud.google.com/auth/overview/personal) di Google Cloud. Biarkan membuat project baru, lalu pilih jenis **Web application**.
2. Isi Authorized redirect URIs dengan alamat yang tampil di `/pengaturan#drive`:
   - `http://localhost:8107/api/drive/callback`
   - `https://NAMA-PROYEK.vercel.app/api/drive/callback` (bisa ditambahkan belakangan)
3. Klik **Continue**, lalu simpan Client ID dan Client secret. Client secret hanya ditampilkan sekali.
4. Pilih project yang sama, lalu aktifkan [Google Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com).
5. Salin `.env.example` menjadi `.env` dan isi nilainya. Di Vercel, isi nama yang sama di Settings > Environment Variables.

Kalau akun penyimpan foto berbeda dengan akun pembuat project, pakai audience **External** dan klik **Publish app** sampai statusnya **In production**.

| Nama | Isi |
|------|-----|
| `GOOGLE_CLIENT_ID` | Client ID dari langkah 3 |
| `GOOGLE_CLIENT_SECRET` | Client secret dari langkah 3 |
| `KUNCI_SESI` | Teks acak minimal 32 karakter. Buat dengan `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |

Jalankan ulang server, buka `/pengaturan#drive`, lalu ketuk **Sambungkan Google Drive**.

Yang perlu diketahui:

- Setiap foto bisa dibuka siapa pun yang punya tautannya. Dalam mode strip dan satu foto sekaligus, yang dibagikan adalah folder sesinya. Folder acaranya tidak dibagikan, jadi tamu tidak bisa melihat foto tamu lain.
- Akun Google Workspace sering melarang tautan publik. Pakai akun Google pribadi.
- Mengganti `KUNCI_SESI` memutus sambungan Drive di semua perangkat.

## Menyambungkan perangkat lain

Perangkat kedua tidak perlu izin Google lagi.

1. Di perangkat yang sudah tersambung, buka `/pengaturan#drive`, lalu ketuk **Sambungkan perangkat lain**.
2. Scan QR yang muncul dengan kamera perangkat baru, lalu buka tautannya di browser yang dipakai untuk booth.
3. Buat PIN di perangkat baru. Nama acara dan bingkai terambil sendiri dari Drive.

- Kode berlaku 10 menit. Selama itu, siapa pun yang memegangnya bisa memakai Drive-mu lewat aplikasi ini, jadi tunjukkan hanya ke perangkat sendiri.
- Buat kode dari alamat Vercel. Kode dari `localhost` hanya bisa dibuka di komputer itu.
- Semua perangkat yang disambungkan lewat kode memakai sambungan yang sama. **Putuskan akun ini** di salah satunya ikut memutus yang lain.
- Tiap perangkat tetap butuh satu kali scan, karena alamat Vercel bisa dibuka siapa saja.

## Link pendek di bawah QR

Opsional. Untuk tamu yang HP-nya tidak bisa scan, layar hasil menampilkan link seperti `alamatmu.vercel.app/f/k7p2xq9m` di bawah QR. Link ini butuh penyimpanan kecil Upstash Redis.

1. Di Vercel, buka project ini, tab **Storage**, lalu buat database **Upstash for Redis** dan hubungkan ke project ini. Vercel menambahkan `KV_REST_API_URL` dan `KV_REST_API_TOKEN` sendiri. Nama menunya bisa sedikit berbeda.
2. Deploy ulang.
3. Untuk komputer lokal, salin kedua nilai itu ke `.env`, lalu jalankan ulang `npm run start`. Nama `UPSTASH_REDIS_REST_URL` dan `UPSTASH_REDIS_REST_TOKEN` dari console Upstash juga terbaca.
4. Cek di `/pengaturan#drive`: baris **Link pendek** harus tertulis "Aktif, tampil di bawah QR".

- Kodenya 8 huruf acak tanpa huruf yang mirip (0, o, 1, i, l), dan berlaku 1 tahun. Huruf besar atau kecil sama saja.
- Hanya booth yang tersambung ke Drive yang bisa membuat link.
- Kalau Upstash belum diatur atau internet putus, link tidak tampil. QR tetap jalan.
- Siapa pun yang melihat link di layar bisa membuka foto sesi itu, sama seperti QR. Link lebih mudah dicatat orang lain, jadi pertimbangkan posisi layar.
- Panjang link mengikuti alamat Vercel-mu. Domain sendiri yang pendek membuat link lebih mudah diketik.
- Di galeri `/pengaturan#foto`, tombol **Perbesar QR** juga menampilkan link ini dan tombol **Salin link**.

## Satu pengaturan untuk semua browser

Pengaturan dititipkan di Google Drive, di file `Photobooth - pengaturan.json`. File ini tidak dibagikan ke siapa pun. Browser lain cukup disambungkan ke akun yang sama, lalu pengaturannya terambil sendiri. Alamat localhost dan Vercel juga bisa saling berbagi, asalkan memakai Client ID yang sama.

- **Ikut sama:** nama acara, teks kecil, tanggal, warna kertas, gambar bingkai, bentuk hasil foto, nama aplikasi, footer, hitung mundur, cermin, dan waktu kembali ke awal.
- **Tetap per perangkat:** kamera, printer, ukuran kertas, hapus otomatis, folder penyimpanan, dan PIN.
- Perubahan diperiksa setiap menit di layar awal booth, tidak pernah selagi tamu difoto.
- Kalau sebuah browser sudah telanjur diatur berbeda, `/pengaturan` menanyakan mana yang dipakai.

## Bingkai dan nama aplikasi

Nama acara, warna kertas, dan gambar bingkai diatur di `/pengaturan#acara`. Nama aplikasi diatur di `/pengaturan#umum`, tampil di judul jendela dan di atas nama acara pada layar tamu. Teks footer diatur di tempat yang sama, tampil di bawah semua layar, dan tidak tercetak di foto.

Gambar bingkai berupa PNG dengan lubang transparan untuk foto: strip 900 x 2700 piksel dengan 4 lubang bersusun ke bawah, foto tunggal 2700 x 1800 piksel dengan 1 lubang. Posisi foto mengikuti lubangnya. Kalau lubangnya tidak terbaca, foto memakai posisi standar dan halaman pengaturan memberi tahu saat gambar dipasang.

## Bentuk hasil foto

Diatur di `/pengaturan#acara`, bagian **Hasil untuk tamu**.

- **Strip 4 foto dan satu foto sekaligus** (bawaan). Layar awal hanya punya tombol **Mulai foto**. Tamu difoto 4 kali dan mendapat strip serta satu foto 6x4.
- **Tamu memilih strip atau satu foto.** Seperti versi sebelumnya: dua tombol di layar awal.

Dalam mode sekaligus, asal satu fotonya bisa dipilih:

- **Dipilih tamu** (bawaan). Di layar **Sudah pas?** tamu mengetuk foto favoritnya dari 4 foto strip. Kalau tidak memilih, foto pertama dipakai.
- **Foto terakhir dari strip.** Tanpa langkah tambahan.
- **Satu jepretan tambahan.** Setelah 4 foto strip, tamu difoto sekali lagi khusus untuk satu foto.

Strip dan satu foto dari sesi yang sama disimpan di satu folder sesi di Drive, di dalam folder acara. QR di layar hasil membuka folder itu, jadi tamu cukup scan sekali. Di galeri `/pengaturan#foto`, QR kedua foto itu juga menuju folder sesinya.

Pratinjau kamera memakai bagian gambar yang pasti masuk ke strip dan satu foto. Kamera berasio 3:2 seperti Canon membuat pratinjau sedikit diperbesar.

## Menyimpan ke folder pilihan

Di `/pengaturan#foto`, ketuk **Pilih folder**. Setiap foto baru lalu disalin otomatis ke folder itu, di dalam subfolder sesuai nama acara. Google Drive tidak wajib tersambung.

- Butuh Chrome atau Edge versi terbaru. Safari, iPad, dan Firefox tidak bisa.
- Browser hanya menampilkan nama folder, bukan path lengkapnya. Chrome juga menolak folder sistem seperti `C:\` atau Windows, jadi buat folder khusus untuk foto.
- Foto yang sudah ada sebelum folder dipilih tidak ikut disalin. Ambil lewat tombol **Unduh**.
- Izin folder bisa diminta lagi setelah browser ditutup. Selama belum diizinkan, foto menunggu di perangkat dan disalin setelah tombol **Izinkan folder** diketuk.

## Kamera Canon EOS M10

Statusnya uji coba. M10 terdaftar di libgphoto2 dengan dukungan jepret dan live preview, tetapi aplikasi ini belum pernah diuji dengan kamera aslinya. Pustaka browsernya, [web-gphoto2](https://github.com/GoogleChromeLabs/web-gphoto2), sudah diarsipkan pembuatnya.

1. Pakai Chrome atau Edge di Android atau komputer. iPad tidak bisa.
2. Di kamera: kualitas gambar JPEG, Wi-Fi mati, hemat daya mati.
3. Sambungkan kabel USB. Di tablet, tambahkan adaptor OTG.
4. Di `/pengaturan#kamera`, pilih **Canon lewat USB**, lalu **Pasangkan Canon**.

Di Windows, driver kamera harus diganti ke WinUSB dengan [Zadig](https://zadig.akeo.ie/). Setelah diganti, Windows tidak lagi mengenali kamera itu sebagai perangkat foto sampai drivernya dikembalikan lewat Device Manager. Coba dulu di tablet Android, karena di sana driver tidak perlu diganti.

Kalau Canon terputus saat acara, layar booth menawarkan pindah ke kamera perangkat.

## Printer

- Browser tidak bisa memeriksa printer. Penyelenggara mencentang **Printer tersambung** di `/pengaturan#cetak`. Saat dicentang, tamu melihat tombol cetak dan QR. Saat tidak, hanya QR.
- Satu lembar 4x6 inci berisi dua strip yang sama atau satu foto tunggal. Dalam mode strip dan satu foto sekaligus, satu kali tekan **Cetak 2 lembar** mengeluarkan kedua lembar itu.
- Printer yang tidak bisa cetak tanpa tepi, misalnya HP DeskJet 2700, memotong pinggir gambar. Naikkan **Tepi kosong**, atau pilih kertas A4 lalu gunting.
- Di tablet Android, dialog cetak selalu muncul.

## Sebelum acara

1. Buka booth sekali saat ada internet, supaya berkasnya tersimpan untuk dipakai offline.
2. Ambil satu sesi foto, scan QR-nya dengan HP lain, lalu coba cetak.
3. Isi nama acara. Setiap nama acara mendapat folder sendiri di Drive.
4. Kalau memakai folder pilihan, buka `/pengaturan#foto` dan pastikan izinnya masih berlaku.
5. Pasang kamera atau tablet mendatar. Bidang foto strip 4:3 dan foto tunggal 7:4, jadi backdrop mendatar pas untuk keduanya.
6. Colokkan daya tablet dan pakai mode kiosk atau screen pinning supaya tamu tidak keluar dari booth.

Jangan menghapus data situs di Chrome sebelum `/pengaturan#foto` menunjukkan 0 foto belum di Drive. Foto yang belum terunggah hanya ada di sana.

**Lupa PIN.** Tekan F12 di komputer, buka Console, jalankan `localStorage.removeItem('pb_pin')`, lalu muat ulang. Di tablet, hapus data situs lewat setelan Chrome setelah semua foto masuk Drive.

## Pengembangan

```bash
npm run dev     # http://localhost:8107 dengan muat ulang otomatis
npm test        # tes unit
npm run build   # periksa tipe lalu build ke dist/
```

| Folder | Isi |
|--------|-----|
| `src/booth` | Layar tamu |
| `src/pengaturan` | Halaman penyelenggara |
| `src/lib` | Penyimpanan, bingkai, kamera, cetak, Drive, antrean unggah |
| `server` | Izin Google dan server lokal |
| `api` | Pintu masuk Vercel Functions, meneruskan ke `server/drive.js` dan `server/pendek.js` |

Ikon aplikasi masih sementara. Ganti `public/ikon.svg`, `ikon-192.png`, dan `ikon-512.png` dengan logomu.

`public/gphoto2` disalin utuh dari paket `web-gphoto2` (LGPL-2.1-or-later) setiap build. Lisensinya ikut di folder itu.

## Hasil pemeriksaan, 21 Desember 2026

- `npm audit`: 0 kerentanan.
- `npm test`: 98 tes lolos.
- Alur tamu dan pengaturan dicoba di Chrome dengan kamera tiruan, pada 12 ukuran layar dari 390x844 sampai 1920x1080, untuk mode strip dan satu foto sekaligus maupun mode pilih. Contoh tampilannya ada di `docs/screenshots`.
- Mode sekaligus dicoba dengan Google Drive tiruan: folder sesi, QR folder, dan cetak 2 lembar dalam satu perintah.
- Google Drive dicoba dengan server tiruan, dan Canon dengan kamera simulasi. Akun Google, Canon EOS M10, printer, dan tablet yang asli belum dicoba.
