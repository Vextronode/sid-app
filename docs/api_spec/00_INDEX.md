# Index API Spec (OpenAPI 3.0.3) — SIDUTama v5.3

**Status:** Kontrak API mengikuti route dan perilaku backend aktif per
2026-10-16. Bila spec dan source berbeda, **source yang berlaku**.

**Basis referensi:**
1. Route aktif `apps/backend/routes/api.php` dan `routes/auth.php`
2. Controller, Form Request, Resource, Policy, dan Service backend
3. Migration dan model backend untuk kontrak data

**Verifikasi terakhir (2026-10-16):**
- 134 pasangan method+path dari `php artisan route:list` cocok 1:1 dengan
  `paths` di `openapi.yaml` (tidak ada route yang belum terdokumentasi,
  tidak ada path terdokumentasi yang tidak ada di source).
- `redocly lint openapi.yaml` (@redocly/cli 1.34.5): **valid**, 0 error,
  3 warning `operation-4xx-response` pada `/`, `/up`, dan
  `/sanctum/csrf-cookie` (endpoint itu memang tidak punya respons 4xx).

**Tambahan 2026-11-21 (realtime):** `GET /realtime/config` dan
`POST /broadcasting/auth` (`paths/realtime/`, `schemas/realtime/`). Diperiksa
lokal tanpa jaringan: semua YAML ter-parse, kedua path terdaftar, semua
`$ref` resolve, `operationId` unik. `redocly lint` belum dijalankan ulang.

**Perubahan 2026-11-26 (blind index NIK/No KK):** `GET /citizens` parameter
`search` menerima NIK lengkap, 6 digit kode wilayah, atau 12-15 digit awalan
(panjang angka lain 422); deskripsi `POST /citizens` dan `POST /families`
menyebut blind index HMAC-SHA256 berkunci, bukan SHA-256. Tidak ada path baru.
YAML yang diubah ter-parse; `redocly lint` belum dijalankan ulang.

**Perubahan 2026-12-01 (akses terbatas pendaftar, pengajuan data penduduk):**
- Pendaftar akun online yang menunggu verifikasi atau ditolak (belum
  diblokir) bisa login dengan akses terbatas: `GET /user` (field baru
  `account_verification`; `nik`/`citizen` tidak dikirim), notifikasi,
  langganan push, `POST /broadcasting/auth`, dan path baru
  `POST /account-registration/reapply`. Endpoint lain 403 `account_unverified`.
  Keputusan aktivasi dikirim sebagai notifikasi ke pendaftar.
- Path baru pengajuan data penduduk: `GET /public/citizen-data-submissions/options`,
  `POST /public/citizen-data-submissions`, `POST /public/citizen-data-submissions/status`,
  dan `/citizen-data-submissions` (daftar, detail, foto, setujui, tolak) untuk
  Staf SIDUTama/Kasi Pemerintahan (`paths/citizen-data-submissions/`).
  `data_source` warga mendapat nilai `pengajuan_online`. Tiap pengajuan
  punya kode pendek `PD-XXXX-XXXX` (`code`): cek status dari perangkat lain
  dengan kode + No KK, dan filter `code` di daftar petugas.
- `GET /citizen-businesses` dan `GET /migrant-workers` (beserta detailnya)
  terbuka untuk Ketua RT, Ketua RW, dan Kepala Dusun, sebatas warga yang saat
  ini berdomisili di wilayahnya; Data Usaha Warga juga untuk Kepala
  Desa/Sekdes (seluruh desa). `can_view_citizen_businesses` dan
  `can_view_migrant_workers` di `GET /user` ikut aturan ini.
- Channel realtime baru: `private-citizen-data-submissions.staff` dan
  `private-area-requests.staff` (lihat `POST /broadcasting/auth` dan
  `GET /realtime/config`).
YAML yang diubah belum diperiksa `redocly lint`.

**Perubahan 2026-12-05 (sinkron source `dev` e4e9ae35):**
- Penyaring konten global (`RejectInappropriateContent`): isian teks
  POST/PUT/PATCH yang mengandung kata kasar atau emoji dijawab 422 dengan
  `code: inappropriate_content` (lihat `ValidationErrorResponse` dan
  deskripsi `openapi.yaml`). API integrasi `/integrations/*` dikecualikan.
- `POST /reset-password` dan `POST /password-reset-requests/complete` menolak
  kata sandi baru yang sama dengan kata sandi lama (422 `errors.password`).
- `GET /activity-logs/others` (tab Lainnya di Log Aktivitas) yang sudah ada
  di source sejak 2026-11-25 kini didokumentasikan (`paths/activity-logs/others.yaml`,
  schema `OtherLog`), termasuk jenis log baru `citizen_data_submission`.
- Dicek ulang terhadap `php artisan route:list`: semua route `routes/api.php`
  dan `routes/auth.php` ada di `paths`, kecuali `/integrations/v1/*` yang
  memang didokumentasikan di spec partner. Dua operasi yang tidak ada lagi di
  source dihapus dari spec: `POST /profile/photo` (ganti foto lewat
  `POST /profile/photo-request` sejak 2026-11-03) dan
  `DELETE /village-org-positions/{position}/members/{id}`. YAML belum diperiksa
  `redocly lint`.
- Perbaikan sesudah sinkron di atas: penyaring konten juga
  melewati `/broadcasting/auth`, `/push-subscriptions`, `/login`,
  `/forgot-password`, `/reset-password`, dan UUID di dalam teks lain.
  `GET /citizen-data-submissions` kini mengirim NIK, No KK, dan nomor HP
  tersamar (`*_masked`); nilai utuh hanya di detail, yang dicatat
  `identity_viewed`. Id pengajuan/anggota bukan angka dijawab 404.

**Perubahan 2026-12-08 (realtime Pelanggan Notifikasi):**
- Channel realtime baru `private-web-push-subscribers.staff` (hanya Staf
  SIDUTama), event `web-push-subscriber.changed` dengan `id` = akun pemilik
  perangkat: dikirim saat perangkat berlangganan, berhenti, kedaluwarsa,
  atau status perangkatnya berganti setelah push dikirim. Lihat
  `POST /broadcasting/auth`, `GET /realtime/config`, dan
  `GET /web-push-subscribers`. Kontrak REST tidak berubah. YAML belum
  diperiksa `redocly lint`.

**Perubahan 2026-12-12 (realtime pengumuman dan akses akun):**
- Channel realtime publik baru `announcements`, event
  `announcement.changed` dengan `id` = pengumuman: dikirim saat pengumuman
  dibuat, diganti, dihapus Staf SIDUTama, atau dihapus `announcements:prune`.
  Penerima mengambil ulang lewat `GET /public/home` atau `GET /announcement`.
- Event baru `account.changed` di `private-App.Models.User.{id}` dengan
  `id` = akun itu: dikirim saat `is_active`, `role`, atau
  `must_change_password` berubah (dinonaktifkan, ditetapkan/diakhiri/dirotasi
  sebagai pejabat, kata sandi diatur ulang) atau akun dihapus. Penerima
  memeriksa ulang sesi lewat `GET /user` (akun nonaktif mendapat 403).
- Kontrak REST tidak berubah. YAML belum diperiksa `redocly lint`.

**Perubahan 2026-12-13 (pembaca Data Usaha Warga dan Data CPMI):**
- `GET /citizen-businesses` dan `GET /migrant-workers` (beserta detailnya)
  kini mengikuti peran dan cakupan Data Penduduk: Staf SIDUTama, Kasi
  Pemerintahan, Kaur TU & Umum, dan Kades/Sekdes seluruh desa, tidak lagi
  bergantung pada `assigned_role` A01/F11; RT/RW/Kadus tetap sebatas
  wilayahnya. `can_view_citizen_businesses` dan `can_view_migrant_workers`
  di `GET /user` ikut aturan ini.
- Field baru `can_view_letter` di `GET /citizen-businesses/{id}` dan
  `GET /migrant-workers/{id}`: boleh membuka surat/pengajuan sumbernya
  (`LetterPolicy`). Frontend menautkan surat hanya bila `true`.
- `GET /letters/{letter}/attachments/{attachment}`: dokumen isian F11 juga
  boleh dibuka pembaca Data CPMI tersebut, walau ia tidak boleh membuka
  pengajuannya. YAML belum diperiksa `redocly lint`.

Fitur yang pernah ada di spec tetapi tidak ada di source dicatat di
`../audit-docs/AUDIT_DOCS_BELUM_DIIMPLEMENTASI.md`.

## Struktur Folder

```
api_spec/
├── openapi.yaml            <- SATU PINTU
├── parameters/common.yaml  <- parameter bersama (village_code)
├── responses/common.yaml
├── paths/
│   ├── infrastructure/, auth/
│   ├── wilayah/, citizens/, families/, occupations/, health-conditions/, users/, officials/
│   ├── letter-types/, approval-flows/          (approval flow read-only)
│   ├── letters/      daftar, ringkasan, ekspor Excel, detail, PDF, lampiran, dokumen
│   │                 pendukung, ganti saksi, fulfillment
│   ├── rt/, kades/   aksi keputusan saja
│   ├── signatures/   permintaan saksi/persetujuan, blokir
│   ├── notifications/, push-subscriptions/  (+ web-push-subscribers)
│   ├── realtime/     konfigurasi Echo, otorisasi channel Reverb
│   ├── account-registrations/, profile-photo-requests/, password-reset-requests/
│   ├── activity-logs/
│   ├── approval-settings/, letter-expiry-reminder-settings/, dashboard/
│   ├── citizen-businesses/, migrant-workers/, integration-clients/, disaster-alerts/
│   ├── public/, villages/, news/, regulations/
│   └── village-org/
└── schemas/
    ├── approval-flows/   ApprovalFlow, FlowStep
    ├── letter-types/     LetterType, LetterFormField, LetterDataField,
    │                     LetterSignatureSlot, PublicLetterType
    ├── letters/          Letter, LetterListItem, LetterSummary,
    │                     LetterAttachment, LetterSignature, Fulfillment*,
    │                     SignatureRequest, SignatureBlock
    ├── users/            User, Official, OfficialPositionType,
    │                     OfficialCandidate, PublicOfficial
    ├── news/             News, NewsCategory
    ├── villages/         Village, PublicStats, VillageImageUpload
    └── ... (auth, citizens, families, occupations, dashboard, dst)
```

## Ringkasan Endpoint per Domain

| Domain | Endpoint | Aktor |
|---|---|---|
| Auth & profil | `POST /register` (NIK + password + foto wajah, multipart; langsung bisa login dengan akses terbatas, akses penuh setelah disetujui petugas wilayah), `POST /account-registration/reapply` (ajukan ulang setelah ditolak), `POST /login`, `POST /logout`, `POST /forgot-password`, `POST /reset-password`, `GET /user` (memuat `role_label`, `photo_url`), `PATCH /profile`, `PUT /profile/password`, `DELETE /profile/photo` (hanya role warga), `GET/POST /profile/photo-request` (warga mengajukan ganti foto dari kamera, berlaku setelah disetujui petugas wilayah) | Publik / semua user |
| Permintaan akun | `GET /account-registrations` (+ `/{id}/photo`, `POST /{id}/approve\|reject`, `POST /{id}/manual-activation` khusus Staf SIDUTama untuk NIK yang diblokir setelah ditolak 3 kali), `GET /profile-photo-requests` (+ `/{id}/photo`, `POST /{id}/approve\|reject`); pemegang ditentukan saat ini: RT, lalu RW, Kepala Dusun, atau Staf SIDUTama bila jenjang di bawahnya kosong. `GET /password-reset-requests` (+ `POST /{id}/approve\|reject`) untuk lupa sandi tanpa email; sisi pengaju (web, tanpa `/api`, belum login): `POST /password-reset-requests` (NIK + tanggal lahir, mengembalikan token klaim), `POST /password-reset-requests/status`, `POST /password-reset-requests/complete` | RT, RW, Kepala Dusun, Staf SIDUTama; reset sandi hanya Staf SIDUTama |
| Permintaan saksi | `GET /signature-requests`, `POST /signature-requests/{id}/accept\|reject`, `GET /signature-blocks`, `DELETE /signature-blocks/{id}` | Pemilik NIK yang dituju |
| Surat | `GET/POST /letters`, `GET /letters/summary`, `GET /letters/export` (Excel, filter sama dengan daftar), `GET/DELETE /letters/{id}`, `GET /letters/{letter}/download\|preview\|supporting-document` (opsional `?paper=a4\|f4`, PDF diskalakan ke kertas pilihan), `GET /letters/{letter}/attachments/{attachment}`, `GET /letters/{letter}/payload-identity?path=` (NIK/No. KK utuh pihak lain di isian, tercatat), `POST /letters/{letter}/signatures/{slot}`, `GET/POST /letters/{letter}/fulfillment` | Sesuai LetterPolicy |
| Keputusan | `PATCH /rt/letters/{letter}/decision`, `PATCH /kades/letters/{letter}/decision` | RT; Kades/Sekdes |
| Konfigurasi surat | `GET /letter-types`, `GET /letter-types/{id}/forms/{key}` (formulir isi tangan, khusus warga pemohon), `PUT /letter-types/{id}`, `GET /approval-flows`, `GET /approval-flows/{id}`, `GET/PATCH /approval-settings`, `GET/PATCH /letter-expiry-reminder-settings`, `PATCH /letter-expiry-reminder-settings/send-at` | Staf SIDUTama (GET letter-types lintas-role) |
| Kependudukan | `/citizens` (GET juga untuk Kasi/Kaur), `/citizens/import`, `POST /citizens/import/preview`, `GET /citizens/import-template`, `/citizens/wilayah`, `/families` (berhalaman), `GET /families/options`, `/families/{id}/socioeconomic`, `/occupations` (GET daftar aktif juga untuk semua role, dipakai isian pekerjaan form surat), `/health-conditions` (Katalog Disabilitas & Penyakit; GET daftar aktif untuk semua role, dipakai form warga dan filter `health_condition` di GET `/citizens`) | Staf SIDUTama dan Kasi Pemerintahan (kelola); Kaur TU & Umum, Kades, Sekdes (seluruh desa) serta Kadus, RW, RT (wilayahnya, `PopulationScope`) hanya GET `/citizens` dan `/families` |
| Pengajuan data penduduk | Publik (tanpa login): `GET /public/citizen-data-submissions/options`, `POST /public/citizen-data-submissions` (multipart: data KK, foto KK, foto wajah 1:1, anggota + foto KTP; menerima token klaim dan kode `PD-XXXX-XXXX`; throttle 3/menit dan 10/jam per IP), `POST /public/citizen-data-submissions/status` (token, atau kode + No KK). Petugas: `GET /citizen-data-submissions` (filter `status`, `code`), `GET /citizen-data-submissions/{id}` (+ `/photos/kk\|face`, `/members/{member}/ktp`), `POST /citizen-data-submissions/{id}/approve\|reject`; disetujui = KK (bila belum ada) dan warga dibuat dengan `data_source=pengajuan_online` | Publik; Staf SIDUTama dan Kasi Pemerintahan |
| Data usaha warga | `GET /citizen-businesses` (cari, filter `category`/`letter_status`/`cimart_status`), `GET /citizen-businesses/{id}`; Usaha Saya: `GET /profile/businesses`, `POST`/`DELETE /profile/businesses/{id}/cimart-application` | Baca saja, cakupan Data Penduduk: Staf SIDUTama, Kasi Pemerintahan, Kaur TU & Umum, Kades/Sekdes seluruh desa; RT/RW/Kadus hanya usaha warga yang berdomisili di wilayahnya; warga pemilik usaha untuk Usaha Saya |
| Data CPMI | `GET /migrant-workers` (cari, filter `destination_country`/`contract_status`/`hamlet_id`), `GET /migrant-workers/{id}` (identitas, rincian, 10 dokumen); milik sendiri: `GET /profile/migrant-workers`, `GET /profile/migrant-workers/prefill` (nilai awal form F11) | Baca saja, cakupan Data Penduduk: Staf SIDUTama, Kasi Pemerintahan, Kaur TU & Umum, Kades/Sekdes seluruh desa; RT/RW/Kadus hanya CPMI warga yang berdomisili di wilayahnya; warga pemilik data |
| Integrasi pihak ketiga | `GET /integration-clients`, `PATCH /integration-clients/{id}/status`, `POST /integration-clients/{id}/tokens` (rotate, token tampil sekali), `DELETE /integration-clients/{id}/tokens/{token}`; kata sandi wajib saat mengaktifkan, rotate, dan cabut. Endpoint untuk aplikasi itu sendiri (`/integrations/v1/*`, bearer token client) ada di `../thirdparty/cimart/api-spec/openapi.yaml` (permohonan pedagang) dan `../thirdparty/sigap/api-spec/openapi.yaml` (peringatan bencana) | Staf SIDUTama; `/integrations/v1/*` hanya token client integrasi |
| Akun & jabatan | `/users`, `/users/{user}/reset-password`, `/users/{user}/toggle-status`, `/users/{user}/photo` (POST/DELETE, akun warga), `/officials` (+ promote, candidates/lookup, demote, rotate, photo POST/DELETE), `/official-position-types`, `GET /activity-logs/population\|letters\|accounts\|others` (Log Aktivitas) | Staf SIDUTama (`staf_sid`, satu per desa) |
| Wilayah | `/hamlets`, `/rws`, `/rts`; `GET /village-areas` (pohon Dusun -> RW -> RT aktif untuk isian `village_area` form surat) | Staf SIDUTama dan Kasi Pemerintahan (kelola); GET juga untuk pembaca Data Penduduk; `/village-areas` semua role |
| Notifikasi | `/notifications`, `/notifications/unread-count` (`{ data: { count } }`), `/notifications/read-all`, `/notifications/{id}/read`, `POST/DELETE /push-subscriptions`, `GET /push-subscriptions/config` (`{ data: { public_key } }`, kunci publik VAPID saat runtime; `null` = push belum dikonfigurasi); `GET /web-push-subscribers` (menu Pelanggan Notifikasi, ringkasan di `meta.summary`) hanya Staf SIDUTama | Semua user |
| Realtime | `GET /realtime/config` (publik; `{ data: { enabled, key, host, port, scheme } }`, `enabled=false` = frontend polling), `POST /broadcasting/auth` (otorisasi channel private). Channel: `private-App.Models.User.{id}` (`notification.created`, `letter.changed`, `account.changed`), `private-letters.staff` (`letter.changed`, akun non-warga), `private-citizen-data-submissions.staff` (`citizen-data-submission.changed`, Staf/Kasi Pemerintahan), `private-area-requests.staff` (`account-registration.changed`, `profile-photo-request.changed`; RT/RW/Kadus/Staf, juga ke channel akun pemilik permintaan), `private-web-push-subscribers.staff` (`web-push-subscriber.changed`, Staf SIDUTama; `id` = akun pemilik perangkat), `disaster-alerts` publik (`disaster-alerts.changed`), `announcements` publik (`announcement.changed`); payload hanya `{ type, id }` | Publik (config); semua user login (auth) |
| Dashboard | `/dashboard`, `/dashboard/gender-stats`, `/dashboard/letter-stats` (keduanya dibungkus `data`) | Semua role (data di-scope) |
| CMS | `/villages/profile` (GET semua user; PATCH Petugas), `/villages/profile/logo\|hero-image\|resolve-map-link`, `/news`, `/news-categories`, `/regulations`, `/announcement` (GET/PUT/DELETE, satu per desa), `/info-pages` (+ `/{page}`), `/village-org-positions` (GET slot tetap; + members, members/{id}/end, members/{id}/photo, `GET citizen-lookup?nik=`) | Staf SIDUTama |
| Publik | `/public/home` (+ `village_head`), `/public/village-profile`, `/public/news`, `/public/letter-types`, `/public/regulations`, `/public/contact-us`, `/public/village-orgs/{orgType}` (opsional `?village_code=`; cache 10 menit per desa); `/public/disaster-alerts` (peringatan SIGAP untuk bar merah, **tanpa cache**, 300 request/menit per IP) | Tanpa login |
| Peringatan SIGAP | `GET /disaster-alerts?status=displayed\|dismissed`, `POST /disaster-alerts/{id}/dismiss` (alasan wajib), `POST /disaster-alerts/{id}/restore`; tab Peringatan SIGAP di halaman Pengumuman. Peringatan dikirim SIGAP lewat `/integrations/v1/alerts` (`../thirdparty/sigap/api-spec/openapi.yaml`) | Staf SIDUTama |

## Alur Surat (ringkas)

1. `POST /letters`: payload divalidasi terhadap `letter_types.form_fields`;
   berkas isian disimpan privat; saksi dicatat (warga ber-akun diminta
   persetujuannya, tanpa akun diverifikasi RT, luar desa manual).
2. Saksi belum lengkap → `current_step_order = 0` (`awaiting_signatures`).
   Pemilik NIK menyetujui/menolak lewat `/signature-requests`; pemohon dapat
   mengganti saksi lewat `POST /letters/{letter}/signatures/{slot}`.
3. Slot lengkap → step 1 (RT). RT kosong → surat ditahan dan Staf SIDUTama
   dinotifikasi. Tahap non-final milik pemohon dilewati (surat langsung
   `in_progress` di tahap desa). Tahap final tanpa pejabat berwenang selain
   pemohon (Kades saat Sekdes kosong, atau sebaliknya) → surat ditahan di
   tahap final dan Staf dinotifikasi.
4. RT approve → FYI RW & Kadus, notifikasi Kades/Sekdes → Kades/Sekdes
   approve (first-action-wins) → nomor surat, `expires_at`, snapshot render.
5. Kasi/Kaur (sesuai `assigned_role`) diberi tahu: siap cetak, atau
   perlu Terapkan (`data_action`). Terapkan mengubah/menambah data warga.
   Terapkan dan verifikasi hasil hanya oleh Kasi/Kaur yang ditugaskan
   (boleh untuk suratnya sendiri, tercatat di log); jabatan kosong → Staf
   diberi tahu (`handler_vacant`). Surat Kades/Sekdes melewati tahap RT dan
   saling disetujui di tahap final.

## Keputusan yang Tercermin di Kontrak

- Flow default satu per desa: RT (step 1) → `kepala_desa` (step 2, final).
  Kades dan Sekdes memutuskan step yang sama (first-action-wins);
  `approval_level` mencatat aktor sebenarnya.
- RW dan Kadus hanya FYI; Kasi/Kaur bukan approver.
- `assigned_role` NULL berarti Kasi Pemerintahan dan Kaur TU & Umum.
- PDF approved dirender dari snapshot (nama Kepala Desa yang menjabat saat
  final approve) **tanpa TTD dan stempel**: surat dicetak lalu ditandatangani
  dan distempel basah di kantor desa; pemohon mengambilnya di sana.
- Berkas privat (lampiran isian, hasil dari instansi) hanya
  dilayani lewat endpoint terautentikasi; logo/foto beranda/foto pejabat/
  thumbnail berita berada di disk publik.

## Scope Eksklusi

- **QR Verification** dan **Void/Cancel Surat** — tidak ada endpoint.
- Blockchain-inspired hashing, aset & keuangan desa, bansos — Next Dev/Tahap 2
  (`TDD-06_Appendix.md`).

## Cara Membuka / Validasi

```bash
npx @redocly/cli@1.34.5 lint openapi.yaml
npx @redocly/cli@1.34.5 bundle openapi.yaml -o bundled.yaml
npx @redocly/cli@1.34.5 preview-docs openapi.yaml
```

## Rujukan Silang

- Use case: `../technical_design/TDD-02_UseCase_Descriptions.md`
- Skema DB: `../technical_design/TDD-03_Database_Schema.md`
- Arsitektur: `../architecture/SID-ARCH-BE-001_Backend_Architecture.md`
- Audit fitur belum diimplementasi: `../audit-docs/AUDIT_DOCS_BELUM_DIIMPLEMENTASI.md`
