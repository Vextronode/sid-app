# TECHNICAL DESIGN DOCUMENT — BAGIAN 5
## SISTEM INFORMASI DESA - DESA CIBENDA
### Roadmap, Asumsi & Risiko, Pertanyaan Terbuka, Known Constraints

| Atribut Dokumen | Keterangan |
|---|---|
| Bagian | 5 dari 5 (+ Appendix) |
| Status | v5.3 — diselaraskan ke source 2026-12-05 |
| Cakupan | Roadmap pengembangan, asumsi & risiko, pertanyaan prioritas (terjawab & belum), known technical constraints |
| Dokumen terkait | Seluruh bagian TDD 01–04, `TDD-06_Appendix.md`, OpenAPI Spec v5.3, `docs/audit-docs/AUDIT_DOCS_BELUM_DIIMPLEMENTASI.md` |

> **Cara pakai dokumen ini:** Section 3 (Pertanyaan Prioritas) adalah bagian paling penting untuk dicek berkala — status di sini bisa berubah seiring project jalan, sementara dokumen tidak selalu ikut diperbarui secara real-time. Jika ragu, cek migration/kode terlebih dulu, baru anggap dokumen ini sebagai rujukan kedua.

> **Catatan v5.3:** keputusan yang sudah terkunci sebelumnya tetap berlaku. Keputusan baru yang sudah dieksekusi di source (kategori surat dihapus, jenis surat data-driven, snapshot, tanda tangan pihak terkait, Terapkan, jabatan tanpa akun dinamis, kategori berita, Docker untuk deploy) dicatat sebagai terjawab di S3.2.

---

## 1. Roadmap Pengembangan

Roadmap ini sangat terbuka pada requirement client setelah observasi pertama.

| Tahap | Fokus | Deliverable | Prasyarat |
|---|---|---|---|
| Tahap 1 — Core System (MVP) | Register NIK + password + foto wajah dengan aktivasi petugas wilayah, login username; surat dengan isian dinamis, lampiran, tanda tangan pihak terkait; flow RT → Kades/Sekdes final (RW/Kadus FYI); snapshot & nomor surat per kode klasifikasi; Kasi/Kaur unduh & Terapkan perubahan data; PDF on-demand + dokumen pendukung; deadline & overdue; data kependudukan; jabatan berakun & tanpa akun; CMS (profil desa, berita berkategori, peraturan, organisasi); dashboard; notifikasi in-app + Web Push; cache halaman publik; Docker stack staging/produksi | Fitur MVP aktif termasuk pengingat approval terjadwal; notifikasi email dan audit akses data sensitif belum tersedia | Arsitektur dan setup project selesai, database termigrasi |
| Tahap 2 — Penguatan Integritas & Keamanan | Aset & Keuangan Desa; Kelayakan Bantuan Sosial; Redis + Laravel Horizon; backup terjadwal; hardening (force HTTPS, cookie SameSite ketat; audit akses data sensitif sudah ada lewat `identity_viewed`); benchmarking & load test | Backup terjadwal tidak diverifikasi terhadap source backend; hasil benchmarking terdokumentasi (hash chain & dynamic form **tidak** termasuk — lihat Next Dev di `TDD-06_Appendix.md`) | Tahap 1 stabil |
| Next Dev — Paket 1 | Dynamic Tipe Surat oleh Staf SIDUTama: create tipe surat baru, WYSIWYG template editor, CRUD isian form/aksi data dari UI (infrastruktur data `form_fields` dsb. sudah ada, tetapi hanya diisi developer lewat seeder) | Staf SIDUTama mandiri kelola tipe surat tanpa developer | Tahap 1 stabil — lihat detail di Appendix |
| Next Dev — Paket 2 | Blockchain-inspired hashing | Validasi integritas data surat | Tahap 1 stabil — lihat detail di Appendix |
| Tahap 3 — Pengembangan Lanjutan | WA Chatbot; cetak surat mandiri untuk Warga; integrasi API eksternal (Dukcapil); AI (opsional) | Multi-channel access, integrasi eksternal | Tahap 2 stabil, validasi kebutuhan client |

---

## 2. Asumsi & Risiko

### 2.1. Asumsi & Risiko Infrastruktur Teknis

| Asumsi | Risiko | Skenario Jika Salah | Mitigasi |
|---|---|---|---|
| Kantor desa memiliki akses internet yang stabil | SEDANG | Sistem tidak dapat diakses, data tidak bisa diinput/di-approve real-time | Desain UI toleran koneksi lambat; fitur draft offline-first (future) |
| Server deployment tersedia dengan spesifikasi minimum: 2 vCPU, 2GB RAM, 20GB SSD | TINGGI | Performa sistem degradasi; implementasi keamanan (HTTPS, fail2ban, firewall) tidak bisa diterapkan penuh | Dokumentasikan minimum server requirement sejak awal; siapkan alternatif managed hosting |
| Worker queue dijaga berjalan bila Web Push diaktifkan | SEDANG | Push tertunda (notifikasi in-app tetap) | Stack Docker: service `sid_worker` dengan `restart: unless-stopped`; panduan VPS menyediakan konfigurasi Supervisor |
| PostgreSQL tersedia dan dapat dikonfigurasi di server deployment | RENDAH | Implementasi keamanan tidak bisa diterapkan penuh | Dokumentasikan minimum requirement server; siapkan alternatif shared hosting |
| Docker dipakai untuk stack staging/produksi; development tetap manual | RENDAH | Environment dev berbeda antar mesin | `deploy/docker-compose.yml` + `docs/SETUP.md`; PHP ^8.3, PostgreSQL |
| Proxy tim di depan stack meneruskan WebSocket, dan koneksi internet desa cukup stabil untuk WebSocket | RENDAH | Realtime tidak tersambung atau sering putus | Polling cadangan otomatis (30–60 detik) dan pengambilan ulang saat tersambung kembali; realtime bisa dimatikan (`BROADCAST_CONNECTION=null`) tanpa mengubah kode. Konfigurasi proxy dikonfirmasi ke pengelola sebelum rilis |

### 2.2. Asumsi & Risiko Operasional & Sosial

| Asumsi | Risiko | Skenario Jika Salah | Mitigasi |
|---|---|---|---|
| Admin desa memiliki kemampuan dasar menggunakan aplikasi web | SEDANG | Resistensi adopsi — sistem tidak digunakan meski sudah dibangun | Rancang UI intuitif; sediakan dokumentasi pengguna dan sesi pelatihan |
| Data NIK/No KK yang diinput sudah tervalidasi secara manual oleh admin desa | RENDAH | Data NIK/No KK salah tersimpan dan terenkripsi, sulit dikoreksi | Validasi format NIK 16 digit dan format No KK di frontend & backend |
| Kepala desa mendukung implementasi dan penggunaan sistem, termasuk perannya sebagai approver aktif | SEDANG | Resistensi dari level pimpinan; surat mandek karena Kades tidak terbiasa jadi approver aktif | Sosialisasi dan demo sistem sejak awal kepada pemangku kepentingan, khususnya soal perubahan peran dari monitoring-only menjadi approver aktif |

---

## 3. Pertanyaan Prioritas

Bagian ini mendokumentasikan pertanyaan yang perlu dikonfirmasi sebelum atau selama fase pengembangan. Status diperbarui setelah masing-masing pertanyaan terjawab — baik lewat konfirmasi eksplisit dari desa/tim, maupun implisit lewat keputusan yang sudah dieksekusi di kode.

### 3.1. Validasi dengan Pihak Desa / Client

| Pertanyaan | Status | Jawaban |
|---|---|---|
| Jenis surat apa saja yang perlu dikelola di fase pertama? (SKD, SKU, SKCK, dll.) | Belum dikonfirmasi | — |
| Apakah infrastruktur server sudah tersedia, atau perlu disiapkan dari awal oleh tim? | Belum dikonfirmasi | — |
| Apakah ada sistem eksisting (manual atau digital) yang perlu dipertimbangkan untuk migrasi data? | Belum dikonfirmasi | — |
| Apakah desa manage jabatan BPD/BUMDES/LPM/Karang Taruna/PKK di app, atau statis? | Terjawab (source) | Dikelola di app oleh Staf SIDUTama untuk BPD, LPM, Karang Taruna, PKK (UC-23). BUMDES belum dikelola di UI; di halaman publik Lembaga Desa tampil "Segera hadir" |
| Apakah history jabatan organisasi non-struktural ditampilkan ke publik? | Terjawab (source) | Tidak. Halaman publik `/bpd` dan `/lembaga-desa` hanya menampilkan pemegang aktif (nama dan foto); riwayat hanya terlihat di dashboard Petugas |
| Apakah jumlah anggota BPD fix atau dinamis? | Terjawab (source) | Pimpinan tetap (satu Ketua, satu Wakil Ketua), anggota dinamis (jumlah bebas) |
| Struktur BUMDES, LPM, Karang Taruna, PKK — fix atau dinamis? | Terjawab (source) | LPM, Karang Taruna, PKK sama dengan BPD: slot tetap Ketua dan Wakil Ketua, anggota dinamis. BUMDES belum dikelola (tampil "Segera hadir") |

### 3.2. Keputusan Teknis Internal Tim

| Pertanyaan | Status | Jawaban |
|---|---|---|
| Queue driver Tahap 1 | Sudah diputuskan | `database` untuk dev, VPS, dan stack Docker (dikirim `sid_worker`). Yang diantrekan: Web Push dan job notifikasi peringatan SIGAP |
| Docker untuk deployment | Terjawab (source) | Image `sid-api` (PHP-FPM) dan `sid-web` (Nginx + SPA) dengan compose; Laravel Sail tidak dipakai |
| Apakah notifikasi email aktif di MVP atau in-app dulu? | Terjawab (source) | In-app (database) + Web Push; email status surat belum ada |
| Apakah kategori surat (`letter_categories`) dipertahankan? | Terjawab (source) | Dihapus; perilaku per jenis surat diturunkan dari kolom `letter_types` |
| Apakah `verification_type` (auto/manual/document) dipakai? | Terjawab (source) | Kolom di-drop; persyaratan dokumen dipenuhi lewat isian bertipe file pada `form_fields` |
| Bagaimana warga mengajukan perubahan data kependudukan? | Terjawab (source) | Lewat jenis surat ber-`data_action`, diterapkan Kasi/Kaur sesuai `assigned_role` (UC-26); Staf SIDUTama mengubah data lewat Data Penduduk, bukan cadangan Terapkan |
| Apa makna `produces_letter` bagi alur? | Terjawab (source, 2026-11-18) | `false` = layanan pendataan yang hasilnya data, bukan surat (F11 Pendataan CPMI): boleh aktif tanpa template, unduh/pratinjau 404, data dicatat saat final approve |
| Jenis surat mana yang membutuhkan dokumen pendukung (`supporting_template`)? | Belum diputuskan | Fitur siap, belum ada jenis surat seed yang memakainya. Slot tanda tangan digital sudah dihapus (2026-10-31) |
| Apakah register tetap memverifikasi tanggal lahir? | Terjawab (source) | Tidak. Register memakai NIK + kata sandi + foto wajah; identitas diperiksa petugas wilayah lewat foto sebelum akun aktif (UC-17, UC-30). Tanggal lahir tetap dipakai untuk lupa kata sandi tanpa email (UC-32) |
| Apakah pendaftar online boleh login sebelum disetujui? | Terjawab (source, 2026-12-01) | Ya, dengan akses terbatas: hanya data akun, notifikasi, langganan push, kanal realtime, dan status/ajukan ulang pendaftaran. NIK, data warga, KK, dan layanan tetap tertutup sampai disetujui; keputusan dikirim sebagai notifikasi |
| Bagaimana warga yang belum terdata (tidak ikut impor) masuk data penduduk? | Terjawab (source, 2026-12-01) | Lewat Pengajuan Data penduduk dari halaman publik (UC-37), diperiksa Staf SIDUTama atau Kasi Pemerintahan; disetujui = KK dan warga dibuat (`data_source = pengajuan_online`), lalu warga mendaftar akun |
| Apakah RT/RW/Kadus boleh membaca Data Usaha Warga dan Data CPMI? | Terjawab (source, 2026-12-01) | Ya, baca saja dan sebatas warga yang saat ini berdomisili di wilayahnya (`PopulationScope`). Data Usaha Warga juga dibuka untuk Kades/Sekdes (seluruh desa) |
| Bagaimana isian berisi kata kasar atau emoji ditangani? | Terjawab (source) | Ditolak di backend untuk semua form (`RejectInappropriateContent`, 422 `inappropriate_content`) dan ditampilkan sebagai toast peringatan; daftar kata di `config/content_filter.php`. Nama hewan dan "kelamin" sengaja tidak masuk daftar |
| Siapa yang mengaktifkan akun warga bila RT kosong? | Terjawab (source) | Jenjang naik saat dibaca: RW, lalu Kepala Dusun, lalu Staf SIDUTama (`AreaApprovalRouter`); dipakai juga untuk ganti foto profil |
| React via REST API atau via Inertia | Sudah diputuskan | REST API (lihat OpenAPI Spec v5.3, `SID-ARCH-FE-001`) |
| Apakah fitur rotasi jabatan organisasi non-struktural diaktifkan di UI MVP? | Terjawab (source) | Ya. Ketua/Wakil Ketua dapat diganti, dipromosikan dari anggota, diturunkan jadi anggota, atau dikosongkan; rotasi tetap dapat dimatikan per slot dengan `is_active=false` |
| Apakah Staf SIDUTama boleh lebih dari satu? | Terjawab (source) | Tidak. Peran `staf_sid` (tampil "Staf {nama aplikasi}") hanya satu per desa; pergantian lewat rotasi, termasuk oleh staf itu sendiri. Bila staf lupa kata sandi, server dapat menjalankan `php artisan staf-sid:recover --username=...` (kata sandi sementara, wajib ganti saat login, sesi lama dicabut, tercatat) |
| Apakah Sekdes ikut menjadi approver tahap final yang sama dengan Kades? | **Sudah diputuskan (K7/K13)** | Ya. Kades dan Sekdes saling menggantikan pada tahap final; pemohon Kades diputuskan Sekdes dan sebaliknya. |
| Apakah `assigned_role` menjadi penentu akses Kasi/Kaur? | **Sudah diputuskan (K8/A9/A10)** | Ya. Kasi/Kaur bukan approver; `assigned_role` menentukan akses surat selesai, dan NULL berlaku untuk kedua role. |
| Apa definisi periode untuk `household_income_range`? | Belum diputuskan | Field mengacu pada penghasilan rumah tangga; periode belum ditetapkan. |
| Bagaimana data sosio-ekonomi untuk warga tanpa KK? | Belum diputuskan | Perilaku saat ini tidak menyediakan record sosio-ekonomi pada tingkat individu. |
| Apakah `family_socioeconomics` perlu dienkripsi? | Belum diputuskan | Belum menggunakan cast enkripsi. |
| Apa isi lengkap daftar pekerjaan awal dan bagaimana import memetakan nama pekerjaan ke ID? | Belum diputuskan / ditunda | Seeder awal berisi tiga pekerjaan; pemetaan nama saat import belum dilakukan. |
| Apakah kolom legacy `officials.stamp_img` akan dihapus? | Diputuskan (2026-10-31) | Dihapus bersama `villages.stamp_img` dan `officials.signature_img`; stempel & TTD dibubuhkan basah. |
| Apakah kolom legacy `letters.purpose` dan `letters.notes` dihapus? | Belum diputuskan | Pengajuan baru selalu NULL; kolom dipertahankan untuk data lama |
| Bagaimana daftar pekerjaan per desa ditentukan? | Terjawab | Pekerjaan baku disimpan per desa di `occupations`. PDF tidak memuat stempel digital (dibubuhkan basah). |
| Apakah sosio-ekonomi dicatat pada individu atau keluarga? | Terjawab | Dicatat per KK di `family_socioeconomics`; tidak ada penghasilan individu. |
| ~~Konsistensi ENUM `approval_settings.approval_level` terhadap `letter_approvals.approval_level`~~ | **✅ Selesai / Closed** | Sudah diselaraskan — ENUM `approval_settings.approval_level` menggunakan 5 nilai yang sama dengan `letter_approvals.approval_level` (`rt`, `kepala_desa`, `sekretaris_desa`, `kasi_pemerintahan`, `kaur_tu_umum`), dikonfirmasi dari migration project yang berjalan. Riwayat koreksi status ini ada di `TDD-06_Appendix.md`. |

---

## 4. Known Technical Constraints

Bagian ini mendokumentasikan keterbatasan teknis yang sudah dapat diprediksi sebelum development dimulai, beserta solusi yang telah dirancang.

| Constraint | Dampak | Solusi |
|---|---|---|
| Kolom AES-256 tidak bisa di-index langsung | Query by NIK/No KK tidak bisa pakai index | Dual-column: encrypted + hash untuk indexing (`nik_hash`, `no_kk_hash`) |
| Queue worker untuk Web Push | Push tertunda bila worker mati (in-app tetap jalan karena sinkron) | Supervisor (VPS) atau service `sid_worker` (Docker); pantau `lib.sh ps`/`logs sid_worker`, `queue:failed`; Horizon di Tahap 2 |
| `APP_KEY` tidak boleh berubah di production | Semua data terenkripsi tidak bisa didekripsi | Simpan `APP_KEY` di tempat aman; jangan pernah regenerate di prod |
| `on_behalf_of` nullable di MVP | Warga submit sendiri di MVP, kolom selalu NULL | Kolom tetap ada untuk future use case di mana petugas mungkin perlu input atas nama warga tertentu |
| Tabel `officials` sebaiknya punya minimal 1 RT aktif per wilayah | Gate approval bergantung pada RT aktif; resolver tidak melakukan fallback broadcast jika RT tidak ditemukan | Validasi konfigurasi dan pantau wilayah tanpa RT aktif; keputusan approval tetap membutuhkan pejabat RT |
| Redis belum dipakai | Queue, cache, dan session di database; Reverb hanya satu instance (tanpa scaling) | Cukup untuk traffic desa; switch lewat `.env`. Scaling Reverb horizontal butuh Redis (`REVERB_SCALING_ENABLED`) |
| Realtime bergantung pada `sid_reverb`, `sid_worker`, dan proxy WebSocket | Bila salah satunya mati, sinyal tidak sampai | Frontend kembali polling; pantau `lib.sh logs sid_reverb` dan `queue:failed` (`BroadcastEvent`); smoke test memperingatkan bila handshake `/app/` gagal |
| Event loop bawaan Reverb (`stream_select`) dibatasi ±1.024 file terbuka | Koneksi WebSocket serentak di atas ±1.000 tidak bisa dilayani | `REVERB_APP_MAX_CONNECTIONS=900`, sisanya polling; bila perlu lebih, pasang ext-uv di image `sid-api` |
| Reverb tidak mengirim ulang event yang terlewat | Perubahan selama koneksi putus tidak tersinyalkan | Query realtime diambil ulang saat tersambung kembali; polling pengaman tiap 5 menit selama tersambung |
| Entrypoint Docker tidak menjalankan migrate/seed | Deploy baru membutuhkan langkah manual | Ikuti `deploy/scripts/*` dan README bagian B |
| Struktur jenis surat (template, isian, aksi data, flow) diisi developer via seeder | Staf SIDUTama tidak bisa mandiri menambah/mengubah jenis surat | Petugas menghubungi developer; Petugas hanya mengatur masa berlaku, kategori (menentukan Kasi/Kaur), status aktif (UC-21) |
| Snapshot/PDF membutuhkan Kepala Desa aktif | Surat approved lama tanpa snapshot tidak dapat diunduh (404) selama jabatan Kades kosong | Pastikan Kades selalu ditetapkan; snapshot dibuat saat final approve bila Kades ada |
| Surat ditahan bila RT di wilayah pemohon kosong | Surat menunggu sampai RT ditetapkan | Staf SIDUTama dinotifikasi; RT baru langsung diberi tahu |
| Web Push butuh pasangan kunci VAPID di backend | Tanpa kunci push nonaktif (notifikasi in-app tetap) | Frontend membaca kunci publik saat runtime (`GET /api/push-subscriptions/config`); cukup isi `VAPID_*` di env backend / `deploy/sid.env` |
| Optimasi gambar butuh ekstensi GD (WebP) | Tanpa dukungan, berkas disimpan apa adanya/fallback | Pasang `gd` dengan WebP di image PHP |
| Cache halaman publik 10 menit | Perubahan via SQL langsung (tanpa event model) tidak menggugurkan cache | Ubah data lewat aplikasi, atau tunggu TTL |
| Tipe surat dengan `template=NULL` tidak bisa dipakai warga | Warga tidak bisa submit surat yang belum ada template, kecuali layanan tanpa surat (`produces_letter = false`) | Guard di backend (`LetterType::isReady`) + badge "Draft" di admin page |
| Pengingat approval bergantung pada proses scheduler | Bila `schedule:work` (service `sid_scheduler`) mati, pengingat tidak terkirim; surat tetap ditandai overdue | Pantau `sid_scheduler` (`lib.sh ps`/`logs`); jalankan manual `php artisan approvals:send-reminders` bila perlu |
| PDF on-demand: generate setiap klik | Slight latency saat download | Acceptable trade-off — tidak signifikan untuk traffic desa kecil |
| Hanya satu Staf SIDUTama (`staf_sid`) per desa | Bila satu-satunya staf terkunci atau lupa password, tidak ada akun lain yang dapat mengelola sistem | Pergantian rutin lewat rotasi; bootstrap awal `staf-sid:first`; lupa kata sandi dipulihkan lewat `staf-sid:recover` di server (butuh akses server). Bila pemegang jabatan sudah tidak ada sama sekali, tetap perlu langkah manual |
| Blockchain-inspired hashing dikeluarkan dari MVP | Integritas data surat belum tervalidasi di MVP | Detail lengkap dicatat di `TDD-06_Appendix.md` untuk implementasi Next Dev Paket 2 |
| Keputusan bersamaan oleh Kades dan Sekdes | Kedua user memproses tahap final yang sama hampir bersamaan | Aplikasi menerapkan first-action-wins; keputusan aktual actor tersimpan pada approval. |
| `assigned_role` mengatur akses Kasi/Kaur | Salah konfigurasi dapat membuka akses role yang tidak dituju | Policy dan repository memfilter surat selesai memakai nilai `assigned_role`; NULL berarti kedua role. |
| Desa baru memerlukan referensi pekerjaan awal | Dropdown pekerjaan kosong bila seed tidak dijalankan | Jalankan seeder pekerjaan untuk setiap desa baru. |
| Kecocokan desa antara `citizens` dan `occupations` hanya dijaga di aplikasi | Referensi lintas desa dapat tersimpan bila validasi terlewati | Validasi desa pada service saat assign pekerjaan. |
| ID pekerjaan berbeda antar desa | Analisis lintas desa tidak dapat membandingkan ID langsung | Bandingkan nama/normalisasi, atau buat pemetaan lintas desa jika kelak dibutuhkan. |
| Warga pindah desa dengan `occupation_id` terisi | Pekerjaan dapat menunjuk ke katalog desa lama | Kosongkan atau ganti `occupation_id` sesuai katalog desa tujuan saat pindah. |
| Nama pekerjaan dapat berubah | Surat approved memakai snapshot (template, kop, nama Kepala Desa dibekukan), sedangkan data pemohon (nama, NIK, alamat) tetap dari kolom surat | Snapshot tidak membekukan pekerjaan warga |
| Lampiran & hasil instansi bersifat private | FE tidak dapat menautkan path langsung | Gunakan endpoint terproteksi |
| Aktivasi akun bergantung pada pejabat wilayah | Pendaftaran menumpuk bila RT/RW/Kadus tidak memeriksa | Notifikasi ke pemegang; jenjang naik otomatis ke Staf SIDUTama bila jenjang di bawahnya kosong (bukan bila tidak aktif memeriksa) |
| Token klaim lupa sandi hanya di browser pengaju | Ganti perangkat/bersihkan data browser = tidak bisa menyelesaikan | Ajukan ulang (permintaan lama otomatis digantikan) |
| Pengajuan data penduduk diperiksa manual oleh Staf SIDUTama/Kasi | Antrean menumpuk bila tidak diperiksa; data tidak dicocokkan otomatis dengan Dukcapil | Notifikasi + sinyal realtime ke pemeriksa; status bisa dipantau pengaju dengan kode `PD-XXXX-XXXX` + No KK dari perangkat mana pun |
| Penyaring kata kasar berbasis daftar kata | Kata baru atau ejaan yang tidak dinormalkan lolos; kata wajar yang kebetulan ada di daftar ditolak | Daftar dan akhiran di `config/content_filter.php` dapat diubah tanpa ubah kode; dicocokkan per kata utuh, bukan potongan |
| Penskalaan PDF A4/F4 memakai setasign/fpdi + fpdf | Dependensi tambahan; hasil diskalakan (F4 → A4 ±90%) bukan tata letak ulang | Tata letak dan jumlah halaman tetap; pilihan default kertas bawaan dokumen |
| Surat terbit tanpa TTD/stempel digital | Pemohon tetap harus datang ke kantor desa untuk surat sah | Notifikasi & Surat Saya menjelaskan bahwa surat ber-TTD & stempel basah diambil di kantor desa |
| ~~`approval_settings.approval_level` ENUM belum diselaraskan dengan `letter_approvals.approval_level`~~ | — | **Sudah tidak berlaku** — ENUM sudah diselaraskan. Lihat Section 3.2 dan `TDD-06_Appendix.md` |
