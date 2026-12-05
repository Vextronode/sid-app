# STRATEGI & CAKUPAN PENGUJIAN (TESTING)
## SIDUTama Cibenda (Sistem Informasi Desa) - Program Capstone Cibenda

| Atribut Dokumen | Keterangan |
|---|---|
| Kode Dokumen | DEV-TEST-001 |
| Status | Berlaku (Aktif) - Versi 1.4 |
| Audiens | Developer, QA Coordinator, Tech Lead |

---

## 1. Filosofi Cakupan Pengujian

Mengingat batasan waktu program (target stabilitas ±2 bulan untuk SIDUTama sebagai critical path program), cakupan pengujian ditetapkan secara **pragmatis** - memprioritaskan logic bisnis kritikal, bukan cakupan menyeluruh (100% coverage bukan target). End-to-end testing menyeluruh dapat menjadi peningkatan pada fase stabilisasi berikutnya, bukan syarat delivery Tahap 2.

---

## 2. Frontend

**Tools yang digunakan:** Vitest (environment jsdom, setup `src/test/setup.ts`) + React Testing Library + `@testing-library/user-event`; jalankan `npm run test` (mode watch) / `npm run test:run` (sekali jalan). Test ditempatkan berdampingan dengan berkasnya (`*.test.ts` / `*.test.tsx`). Helper data uji (`partialFixture`, `DeepPartial`, `present`) ada di `src/test/fixtures.ts`; aturan penulisannya di `DEV-CODE-001` A.8 butir 9. Playwright terpasang untuk skrip screenshot (`npm run shot:beranda`), belum untuk suite E2E.

**CI (`.github/workflows/ci.yml`, job frontend):** `npm ci`, `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test`, lalu `npm run build`. Semua harus lolos.

**Wajib diuji (unit test):**
- Aturan siapa yang boleh memutus surat (`canDecideOnLetter`, `features/approval/utils/canDecide.test.ts`): tombol Setuju/Tolak hanya untuk peran yang cocok dengan step aktif dan status yang masih dapat diputuskan.
- Utilitas form schema-driven di `features/surat/utils` (isian/opsi bersyarat `visible_when` di `fieldCondition`, susunan payload `letterFormData`, peringatan batas pelaporan `reportDeadline`, saksi, progres surat) - memastikan form mengikuti `form_fields` per jenis surat.
- Logika yang juga ada di backend dan harus sama hasilnya, mis. hubungan penanggung jawab CPMI (`features/data-cpmi/guardianRelation.test.ts`), serta wajib KTP dan pilihan hubungan keluarga di Pengajuan Data (`features/pengajuan-data/hooks/useCitizenDataSubmission.test.ts`).
- Interceptor dan tujuan navigasi lintas fitur: toast `inappropriate_content` (`lib/api.test.ts`), tujuan klik notifikasi non-surat (`features/notifikasi/utils/notificationTarget.test.ts`), dan halaman status untuk akun berakses terbatas (`App.protectedRoute.test.tsx`).
- Modul API fitur baru (mis. `activity-log/api.test.ts`, `pelanggan-notifikasi/api.test.ts`) dan komponen dengan aturan tampil per peran/flag (mis. `AktivasiAkunSection`, `CpmiSayaCard`).

**Realtime (Laravel Echo):** test tidak membuka WebSocket.
- `features/realtime/realtimeClient.test.ts` mengganti `laravel-echo` dan `pusher-js` dengan Echo palsu (`vi.hoisted` + `vi.mock`) lalu memicu status koneksi, subscribe sukses/gagal, dan event. Modul menyimpan status di level modul, jadi tiap test memuat salinan baru (`vi.resetModules()` + `await import(...)`).
- Komponen/hook yang memakai `useLiveRefetchInterval` diuji dengan mock hook itu (bawaan: kembalikan interval polling), lalu memeriksa `query.observers[0].options.refetchInterval` dan `query.meta` di cache React Query (contoh: `useNotifications.test.ts`, `useSuratListQuery.test.tsx`).
- `RealtimeBridge.test.tsx` me-mock `realtimeClient` dan `useAuth`, lalu memanggil handler event langsung (pakai fake timer untuk debounce surat dan jeda acak peringatan publik). Sinyal lokal untuk halaman antrean (`realtimeSignals.ts`: Pengajuan Data, Aktivasi Akun, Ganti Foto) diuji terpisah di `realtimeSignals.test.ts`.
- Komponen yang kini memakai React Query (mis. bar peringatan bencana di layout publik) dirender dengan `wrapper: TestQueryProvider` (`src/test/TestQueryProvider.tsx`). React Query mendengarkan `visibilitychange` di `window`; di test, kirim event dengan `{ bubbles: true }` seperti browser.

**Tidak wajib pada tahap ini:** pengujian end-to-end (E2E) menyeluruh terhadap seluruh alur pipeline.

---

## 3. Backend

**Tools yang digunakan:** PHPUnit melalui Laravel Test Runner (`php artisan test`). Konfigurasi suite tersedia di `apps/backend/phpunit.xml` dengan database SQLite in-memory untuk menjalankan test di lokal.

**CI memakai PostgreSQL, bukan SQLite.** Job backend di `.github/workflows/ci.yml` menjalankan service `postgres:16`, `php artisan migrate --force`, `vendor/bin/pint --test`, lalu `php artisan test` dengan `DB_CONNECTION=pgsql`. Akibatnya beberapa kesalahan hanya muncul di CI, terutama tipe kolom: mencari kolom UUID dengan string yang bukan UUID lolos di SQLite tetapi gagal di PostgreSQL. Validasi nilai seperti itu (mis. `Str::isUuid`) sebelum dipakai di query, dan jangan menganggap test lokal yang hijau berarti CI juga hijau.

**Realtime (broadcast).** `phpunit.xml` memakai `BROADCAST_CONNECTION=null`, jadi tidak ada koneksi ke Reverb. Pengiriman event diuji dengan `Event::fake([NamaEvent::class])` lalu `Event::assertDispatched(...)` (lihat `tests/Feature/Realtime/*`). Driver `null` tidak menjalankan otorisasi channel, jadi test `POST /api/broadcasting/auth` memakai trait `Tests\Concerns\UsesReverbBroadcaster` (`useReverbBroadcaster()` mengganti ke driver reverb dengan kredensial palsu, tanpa jaringan, lalu mendaftarkan ulang `routes/channels.php`; `authorizeChannel('private-...')` mengirim request seperti Echo). Reverb yang mati disimulasikan dengan broadcaster palsu yang selalu melempar `BroadcastException` (`Broadcast::extend`) ditambah `Exceptions::fake()`, lalu dipastikan aksinya tetap tersimpan dan galatnya hanya dilaporkan (`RealtimeSignalFailureTest`).

**Penyaring konten aktif di Feature Test.** `RejectInappropriateContent` ada di grup `api` dan `web`, jadi data uji yang dikirim lewat HTTP ikut diperiksa. Isian dari faker atau ID acak bisa kebetulan terbaca sebagai kata terlarang setelah normalisasi (mis. segmen UUID `7aa1` → "tai"); karena itu nilai berbentuk UUID dilewati penyaring, dan kasus seperti ini ditambahkan ke dataset `tests/Unit/ContentFilterTest` (teks yang harus lolos dan yang harus ditolak). Perilaku middleware sendiri diuji di `tests/Feature/RejectInappropriateContentTest`.

Beberapa test menjaga aturan lintas kode, misalnya `tests/Unit/EloquentOnlyWritesTest` (tidak ada mass update langsung ke tabel tertentu) dan `tests/Feature/LetterTypeDefinitionConsistencyTest` (definisi jenis surat di seeder konsisten dengan template dan aturan isiannya).

Backend memiliki dua jenis pengujian:

| Jenis | Lokasi | Fokus |
|---|---|---|
| Unit Test | `apps/backend/tests/Unit` | Menguji logic pada service, repository, model, enum, migration, atau komponen Backend secara terisolasi. |
| Feature Test | `apps/backend/tests/Feature` | Menguji endpoint API dari request sampai response, termasuk autentikasi, otorisasi, validasi, status HTTP, dan struktur payload. |

### 3.1 Unit Test

1. Unit Test wajib ditambahkan atau diperbarui saat mengubah business logic service, query repository, perilaku model, enum, atau migration yang kritikal.
2. Test harus memverifikasi hasil logic dan efek samping yang relevan, misalnya data tersimpan, relasi/approval terbentuk, status berubah, atau akses ditolak.
3. Gunakan factory, `RefreshDatabase`, fake Laravel (misalnya notification), dan dependency yang diperlukan agar test deterministik serta tidak bergantung pada data lokal.
4. Nama test menjelaskan perilaku yang diuji, misalnya `test_create_letter_persists_letter_status_log_and_first_approval`.

### 3.2 Feature Test (Endpoint Test)

1. Setiap endpoint baru atau perubahan kontrak endpoint wajib memiliki Feature Test di `tests/Feature`.
2. Cakupan minimum endpoint meliputi: akses guest/tidak terautentikasi bila relevan, akses pengguna yang berwenang, validasi input gagal, respons sukses, status HTTP, dan bentuk data JSON.
3. Skenario otorisasi per role wajib diuji bila endpoint memiliki pembatasan role atau scope data.
4. Gunakan helper HTTP Laravel seperti `getJson`, `postJson`, `putJson`, atau `deleteJson`, kemudian assert dengan `assertStatus`, `assertJson`, `assertJsonPath`, atau assertion yang paling spesifik.
5. Feature Test tidak boleh bergantung pada database lokal; gunakan `RefreshDatabase` serta factory/seed data yang didefinisikan oleh test.

### 3.3 Menjalankan Test

Jalankan dari direktori `apps/backend`:

```bash
composer test
```

Atau jalankan seluruh test dengan:

```bash
php artisan test
```

Untuk menjalankan satu suite, gunakan `php artisan test --testsuite=Unit` atau `php artisan test --testsuite=Feature`; untuk satu berkas/test, `php artisan test --filter=LetterPaperOptionTest`. Format kode diperiksa `vendor/bin/pint --test` (CI menolak bila tidak rapi).

---

## 4. Kriteria Definition of Done Terkait Pengujian

Selaras dengan struktur task baku program (PIC, Reviewer, Deadline, Definition of Done), setiap task yang menyentuh logic kritikal pada S2 (Frontend) wajib menyertakan test terkait sebagai bagian dari Definition of Done sebelum masuk tahap QA Validation.

---

## Riwayat Revisi

| Versi | Tanggal | Perubahan |
|---|---|---|
| 1.0 | - | Rancangan Awal |
| 1.1 | 2026-09-12 | Menambahkan strategi pengujian Backend dengan PHPUnit, Unit Test, dan Feature Test endpoint. |
| 1.4 | 2026-12-05 | Frontend: test logika Pengajuan Data yang dicerminkan backend, interceptor `inappropriate_content`, `notificationTarget`, route akses terbatas, `realtimeSignals`. Backend: penyaring konten aktif di Feature Test dan dataset `ContentFilterTest` |
| 1.3 | 2026-11-21 | Pengujian realtime: frontend (Echo palsu, mock `useLiveRefetchInterval`, `TestQueryProvider`, event `visibilitychange` ber-bubble) dan backend (`Event::fake` untuk event broadcast, trait `UsesReverbBroadcaster` untuk otorisasi channel) |
| 1.2 | 2026-11-19 | Frontend: setup dan berkas test TypeScript, helper `src/test/fixtures.ts`, langkah CI; daftar wajib-uji diganti komponen yang ada (`canDecideOnLetter`, utilitas form surat, logika yang dicerminkan backend). Backend: CI berjalan di PostgreSQL 16 dengan migrate dan Pint, beda perilaku SQLite vs PostgreSQL, test arsitektur, `--filter` |
