# TECHNICAL DESIGN DOCUMENT — BAGIAN 2
## SISTEM INFORMASI DESA - DESA CIBENDA
### Use Case Descriptions

| Atribut Dokumen | Keterangan |
|---|---|
| Bagian | 2 dari 5 (+ Appendix) |
| Status | v5.3 — diselaraskan ke source 2026-12-05 |
| Cakupan | Deskripsi seluruh Use Case aktif (UC-01 s/d UC-37, kecuali yang dipindah ke Appendix) |
| UC Next Dev / Tahap 2 (UC-07, UC-11, UC-12, UC-13) | Lihat `TDD-06_Appendix.md` |
| Dokumen terkait | `TDD-01_Overview_Scope_Roles.md`, `TDD-03_Database_Schema.md`, OpenAPI Spec v5.3 |

> **v5.3:** UC-03 (form dinamis & penanda tangan), UC-04a/04c (surat ditahan, snapshot, notifikasi Terapkan), UC-05/06/08, UC-09 (paginasi), UC-14 (jabatan tanpa akun, foto, reset TTD), UC-16/18/19 (identitas desa, kategori berita), UC-17 (tanggal lahir), UC-21 (field yang dapat diubah) diperbarui. UC baru: **UC-25** Kelola Tanda Tangan & Permintaan Tanda Tangan, **UC-26** Terapkan Perubahan Data Kependudukan dari Surat.

> **2026-10-31:** TTD digital dihapus. UC-03 tanpa slot TTD, UC-05 pratinjau pemohon setelah terbit dan satu format unduh, UC-14 tanpa upload TTD Kades & reset TTD, UC-18 tanpa stempel, UC-25 menjadi Persetujuan Saksi.

> **Pembaruan 2026-10-18:** UC-16 (bar pengumuman di semua halaman publik, sambutan Kepala Desa, kontak telepon/email yang bisa disalin, Peraturan Desa sebagai section Profil Desa, halaman informasi aktif di produksi, BUMDesa/APBDes "Segera hadir") dan UC-18 (titik kantor berupa koordinat, sambutan Kepala Desa) diperbarui. UC baru: **UC-27** Kelola Pengumuman Beranda, **UC-28** Kelola Halaman Informasi.

> **Pembaruan 2026-10-25:** UC baru **UC-29** Unggah dan Verifikasi Hasil dari Instansi (formulir Layanan Kependudukan).

> **Pembaruan 2026-11-19:** UC-17 (register tanpa tanggal lahir, foto wajah, akun aktif setelah disetujui), UC-03 (layanan tanpa surat, opsi select bersyarat), dan UC-08 (pilihan kertas A4/F4) diperbarui. UC baru: **UC-30** Aktivasi Akun Warga, **UC-31** Permintaan Ganti Foto Profil, **UC-32** Lupa Kata Sandi tanpa Email, **UC-33** Pendataan CPMI & Data CPMI, **UC-34** Data Usaha Warga & Pendaftaran Cimart, **UC-35** Peringatan Bencana SIGAP & Integrasi Pihak Ketiga, **UC-36** Pantau Pelanggan Notifikasi & Log Aktivitas.

> **Pembaruan 2026-12-05:** UC-01 (akses terbatas pendaftar online), UC-17 (langsung login dengan akses terbatas, ajukan ulang), UC-30 (notifikasi keputusan ke pendaftar), UC-32 (kata sandi baru tidak boleh sama dengan yang lama), UC-33/UC-34 (Data CPMI dan Data Usaha Warga untuk RT/RW/Kadus sebatas wilayah, Data Usaha juga Kades/Sekdes), UC-36 (tab Lainnya) diperbarui. UC baru: **UC-37** Pengajuan Data Penduduk. Semua isian teks ditolak bila berisi kata kasar atau emoji (422 `inappropriate_content`).

> **Pembaruan 2026-12-13:** UC-33/UC-34: Data CPMI dan Data Usaha Warga dibaca peran yang sama dengan Data Penduduk; Kasi Pemerintahan dan Kaur TU & Umum membaca keduanya seluruh desa, tidak lagi bergantung pada petugas jenis surat A01/F11.

> Kontrak endpoint ada di OpenAPI Spec v5.3 — dokumen ini fokus pada alur bisnis. Hal yang pernah tertulis tetapi belum ada di source dicatat di `docs/audit-docs/AUDIT_DOCS_BELUM_DIIMPLEMENTASI.md`.

---

## Ringkasan Use Case

Sistem ini mendefinisikan **35 Use Case aktif**. Total UC yang pernah didefinisikan — termasuk yang dipindah keluar MVP tetapi nomornya dipertahankan — adalah **39 UC**.

| Kategori | Jumlah | Daftar |
|---|---|---|
| ✅ Aktif | 35 UC | UC-01, 02, 03, 04a (+ sub-flow notif RW/Kadus), 04c, 04d, 05, 06, 08, 09, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37 |
| ❌ Non-MVP (nomor dipertahankan, lihat Appendix) | 4 UC | UC-07, UC-11, UC-12, UC-13 |
| **Total** | **39 UC** | — |

> UC-10 sudah terintegrasi ke UC-03. UC-04b (RW Approval) dan UC-04c versi lama (Kadus Approval) sudah dihapus total — perannya digantikan sub-flow notifikasi pasif (dalam UC-04a) dan UC-04c versi baru (Kades/Sekdes Approval).

---

## UC-01: Login

| Field | Keterangan |
|---|---|
| Use Case ID | UC-01 |
| Nama | Login |
| Aktor | Seluruh pengguna terdaftar |
| Pre-condition | User belum terautentikasi, memiliki akun aktif di sistem |
| Post-condition | User berhasil masuk; session aktif via HttpOnly cookie (Sanctum) |

Main Flow:
1. User membuka halaman login
2. User memasukkan username dan password
3. Sistem memvalidasi format input
4. Sistem memverifikasi kredensial ke database
5. Sistem membuat session token (Sanctum cookie)
6. Sistem membuat sesi cookie Sanctum dan mengembalikan profil user termasuk role, official aktif, dan `must_change_password`
7. Jika `must_change_password=true`, endpoint yang dilindungi mengembalikan 403 berkode `password_change_required` sampai password diganti

Alternative Flow:
- 3a. 5 percobaan gagal per kombinasi `username|IP` → login dikunci 1 jam (RateLimiter)
- 4a. Kredensial salah → pesan error; percobaan gagal dicatat ke log aplikasi (`Log::warning('Failed login attempt')` beserta username, IP, user agent)
- 4b. Akun nonaktif karena pendaftaran online yang masih menunggu, atau ditolak tetapi NIK belum diblokir → login berhasil dengan **akses terbatas**: `GET /api/user` memuat `account_verification` (tanpa `nik` dan `citizen`), aplikasi hanya menampilkan halaman status verifikasi dan notifikasi; endpoint lain 403 `account_unverified` (UC-17, UC-30)
- 4c. Akun nonaktif lain (dinonaktifkan staf, atau NIK diblokir setelah ditolak 3 kali) → login ditolak; pesan "Akun tidak aktif, hubungi administrator" atau, untuk NIK diblokir, arahan datang ke kantor desa

---

## UC-02: Logout

| Field | Keterangan |
|---|---|
| Use Case ID | UC-02 |
| Nama | Logout |
| Aktor | Sama seperti UC-01 |
| Pre-condition | User sudah login dan session aktif |
| Post-condition | Session dihapus, user diarahkan ke halaman login |

Main Flow:
1. User menekan tombol Logout
2. Sistem menghapus token Sanctum dari sisi server
3. Sistem menghapus HttpOnly cookie dari browser
4. Frontend membersihkan cache data dan mengarahkan user ke beranda/halaman login

> Pencatatan event logout ke audit log **belum diimplementasi** (lihat audit docs).

---

## UC-03: Input Permohonan Surat

| Field | Keterangan |
|---|---|
| Use Case ID | UC-03 |
| Nama | Input Permohonan Surat |
| Aktor | Pengguna aktif dengan `citizen_id` (warga, atau pejabat untuk dirinya) |
| Pre-condition | Login, akun aktif dan terhubung ke citizen; jenis surat aktif milik desanya (ber-template, atau layanan tanpa surat `produces_letter = false` seperti F11). Tidak perlu TTD akun (TTD dibubuhkan basah setelah surat terbit) |
| Post-condition | Surat `pending` tersimpan dengan `flow_id` di-snapshot; `current_step_order` = 0 (menunggu persetujuan saksi) atau step actionable pertama |

Main Flow:
1. Pemohon membuka "Ajukan Surat" dan memilih jenis surat (aktif, desa yang sama, dan ber-template atau `produces_letter = false`).
2. Frontend membangun form dari `letter_types.form_fields` (text, textarea, date, number, nik, select, file, occupation, repeater, family_members, dst.). Isian ber-`section` dikelompokkan per bagian; opsi `select` ber-`visible_when` hanya tampil bila syaratnya terpenuhi (mis. Suami/Istri sesuai jenis kelamin dan status kawin pemohon). Form F11 terisi awal dari pendataan CPMI sebelumnya (UC-33).
3. Data pemohon (nama, NIK, alamat) diambil otomatis dari citizen akun; `purpose` dan `notes` tidak lagi diisi (keperluan menjadi isian bila diperlukan jenis surat).
4. Pemohon mengisi isian, mengunggah berkas isian bertipe file (PDF/JPG/PNG, atau JPG/PNG bila `accept: image`; maks 2 MB), dan mengisi NIK saksi bila jenis surat memintanya.
   - Bila jenis surat punya `handwritten_forms` (mis. A12 Izin Keramaian/Kegiatan), ringkasan jenis surat menampilkan tombol **Unduh** per formulir (`GET /letter-types/{id}/forms/{key}?download=1`). PDF memuat identitas pemohon dari data penduduk; pemohon mencetak, melengkapi isian dan tanda tangan basah (A12: daftar warga sekitar 2 lembar beserta Ketua RT/RW dan Kepala Dusun, serta pernyataan bermaterai 10.000), lalu mengunggah fotonya di isian file yang sesuai.
5. Server memvalidasi isian terhadap definisi jenis surat (isian tak dikenal ditolak; tipe, wajib, dan opsi bersyarat diperiksa).
6. Dalam `DB::transaction()` sistem:
   - menyimpan surat (`status = pending`, `submitted_at`, `flow_id` snapshot, NIK terenkripsi + hash) dan log "Permohonan surat dibuat";
   - menyimpan berkas isian ke disk privat (`letter_attachments`, kind `field`);
   - mencatat saksi (isian NIK ber-`witness`): warga desa ber-akun → permintaan persetujuan (`pending`, kedaluwarsa 3 hari, notifikasi `signature_requested`); warga desa tanpa akun → `rt_check` (diverifikasi RT); di luar data penduduk → `manual`. Tidak ada TTD digital.
7. Bila masih ada saksi yang menunggu → `current_step_order = 0` + log "Menunggu persetujuan saksi"; surat belum terlihat approver. Setelah semua saksi terisi (UC-25), langkah 8 dijalankan otomatis.
8. Sistem memilih tahap awal: tahap non-final yang semua pejabat eligible-nya adalah pemohon dilewati (log), dan pemohon Kades/Sekdes selalu melewati tahap RT; surat yang langsung di tahap desa berstatus `in_progress`. Bila RT wilayah pemohon **kosong**, surat ditahan di step RT (log "Surat ditahan…") dan Staf SIDUTama menerima notifikasi `approver_vacant`; bila tahap final tidak punya approver selain pemohon (Kades saat Sekdes kosong, atau sebaliknya), surat ditahan di tahap final dengan notifikasi yang sama.
9. Sistem membuat placeholder `letter_approvals` untuk step aktif (deadline dari `approval_settings`) dan mengirim notifikasi `pending` ke approver.
10. Respons 201 berisi detail surat.

Alternative Flow:
- 5a. Validasi gagal → 422 per field; tidak ada data/berkas tersimpan.
- 6b. NIK saksi = NIK pemohon, pemohon diblokir pemilik NIK, atau sudah 3× ditolak NIK itu dalam 24 jam → 422 dengan pesan seragam ("tidak dapat dikirim saat ini").
- 6c. Kegagalan di tengah transaksi → berkas yang sudah tertulis dihapus.
- 4a. Unduh formulir isi tangan oleh akun tanpa data penduduk → 403; jenis surat desa lain, tidak aktif, atau `key` tidak ada → 404.
- 4b. Isian tanggal ber-`upcoming` (mis. tanggal kegiatan A12) sebelum hari ini → 422.
- 5b. Opsi `select` yang syarat `visible_when`-nya tidak terpenuhi jawaban form → 422.
- 8a. Jika tahap RT dilewati, RW dan Kadus tidak menerima FYI.

---

## UC-04a: RT Approval / Rejection Surat (Tahap 1, Berbasis Wilayah)

| Field | Keterangan |
|---|---|
| Use Case ID | UC-04a |
| Nama | RT Approval / Rejection Surat |
| Aktor | RT |
| Pre-condition | RT sudah login; ada surat di wilayahnya yang menunggu tahap RT (`pending` atau `in_progress`) |
| Post-condition | Status surat berubah (`in_progress` / `rejected`), log tercatat, notifikasi terkirim |

Main Flow:
1. RT membuka daftar seluruh surat dari wilayahnya (berpaginasi); keputusan hanya tersedia untuk surat yang step aktifnya masih RT
2. RT membuka detail permohonan
3. RT memeriksa data pemohon, isian form, lampiran, status saksi, dan dokumen pendukung (bila ada)
4. RT memilih tindakan: Setujui atau Tolak
5. RT mengisi catatan keputusan (wajib jika menolak)
6. Sistem memvalidasi bahwa RT berwenang atas wilayah surat ini (via OfficialService, cek `rt_id`)
7. Sistem memproses dalam `DB::transaction()`:
   - Jika SETUJUI: perbarui placeholder approval step RT dengan aktor/aksi; pindahkan `current_step_order` ke step berikutnya, set `status = in_progress`, dan buat placeholder approval berikutnya beserta deadline
   - Jika TOLAK: perbarui placeholder approval RT; set `status = rejected`, `rejected_at_step` = step RT, isi `processed_at` (terminal)
   - INSERT ke `letter_status_logs` (old: pending, new: in_progress/rejected, actor_id, IP)
8. Jika approve pada tahap RT: sistem mengirim FYI ke RW (`rt_approved_rw_fyi`) dan Kadus (`rt_approved_kadus_fyi`) sesuai wilayah pemohon, notifikasi ke approver berikutnya dan ke pemohon (`rt_approved`); tidak ada FYI jika tahap RT dilewati
9. Jika reject: notifikasi `rt_rejected` ke pemohon (TERMINAL)
10. Sistem menampilkan konfirmasi keputusan ke RT

Authorization:
- Hanya RT yang `rt_id`-nya sesuai dengan wilayah warga pemohon yang boleh approve; RT tidak dapat memutuskan surat miliknya sendiri
- Surat yang ditahan karena RT kosong menunggu sampai Staf SIDUTama menetapkan RT (UC-14); RT baru langsung menerima notifikasi surat yang menunggunya
- 5a. RT memilih Tolak tanpa catatan → sistem meminta catatan wajib diisi

### Sub-flow: Notifikasi RW (Side-Effect, Non-Blocking)

RW tidak memiliki use case approval sendiri. Sub-flow berikut adalah bagian dari efek samping UC-04a, bukan aksi user:

1. RT approve surat (di UC-04a)
2. Sistem resolve RW wilayah warga (via `rts.rw_id`) secara paralel/independen
3. Sistem dispatch notifikasi FYI ke RW — murni pemberitahuan, tidak ada tombol approve/reject/block apapun di sisi RW
4. Secara bersamaan (**tidak menunggu** aksi RW), sistem langsung lanjut resolve approver berikutnya (Kepala Desa/Sekretaris Desa) dan dispatch notifikasi ke mereka
5. RW dapat melihat riwayat notifikasi yang pernah diterima di dashboard-nya (read-only, lihat UC-15)

Catatan Penting:
- RW **tidak pernah** tercatat sebagai `approval_level` di tabel `letter_approvals`
- RW **tidak memblokir** alur surat — surat langsung lanjut ke step berikutnya begitu RT approve
- Jika pejabat RW aktif tidak ditemukan, notifikasi FYI dilewati; tidak ada fallback broadcast dan proses approval tetap berjalan.
- Kadus aktif pada `citizen.hamlet_id` menerima FYI non-blocking untuk surat dari dusunnya; Kadus tidak menjadi approver dan tidak dibuatkan row `letter_approvals`. Jika Kadus aktif tidak ditemukan, notifikasi dilewati.

---

## UC-04c: Kepala Desa / Sekretaris Desa Approval / Rejection Surat

| Field | Keterangan |
|---|---|
| Use Case ID | UC-04c |
| Nama | Keputusan Final Kepala Desa / Sekretaris Desa |
| Aktor | Kepala Desa ATAU Sekretaris Desa (saling menggantikan, first-action-wins) |
| Pre-condition | User sudah login sebagai `kepala_desa` atau `sekretaris_desa`; ada surat berstatus `pending`/`in_progress` dengan `current_step_order` menunjuk ke step `approver_position = 'kepala_desa'` |
| Post-condition | Tahap final mengubah `letters.status` menjadi `approved` atau `rejected`; approval mencatat aktor sebenarnya |

Main Flow:
1. Kades/Sekdes membuka daftar surat yang menunggu keputusan tahap final
2. User membuka detail dan memeriksa riwayat keputusan sebelumnya
3. User memilih Setujui/Tolak, isi catatan jika menolak
4. Sistem mengunci row surat di dalam transaksi dan memeriksa ulang status serta step aktif `kepala_desa`; keputusan kedua ditolak dengan 409.
5. Sistem memperbarui placeholder `letter_approvals` untuk step aktif dengan aktor, level, aksi, dan catatan keputusan.
6. Jika SETUJUI pada step final: status `approved`, `letter_number` = `{classification_code}/{NNN}/Des/{bulan Romawi}/{tahun}` (counter per desa + kode klasifikasi + tahun), `expires_at` dari `validity_days`, `processed_at`; lalu **snapshot render** dibekukan (`letters.snapshot`, `signed_by_official_id` = Kepala Desa aktif, juga bila Sekdes yang menyetujui). Jenis surat dengan `issues_letter_number = false` tidak diberi nomor, dan `signed_by_village_head = false` membekukan snapshot tanpa penanda tangan (formulir Layanan Kependudukan).
7. Jika TOLAK: status jadi `rejected`, `rejected_at_step` dicatat (TERMINAL), notifikasi `kepala_desa_rejected`.
8. Notifikasi `letter_approved_final` ke pemohon; Kasi/Kaur sesuai `assigned_role` menerima `letter_needs_fulfillment` (jenis surat ber-`data_action`, lanjut UC-26) atau `letter_ready_for_print`.

Catatan:
1. Keputusan Kades/Sekdes memakai row lock (`lockForUpdate`) di dalam transaksi; keputusan pertama yang berhasil diproses menang dan request berikutnya ditolak dengan 409.
2. Step flow baru hanya memakai posisi `rt` dan `kepala_desa`; Sekdes bertindak sebagai pengganti Kades pada step `kepala_desa` yang sama (first-action-wins).

---

## UC-04d: Notifikasi dan Unduh Surat oleh Kasi/Kaur

Kasi/Kaur bukan approver. Setelah tahap final disetujui, role Kasi/Kaur terkait menerima notifikasi dan dapat membaca/mengunduh surat selesai melalui endpoint daftar/detail surat bersama. Tidak ada endpoint keputusan untuk Kasi/Kaur.

| Field | Keterangan |
|---|---|
| Use Case ID | UC-04d |
| Nama | Notifikasi dan Unduh Surat oleh Kasi/Kaur |
| Aktor | Kasi Pemerintahan atau Kaur TU & Umum sesuai `letter_types.assigned_role` |
| Pre-condition | Kasi/Kaur sudah login; surat berstatus `approved` dan role sesuai assignment (NULL berlaku bagi keduanya) |
| Post-condition | Surat dapat dibaca/diunduh tanpa mengubah approval atau statusnya |

Main Flow:
1. Setelah final approve, sistem memilih penerima Kasi/Kaur dari `letter_types.assigned_role`; nilai NULL berarti kedua role.
2. Kasi/Kaur membuka daftar surat selesai sesuai assignment.
3. Kasi/Kaur membaca detail dan mengunduh PDF bila diperlukan.
4. Bila surat menandai `needs_fulfillment`, Kasi/Kaur menjalankan UC-26 (Terapkan).

Authorization:
- Hanya surat approved di desanya sesuai assignment dapat diakses Kasi/Kaur
- Tidak tersedia aksi approve/reject bagi Kasi/Kaur

---

## UC-05: Lihat Daftar Surat

| Field | Keterangan |
|---|---|
| Use Case ID | UC-05 |
| Nama | Lihat Daftar Surat |
| Aktor | Warga, RT, RW, Kadus, Kasi Pemerintahan, Kaur TU & Umum, Staf SIDUTama, Kepala Desa, Sekretaris Desa |
| Pre-condition | User sudah login |
| Post-condition | Daftar surat berpaginasi sesuai scope role dan filter |

Main Flow:
1. User membuka menu Daftar Surat (atau "Surat Saya" dengan `scope=mine`).
2. Backend menerapkan scope role:
    - Warga / `scope=mine`: surat yang diajukan sendiri
    - RT: semua surat warga di RT-nya
    - RW / Kadus: surat di wilayah RW / dusunnya yang sudah di-approve RT (read-only)
    - Kepala Desa / Sekretaris Desa: surat di desanya yang sudah di-approve RT atau melewati tahap RT
    - Kasi/Kaur: surat `approved` sesuai `letter_types.assigned_role` (NULL = keduanya)
    - Staf SIDUTama: semua surat di desanya
3. Filter: status, jenis surat, rentang tanggal (`from`/`to` atau `submitted_from`/`submitted_to` dengan zona waktu klien), pencarian (nama pemohon, nomor surat, nama warga), nama pemohon; paginasi `page`/`per_page` (default 20, maks 100).
4. Sistem menampilkan nomor surat, pemohon, jenis, status, tahap aktif, tanggal, badge overdue (`is_overdue` dihitung saat dimuat), penanda "menunggu persetujuan saksi" dan "perlu diterapkan".
5. Kartu ringkasan dashboard memakai `GET /letters/summary` (total, per status, overdue, per jenis, per periode hari/minggu/bulan) atas scope yang sama.

---

## UC-06: Lihat Detail & Status Surat

| Field | Keterangan |
|---|---|
| Use Case ID | UC-06 |
| Nama | Lihat Detail & Status Surat |
| Aktor | Warga, RT, RW, Kadus (read-only), Kasi Pemerintahan, Kaur TU & Umum, Staf SIDUTama, Kepala Desa, Sekretaris Desa |
| Pre-condition | User sudah login, surat sudah ada di sistem |
| Post-condition | Sistem menampilkan detail surat dan seluruh riwayat perubahan status |

Main Flow:
1. User memilih surat dari daftar
2. Sistem mengambil data surat beserta relasi (`letter_type`, `statusLogs`, `approvals`, `attachments`, `signatures`, `flow.steps`); otorisasi LetterPolicy::view
3. Sistem menampilkan:
   - Detail data pemohon (nama, NIK ter-mask, keperluan)
   - Status terkini dengan badge warna (`pending` / `in_progress` / `approved` / `rejected`) — detail "sedang di step mana" dilihat dari `current_step_order` + JOIN ke `flow_steps`
   - Indikator tahap RT / Kades-Sekdes / selesai (RW hanya FYI; Kasi/Kaur bukan tahap flow)
   - Informasi approval RT (jika sudah diproses RT)
   - Informasi notifikasi FYI RW (jika sudah dikirim)
   - Timeline riwayat: setiap perubahan status + timestamp + aktor + catatan + IP
   - Badge 'overdue' jika deadline terlewati
   - Informasi approval Kades/Sekdes (jika sudah diproses)
   - Isian form (`payload`), lampiran (dibuka lewat endpoint terproteksi), status tiap saksi
   - Tombol dokumen pendukung bila `has_supporting_document`
4. Jika status = `approved`, popup detail menampilkan pratinjau surat (canvas di dalam popup, tanpa tombol unduh/cetak browser) dan tombol **Unduh** (satu format, tanpa TTD dan stempel) dengan petunjuk mengambil surat ber-TTD & stempel basah di kantor desa, disertai keterangan "Berlaku sampai {tanggal}" bila `expires_at` terisi. Bila `is_expired`, pratinjau diganti keterangan kedaluwarsa, tombol unduh nonaktif, dan badge "Kedaluwarsa" muncul; surat hanya tersimpan sebagai riwayat. Sebelum terbit, pemohon tidak dapat mempratinjau (403 "Pratinjau surat tersedia setelah surat terbit."); area dokumen menjelaskan status (sedang diproses/ditolak). Backend menolak unduh **dan preview** oleh pemohon (role apa pun) jika `expires_at` telah lewat; role lain mengikuti LetterPolicy::download/view.
5. Bila `awaiting_signatures`, pemohon dapat mengganti saksi yang menolak/kedaluwarsa (UC-25).

---

## UC-08: Download Surat (PDF On-Demand)

| Field | Keterangan |
|---|---|
| Use Case ID | UC-08 |
| Nama | Download Surat (PDF On-Demand) |
| Aktor | Pemohon surat (role apa pun), Staf SIDUTama, approver berwenang, Kasi/Kaur sesuai assignment |
| Pre-condition | User sudah login, surat sudah berstatus `approved` |
| Post-condition | File PDF ter-download (digenerate on-demand, tidak disimpan di server) |

Main Flow:
1. User membuka detail surat berstatus `approved`
2. User menekan tombol "Download Surat PDF"
3. Backend melakukan pengecekan:
   - Jika user adalah pemohon (`submitted_by = user.id`): cek `expires_at` tanpa membedakan role
   - Kasi/Kaur hanya dapat mengakses surat approved yang sesuai `assigned_role`
4. Sistem mengambil konteks render dari **`letters.snapshot`** (dibekukan saat final approve: template, definisi isian, kop & identitas desa, nama Kepala Desa penanda tangan, tanggal terbit). Surat approved lama tanpa snapshot dibekukan saat unduhan pertama.
5. Sistem mengganti placeholder: nomor surat, data pemohon, kop desa, isian form (diformat: tanggal, rupiah + terbilang, pilihan), nama penanda tangan slot (`nama_ttd_{slot}`); nilai teks di-escape.
6. PDF tidak memuat gambar tanda tangan maupun stempel: ruang tanda tangan kosong, nama penanda tangan tetap tercetak. Surat resmi adalah cetakan yang ditandatangani dan distempel basah di kantor desa dan diambil pemohon di sana; unduhan adalah salinan tanpa TTD.
7. `barryvdh/laravel-dompdf` generate PDF di kertas bawaan dokumen (`paper_size` / `documents[].paper`, A4 atau F4); binary dikirim langsung (tidak disimpan).
8. Pengguna memilih kertas di menu unduh/pratinjau (A4 | F4, bawaan F4; `?paper=`). Bila berbeda dari kertas bawaan, tiap halaman diskalakan utuh ke kertas pilihan (skala seragam, di tengah; jumlah halaman tetap) dan nama berkas diberi akhiran kertas (`surat-{id}-f4.pdf`). Berlaku juga untuk dokumen pendukung dan formulir isi tangan.

Alternative Flow:
- 3a. Status bukan `approved` → tombol Download tidak muncul; pratinjau juga tidak tersedia bagi pemohon (403 dari `GET /letters/{id}/preview`), sedangkan pejabat yang memutus tetap dapat mem-preview
- 3b. Pemohon dengan `expires_at` sudah lewat → 403, apa pun role pemohon (berlaku juga untuk `GET /letters/{id}/preview`); di UI tombol tampil nonaktif. Staf SIDUTama, Kades/Sekdes, dan Kasi/Kaur yang berwenang tetap dapat mengunduh untuk arsip.
- 3d. Layanan tanpa surat (`produces_letter = false`, F11) → 404; rincian pengajuan tampil sebagai daftar isian, dan hasilnya dibaca di Data CPMI (UC-33).
- 8a. Nilai `paper` selain `a4`/`f4` → 422.
- 3c. `validity_days` jenis surat diubah Petugas (UC-21) → hanya berlaku untuk surat yang final approve setelahnya; `expires_at` surat yang sudah terbit tidak berubah.

**Alasan struktural:** PDF tidak disimpan, tetapi isi surat approved dibekukan lewat snapshot sehingga penggantian Kepala Desa, perubahan template, atau perubahan data warga tidak mengubah surat yang sudah terbit.

**Sub-flow - Dokumen Pendukung:** bila jenis surat memiliki `supporting_template`, siapa pun yang berhak melihat surat dapat mempratinjau/mengunduh dokumen pendukung (mis. surat pernyataan) yang digenerate dari isian, dengan ruang TTD kosong untuk TTD basah.

---

## UC-09: Kelola Data Warga (CRUD Citizens)

| Field | Keterangan |
|---|---|
| Use Case ID | UC-09 |
| Nama | Kelola Data Warga (CRUD Citizens) |
| Aktor | Staf SIDUTama (kelola); Kasi Pemerintahan & Kaur TU & Umum hanya melihat daftar |
| Pre-condition | Staf SIDUTama sudah login |
| Post-condition | Data warga berhasil dibuat / diupdate di tabel `citizens` |

**Main Flow - Tambah Warga:**
1. Staf SIDUTama membuka menu "Data Warga"
2. Petugas memilih "Tambah Warga Baru"
3. Petugas mengisi form:
   - NIK (16 digit numerik), nama lengkap, tempat & tanggal lahir
   - Jenis kelamin, alamat, `rt_id`, `hamlet_id`
   - Status perkawinan, `occupation_id` (pilihan dari daftar pekerjaan desa), agama, pendidikan terakhir, `domicile_status`, `current_domicile`
   - `blood_type`, `residency_type` (lokal/pendatang), `origin_region` (jika pendatang)
   - `father_id`/`father_name_text` (pilih dari data warga terdaftar atau isi teks bebas jika tidak terdaftar), `mother_id`/`mother_name_text` (sama)
   - `family_id` (pilih dari dropdown KK yang sudah ada, atau buat KK baru via sub-flow Kelola Data Keluarga), `family_role`
4. Sistem memvalidasi: format NIK 16 digit numerik wajib, keunikan NIK (generate SHA-256 dari NIK → cek `nik_hash`)
5. Sistem menyimpan: `nik` (dienkripsi AES-256), `nik_hash` (SHA-256 plaintext, untuk indexing), `address` (disimpan sebagai teks; model tidak memberi cast enkripsi)
6. Sistem menampilkan konfirmasi "Data warga berhasil disimpan"

**Main Flow - Edit Warga:**
1. Petugas membuka data warga dari daftar → pilih "Edit"
2. Petugas mengubah field yang diperlukan (kecuali NIK — tidak bisa diubah)
3. Sistem menyimpan perubahan

**Main Flow - Lihat & Cari Warga:**
1. Petugas (atau Kasi/Kaur, read-only) membuka menu "Data Warga"
2. Daftar berpaginasi di database (default 20, maks 100 per halaman); dapat dicari berdasarkan nama (case-insensitive) dan difilter bertingkat per Dusun, RW, dan RT (`hamlet_id`, `rw_id`, `rt_id`; RW dan Dusun dibaca lewat RT warga)
3. Sistem menampilkan daftar dengan: nama, NIK ter-mask, wilayah, pekerjaan, KK, status; `total` = jumlah seluruh hasil

> Pencarian berdasarkan NIK pada daftar warga belum diimplementasi (lihat audit docs).

**Catatan perubahan data lewat surat:** perubahan tertentu yang diajukan warga (mis. meninggal dunia, kelahiran anak) masuk lewat jenis surat ber-`data_action` dan diterapkan Kasi/Kaur/Petugas di UC-26; aturan nilainya sama dengan form data warga ini.

**Riwayat perubahan (S-05):** setiap tambah/ubah/hapus warga dan KK, impor Excel, serta survei sosio-ekonomi KK tercatat di activity log (aktor, field yang berubah, nilai lama → baru; NIK, No KK, dan alamat KK disamarkan). Petugas melihatnya di menu **Log Aktivitas** (`/admin/log-aktivitas`), tab *Data Warga & KK*, termasuk data yang sudah dihapus; ikon riwayat di tiap baris warga/KK membuka log yang sudah difilter ke data tersebut. Tab *Surat* pada halaman yang sama menampilkan seluruh perubahan status surat desa (`letter_status_logs`).

**Main Flow - Import Excel:**
1. Petugas memilih "Import Data Warga dari Excel"
2. Petugas upload file Excel (.xlsx / .csv) sesuai template yang disediakan
3. Sistem memvalidasi format file dan header kolom
4. Sistem memproses via `maatwebsite/excel`: validasi per baris (format NIK, duplikat) — **bukan all-or-nothing**, baris gagal di-skip tanpa membatalkan baris valid lainnya; kolom pekerjaan lama belum diproses dan pemetaan nama ke `occupation_id` ditunda
5. Sistem menyimpan data yang valid, skip baris yang error
6. Sistem menampilkan ringkasan: jumlah berhasil, jumlah error beserta detail per baris

Alternative Flow:
- NIK sudah terdaftar → error "NIK sudah ada dalam database warga"
- Format NIK salah → error "NIK harus 16 digit angka"

**Catatan Alur Update KTP/KK:** Staf SIDUTama sifatnya asesor/pencatat administratif, bukan penerbit resmi (penerbitan tetap di Kecamatan/Dukcapil). UC-09 adalah tempat Staf SIDUTama mencatat ulang data yang sudah resmi berubah di Kecamatan — murni pencatatan administratif desa, **bukan** proses penerbitan, **tidak perlu approval flow apapun**, cukup CRUD biasa.

**Main Flow - Kelola Data Keluarga (KK):**
- Staf SIDUTama buka menu "Data Keluarga (KK)"
- Tambah KK baru: input `no_kk`, `family_address`, pilih `rt_id`/`hamlet_id`
- Tambah anggota ke KK: pilih/buat citizen, set `family_role`, FK ke `family_id`
- Sistem otomatis validasi: hanya 1 `family_role='kepala_keluarga'` per `family_id` aktif

**Sub-flow - Kelola Data Sosio-Ekonomi Keluarga:**
- Staf SIDUTama membuka satu data KK dan melihat status survei.
- Petugas mengisi atau memperbarui `household_income_range` dan atribut sosio-ekonomi keluarga lainnya melalui survei per KK.
- Sistem mengisi `surveyed_by` dan `surveyed_at` dari Petugas yang login dan waktu request.
- Survei ulang menimpa data sebelumnya; KK tanpa record berarti belum disurvei.
- Data penghasilan adalah tingkat rumah tangga; periode penghasilan belum ditetapkan. KK tanpa anggota/warga terhubung juga tidak memiliki record terpisah di tingkat individu.

**Sub-flow - Kelola Daftar Pekerjaan Desa:**
- Staf SIDUTama menambah, mengubah nama/urutan, atau menonaktifkan pekerjaan untuk desanya.
- Form warga memilih pekerjaan aktif dari katalog desa melalui `occupation_id`; pekerjaan desa lain dan pekerjaan nonaktif tidak dapat dipilih.
- Pekerjaan yang masih digunakan warga tidak dapat dihapus (HTTP 409); Petugas disarankan menonaktifkannya.

---

## UC-14: Kelola User & Role

| Field | Keterangan |
|---|---|
| Use Case ID | UC-14 |
| Nama | Kelola User & Role |
| Aktor | Staf SIDUTama |
| Pre-condition | Staf SIDUTama sudah login |
| Post-condition | Akun/jabatan diperbarui atau password sementara diterbitkan sesuai operasi |

Main Flow:
1. Instalasi baru memakai CLI `sid:install`: membuat desa satu-satunya, data acuannya, dan Staf SIDUTama pertama (wilayah Dusun/RW/RT staf opsional; tanpa itu RT staf kosong dan dilengkapi dari Kelola Wilayah). Untuk desa yang sudah ada tanpa staf aktif, CLI `staf-sid:first --nik=...` mencari citizen; jika belum ada, Petugas awal memasukkan data wajib citizen (desa otomatis desa satu-satunya, RT opsional). Command membuat atau menggunakan citizen, membuat atau mempromosikan akun, lalu membuat jabatan Staf SIDUTama dalam satu transaksi. Username otomatis dan password sementara acak ditampilkan sekali; akun wajib menggantinya saat login pertama. Demote dan reset password selanjutnya dilakukan Petugas melalui dashboard.
2. Staf SIDUTama menjalankan promote, demote, rotate, update non-sensitif, toggle status, atau reset password melalui endpoint yang sesuai.
3. Promote menghubungkan akun warga aktif dengan citizen ke jabatan/wilayah valid; demote dan rotate mengubah akun serta official secara transaksional.
4. Reset password hanya untuk akun non-Staf SIDUTama selain diri sendiri; password acak 12 karakter ditandai `must_change_password=true` dan hanya ditampilkan sekali.
5. Perubahan jabatan dicatat pada audit activitylog.

**Sub-flow - Penetapan pejabat (promote) & rotasi:**
- Petugas mencari calon lewat NIK (`POST /officials/candidates/lookup`); sistem menilai kelayakan (warga aktif, belum menjabat; jabatan berakun mensyaratkan akun warga aktif).
- Jabatan **berakun** (Kepala Desa, Sekdes, RT, RW, Kadus, Kasi Pemerintahan, Kaur TU & Umum, Staf SIDUTama) ditetapkan ke akun warga dan mengubah `users.role`. Jabatan **tanpa akun** (jenis dari `official_position_types`) ditetapkan ke data warga tanpa mengubah role.
- Foto pejabat **wajib** (PNG/JPG/WebP maks 5 MB, disk publik, tampil di Profil Desa); dapat diganti tanpa rotasi lewat `POST /officials/{official}/photo` dan dihapus lewat `DELETE /officials/{official}/photo` (Profil Desa lalu menampilkan placeholder).
- Jabatan satu-pemegang per wilayah ditolak 409 bila sudah terisi. Semua jabatan berakun satu-pemegang, termasuk Staf SIDUTama (`staf_sid`) yang hanya satu per desa.
- Rotasi: pengganti mengikuti jenis jabatan lama (akun atau data warga), posisi & wilayah disalin. Berlaku juga untuk `staf_sid`, termasuk staf yang merotasi dirinya sendiri: ia langsung menjadi warga dan FE memindahkannya ke dashboard warga tanpa menunggu logout.
- Halaman Pejabat Desa memisahkan pejabat ke empat tabel: Perangkat Desa (Kades, Sekdes, Kasi, Kaur, staf), Kepala Dusun, Ketua RW, dan Ketua RT.

**Sub-flow - Foto Profil Akun Warga:**
- Akun berperan `warga` mengunggah, mengganti, atau menghapus foto profilnya sendiri di halaman Profil (`POST`/`DELETE /profile/photo`).
- Staf SIDUTama dapat mengganti atau menghapus foto akun warga di desanya dari Manajemen User (`POST`/`DELETE /users/{user}/photo`).
- Selama akun menjabat, foto yang dipakai adalah foto pejabat (`officials.photo_img`) yang hanya diatur Staf SIDUTama: jalur mandiri ditolak 403, jalur Petugas untuk akun itu ditolak 422. Setelah kembali menjadi warga, foto akun (`users.photo_img`) dipakai dan dapat diubah lagi.
- Foto tampil di samping nama akun pada header semua dashboard; bila kosong, tampil avatar default.

**Sub-flow - Peran berubah saat sesi masih terbuka:**
- Sesi tidak diputus saat peran berubah, tetapi role dibaca dari DB setiap request: endpoint peran lama ditolak 403 `code: role_forbidden`.
- FE memeriksa ulang akun saat menerima kode itu; bila perannya memang berubah, pengguna dialihkan ke dashboard peran baru.

**Sub-flow - Kelola Jenis Jabatan Tanpa Akun:**
- Petugas menambah jenis jabatan (kode dibuat otomatis dari label dan tidak dapat diubah), mengubah label/urutan/satu-pemegang/aktif, atau menghapus.
- Menonaktifkan ditolak selama masih dijabat; menjadi satu-pemegang ditolak bila dijabat lebih dari 1 orang; hapus ditolak bila pernah dipakai (nonaktifkan saja).

Alternative Flow:
- NIK calon tidak ditemukan di desa → 404; calon tidak memenuhi syarat → `eligible: false` beserta alasan
- Guard: Staf SIDUTama (`staf_sid`, hanya satu per desa) tidak bisa menonaktifkan atau menurunkan dirinya sendiri, dan `staf_sid` aktif tidak boleh kosong. Penggantinya lewat rotasi (boleh dilakukan staf itu sendiri); setelah rotasi ia langsung menjadi warga

> Meski Kadus tetap dicantumkan dalam daftar jabatan yang dikelola di UC-14, Kadus tidak lagi punya relevansi terhadap `flow_steps.approver_position`.

---

## UC-15: Lihat Dashboard & Statistik

| Field | Keterangan |
|---|---|
| Use Case ID | UC-15 |
| Nama | Lihat Dashboard & Statistik |
| Aktor | Warga, RT, RW, Kadus, Kasi Pemerintahan, Kaur TU & Umum, Staf SIDUTama, Kepala Desa, Sekretaris Desa |
| Pre-condition | User sudah login |
| Post-condition | Sistem menampilkan dashboard sesuai role |

Main Flow:
1. User login → sistem otomatis menampilkan dashboard
2. Sistem mengambil dan menampilkan data sesuai role:

**Dashboard Warga:** Daftar surat yang pernah diajukan beserta status terkini, indikator visual tahap (RT / Kades-Sekdes / selesai; RW hanya FYI dan Kasi/Kaur bukan tahap approval), notifikasi belum dibaca.

**Dashboard RT:** Jumlah surat wilayah (total pending, sudah diproses), daftar surat yang menunggu keputusan RT, notifikasi belum dibaca.

**Dashboard RW:** Bukan "daftar surat menunggu approval" — melainkan "daftar surat yang lewat FYI", read-only, tanpa tombol approve/reject. RW hanya melihat riwayat notifikasi yang pernah diterima.

**Dashboard Kadus:** Daftar read-only surat di dusunnya yang telah disetujui RT (`fyi_letters`) dan jumlah notifikasi belum dibaca; Kadus bukan approver.

**Dashboard Staf SIDUTama:** Jumlah warga terdaftar, full visibility semua surat (termasuk rejected), jabatan lewat masa dan jabatan berakhir dalam 30 hari (`id`, posisi, nama pejabat, `term_ends_at`), notifikasi belum dibaca.

**Dashboard Kasi/Kaur:** `{role, total_surat_selesai, completed_letters, unread_notifications_count}`; maksimum 20 surat approved terbaru sesuai `assigned_role`, tanpa aksi keputusan.

**Dashboard Kepala Desa / Sekretaris Desa:** Menampilkan surat yang menunggu tahap final, dengan surat milik user dikecualikan.

**Kartu ringkasan:** semua role memakai `GET /letters/summary` (total, per status, overdue, per jenis, per periode) atas scope daftar suratnya. Statistik gender (`/dashboard/gender-stats`) dan grafik surat mingguan (`/dashboard/letter-stats`) tersedia per scope wilayah.

> Daftar dan detail surat Kadus memakai endpoint bersama. Scope wilayah dibatasi ke dusun pejabat aktif dan hanya mencakup surat yang sudah disetujui RT; `scope=mine` juga tersedia.

---

## UC-16: Lihat Halaman Publik (Tanpa Login)

| Field | Keterangan |
|---|---|
| Use Case ID | UC-16 |
| Nama | Lihat Halaman Publik |
| Aktor | Pengunjung (tanpa login) |
| Pre-condition | Pengunjung mengakses URL sistem melalui browser |
| Post-condition | Pengunjung dapat melihat informasi publik desa |

Main Flow:
1. Pengunjung membuka URL sistem
2. Sistem menampilkan halaman beranda sebagai landing page (tanpa memerlukan login)
3. Pengunjung dapat mengakses:
   - Beranda — identitas desa (logo, foto beranda), 5 berita terbaru, statistik publik (jenis surat aktif, jumlah warga aktif, jumlah dusun aktif), sambutan Kepala Desa (hanya bila diisi), dan kontak: telepon & email kantor (diklik untuk disalin), jam layanan, alamat dengan link "Buka di peta" ke Google Maps (dari titik koordinat kantor)
   - Pengumuman — bar di bawah header yang menempel di **semua** halaman publik selama pengumuman masih tayang (UC-27); "Baca selengkapnya" membuka isi dan link
   - Profil Desa — sejarah (foto di samping teks), visi misi, luas wilayah, statistik, **Peraturan Desa** (section `#peraturan-desa`; `/peraturan-desa` diarahkan ke sana), perangkat desa (Kepala Desa, Sekdes, grup Kasi/Kaur/Staf termasuk slot kosong dan Staf SIDUTama di urutan terakhir, Kepala Dusun per dusun) dengan foto
   - BPD (`/bpd`) dan Lembaga Desa (`/lembaga-desa`, tab LPM/Karang Taruna/PKK tersimpan di `?lembaga=`; BUMDesa tampil "Segera hadir" dan tidak bisa dipilih) — bagan Ketua, Wakil Ketua, dan Anggota dengan foto; diakses dari dropdown "Tentang Desa" (Transparansi APBDes tampil "Segera hadir")
   - Berita — berita yang sudah dipublikasikan beserta kategorinya (10 per halaman)
   - Info Jenis Surat — daftar jenis surat yang tersedia beserta persyaratannya
   - Halaman informasi — Kebijakan Privasi, Aksesibilitas, PPID (link di footer). Teks baku dari aplikasi; bagian khas desa dari UC-28 dan identitas desa. Isian yang belum diisi tampil sebagai penanda kuning `[...]`; telepon/email bisa disalin
   - Hubungi Kami — nomor WA dari `officials` dengan `position IN ('kasi_pemerintahan', 'kaur_tu_umum')` yang `is_active=true`
4. Semua konten halaman publik hanya dapat dibaca (read-only)

Notes:
- Konten diambil dari `villages`, `news` (`is_published = true`), `letter_types` (aktif ber-template), `village_regulations`, `officials` aktif, anggota aktif `village_org_members`, `announcements` yang belum lewat `expires_at`, dan `village_info_pages`
- Tidak ada konten khusus mode development: tampilan dev dan produksi sama
- Tombol akun di header bertuliskan "Masuk", atau "Dashboard Saya" bila pengunjung sudah login
- Respons di-cache per desa 10 menit dan digugurkan otomatis saat data sumber berubah
- Instalasi multi-desa wajib `village_code`; instalasi satu desa tidak
- Tidak ada data sensitif warga (NIK, kontak pejabat selain WA Kasi/Kaur) yang ditampilkan

---

## UC-17: Register Akun Warga

| Field | Keterangan |
|---|---|
| Use Case ID | UC-17 |
| Nama | Register Akun Warga |
| Aktor | Calon pengguna (warga desa) |
| Pre-condition | NIK aktif terdaftar di tabel `citizens`; belum punya akun aktif atau pendaftaran yang masih menunggu; NIK belum diblokir |
| Post-condition | Akun warga **nonaktif** dan satu permintaan aktivasi `pending` tercipta (UC-30); respons 201 menampilkan username otomatis. Register tidak membuat sesi, tetapi pendaftar sudah bisa login dengan akses terbatas |

Main Flow:
1. Warga membuka halaman registrasi.
2. Warga mengisi NIK (16 digit), password, konfirmasi password, dan mengambil foto wajah dari kamera (dipotong persegi 1:1 di aplikasi). Tanggal lahir tidak diminta.
3. Sistem memvalidasi input (foto JPEG/PNG/WebP maks 5 MB, rasio 1:1) dan rate limit registrasi (5/menit per IP, 10/jam per hash NIK).
4. Sistem menghitung blind index HMAC NIK → cari di `citizens.nik_hash` (warga aktif).
5. Bila NIK tidak terdaftar/nonaktif, sudah punya akun aktif atau masih menunggu aktivasi, atau diblokir (ditolak 3 kali) → 422 dengan **satu pesan yang sama** ("Pendaftaran tidak dapat diproses. Periksa kembali NIK Anda, atau datang ke kantor desa.") agar endpoint tidak bisa dipakai menebak data kependudukan.
6. Foto disimpan di disk privat. Dalam transaksi: akun baru dibuat **nonaktif** dengan nama dari citizen, role `warga`, username otomatis unik `namadepan.namabelakang.NNNN` (nama satu kata: `namadepan.NNNN`); bila pendaftaran terakhir akun itu ditolak, kata sandinya diganti (daftar ulang). Lalu `account_registrations` baru berstatus `pending` dengan wilayah warga.
7. Petugas wilayah yang saat ini memegang (RT, lalu RW, Kepala Dusun, atau Staf SIDUTama bila jenjang di bawahnya kosong) menerima notifikasi `account_registration_submitted`.
8. Sistem memicu event `Registered` dan mengembalikan 201 berisi `username` dan `name` beserta pesan bahwa pendaftar sudah bisa masuk, dan layanan seperti pengajuan surat terbuka setelah disetujui.
9. Warga login dengan username (UC-01). Sebelum disetujui (UC-30) ia hanya melihat halaman status verifikasi (menunggu / ditolak beserta catatan dan sisa kesempatan) dan notifikasi; halaman diperbarui sendiri saat keputusan masuk. Setelah disetujui, semua layanan terbuka tanpa login ulang. Username dapat diganti melalui `PATCH /api/profile`; email opsional; password diganti melalui `PUT /api/profile/password`.

Alternatif Flow:
- Format NIK salah → "NIK harus 16 digit angka".
- Foto tidak persegi, bukan gambar, atau > 5 MB → 422 dengan petunjuk mengambil ulang.
- Dua pendaftaran bersamaan untuk NIK yang sama → yang kalah kena unique index (satu pendaftaran menunggu per warga) dan mendapat pesan yang sama seperti langkah 5.
- Ditolak (belum 3 kali) → pendaftar mengajukan ulang dari halaman status dengan foto wajah baru (`POST /api/account-registration/reapply`, kata sandi tetap); permintaan baru dirutekan ulang ke pemegang saat ini. Bukan status ditolak atau dua kiriman bersamaan → 409.
- Ditolak 3 kali → NIK diblokir, akses terbatas tertutup, login dijawab arahan datang ke kantor desa (aktivasi manual UC-30 3c).
- Password terlalu lemah → error dengan panduan password.

> **Catatan penting:** Tidak ada kategori "warga Non-NIK". Setiap warga tercatat (lokal maupun pendatang) punya NIK di `citizens`; pembeda lokal/pendatang adalah kolom `residency_type`. Warga yang belum tercatat harus dicatat lebih dulu, oleh Staf SIDUTama/Kasi Pemerintahan (UC-09) atau lewat Pengajuan Data Penduduk yang disetujui (UC-37), sebelum bisa register.

---

## UC-18: Kelola Profil Desa

| Field | Keterangan |
|---|---|
| Use Case ID | UC-18 |
| Nama | Kelola Profil Desa |
| Aktor | Staf SIDUTama (saja) — Kepala Desa dan Sekretaris Desa **tidak termasuk** |
| Pre-condition | User sudah login |
| Post-condition | Data profil desa berhasil diperbarui dan tampil di halaman publik |

Main Flow:
1. User membuka menu "Profil Desa"
2. Sistem menampilkan data profil desa saat ini: nama, kode, nama Kepala Desa, alamat, telepon, email, kecamatan/kabupaten/provinsi/kode pos (kop surat), luas wilayah (ha), sejarah, visi, misi, jam layanan, titik kantor (koordinat), sambutan Kepala Desa (opsional), kredit foto, logo, foto beranda. Tidak ada stempel digital (surat distempel basah di kantor desa).
3. User mengubah data profil lalu menyimpan (gambar diunggah lewat operasi terpisah). Data kop surat dipakai PDF; identitas dipakai header/footer aplikasi dan halaman publik.
3b. Titik kantor diisi dengan menempel koordinat (`lat, lng`) atau link Google Maps, termasuk short link `maps.app.goo.gl`. Link diurai server (`POST /villages/profile/resolve-map-link`): redirect diikuti hanya ke host Google Maps, lalu titik pin diambil dan diisikan ke form sebelum disimpan sebagai `latitude`/`longitude`. Link "Buka di peta" di beranda dibuat dari koordinat ini.
3a. Logo (maks 2 MB) dan foto beranda (maks 5 MB) diunggah terpisah, disimpan di disk publik setelah dioptimasi (diperkecil, WebP); unggahan lama dihapus, aset bawaan seeder tidak disentuh.
4. Sistem menampilkan konfirmasi.

Alternatif Flow:
- Field wajib kosong (nama desa, nama Kepala Desa) → error validasi per field
- Koordinat hanya salah satu (lat tanpa lng) atau di luar rentang → 422
- Link bukan Google Maps atau titiknya tidak ditemukan → 422 "Titik lokasi tidak ditemukan dari link ini"
- Stempel belum tersedia → indikator bernilai `false`; endpoint preview memberi 404.
- File bukan PNG/JPEG/WebP atau melebihi 5 MB → 422.

Notes:
- Domain CMS (Profil Desa, Berita, Peraturan Desa) dimiliki **eksklusif** oleh `staf_sid`. Kepala Desa dan Sekretaris Desa **tidak** memiliki akses ke domain ini meski keduanya adalah approver aktif di domain surat — dua domain ini terpisah tegas.
- Tidak ada approval bertingkat; perubahan langsung tersimpan

---

## UC-19: Kelola Berita / Informasi

| Field | Keterangan |
|---|---|
| Use Case ID | UC-19 |
| Nama | Kelola Berita / Informasi |
| Aktor | Staf SIDUTama (saja) — Kepala Desa dan Sekretaris Desa **tidak termasuk** |
| Pre-condition | User sudah login |
| Post-condition | Berita/pengumuman berhasil dibuat/diperbarui/dihapus; konten tampil di halaman publik jika dipublikasikan |

**Main Flow - Tambah Berita:**
1. User membuka menu "Berita & Informasi" → "Tambah Berita Baru"
2. User mengisi form: judul (wajib), konten (wajib), 1-2 kategori berita (wajib), thumbnail (opsional, maks 2 MB), status Draft/Publikasikan
3. Sistem generate slug otomatis dari judul
4. Sistem memvalidasi: judul & konten wajib diisi, slug unik
5. Sistem menyimpan ke tabel `news` (`author_id` = user login, `is_published`, `published_at` jika langsung dipublikasikan)
6. Jika `is_published = true` → berita langsung tampil di halaman publik (UC-16)

**Main Flow - Edit / Hapus Berita:** Toggle status Draft ↔ Publikasikan; hapus = soft delete, berita tidak lagi tampil di publik.

**Main Flow - Lihat Daftar Berita:** Semua berita (Draft & Publikasi) milik desa, dapat difilter berdasarkan status (`draft`/`published`). Filter periode belum diimplementasi.

**Sub-flow - Kelola Kategori Berita:** tambah/ubah nama (slug otomatis, unik per desa), hapus hanya bila belum pernah dipakai berita (termasuk berita yang sudah dihapus); kategori menampilkan jumlah pemakaian. Seeder menyediakan 8 kategori default.

Alternatif Flow:
- Judul kosong → error "Judul berita wajib diisi"
- Slug sudah digunakan → sistem generate slug alternatif otomatis (suffix angka)

---

## UC-20: Kelola Struktur Wilayah (Dusun / RW / RT)

| Field | Keterangan |
|---|---|
| Use Case ID | UC-20 |
| Nama | Kelola Struktur Wilayah |
| Aktor | Staf SIDUTama |
| Pre-condition | Staf SIDUTama sudah login |
| Post-condition | Data struktur wilayah berhasil ditambah/diubah/dinonaktifkan |

Main Flow:
- Petugas membuka menu "Kelola Wilayah" — hierarki: Desa → Dusun → RW → RT
- Petugas dapat tambah/edit/nonaktifkan unit wilayah (`hamlets`, `rws`, `rts`)
- Sistem memvalidasi keunikan `code` (dusun) dan `number` per level (RW dalam dusun, RT dalam RW)
- Sistem menyimpan ke `hamlets`/`rws`/`rts`
- Menonaktifkan wilayah: `is_active = false` (guard: cek ada warga aktif di wilayah ini)

Catatan: 5 Dusun Desa Cibenda (Patrol, Sinargalih, Cibenda, Budiasih, Sucen) di-seed saat instalasi.

---

## UC-21: Edit Konfigurasi Tipe Surat (Versi Sederhana — MVP)

| Field | Keterangan |
|---|---|
| Use Case ID | UC-21 |
| Nama | Edit Konfigurasi Tipe Surat (Versi Sederhana) |
| Aktor | Staf SIDUTama |
| Pre-condition | Staf SIDUTama sudah login |
| Post-condition | Konfigurasi tipe surat berhasil diperbarui |
| Catatan Penting | Template HTML dan form field adalah developer-only via seeder. Tambah/hapus/ubah template → Next Dev Paket 1 (lihat Appendix). |

Main Flow:
- Petugas membuka pengaturan jenis surat lewat menu **Alur & Jenis Surat** (`/admin/alur-persetujuan`); daftar berasal dari `GET /letter-types?include_inactive=1` (khusus Staf SIDUTama) yang berisi semua jenis surat desa dengan badge Draft / Aktif / Nonaktif
- Petugas mengubah: `validity_days` (minimal 1 atau kosong), `category` (Persuratan Desa / Layanan Kependudukan; menentukan kelompok di pilihan pengajuan dan petugas: Kaur TU & Umum / Kasi Pemerintahan), toggle `is_active` (Aktifkan / Nonaktifkan). Jenis Draft (belum ber-template) tidak bisa diaktifkan (422)
- Sistem menyimpan perubahan ke `letter_types` dan menggugurkan cache halaman publik
- Bila perubahan `category` mengganti petugas, surat jenis itu yang sudah disetujui ikut pindah ke petugas baru (akses Kasi/Kaur mengikuti `assigned_role` saat ini). Petugas baru diberi notifikasi per surat yang tugasnya belum selesai: `letter_result_submitted` (hasil dari instansi menunggu verifikasi) atau `letter_needs_fulfillment` (perubahan data belum diterapkan); bila jabatannya kosong, Staf SIDUTama menerima `handler_vacant`. Surat yang cukup dicetak tidak punya penanda selesai, jadi tidak diberi notifikasi ulang
- Petugas dapat melihat flow approval (read-only) di halaman Approval Flows

> Flow, template, isian form, aksi data, dokumen pendukung, dan kode klasifikasi diset developer lewat seeder; tidak ada endpoint untuk mengubahnya. Daftar untuk warga (`GET /letter-types` tanpa parameter) tetap hanya jenis aktif ber-template.

---

## UC-22: Kelola Setting Deadline Approval

| Field | Keterangan |
|---|---|
| Use Case ID | UC-22 |
| Nama | Kelola Setting Deadline Approver |
| Aktor | Staf SIDUTama |
| Pre-condition | Staf SIDUTama sudah login |
| Post-condition | Setting deadline approval per tahap berhasil diperbarui |

Main Flow:
- Petugas membuka menu "Pengaturan Sistem" → "Deadline Approval"
- Sistem menampilkan setting untuk level approver (`rt`, `kepala_desa`); Sekdes dapat memutuskan pada tahap `kepala_desa`, sedangkan Kasi/Kaur bukan approver dan tidak memiliki setting tahap
- Petugas mengubah `deadline_hours` dan/atau `reminder_hours` per tahap
- Sistem memvalidasi: `deadline_hours > 0`, `reminder_hours < deadline_hours`
- Sistem menyimpan ke `approval_settings` (UNIQUE per `village_id` + `approval_level`)

Catatan: Jika deadline terlewat, surat **tidak** auto-reject — hanya `is_overdue = true` (dihitung saat daftar surat dimuat). Pengingat dikirim sekali per tahap per surat ke approver berwenang (in-app + Web Push) saat `now() >= deadline_at - reminder_hours` (0 = tepat saat deadline); `reminded_at` diisi. Dijalankan `approvals:send-reminders` tiap 5 menit lewat scheduler; nilai `reminder_hours` dibaca saat run sehingga perubahan Petugas langsung berlaku untuk surat yang sedang menunggu. Setting `is_active = false` tidak mengirim pengingat; tidak ada notifikasi overdue terpisah.

---

## UC-23: Kelola Data Organisasi Desa (BPD, LPM, Karang Taruna, PKK)

| Field | Keterangan |
|---|---|
| Use Case ID | UC-23 |
| Nama | Kelola Data Organisasi Desa |
| Aktor | Staf SIDUTama |
| Pre-condition | Staf SIDUTama sudah login |
| Post-condition | Susunan Ketua, Wakil Ketua, dan Anggota organisasi tersimpan beserta riwayatnya; halaman publik ikut diperbarui |
| Catatan | Struktur tetap: setiap organisasi punya tiga slot (`slot`): `ketua` dan `wakil_ketua` (satu pemegang, dirotasi) serta `anggota` (jumlah bebas). Slot dibuat otomatis saat daftar dibuka dan tidak dapat dibuat, diubah, atau dihapus lewat API. `bumdes` masih ada di enum `org_type` tetapi tidak dikelola di UI. Rotasi dapat dimatikan per slot dengan `is_active=false` (403 "menunggu konfirmasi desa"). |

Main Flow:
1. Petugas membuka menu "Organisasi BPD" (`/admin/organisasi/bpd`) atau "LPM/Karang Taruna/PKK" (`/admin/organisasi/lembaga`, satu tab per lembaga). Sistem menampilkan kartu Ketua dan Wakil Ketua beserta riwayatnya, serta tabel Anggota (`GET /village-org-positions?org_type=`).
2. **Isi/Ganti Ketua atau Wakil Ketua** (`POST /village-org-positions/{position}/members`): pengisi berupa orang baru (nama, WA, foto opsional) atau anggota/wakil aktif organisasi yang sama (`from_member_id`, promosi: jabatan lamanya diakhiri dan nama/WA/foto disalin). Bila slot sudah terisi, pemegang lama diakhiri (`previous_holder=end`, masuk riwayat) atau dipindah menjadi Anggota (`previous_holder=to_member`). Semua langkah dalam satu transaksi, sehingga Ketua dan Wakil dapat ditukar dalam satu aksi.
3. **Kosongkan / turunkan** pemegang Ketua/Wakil (`POST /village-org-positions/{position}/members/{id}/end`, opsional `to_member=true` agar dicatat sebagai Anggota).
4. **Anggota**: tambah, ubah (nama, WA, catatan), dan hapus anggota; anggota dapat dijadikan Ketua/Wakil dari tabel.
5. **Foto**: unggah/ganti (`POST .../members/{id}/photo`, PNG/JPG/WebP maks 5 MB, disk publik) dan hapus (`DELETE .../members/{id}/photo`). Berkas foto hanya dihapus bila tidak dipakai baris lain (riwayat hasil promosi berbagi berkas yang sama).

Alternative Flow:
- Pemegang aktif Ketua/Wakil dihapus langsung → 422; harus dikosongkan atau diganti dulu. Baris riwayat boleh dihapus.
- `from_member_id` dari organisasi/desa lain, dari slot yang sama, atau sudah tidak aktif → 422.
- `/end` pada slot Anggota atau pemegang yang sudah berakhir → 422.
- Slot milik desa lain → 404.

Notes:
- Struktur tampil di halaman publik `/bpd` dan `/lembaga-desa` (UC-16) lewat `GET /public/village-orgs/{orgType}`: hanya nama dan foto; WA dan catatan tidak dipublikasikan.

---

## UC-24: Kelola Peraturan Desa

| Field | Keterangan |
|---|---|
| Use Case ID | UC-24 |
| Nama | Kelola Peraturan Desa |
| Aktor | Staf SIDUTama |
| Pre-condition | Staf SIDUTama sudah login |
| Post-condition | Peraturan desa berhasil dibuat/diperbarui/dihapus |

Main Flow:
- Petugas membuka menu "Peraturan Desa" — sistem menampilkan daftar semua peraturan desa
- Petugas dapat: Tambah (isi `regulation_number`, `title`, `content`, `enacted_date`) / Edit / Hapus
- Peraturan langsung tampil di halaman publik (tidak ada `is_published`)
- Sistem menyimpan ke `village_regulations` dengan `created_by` = user yang login

Catatan: Tidak ada file lampiran di MVP, murni teks.

---

## UC-25: Persetujuan Saksi

| Field | Keterangan |
|---|---|
| Use Case ID | UC-25 |
| Nama | Persetujuan Saksi |
| Aktor | Semua pengguna login (pemohon surat, pemilik NIK yang diminta menjadi saksi/memberi persetujuan) |
| Pre-condition | User sudah login |
| Post-condition | Saksi pada surat disetujui / ditolak; surat lanjut ke approval bila semua saksi terisi |

> Tidak ada TTD digital, TTD akun, maupun reset TTD. Surat terbit tanpa tanda tangan; tanda tangan dan stempel dibubuhkan basah di kantor desa. Yang dimintakan lewat sistem hanya persetujuan saksi (dan persetujuan pasangan/kepala KK tujuan pada F09).

**Main Flow - Menanggapi Permintaan Saksi:**
1. Pemilik NIK menerima notifikasi `signature_requested` dan membuka daftar "Permintaan Saksi" di profil (`GET /signature-requests`): jenis surat, nama pemohon, label (Saksi/Persetujuan), batas waktu.
2. **Setujui:** pemilik memasukkan kata sandi; persetujuan dicatat (status `signed`); pemohon menerima `signature_accepted`.
3. **Tolak:** opsional catatan dan opsi blokir pemohon; status `rejected`; pemohon menerima `signature_rejected` tanpa identitas penolak.
4. Bila semua saksi surat sudah terisi, surat otomatis masuk tahap approval pertama (UC-03 langkah 8).

**Main Flow - Pemohon Mengganti Saksi:**
1. Selama surat `pending` dengan `current_step_order = 0`, pemohon dapat mengganti saksi yang menolak/kedaluwarsa dengan NIK lain (bila di luar data penduduk, nama wajib).
2. Permintaan yang masih menunggu pada saksi itu dibatalkan (`cancelled`).

**Main Flow - Kelola Blokir:** pemilik melihat daftar akun yang diblokir dan dapat mencabut blokir.

Alternative Flow:
- Kata sandi salah → 422
- Permintaan sudah kedaluwarsa/dibatalkan → 409
- Permintaan bukan untuk NIK akun ini → 404
- Pemohon diblokir atau sudah 3 kali ditolak NIK yang sama dalam 24 jam → permintaan baru ditolak dengan pesan seragam

---

## UC-26: Terapkan Perubahan Data Kependudukan dari Surat

| Field | Keterangan |
|---|---|
| Use Case ID | UC-26 |
| Nama | Terapkan Perubahan Data Kependudukan |
| Aktor | Kasi Pemerintahan / Kaur TU & Umum sesuai `assigned_role` (NULL = keduanya), termasuk untuk surat miliknya sendiri (status log "… oleh pemohon sendiri"); Staf SIDUTama tidak menjalankan Terapkan (bila jabatan yang ditugaskan kosong, Staf menerima notifikasi `handler_vacant` untuk mengisinya) |
| Pre-condition | Surat `approved` di desa aktor; jenis surat memiliki `data_action` = `update_citizen`, `create_citizen`, `deactivate_members`, atau `manual`; belum pernah diterapkan; bila jenisnya `requires_result_upload`, hasil dari instansi sudah diterima (UC-29) |
| Post-condition | Data `citizens` diubah/ditambah; `letters.fulfilled_at/by` dan `fulfillment` terisi; jejak audit tercatat |

Main Flow:
1. Aktor menerima notifikasi `letter_needs_fulfillment` dan membuka surat yang ditandai "perlu diterapkan".
2. Sistem menampilkan usulan: per kolom `data_fields` nilai sekarang (untuk update) dan nilai usulan dari isian warga; kolom bernilai tetap ditandai tidak dapat dikoreksi. Bila subjek bukan pemohon (`data_subject_field`, mis. NIK almarhum), sistem menampilkan apakah warga ber-NIK itu ditemukan.
3. Aktor mengoreksi nilai bila perlu (termasuk NIK subjek) lalu menekan **Terapkan**.
4. Sistem mengunci surat, memvalidasi nilai dengan aturan yang sama seperti form data warga, lalu:
   - `update_citizen`: mengubah kolom yang diizinkan pada warga subjek; bila `is_active` menjadi false (mis. meninggal), akun login warga itu ikut dinonaktifkan dan sesinya dicabut;
   - `create_citizen`: menambah warga baru (mewarisi RT, dusun, KK, alamat pemohon bila tidak diisi);
   - `deactivate_members`: menonaktifkan anggota KK yang dipilih pemohon (isian `family_members`) beserta akun login mereka; yang sudah nonaktif dilewati;
   - `manual`: tidak mengubah data. Aktor mengikuti petunjuk `data_instructions`, memperbarui data sendiri di Data Penduduk/KK (mis. susunan KK baru dari Disdukcapil), lalu menekan **Tandai selesai** dengan catatan opsional.
5. Sistem mencatat hasil di `letters.fulfillment`, status log "Perubahan data kependudukan diterapkan", activity log `citizen` (`letter_fulfilled`), dan mengirim notifikasi `letter_fulfilled` ke pemohon.

Alternative Flow:
- Kolom di luar definisi jenis surat → 422
- NIK subjek tidak ditemukan di desa → 422 (`subject_nik`)
- Surat belum approved atau sudah diterapkan → 409
- Hasil dari instansi belum diterima (jenis `requires_result_upload`) → 409

Contoh jenis surat bawaan: **A07 Surat Keterangan Penguburan** (`update_citizen`, menonaktifkan data almarhum) dan **A08 Surat Keterangan Kelahiran** (`create_citizen`, menambah data anak).

---

## UC-27: Kelola Pengumuman Beranda

| Field | Keterangan |
|---|---|
| Use Case ID | UC-27 |
| Nama | Kelola Pengumuman Beranda |
| Aktor | Staf SIDUTama |
| Pre-condition | Staf SIDUTama sudah login |
| Post-condition | Pengumuman tayang di bar halaman publik sampai waktunya habis, atau dihapus |

Main Flow:
1. Petugas membuka menu "Pengumuman" (`/admin/pengumuman`). Sistem menampilkan pengumuman yang sedang tayang beserta waktu berakhir dan sisa waktunya, atau keadaan kosong.
2. Petugas mengisi judul (wajib, maks. 150), isi (opsional, maks. 1000), link (opsional; `https://...` atau path internal seperti `/berita/12`), dan **lama tayang wajib**: 1 jam, 12 jam, 1 hari, 1 minggu, atau "Lainnya" (angka 1–999 + jam/hari/minggu, total maks. 1 tahun).
3. Sistem menyimpan pengumuman dengan `expires_at = sekarang + durasi` (`PUT /announcement`). **Satu pengumuman per desa**: menyimpan menggantikan yang lama.
4. Pengumuman tampil di bar halaman publik (UC-16) sampai `expires_at`.
5. Petugas dapat mengubah pengumuman yang masih tayang; bila durasi tidak dipilih ulang, waktu berakhir dipertahankan. Petugas dapat menghapusnya (`DELETE /announcement`).

Alternatif Flow:
- Durasi tidak dipilih saat membuat → 422
- Link bukan `https://` atau path internal → 422
- Durasi lebih dari satu tahun → 422

Notes:
- Pengumuman yang lewat waktu tidak dibaca lagi (query hanya mengambil yang aktif) dan barisnya dihapus perintah terjadwal `announcements:prune` tiap menit (`schedule:work`). Tidak memakai queue.
- Bar di browser juga hilang tepat saat waktunya habis tanpa perlu memuat ulang halaman.
- Penghapusan permanen; tidak ada arsip pengumuman.

---

## UC-28: Kelola Halaman Informasi

| Field | Keterangan |
|---|---|
| Use Case ID | UC-28 |
| Nama | Kelola Halaman Informasi |
| Aktor | Staf SIDUTama |
| Pre-condition | Staf SIDUTama sudah login |
| Post-condition | Isian khas desa pada halaman PPID, Kebijakan Privasi, atau Aksesibilitas tersimpan dan tampil di halaman publik |

Main Flow:
1. Petugas membuka menu "Halaman Informasi" (`/admin/halaman-informasi`). Sistem menampilkan tab PPID, Kebijakan Privasi, dan Aksesibilitas beserta isian dan skemanya (`GET /info-pages`).
2. Petugas mengisi field tunggal (teks, email, tanggal) dan field daftar yang bisa ditambah, dihapus, dan diurutkan. Contoh: PPID Desa dan atasannya, dasar penetapan, daftar informasi berkala/serta-merta/setiap saat/dikecualikan, pengelola server dan jangka waktu penyimpanan data, keterbatasan aksesibilitas, jangka waktu tanggapan.
3. Petugas menyimpan per halaman (`PUT /info-pages/{page}`). Butir daftar kosong dan kunci yang tidak dikenal dibuang.
4. Halaman publik (`GET /public/info-pages/{page}`) memakai isian ini; isian yang masih kosong tampil sebagai penanda kuning `[...]`.

Alternatif Flow:
- Format email/tanggal salah, teks lebih dari 300 karakter, atau daftar lebih dari 30 butir → 422
- Halaman di luar ketiga halaman tersebut → 404

Notes:
- Skema field didefinisikan di `App\Support\InfoPageFields`; teks baku halaman ada di frontend.
- Nama, kecamatan, kabupaten, provinsi, telepon, jam layanan, dan email kantor diambil dari Profil Desa (UC-18), bukan diisi ulang di sini. Email khusus yang kosong memakai email kantor desa.

---

## UC-29: Unggah dan Verifikasi Hasil dari Instansi

| Field | Keterangan |
|---|---|
| Use Case ID | UC-29 |
| Nama | Unggah dan Verifikasi Hasil dari Instansi |
| Aktor | Pemohon (unggah); Kasi Pemerintahan / Kaur TU & Umum sesuai `assigned_role`, termasuk hasil suratnya sendiri (verifikasi) |
| Pre-condition | Surat `approved`; jenis surat `requires_result_upload = true` (formulir Layanan Kependudukan yang dibawa ke instansi luar, mis. Disdukcapil) |
| Post-condition | Unggahan tercatat di `letter_results` dengan berkas `letter_attachments` (`kind = result`); bila diterima, Terapkan (UC-26) dapat dijalankan |

Main Flow:
1. Setelah final approve, pemohon menerima notifikasi untuk mengunduh formulir, membawanya ke instansi, lalu mengunggah hasilnya. Jalur tahapan di Surat Saya bertambah "Unggah hasil" dan "Verifikasi".
2. Pemohon membuka detail surat yang sama dan mengunggah 1–5 berkas (PDF/JPG/PNG, maks 2 MB) sesuai `result_upload_hint` (`POST /letters/{letter}/results`). Tidak ada permohonan ulang.
3. Sistem mencatat unggahan berstatus `submitted`, status log "Hasil dari instansi diunggah pemohon", dan memberi notifikasi `letter_result_submitted` ke Kasi/Kaur yang ditugaskan.
4. Kasi/Kaur membuka surat, memeriksa berkas, lalu **Terima** atau **Tolak** dengan alasan (`PATCH /letters/{letter}/results/{result}`).
5. Diterima: pemohon mendapat notifikasi `letter_result_accepted`; bila jenis surat memiliki `data_action`, surat ditandai perlu diterapkan (UC-26). Ditolak: pemohon mendapat notifikasi `letter_result_rejected` beserta alasannya dan dapat mengunggah ulang (kembali ke langkah 2).

Alternative Flow:
- Bukan pemohon, atau masih ada unggahan yang menunggu verifikasi/sudah diterima → 403
- Tanpa berkas, lebih dari 5 berkas, atau format/ukuran salah → 422
- Menolak tanpa alasan → 422
- Memutus unggahan yang bukan terakhir atau sudah diverifikasi → 409
- Kasi/Kaur yang tidak ditugaskan pada jenis surat → 403

---

## UC-30: Aktivasi Akun Warga

| Field | Keterangan |
|---|---|
| Use Case ID | UC-30 |
| Nama | Aktivasi Akun Warga |
| Aktor | Pemegang saat ini: RT wilayah warga; bila kosong RW, lalu Kepala Dusun, lalu Staf SIDUTama. Staf SIDUTama juga untuk aktivasi manual |
| Pre-condition | Ada `account_registrations` berstatus `pending` (UC-17) |
| Post-condition | Disetujui: akun aktif, foto pendaftaran menjadi foto profil. Ditolak: status `rejected` dengan catatan; warga boleh mengajukan ulang dari aplikasi sampai 3 kali ditolak |

Main Flow:
1. Petugas membuka menu Manajemen Akun → Aktivasi Akun (`GET /account-registrations`, filter status, berhalaman).
2. Petugas melihat nama, NIK tersamar, wilayah, jenjang pemegang, jumlah penolakan, dan foto wajah (`GET /account-registrations/{id}/photo`), lalu mencocokkannya dengan warga yang dikenalnya.
3. Petugas memilih **Setujui** (`POST .../approve`) atau **Tolak** dengan catatan minimal 5 karakter (`POST .../reject`). Tombol hanya tampil bila `can_decide`.
4. Sistem mengunci baris, memeriksa ulang status dan pemegang, mencatat keputusan (`decided_by`, `decided_level`, `decided_at`), dan mencatat activity log `account_registration`.
5. Pendaftar menerima notifikasi keputusan: `account_registration_approved`, `account_registration_rejected` (berisi catatan petugas, ajak ajukan ulang), atau `account_registration_banned` (penolakan ke-3). Daftar antrean di layar petugas dan halaman status pendaftar ikut diperbarui lewat sinyal realtime.

Alternative Flow:
- 3a. Permintaan sudah diputuskan → 409; bukan pemegang saat ini → 403.
- 3b. Susunan pejabat berubah (mis. RT baru ditetapkan) → permintaan yang menunggu ikut berpindah ke pemegang baru.
- 3c. NIK sudah ditolak 3 kali: warga tidak bisa mendaftar online lagi. Setelah warga diperiksa di kantor desa, Staf SIDUTama menjalankan **Aktivasi manual** (`POST .../manual-activation`, hanya untuk pendaftaran ditolak terakhir milik NIK itu): akun aktif dengan kata sandi sementara yang tampil sekali dan wajib diganti.

---

## UC-31: Permintaan Ganti Foto Profil

| Field | Keterangan |
|---|---|
| Use Case ID | UC-31 |
| Nama | Permintaan Ganti Foto Profil |
| Aktor | Warga (mengajukan); pemegang dengan jenjang yang sama seperti UC-30 (memutus) |
| Pre-condition | Akun warga aktif (akun yang menjabat memakai foto pejabat yang dikelola Staf SIDUTama); tidak ada permintaan yang masih menunggu |
| Post-condition | Disetujui: foto permintaan menjadi foto profil akun. Ditolak: foto lama tetap, catatan tampil di Profil |

Main Flow:
1. Warga membuka Profil, memilih ganti foto, dan mengambil foto dari kamera (persegi 1:1).
2. Sistem menyimpan permintaan `pending` (`POST /profile/photo-request`, disk privat) dan memberi notifikasi `profile_photo_requested` ke pemegang.
3. Pemegang membuka Manajemen Akun → Ganti Foto, membandingkan foto baru dengan foto terpasang, lalu menyetujui atau menolak dengan catatan.
4. Warga menerima notifikasi `profile_photo_approved` / `profile_photo_rejected`; status terakhir tampil di Profil (`GET /profile/photo-request`).

Alternative Flow:
- 2a. Masih ada permintaan menunggu → 409. Akun bukan warga → 403.
- 3a. Staf SIDUTama tetap dapat mengganti foto warga langsung dari Manajemen Pengguna.

---

## UC-32: Lupa Kata Sandi tanpa Email

| Field | Keterangan |
|---|---|
| Use Case ID | UC-32 |
| Nama | Lupa Kata Sandi tanpa Email |
| Aktor | Pemilik akun (belum login); Staf SIDUTama desa yang sama |
| Pre-condition | Akun aktif, bukan Staf SIDUTama. Akun ber-email dapat memakai tautan reset email (`POST /forgot-password`) |
| Post-condition | Kata sandi baru tersimpan; permintaan `completed` |

Main Flow:
1. Pengaju membuka `/forgot-password/nik` dan mengirim NIK + tanggal lahir (`POST /password-reset-requests`).
2. Sistem mencocokkan NIK dan tanggal lahir dengan data penduduk, menggantikan permintaan lama akun itu, menyimpan hash token klaim, dan mengembalikan token klaim (disimpan di browser pengaju). Staf SIDUTama menerima notifikasi `password_reset_requested`.
3. Staf SIDUTama membuka Pengajuan Reset, memeriksa pengaju, lalu menyetujui atau menolak (catatan opsional).
4. Pengaju memeriksa status dengan token klaim (`POST /password-reset-requests/status`). Bila disetujui, ia membuat kata sandi baru paling lambat 24 jam setelah persetujuan (`POST /password-reset-requests/complete`).

Alternative Flow:
- 2a. NIK tidak ada, tanggal lahir salah, belum punya akun, atau akun nonaktif → 422 dengan pesan yang sama. Akun Staf SIDUTama → 403 (pemulihan lewat CLI `staf-sid:recover`).
- 3a. Permintaan sudah diproses → 409.
- 4a. Belum disetujui, lewat 24 jam, atau sudah tidak berlaku → 409; token tidak dikenal → 404.
- 4b. Kata sandi baru sama dengan kata sandi lama → 422; permintaan tetap disetujui sehingga pengaju langsung mencoba kata sandi lain. Aturan yang sama berlaku pada reset lewat tautan email (`POST /reset-password`; token tidak terpakai).

---

## UC-33: Pendataan CPMI & Data CPMI

| Field | Keterangan |
|---|---|
| Use Case ID | UC-33 |
| Nama | Pendataan Calon Pekerja Migran Indonesia (F11) & Data CPMI |
| Aktor | Warga (mengajukan); RT dan Kades/Sekdes (menyetujui, alur UC-04a/UC-04c); Staf SIDUTama, Kasi Pemerintahan, Kaur TU & Umum, dan Kades/Sekdes (membaca Data CPMI seluruh desa, termasuk 10 dokumennya; tautan ke pengajuan F11 hanya bagi yang boleh membuka suratnya); Ketua RT/RW dan Kepala Dusun (membaca CPMI warga yang berdomisili di wilayahnya) |
| Pre-condition | Layanan F11 aktif. Layanan ini `produces_letter = false`: tidak ada surat, formulir, unggah hasil, atau Terapkan |
| Post-condition | Satu baris `migrant_workers` per keberangkatan tercatat saat final approve; data penduduk tidak berubah |

Main Flow:
1. Warga memilih Layanan Kependudukan → Pendataan CPMI. Form terbagi lima bagian: data diri (dari data penduduk, tidak bisa diubah; agama/status kawin ditanyakan bila kosong), pendidikan & kompetensi, penanggung jawab (kontak darurat), perusahaan & negara tujuan, dan 10 dokumen wajib (maks 2 MB per berkas).
2. Penanggung jawab dipilih dari anggota KK (hubungan diturunkan sistem dari SHDK keduanya) atau diketik di luar KK (opsi Suami/Istri hanya untuk pemohon berstatus kawin, sesuai jenis kelaminnya).
3. Untuk keberangkatan berikutnya, form terisi awal dari pendataan terakhir (`GET /profile/migrant-workers/prefill`); negara, pemberi kerja, kontrak, dan dokumen selalu diisi baru.
4. RT lalu Kades/Sekdes menyetujui. Rincian pengajuan menampilkan isian per bagian dan tombol membuka dokumen, bukan pratinjau surat.
5. Saat final approve, sistem mencatat `migrant_workers` di transaksi yang sama dan memberi notifikasi "Pendataan Disetujui" ke pemohon (tanpa notifikasi cetak ke Kasi/Kaur).
6. Warga melihat riwayatnya di Profil (Data CPMI Saya). Petugas membaca menu Data CPMI (`GET /migrant-workers`, filter negara tujuan, status kontrak, dusun) dan detailnya. Untuk RT/RW/Kadus daftar, pilihan negara, dan detail dibatasi ke warga yang saat ini berdomisili di wilayahnya (filter dusun disembunyikan); detail di luar wilayah → 403.

Alternative Flow:
- 5a. Pencatatan gagal → final approve ikut batal.
- 6a. Pengguna tanpa hak (`MigrantWorkerPolicy`) → menu tidak tampil dan API 403.
- 6b. Unduh/pratinjau surat untuk pengajuan F11 → 404.

---

## UC-34: Data Usaha Warga & Pendaftaran Cimart

| Field | Keterangan |
|---|---|
| Use Case ID | UC-34 |
| Nama | Data Usaha Warga & Pendaftaran Cimart |
| Aktor | Warga pemilik usaha; Staf SIDUTama, Kasi Pemerintahan, Kaur TU & Umum, dan Kades/Sekdes seluruh desa (tautan ke SKU hanya bagi yang boleh membuka suratnya), serta Ketua RT/RW dan Kepala Dusun sebatas wilayahnya (baca saja); Cimart (aplikasi pihak ketiga) |
| Pre-condition | Surat Keterangan Usaha (A01) disetujui final dengan data usaha di isiannya |
| Post-condition | Usaha tercatat di `citizen_businesses`; status pendaftaran Cimart `pending` / `accepted` / `rejected` / `cancelled` |

Main Flow:
1. Saat A01 final approve, sistem mencatat usaha (nama, kegiatan, kategori, kontak, alamat) dan, bila pemohon memilihnya di form, mendaftarkannya ke Cimart.
2. Warga melihat usahanya di Profil (Usaha Saya) dan dapat mendaftar atau mendaftar ulang ke Cimart (`POST /profile/businesses/{id}/cimart-application`) selama SKU masih berlaku, atau membatalkan pendaftaran yang belum diproses (`DELETE`).
3. Cimart membaca permohonan pedagang dan melaporkan status lewat API integrasi; warga menerima notifikasi status.
4. Petugas membaca menu Data Usaha Warga (cari, filter kategori, status surat, status Cimart) dan detailnya. RT/RW/Kadus hanya melihat usaha milik warga yang saat ini berdomisili di wilayahnya.

Alternative Flow:
- 2a. SKU sudah tidak berlaku → 422; pendaftaran masih menunggu atau sudah diterima → 409.
- 2b. Batal setelah Cimart membuat akun pedagang → 409 (hubungi Cimart).

---

## UC-35: Peringatan Bencana SIGAP & Integrasi Pihak Ketiga

| Field | Keterangan |
|---|---|
| Use Case ID | UC-35 |
| Nama | Peringatan Bencana SIGAP & Integrasi Pihak Ketiga |
| Aktor | Staf SIDUTama; SIGAP dan Cimart (server pihak ketiga); pengunjung publik dan semua akun desa (penerima peringatan) |
| Pre-condition | Client integrasi dibuat developer (`integration:create`, ability) dan diaktifkan Staf SIDUTama |
| Post-condition | Token client berlaku untuk `/api/integrations/v1`; peringatan bencana tampil dan dinotifikasikan |

Main Flow:
1. Staf SIDUTama membuka menu Integrasi, mengaktifkan/menonaktifkan client, menerbitkan token baru (tampil sekali), atau mencabut token; setiap aksi meminta kata sandi.
2. SIGAP mengirim/memperbarui peringatan (`PUT /alerts/{external_id}`) dan mengakhirinya (`POST /alerts/{external_id}/end`).
3. Peringatan aktif tampil sebagai bar merah di semua halaman publik (tanpa cache). Saat peringatan baru tampil, levelnya naik, atau ada gempa susulan (`external_id` sama) dengan magnitudo minimal 1,0 di atas magnitudo saat notifikasi terakhir, semua akun aktif desa menerima notifikasi in-app + Web Push (job antrean). Peringatan yang diturunkan staf tampil lagi otomatis pada kenaikan yang sama.
4. Staf SIDUTama dapat menurunkan peringatan dengan alasan wajib atau menampilkannya lagi (tab Peringatan SIGAP di Kelola Pengumuman).

Alternative Flow:
- 2a. Pembaruan dengan `sent_at` yang tidak lebih baru diabaikan; peringatan yang sudah diakhiri bersifat final; client nonaktif → 403 `integration_disabled`; tanpa ability → 403; > 60 request/menit → 429.
- Kontrak lengkap: `docs/thirdparty/sigap/api-spec/openapi.yaml` dan `docs/thirdparty/cimart/api-spec/openapi.yaml`.

---

## UC-36: Pantau Pelanggan Notifikasi & Log Aktivitas

| Field | Keterangan |
|---|---|
| Use Case ID | UC-36 |
| Nama | Pantau Pelanggan Notifikasi & Log Aktivitas |
| Aktor | Staf SIDUTama |
| Pre-condition | Login sebagai Staf SIDUTama aktif |
| Post-condition | Tidak ada perubahan data (baca saja) |

Main Flow:
1. **Pelanggan Notifikasi** (`GET /web-push-subscribers`): daftar akun yang berlangganan Web Push beserta perangkatnya (label browser/OS, layanan push), status `aktif` (berhasil dikirimi dalam 30 hari), `perlu_dicek`, atau `belum_teruji`, dan ringkasan desa (akun berlangganan, perangkat, akun aktif). Filter: cari nama/username/NIK, peran, wilayah, layanan push, status.
2. **Log Aktivitas**: tab data penduduk (`/activity-logs/population`), status surat (`/activity-logs/letters`), dan tindakan akun (`/activity-logs/accounts`: aktif/nonaktif, ubah akun, reset sandi, keputusan permintaan reset sandi, aktivasi pendaftaran, ganti foto), dan lainnya (`/activity-logs/others`: pejabat, buka NIK di surat, data usaha/Cimart, peringatan SIGAP, klien integrasi, keputusan pengajuan data penduduk), dengan filter event dan tanggal (tab Lainnya juga filter jenis).

Alternative Flow:
- Peran lain → 403. Activity log tidak dibersihkan otomatis.

---

## UC-37: Pengajuan Data Penduduk

| Field | Keterangan |
|---|---|
| Use Case ID | UC-37 |
| Nama | Pengajuan Data Penduduk |
| Aktor | Warga yang belum terdata (publik, tanpa login); Staf SIDUTama dan Kasi Pemerintahan desa itu (pemeriksa) |
| Pre-condition | Warga belum tercatat di data penduduk desa (mis. tidak ikut impor); belum ada pengajuan yang menunggu untuk No KK yang sama |
| Post-condition | Disetujui: KK (bila No KK belum ada) dan semua anggota tercatat di data induk dengan `data_source = pengajuan_online`; warga lalu bisa register (UC-17). Ditolak: catatan tampil ke pengaju. Foto dihapus begitu diputuskan |

Main Flow:
1. Pengaju membuka halaman **Pengajuan Data** (`/pengajuan-data`, ditautkan dari halaman Daftar) dan memilih per orang (masuk ke KK yang ada atau KK baru) atau satu KK (tepat satu kepala keluarga). Pilihan RT, pekerjaan, agama, pendidikan, SHDK, dan status kawin diambil dari `GET /api/public/citizen-data-submissions/options`.
2. Pengaju mengisi No KK, alamat, RT, status kependudukan (lokal/pendatang + daerah asal), nomor HP, foto KK, foto wajah dari kamera (1:1), dan anggota (maks. 15): NIK, nama, tempat/tanggal lahir, jenis kelamin, agama, status kawin, pendidikan, hubungan dalam keluarga, pekerjaan, nama ayah/ibu, foto KTP (wajib bagi yang berusia 17 tahun ke atas atau pernah kawin), serta memilih siapa yang mengajukan.
3. Sistem memvalidasi (hubungan keluarga cocok dengan jenis kelamin dan status kawin, NIK anggota tidak dobel, throttle 3/menit dan 10/jam per IP), menyimpan pengajuan `pending`, lalu mengembalikan token klaim (disimpan di browser) dan kode `PD-XXXX-XXXX` untuk dicatat. Pemeriksa menerima notifikasi `citizen_data_submission_submitted`.
4. Pengaju memantau status dengan token di perangkat yang sama, atau dengan kode + No KK dari perangkat lain (`POST /api/public/citizen-data-submissions/status`).
5. Pemeriksa membuka **Pengajuan Data** (`/admin/pengajuan-data`), memfilter status atau kode yang disebutkan warga, lalu memeriksa rincian: anggota (NIK utuh), tanda NIK yang sudah terdata, tanda KK yang sudah ada, dan foto KK/KTP/wajah.
6. Pemeriksa **Setujui**: dalam satu transaksi sistem membuat KK bila belum ada, membuat semua anggota sebagai warga, menautkan `family_id`/`citizen_id`, dan mencatat activity log `citizen_data_submission`. Atau **Tolak** dengan catatan 5–500 karakter.

Alternative Flow:
- 3a. Masih ada pengajuan menunggu untuk No KK itu (termasuk dua kiriman bersamaan) → 422 pada `no_kk`.
- 3b. NIK yang sudah terdata tetap diterima saat pengajuan (jawaban sama untuk semua NIK agar endpoint publik tidak dipakai menebak data); di layar pemeriksa anggota itu ditandai.
- 4a. Token tidak dikenal, atau kode/No KK tidak cocok → 404 dengan pesan yang sama.
- 6a. Ada anggota yang NIK-nya sudah terdata → persetujuan ditolak 409; pemeriksa menolak pengajuan dengan catatan atau memperbarui warga itu lewat Data Warga.
- 6b. No KK terdaftar di desa lain → 409. Pengajuan sudah diputuskan → 409. Bukan pemeriksa → 403; pengajuan desa lain → 404.
