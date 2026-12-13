# TECHNICAL DESIGN DOCUMENT — BAGIAN 1
## SISTEM INFORMASI DESA - DESA CIBENDA
### Overview, Ruang Lingkup, dan Pengguna Sistem

> **v5.3 — Surat dinamis, tanda tangan, identitas desa (2026-10-16):** jenis surat data-driven (isian form, aksi data, slot TTD, kode klasifikasi), tanda tangan pihak terkait, snapshot surat saat final approve, Terapkan perubahan data oleh Kasi/Kaur, Web Push, jabatan tanpa akun yang dikelola desa, kategori berita, identitas desa dari DB. Kategori surat (`letter_categories`) dan `verification_type` sudah dihapus dari source.

| Atribut Dokumen | Keterangan |
|---|---|
| Bagian | 1 dari 5 (+ Appendix) |
| Status | v5.4 — mencerminkan state source per 2026-12-05, bukan riwayat perubahan |
| Cakupan | Latar belakang & tujuan sistem, ruang lingkup MVP, pengguna & role |
| Riwayat versi lengkap (v1–v4.2) | Lihat `TDD-06_Appendix.md` |
| Fitur Next Dev / Tahap 2 (detail lengkap) | Lihat `TDD-06_Appendix.md` |
| Dokumen terkait | `TDD-02_UseCase_Descriptions.md`, `TDD-03_Database_Schema.md`, `TDD-04_Security_NFR_Compliance.md`, `TDD-05_Roadmap_Risks_OpenQuestions.md`, OpenAPI Spec v5.3 (`openapi.yaml`), `SID-ARCH-SYS-001`, `SID-ARCH-BE-001`, `SID-ARCH-FE-001` |

> **Catatan status dokumen:** TDD ini pernah mengalami periode di mana skema sudah dipatch ke v5.0 tapi sebagian catatan status/technical debt belum ikut diperbarui (contoh: ENUM `approval_settings.approval_level`, lihat `TDD-03_Database_Schema.md`). Bagian 1–5 dokumen ini sudah dikoreksi untuk selaras dengan kode/migration yang berjalan saat ini. Jika menemukan dokumen lain (OpenAPI spec, dokumen arsitektur) yang tampak berbeda, anggap kode/migration sebagai sumber kebenaran tertinggi, baru OpenAPI spec, baru dokumen ini.

---

## 1. Latar Belakang & Tujuan Sistem

Pengelolaan administrasi surat dan data kependudukan di desa masih sering dilakukan secara manual atau menggunakan sistem yang tidak terintegrasi. Hal ini mengakibatkan proses yang lambat, rawan kehilangan data, serta sulitnya pelacakan status dokumen oleh pihak desa.

Sistem Informasi Desa (SID) dibangun sebagai platform digital terpadu yang mempermudah administrasi desa, dirancang dengan prinsip modular sehingga dapat dikembangkan secara bertahap sesuai kebutuhan.

**Tujuan Sistem**

- Menyediakan layanan dasar administrasi surat secara digital
- Memungkinkan pengelolaan data desa secara terpusat
- Membangun arsitektur yang dapat dikembangkan (scalable) sesuai kebutuhan
- Menjamin integritas data melalui mekanisme blockchain-inspired hashing (Next Dev — lihat Appendix)
- Memenuhi standar keamanan data kependudukan sesuai regulasi Indonesia (UU PDP, BSSN)
- Menyediakan halaman publik informatif untuk warga desa
- Memberikan akses layanan mandiri (self-service) bagi warga untuk mengajukan permohonan surat secara digital

---

## 2. Ruang Lingkup

Ruang lingkup ini sangat terbuka pada requirement client setelah observasi pertama.

### 2.1. MVP & Fitur Utama

Fokus utama MVP adalah fitur inti yang membentuk alur kerja administrasi surat.

**Table 1 - Fitur Utama (MVP)**

| Fitur | Deskripsi | Output |
|---|---|---|
| Input Surat (form dinamis) | Warga/pejabat mengajukan surat untuk dirinya. Data pemohon diambil dari data kependudukan akun. Isian form, berkas, dan saksi mengikuti definisi jenis surat (`form_fields`) dan divalidasi server. | Surat masuk tahap RT, atau menunggu persetujuan saksi lebih dulu |
| Persetujuan Saksi | Tidak ada TTD digital. Saksi warga desa ber-akun diminta persetujuannya (disetujui dengan kata sandi), tanpa akun diverifikasi RT, di luar data penduduk dicatat manual. Penolak dapat memblokir pemohon; penolakan berulang dibatasi. Surat ditandatangani dan distempel basah di kantor desa setelah terbit. | Surat baru masuk approval setelah semua saksi terisi |
| Approval Surat (Category + Flow Dinamis) | Flow aktif dikonfigurasi lewat data. Alur bawaan: RT lalu Kepala Desa/Sekdes pada step final yang sama; Sekdes dapat memutuskan step `kepala_desa`. RW hanya menerima FYI setelah RT approve. Kasi/Kaur menerima notifikasi setelah final approval dan membaca/mengunduh surat sesuai `assigned_role`; bukan approver. Flow baru hanya menerima posisi `rt` dan `kepala_desa`, step final wajib `kepala_desa`. Penolakan di tahap mana pun terminal. | Status dan aktor aktual tercatat di approval serta log sistem |
| Status Tracking | Melihat perkembangan status surat secara real-time | - |
| Terapkan Perubahan Data | Jenis surat ber-`data_action` (mis. Penguburan → nonaktifkan data almarhum; Kelahiran → tambah data anak) diterapkan Kasi/Kaur sesuai `assigned_role` setelah final approve, dengan koreksi bila perlu dan pop up daftar perubahan (lama → baru) sebelum disimpan. | Data kependudukan diperbarui + jejak audit |
| Layanan Kependudukan (F01–F10) | Formulir Disdukcapil hasil konversi Excel (F-1.01, F-1.02, F-1.03, F-1.04, F-1.05, F-1.06, F-1.07, F-2.01, F-2.03, F-2.04, F-2.10, surat pernyataan Pendatang): tanpa nomor surat dan tanpa TTD Kepala Desa, formulir pendukung terbit bersyarat menurut jawaban form, Surat Kuasa F-1.07 bila diurus orang lain. Pihak terkait (saksi, pasangan, kepala KK tujuan, penerima kuasa) diminta persetujuannya. Pemohon mengunggah hasil Disdukcapil di surat yang sama, Kasi Pemerintahan memverifikasi, lalu Terapkan. | Formulir PDF, hasil terverifikasi, data warga/KK diperbarui |
| Pendataan CPMI (F11) | Layanan tanpa surat (`produces_letter = false`): warga calon pekerja migran mengisi data diri (dari data penduduk), pendidikan, penanggung jawab, perusahaan & negara tujuan, dan 10 dokumen; setelah RT dan Kepala Desa/Sekdes menyetujui, data tersimpan satu baris per keberangkatan. Form berikutnya terisi dari pendataan sebelumnya. | Data CPMI (menu petugas & Profil warga), tanpa PDF |
| Download Surat | Surat approved diunduh sebagai PDF on-demand dari **snapshot** yang dibekukan saat final approve (template, kop desa, nama Kepala Desa saat itu), tanpa TTD dan stempel; surat asli ber-TTD & stempel basah diambil di kantor desa. Pemohon dapat mempratinjau/mengunduh setelah surat terbit. Nomor surat `{kode klasifikasi}/{urut}/Des/{bulan Romawi}/{tahun}`. Dokumen pendukung (bila ada) dapat diunduh terpisah. Semua PDF dapat diunduh/dipratinjau di kertas A4 atau F4 (halaman diskalakan utuh). | File PDF |

### 2.2. Fitur Pendukung SID

- **Dashboard per role:**
  - Warga: status surat yang diajukan
  - RT: daftar surat wilayah yang menunggu keputusan
  - Staf SIDUTama:
    - Manajemen User, Role & Jabatan (officials + organisasi non-struktural desa)
    - Manajemen Data Warga (manual input, import Excel)
    - Kelola Peraturan Desa
    - Kelola Info Desa dan Berita Desa
    - Kelola Struktur Wilayah (Dusun/RW/RT)
    - Kelola Setting Deadline Approval per tahap
    - Kelola Data Organisasi Desa (BPD, LPM, Karang Taruna, PKK: slot tetap Ketua dan Wakil Ketua, anggota dinamis, dengan foto), daftar pekerjaan desa, dan survei sosio-ekonomi per KK
    - Kelola jenis jabatan desa tanpa akun, kategori berita, identitas & tampilan desa (logo, foto beranda, kop surat)
    - Aktivasi akun & ganti foto warga bila jenjang RT/RW/Kadus kosong, aktivasi manual NIK yang diblokir, persetujuan lupa kata sandi tanpa email
    - Pemeriksaan Pengajuan Data penduduk dari warga yang belum terdata (bersama Kasi Pemerintahan)
    - Log Aktivitas (data penduduk, surat, tindakan akun, lainnya), Pelanggan Notifikasi (perangkat Web Push), menu Integrasi (Cimart, SIGAP) dan peringatan bencana SIGAP
    - Data Usaha Warga (dari SKU A01) dan Data CPMI (dari F11), baca saja
  - RW: daftar surat yang lewat FYI (read-only — RW bukan approver)
  - Kepala Desa / Sekretaris Desa: daftar surat di step aktif `kepala_desa` dengan status `pending`/`in_progress`; keduanya dapat memutuskan dengan first-action-wins
  - Kasi Pemerintahan / Kaur TU & Umum: daftar surat yang sudah `approved` sesuai `assigned_role`; unduh dan Terapkan perubahan data, membaca daftar warga; bukan approver
- Halaman Publik (beranda dengan statistik terhitung, profil desa dengan perangkat desa, berita berkategori, info surat, peraturan desa, hubungi kami), di-cache per desa
- Registrasi Akun Warga (self-service: NIK warga desa + kata sandi + foto wajah dari kamera; pendaftar langsung bisa login dengan akses terbatas, hanya notifikasi dan status pendaftarannya, dan mendapat akses penuh setelah disetujui petugas wilayah: RT, lalu RW, Kepala Dusun, atau Staf SIDUTama bila jenjang di bawahnya kosong; keputusan dikirim sebagai notifikasi, pendaftar yang ditolak mengajukan ulang dari aplikasi). Ganti foto profil warga memakai jenjang yang sama. Lupa kata sandi: tautan email, atau NIK + tanggal lahir yang disetujui Staf SIDUTama; kata sandi baru tidak boleh sama dengan yang lama
- Pengajuan Data Penduduk (halaman publik tanpa login): warga yang belum terdata mengajukan datanya per orang atau satu KK dengan foto KK, KTP, dan wajah; diperiksa Staf SIDUTama atau Kasi Pemerintahan, disetujui = KK dan warga masuk data induk; status dipantau dengan kode `PD-XXXX-XXXX`
- Penyaring isian: teks di semua form ditolak bila mengandung kata kasar atau emoji (toast peringatan)
- Integrasi pihak ketiga lewat API bertoken client: Cimart (pendaftaran pedagang dari Data Usaha Warga) dan SIGAP (peringatan bencana, bar merah di halaman publik + notifikasi ke semua akun desa)
- Sistem Notifikasi in-app (database) dan **Web Push** (PWA) dengan chain approval dinamis; penandaan overdue berdasarkan deadline aktif; pengingat approval terjadwal `reminder_hours` sebelum deadline. Notifikasi email status surat: **Belum diimplementasi** (lihat audit docs)

> Jabatan struktural Kadus tetap ada di `officials.position`. Kadus tidak memiliki dashboard approval, tetapi dashboard read-only menampilkan surat di dusunnya yang sudah melewati tahap RT.

### 2.3. Out of Scope (MVP)

- Pembuatan tipe surat baru oleh Staf SIDUTama, WYSIWYG template editor, dan CRUD isian form oleh Staf SIDUTama — lihat Appendix (Next Dev Paket 1). Isian form dinamis (`form_fields`) sudah ada, tetapi didefinisikan developer via seeder.
- Portal warga self-service dengan pengajuan surat via WhatsApp Bot terintegrasi (Planned Expansion)
- Validasi integritas data Blockchain-inspired hashing — lihat Appendix (Next Dev Paket 2)
- Aset Desa & Keuangan Desa — lihat Appendix (Tahap 2)
- Full accounting / APBDes (pencatatan yang ada saat ini sederhana, bukan APBDes) — Tahap 2
- Integrasi blockchain penuh (Ethereum / Hyperledger) — Future Expansion
- Integrasi Dukcapil / sinkronisasi data kependudukan — Future Expansion (integrasi yang sudah ada hanya Cimart dan SIGAP, lihat 2.2)
- Fitur AI (klasifikasi surat, generate surat, smart search) — Future Expansion
- Data Kelayakan Bantuan Sosial (`citizen_aid_eligibility`, `citizen_aid_history`, `aid_programs`) — lihat Appendix (Next Dev / Tahap 2); belum ada use case terkait bansos/DTKS yang dirumuskan

---

## 3. Pengguna Sistem & Role

Sistem mendefinisikan sembilan role dengan hak akses yang berbeda. Seluruh role diimplementasikan pada tahap MVP.

**Table 2 - Pengguna dan Role**

| Role | Akses & Kewenangan | Status |
|---|---|---|
| Staf SIDUTama (kode role `staf_sid`, label "Staf {nama aplikasi}" mengikuti `SID_APP_NAME`; default Staf SIDUTama) | 1. Login dengan username<br>2. CRUD data warga (citizens) manual + excel, KK, sosio-ekonomi, katalog pekerjaan<br>3. Promote/demote/rotate jabatan (berakun maupun tanpa akun; foto wajib, dapat diganti/dihapus), cari calon via NIK, kelola jenis jabatan tanpa akun<br>4. Reset password sementara, serta ganti/hapus foto profil akun warga di desanya<br>5. Kelola profil desa (identitas, kop surat, logo, foto beranda), berita & kategori berita<br>6. Kelola struktur wilayah, setting deadline, peraturan, organisasi desa; ubah masa berlaku/penugasan/status jenis surat; lihat flow (read-only)<br>7. Hanya satu akun aktif per desa; diganti lewat rotasi (boleh oleh dirinya sendiri, lalu ia kembali menjadi warga). Tampil di grup staf Profil Desa publik<br>8. Full visibility seluruh surat di desanya (bukan cadangan Terapkan); notifikasi saat surat tertahan karena RT atau Kasi/Kaur kosong<br>9. Pemegang terakhir aktivasi akun & ganti foto warga; aktivasi manual NIK diblokir; setujui/tolak lupa kata sandi tanpa email<br>10. Periksa Pengajuan Data penduduk (setujui/tolak)<br>11. Log Aktivitas, Pelanggan Notifikasi, Integrasi, Data Usaha Warga & Data CPMI | ✅ MVP |
| Kepala Desa | 1. Login<br>2. Approver aktif pada tahap final; resolve berbasis posisi dalam desanya<br>3. Dashboard surat menunggu keputusan, kecuali surat yang diajukan sendiri. Surat yang ia ajukan melewati RT dan diputus Sekdes<br>4. Nama Kepala Desa aktif saat final approve tercetak di surat (dibekukan di snapshot); TTD dan stempel dibubuhkan basah setelah dicetak<br>5. Membaca Data Penduduk & KK, Data Usaha Warga, dan Data CPMI seluruh desa | ✅ MVP |
| Sekretaris Desa | 1. Login<br>2. Dapat memutuskan tahap final yang sama dengan Kepala Desa (first-action-wins); surat yang ia ajukan melewati RT dan diputus Kades<br>3. Dashboard seperti Kades, tanpa surat miliknya sendiri<br>4. `approval_level` mencatat aktor sebenarnya (`sekretaris_desa`) | ✅ MVP |
| Kasi Pemerintahan | 1. Login<br>2. Menerima notifikasi setelah surat final disetujui (siap cetak / perlu Terapkan)<br>3. Melihat dan mengunduh surat selesai sesuai `assigned_role`; bukan approver<br>4. Pemegang **Layanan Kependudukan** (F01–F11 dan A11 Ahli Waris, `assigned_role = kasi_pemerintahan`; F11 tanpa verifikasi hasil maupun Terapkan; Data CPMI dan Data Usaha Warga dibaca seluruh desa seperti Data Penduduk): memverifikasi hasil dari Disdukcapil yang diunggah pemohon (terima / tolak dengan catatan), lalu Terapkan perubahan data warga/KK dengan pop up konfirmasi (termasuk surat miliknya sendiri, tercatat "oleh pemohon sendiri"); namanya tercetak sebagai petugas di F-1.02 (TTD basah)<br>5. Mengelola Data Penduduk & KK seperti Staf SIDUTama (termasuk impor Excel) dan memeriksa Pengajuan Data penduduk<br>6. Mengajukan surat untuk dirinya (Surat Saya). Kasi Pelayanan adalah jabatan tanpa akun (`official_position_types`) | ✅ MVP |
| Kaur TU dan Umum | Pemegang **Persuratan Desa** (A01–A10, A12, A13): notifikasi, surat selesai sesuai `assigned_role`, unduh, Terapkan, baca daftar warga, baca Data Usaha Warga dan Data CPMI seluruh desa (tidak bergantung pada petugas A01/F11); bukan approver | ✅ MVP |
| Kepala Dusun (Kadus) | 1. Login<br>2. Bukan approver; jabatan struktural tetap ada (`officials.position='kadus'`)<br>3. Melihat daftar/detail surat dusunnya yang sudah disetujui RT melalui endpoint bersama<br>4. Dashboard read-only FYI dan notifikasi setelah RT approve untuk dusun yang sama<br>5. Memutus aktivasi akun & ganti foto warga bila RT dan RW kosong; membaca Data Penduduk, Data Usaha Warga, dan Data CPMI dusunnya | ✅ MVP |
| RT | 1. Login<br>2. Proses surat pending di wilayahnya<br>3. Approve/reject (tahap 1)<br>4. Terima notifikasi<br>5. Pemegang pertama aktivasi akun & ganti foto warga di RT-nya (Manajemen Akun); membaca Data Penduduk, Data Usaha Warga, dan Data CPMI RT-nya | ✅ MVP |
| RW | 1. Login<br>2. **Notif only** — bukan approver, tidak bisa approve/reject/block. Murni penerima notifikasi FYI otomatis begitu RT approve, tidak tercatat sebagai approval level di tabel manapun<br>3. Terima notifikasi<br>4. Memutus aktivasi akun & ganti foto warga bila RT kosong; membaca Data Penduduk, Data Usaha Warga, dan Data CPMI RW-nya | ✅ MVP |
| Warga | 1. Register dengan NIK + password + foto wajah; username otomatis; langsung bisa login dengan akses terbatas (notifikasi dan status pendaftaran, ajukan ulang bila ditolak), akses penuh setelah disetujui petugas wilayah<br>2. Login dengan username<br>3. Setujui/tolak permintaan saksi dari warga lain, blokir pemohon<br>4. Ajukan permohonan surat (isian dinamis, berkas, saksi)<br>5. Lihat surat milik sendiri (`scope=mine` tersedia untuk semua role)<br>6. Pratinjau/download surat approved (tanpa TTD) yang belum kedaluwarsa bila ia pemohon; surat ber-TTD & stempel basah diambil di kantor desa<br>7. Aktifkan notifikasi push di perangkat<br>8. Akses halaman publik<br>9. Minta ganti foto profil dari kamera (berlaku setelah disetujui petugas wilayah); hapus foto sendiri<br>10. Usaha Saya (daftar/batal Cimart) dan Data CPMI Saya di Profil | ✅ MVP |
| Warga (Publik) | 1. Akses halaman publik (beranda, profil desa, pengumuman, bar peringatan bencana SIGAP, info jenis surat, halaman informasi PPID/Kebijakan Privasi/Aksesibilitas)<br>2. Pengajuan Data penduduk bagi yang belum terdata, dan cek statusnya<br>3. Tanpa login | ✅ MVP (read-only publik) |

> **Catatan status Kadus:** Kadus dihapus total sebagai *approver surat*, namun jabatan struktural `officials.position='kadus'` tetap eksis di sistem. Akun Kadus tetap **bisa login** dan tetap muncul sebagai aktor pasif di UC Login, Logout, Lihat Daftar Surat (hanya melihat, tanpa hak approve apapun), dan Lihat Detail Surat. Ini bukan inkonsistensi — Kadus hanya kehilangan hak approval, bukan akun sistemnya.

> **Keputusan model approval:** Sekretaris Desa dapat memutuskan pada step `kepala_desa` yang sama dengan Kepala Desa (first-action-wins). Flow baru hanya menerima step `rt` dan `kepala_desa`; step final harus `kepala_desa`.

**Table 3 - Scope Monitoring Surat per Role**

| Role | Surat Yang Bisa Dilihat |
|---|---|
| Semua role (`scope=mine`) | Surat yang diajukan oleh akun tersebut; pemohon pejabat dapat mengakses surat sendiri |
| RT | Semua surat dari warga di RT-nya, termasuk yang masih menunggu RT dan seluruh riwayat setelah approve/reject |
| RW | Surat dari warga di RW-nya yang sudah di-approve RT, termasuk semua status setelahnya (read-only) |
| Kepala Desa / Sekretaris Desa | Surat di desanya yang sudah di-approve RT atau tercatat melewati tahap RT; aksi keputusan hanya pada step aktif `kepala_desa` |
| Kasi Pemerintahan / Kaur TU | Surat berstatus `approved` di desa dan sesuai `letter_types.assigned_role`; NULL berlaku untuk keduanya |
| Staf SIDUTama | SEMUA surat di desanya sendiri — dari pending hingga rejected, termasuk yang rejected di step manapun |
| Kadus | Surat dari warga di dusunnya yang sudah di-approve RT, termasuk semua status setelahnya (read-only); juga menerima FYI untuk surat tersebut |

### 3.1. Gambaran Umum Alur Kerja (Non-Teknis)

Sistem Informasi Desa (SID) adalah sebuah platform digital berbasis web yang membantu pengelolaan administrasi surat-menyurat serta manajemen data desa. Dapat diakses melalui browser tanpa perlu instalasi aplikasi khusus.

Secara sederhana, sistem ini bekerja seperti loket pelayanan digital. Warga mendaftar sendiri dengan NIK dan foto wajah, lalu akunnya diaktifkan petugas wilayah (RT, atau RW/Kadus/Staf SIDUTama bila jenjang di bawahnya kosong). Warga dan pejabat yang akunnya terhubung dengan data kependudukan dapat mengajukan surat untuk dirinya sendiri. Flow default terdiri dari Ketua RT lalu Kepala Desa/Sekretaris Desa sebagai tahap final. RW menerima FYI surat di wilayah RW-nya dan Kadus menerima FYI surat dari dusunnya, keduanya setelah RT menyetujui. Kasi/Kaur bukan approver; mereka menerima pemberitahuan setelah surat disetujui dan dapat melihat/mengunduh surat selesai sesuai `assigned_role`.

Urutan tahap approval ditentukan data flow (`approval_flows` → `flow_steps`); saat ini setiap desa memakai satu flow bawaan (RT → Kepala Desa/Sekdes). Penolakan di tahap mana pun bersifat final (terminal). Kadus tidak terlibat dalam keputusan. Seluruh proses berlangsung digital.

Sistem melindungi data pribadi (NIK terenkripsi, berkas privat) dan mencatat setiap perubahan status surat serta perubahan data kependudukan yang berasal dari surat.

**Table 4 - Alur Sistem Kerja (Flow Default: RT → Kades/Sekdes final)**

| No. | Pelaku | Yang Dilakukan | Hasil |
|---|---|---|---|
| 1 | Warga atau pejabat | Login, memilih jenis surat, mengisi isian form dinamis, mengunggah berkas isian (bila ada), dan mengisi NIK saksi (bila ada). Akun harus aktif dan terhubung dengan citizen. | Permohonan tersimpan `pending`; `flow_id` di-snapshot |
| 2 | Sistem | Mengirim permintaan persetujuan ke saksi ber-akun. Bila masih ada saksi yang menunggu, surat menunggu (`current_step_order = 0`). | Surat belum terlihat approver |
| 2a | Pemilik NIK | Menyetujui (dengan kata sandi) atau menolak (opsional memblokir) permintaan saksi. Pemohon dapat mengganti saksi yang menolak/kedaluwarsa. | Semua saksi terisi → lanjut ke langkah 3 |
| 3 | Sistem | Menentukan tahap awal: tahap non-final milik pemohon dilewati; bila RT di wilayah pemohon kosong, surat **ditahan** di tahap RT dan Staf SIDUTama diberi tahu. | Approver tahap awal diberi notifikasi |
| 4 | RT | Memeriksa permohonan, lampiran, dan dokumen pendukung; approve/reject. | `in_progress` atau `rejected` (terminal) |
| 5 | Sistem (jika RT approve) | FYI ke RW wilayah dan Kadus dusun pemohon; notifikasi ke Kades/Sekdes dan pemohon. | RW/Kadus bukan gate |
| 6 | Kepala Desa / Sekretaris Desa | Memutuskan tahap final (first-action-wins); aktor sebenarnya tercatat. | `approved` atau `rejected` (terminal) |
| 7 | Sistem (jika final approve) | Menetapkan nomor surat per kode klasifikasi, `expires_at`, `processed_at`, membekukan snapshot render (nama Kepala Desa saat itu; tanpa TTD/stempel, dibubuhkan basah setelah dicetak). Notifikasi ke pemohon dan Kasi/Kaur sesuai `assigned_role` (siap cetak, atau perlu Terapkan). | Nomor surat dibuat satu kali (Persuratan Desa). Layanan tanpa surat (F11 CPMI): data dicatat ke Data CPMI, tanpa nomor, PDF, atau langkah 8 |
| 8 | Kasi/Kaur | Mengunduh/mencetak surat; untuk jenis surat ber-aksi data, meninjau usulan dan menekan **Terapkan** (pop up daftar perubahan untuk dikonfirmasi). Layanan Kependudukan: pemohon lebih dulu mengunggah hasil Disdukcapil, Kasi Pemerintahan menerima/menolak (pemohon unggah ulang), baru Terapkan. | Data kependudukan diperbarui; pemohon diberi tahu |
| 9 | Pemohon | Mengunduh PDF (kertas A4 atau F4) selama surat belum kedaluwarsa. | PDF dari snapshot |

> Status generik (`pending`/`in_progress`/`approved`/`rejected`) + pointer `current_step_order` (0 = menunggu persetujuan saksi). Tahap final tidak pernah dilewati; tanpa approver eligible selain pemohon, pengajuan ditolak. Kasi/Kaur bukan tahap flow.

### 3.2. Diagram Alur Sistem

⚠ Diagram tersedia di `docs/diagram/code/alur_sistem_and_arsitektur_teknis/01_Activity_AlurSistem_v6.puml`.
