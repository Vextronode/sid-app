# ARSITEKTUR FRONTEND
## SIDUTama (Sistem Informasi Desa) - Program Capstone Cibenda

| Atribut Dokumen | Keterangan |
|---|---|
| Kode Dokumen | SID-ARCH-FE-001 |
| Status | Berlaku (Aktif) - Versi 1.26 (diselaraskan ke source `apps/frontend` per 2026-12-13) |
| Audiens | Frontend Developer, Reviewer, Tech Lead |
| Sifat Dokumen | Keputusan struktural & alasan di baliknya. Aturan kode sehari-hari ada di `DEV-CODE-001`. |
| Dokumen Induk | `SID-ARCH-SYS-001` |

---

## 1. Tech Stack (dari `package.json`)

| Layer | Teknologi | Catatan |
|---|---|---|
| UI | React 19 (function component) | |
| Bahasa | TypeScript (`.ts`/`.tsx`, `tsconfig.json`) | `strict: true` (termasuk `noImplicitAny`, `strictNullChecks`, `useUnknownInCatchVariables`); `npm run typecheck` wajib 0 error dan dijalankan CI (Vite hanya membuang tipe, tidak memeriksanya). Aturan penulisan di `DEV-CODE-001` A.8 |
| Build | Vite 8 (Rolldown) | Alias `@` → `src`; `build` membuang `console.*`/`debugger`; vendor dipisah ke chunk `react`, `charts`, `pdfjs` |
| Styling | Tailwind CSS 4 via `@tailwindcss/vite` | Token di `index.css` (`@theme static`, palet `pb-*`) dan CSS custom property `--sid-*` di `styles/sid-global.css`; font Bricolage Grotesque & Plus Jakarta Sans (`@fontsource`) |
| Server state | TanStack Query 5 | `staleTime` 60 detik, `retry` 1, tanpa refetch saat fokus (bawaan; query realtime mengatur sendiri, lihat 6.10) |
| Realtime | `laravel-echo` 2 + `pusher-js` 8 (protokol Pusher ke Laravel Reverb) | Dimuat lewat `import()` dinamis (chunk sendiri) hanya bila backend mengaktifkan realtime; tanpa `@laravel/echo-react`. Lihat 6.10 |
| HTTP | Axios | `withCredentials` + `withXSRFToken` |
| Form | React Hook Form + Zod | |
| Routing | React Router 7 | |
| Grafik | Recharts | |
| PDF | `pdfjs-dist` (pratinjau PDF), `jspdf` | |
| Ikon | `lucide-react` | |
| PWA | `vite-plugin-pwa` (Workbox, `registerType: autoUpdate`) | Service worker mengimpor `public/push-handler.js` untuk Web Push |
| Test | Vitest + Testing Library + jsdom; Playwright (skrip screenshot) | |
| Kualitas | ESLint 10 + typescript-eslint, Prettier, Husky + lint-staged, `tsc --noEmit` | CI frontend: lint, format check (Prettier), typecheck, test, build |

---

## 2. Pola Arsitektur & Alur Data

SPA yang berkomunikasi dengan Laravel API lewat REST, terautentikasi Sanctum cookie.

- **Server state** (surat, warga, notifikasi, konten) lewat TanStack Query dengan kunci terpusat di `shared/lib/queryKeys.ts` (`surat`, `kependudukan`, `notifications`, `disasterAlerts`, `dashboard`, `webPushSubscribers`, `cms`, `adminConfig`). Aksi yang mengubah surat (mis. keputusan) meng-invalidate `queryKeys.surat.all`.
- **Realtime** (Laravel Reverb + Echo): event dari server hanya sinyal `{ type, id }`; `RealtimeBridge` menerjemahkannya menjadi invalidasi query, lalu data diambil ulang lewat REST. Polling tetap ada sebagai cadangan saat WebSocket mati atau putus (6.10).
- **Sesi** di `features/auth/contexts/AuthContext.tsx` (React Context): mengambil `GET /api/user`, CSRF `GET /sanctum/csrf-cookie`, logout `POST /logout`, dan membersihkan cache query saat logout.
- **UI state** tetap lokal (`useState`). Tidak ada state manager global (Redux/Zustand).
- **Identitas desa dari API.** Nama, logo, kontak, dan foto desa diambil dari `/api/villages/profile` atau `/api/public/*`; tidak di-hardcode di komponen.

---

## 3. Struktur Folder (aktual)

```
src/
  App.tsx                 definisi route + GuestRoute/ProtectedRoute
  main.tsx                QueryClientProvider + CSS global; host global DialogHost, ToastHost,
                          HorizontalScrollHints
  components/
    layout/               MainLayout, OfficialLayout, OperatorDesaLayout, WargaLayout,
                          AppHeader, SiteFooter, PublicPageHead, ScrollToTop
    ui/                   Button, Input, StatusBadge, OverdueBadge, SimplePagination, PageNumbers,
                          PageSizeSelect, usePageSize, pageRange, PageLoader, HorizontalScrollHints,
                          SelectOptions
  constants/              suratStatus
  features/
    auth/                 AuthContext (patchUser, revalidateUser, pemeriksaan role_forbidden), form
                          login/register, AuthLogo (lambang SIDUTama di kartu auth),
                          AccountVerificationPage (status verifikasi + ajukan ulang untuk akun
                          berakses terbatas), loginRedirect, userPhoto (foto akun vs foto jabatan)
    pengajuan-data/       pengajuan data penduduk publik: api, useCitizenDataSubmission (form per
                          orang/satu KK, token klaim di localStorage, aturan KTP & hubungan keluarga
                          sama dengan backend), SubmissionDetail (rincian untuk petugas),
                          shrinkImage (foto diperkecil ke 1600 px JPEG sebelum dikirim)
    surat/                API surat/tipe/saksi, DynamicSuratForm, FileUploader,
                          SignatureRequestsCard, FulfillmentPanel,
                          LetterTypeSettingsPanel, DetailSuratModal (pemohon), LetterTable,
                          LetterRowActions, dossier/ (LetterDossierModal, FlowTimeline,
                          DossierParts), util letterTypeConfig
    cetak-surat/          PdfCanvasPreview (pratinjau canvas pdf.js), DownloadSuratMenu
                          (pilih kertas + dokumen), PaperSizeToggle, generateSuratPDF
    warga-surat/, warga-help/
    profil-warga/         EditProfilWargaModal, ProfilePhoto (foto profil akun di halaman Profil;
                          warga mengganti foto lewat permintaan dari kamera)
    approval/             ApprovalStepRenderer, SuratDetailModal (approver), canDecideOnLetter,
                          api keputusan, useSuratDetail (detail surat untuk semua modal peran)
    approval-rt/, approval-rw/, approval-kadus/, approval-kades/ (pembungkus modal per peran)
    operator-desa/        roleNavigation (kapabilitas route operator), kartu dashboard
    data-warga/, pekerjaan/, kelola-wilayah/, manajemen-user/
    aktivasi-akun/        AktivasiAkunSection (pendaftaran akun menunggu aktivasi: foto, setujui,
                          tolak dengan catatan, aktivasi manual NIK yang diblokir) dan
                          FotoProfilRequestSection (permintaan ganti foto), PhotoZoom, fallbackNote
                          (keterangan kapan permintaan naik ke jenjang RW/Kadus)
    activity-log/         API & label Log Aktivitas (data penduduk, surat, tindakan akun, lainnya)
    pelanggan-notifikasi/ API & label menu Pelanggan Notifikasi (akun berlangganan Web Push)
    data-usaha/           Data Usaha Warga (CitizenBusinessAccessGate) dan UsahaSayaCard (Usaha Saya,
                          daftar/batal ke Cimart) di halaman Profil
    data-cpmi/            Data CPMI (MigrantWorkerAccessGate, CpmiLetterModal rincian pengajuan),
                          CpmiSayaCard (Data CPMI Saya di Profil), guardianRelation (hubungan
                          penanggung jawab dari SHDK, sama dengan backend `GuardianRelation`)
    organisasi/           OrganisasiManager (slot Ketua/Wakil/Anggota, promosi, foto anggota)
    kelola-berita/        berita + kategori berita
    profil-desa-admin/    Kelola Profil Desa (identitas, kop, logo, foto beranda, titik kantor
                          dari koordinat/link Google Maps, sambutan Kepala Desa)
    pengumuman/           API pengumuman beranda (halaman Kelola Pengumuman)
    peringatan-bencana/   peringatan SIGAP: DisasterAlertBar (bar merah publik) dan
                          PeringatanSigapPanel (tab Peringatan SIGAP di Kelola Pengumuman:
                          turunkan / tampilkan lagi), keduanya React Query + realtime;
                          useUnexpiredAlerts menyembunyikan peringatan tepat saat kedaluwarsa
    realtime/             Laravel Echo: realtimeClient (koneksi lazy, status hidup per cakupan),
                          RealtimeBridge (listener terpusat di App.tsx), useLiveRefetchInterval,
                          realtimeSignals (sinyal lokal untuk halaman antrean non-React Query),
                          api (GET /api/realtime/config, POST /api/broadcasting/auth)
    integrasi/            menu Integrasi (status dan token aplikasi pihak ketiga)
    info-admin/           Kelola Halaman Informasi (ListField: isian daftar dinamis)
    peraturan/, notifikasi/ (satu popover untuk semua peran, WebPushControls, deep link),
                          dashboard-mobile/
    beranda/              header publik (AccountNavLink: Masuk / Dashboard Saya), konten beranda,
                          PublicStickyChrome (bar peringatan SIGAP + header + bar pengumuman
                          menempel di semua halaman publik)
    profil-desa/          OrgChart (bagan Perangkat Desa, BPD, Lembaga Desa)
    berita/, info-desa/, info/ (halaman informasi: template + isian dari menu Halaman Informasi)
    cetak-surat/
  pages/                  halaman publik & warga; pages/admin untuk pejabat/operator
  components/ui/          PageLoader, UserAvatar (foto akun di header, avatar default)
  lib/                    api.ts (instance Axios + getSuratDetail; memancarkan event role_forbidden;
                          keputusan surat lewat features/approval/api),
                          downloadFile.ts (unduh/buka berkas terlindung sesi sebagai blob),
                          authEvents.ts, pdfjs.ts, constants/routes, constants/app (APP_NAME dari
                          VITE_APP_NAME, STAF_APP_LABEL)
  shared/lib/             queryClient, queryKeys, publicVillageParams, villageName, copyText,
                          villageMap (koordinat kantor → link Google Maps), localDate
                          (tanggal kalender YYYY-MM-DD menurut zona perangkat)
  shared/hooks/           useBodyScrollLock (kunci gulir halaman selama popup terbuka),
                          useConfirmDiscard, useQueryRefresh
  styles/                 sid-global.css, public.css, beranda.css
  test/                   setup Vitest, fixtures (partialFixture untuk data uji sebagian),
                          TestQueryProvider (QueryClient baru per render, tanpa retry)
  types/                  tipe domain & API lintas fitur (api, user, citizen, wilayah, letter,
                          news, notification); diimpor lewat `@/types`. react-css.d.ts mengizinkan
                          CSS custom property (`--sid-*`) di prop `style`
public/
  push-handler.js         handler `push` & `notificationclick` untuk service worker
  assets/                 ikon PWA dan aset seeder (logo/foto default)
```

Struktur berbasis fitur menjaga batas domain; halaman (`pages/`) merakit komponen fitur.

---

## 4. Lapisan API Client

`src/lib/api.ts` adalah satu instance Axios untuk seluruh panggilan:
- `baseURL` = `VITE_API_URL` atau origin halaman; `withCredentials` dan `withXSRFToken` aktif; header `Accept: application/json`, `X-Requested-With`.
- Interceptor respons: 403 dengan `code: password_change_required` → redirect ke `/change-password`; 422 dengan `code: inappropriate_content` (kata kasar atau emoji ditolak backend di form mana pun) → toast peringatan `notifyWarning` di satu tempat, lalu error tetap diteruskan ke form.
- Error lain diteruskan ke pemanggil; bentuk error backend adalah format Laravel `{ message, errors? }` (bukan `{ error: { code, message, details } }`).
- Modul API per fitur (`features/*/api*.ts`) membungkus endpoint domainnya.

**Tipe respons.** Bentuk data di `src/types/` disalin dari API Resource backend (`app/Http/Resources`), yang menjadi sumber kebenaran; field yang dikirim lewat `whenLoaded`/`when` ditandai opsional (`?`). Modul API memberi tipe lewat generic Axios, mis. `api.get<MessageResponse<Letter>>(...)`. Pembungkus yang dipakai:

| Tipe | Bentuk | Contoh endpoint |
|---|---|---|
| `ResourceResponse<T>` | `{ data }` | `PATCH /api/rts/{id}`, `GET /api/families/{id}` |
| `MessageResponse<T>` | `{ message, data }` | `GET /api/letters/{id}`, `POST /api/letters` |
| `CollectionResponse<T>` | `{ data: [] }` | `GET /api/hamlets`, `GET /api/notifications` |
| `PaginatedResponse<T>` | `{ data, meta }` (meta dibuat controller) | `GET /api/letters` |
| `LaravelPaginatedResponse<T>` | `{ data, links, meta }` (paginator Laravel) | `GET /api/families`, `GET /api/citizens` (+ `total`) |
| `ApiError` | `AxiosError<{ message?, errors?, code? }>` | semua error |

Bentuk yang hanya dipakai satu fitur diberi tipe di modul API fitur itu, mis. `FulfillmentProposal` (usulan Terapkan) di `features/surat/api/letterExtrasApi.ts` serta `SignatureRequest`/`SignatureBlock` di `signatureApi.ts`. Pesan galat untuk pengguna diambil dengan `getApiErrorMessage` (`shared/lib/apiError.ts`).

Bila resource backend berubah, tipe di `src/types/` ikut diperbarui pada perubahan yang sama.

---

## 5. Routing & Access Guard

Semua route didefinisikan di `App.tsx`; path publik, auth, profil, dan surat warga diambil dari konstanta `src/lib/constants/routes.ts`. Konvensi penamaan: kebab-case berbahasa Indonesia dan dikelompokkan per peran (`/admin/rt`, `/admin/rt/surat`), kecuali halaman auth yang memakai istilah baku bahasa Inggris (`/login`, `/register`, `/forgot-password`, `/reset-password/:token`, `/change-password`). Link reset password di email dibuat backend (`AppServiceProvider`) dan harus sama dengan `HAL_RESET_PASSWORD`.
- `GuestRoute` — untuk halaman login/register/lupa & reset password; user yang sudah login diarahkan ke halaman default role (atau `?redirect=` yang diizinkan) dan ke `/change-password` bila wajib ganti kata sandi.
- `ProtectedRoute allowedRoles` — belum login → `/login?redirect=...`; wajib ganti password → `/change-password`; akun berakses terbatas (`user.account_verification` terisi: pendaftar online yang menunggu verifikasi atau ditolak) → semua halaman ber-login diganti `AccountVerificationPage` di dalam `WargaLayout restricted` (tanpa menu surat dan Profil Saya); role tidak diizinkan → `/`.
- **Layout route** menjaga header/sidebar tetap terpasang: `PublicShell` (MainLayout) untuk halaman publik, `OfficialShell` (OfficialLayout, untuk 8 role pejabat) untuk seluruh `/admin/*`. OfficialLayout memakai sidebar operator (`OperatorDesaLayout`) untuk semua pejabat; menunya per peran dari `ROLE_NAVIGATION` (RT/RW/Kadus/Kades/Sekdes: Ringkasan, Permohonan Surat, Surat Saya, Data Penduduk, dan Manajemen Akun untuk RT/RW/Kadus), dengan tautan "Situs Desa" ke beranda publik di kaki sidebar. Warga tetap memakai bilah atas situs publik.
- Menu sidebar dan peran tiap halaman pejabat dicatat di `features/operator-desa/constants/roleNavigation.ts` (`OPERATOR_ROUTE_CAPABILITIES`), mis. `/admin/rt/*` untuk RT, `/admin/kades/*` untuk Kades & Sekdes, `/admin/data-warga` untuk Petugas, Kasi, Kaur; halaman kelola lain hanya Staf SIDUTama; `/admin/surat-saya` untuk semua pejabat.
- Data Penduduk & KK khusus-baca untuk RT/RW/Kadus/Kades/Sekdes: `/admin/rt/data-penduduk`, `/admin/rw/data-penduduk`, `/admin/kadus/data-penduduk`, dan `/admin/kades/data-penduduk` (Kades & Sekdes), menu "Data Penduduk" di sidebar. Semuanya memakai `DataWargaReadOnlyPage` yang sama dengan Kaur TU & Umum (tab Data Penduduk / Kartu Keluarga). Isinya dibatasi backend (`PopulationScope`); filter wilayah yang tampil diatur `wilayahFilterLevels(role)`: RT tanpa filter, RW hanya RT, Kadus RW + RT, Kaur/Kades/Sekdes Dusun + RW + RT. Di tab Kartu Keluarga hanya Kaur TU & Umum yang mendapat tombol "Lihat survei sosio-ekonomi" (`canViewSocioeconomic`, mode baca, sama dengan route backend `GET /families/{id}/socioeconomic`); pejabat lain tidak.
- **Tanggal kalender lokal.** "Hari ini" dan tanggal `YYYY-MM-DD` dibaca lewat `shared/lib/localDate.ts` (`todayDate`, `toLocalDateString`, `parseLocalDate`), bukan `toISOString().slice(0, 10)` atau `new Date('YYYY-MM-DD')` yang memakai UTC dan bergeser sehari antara 00.00–07.00 WIB. Waktu dari API (UTC, akhiran `Z`) tetap diparse sebagai titik waktu lalu ditampilkan dalam zona lokal.
- Halaman selain beranda dimuat lazy (`React.lazy` + `Suspense`).
- `/buka-notifikasi` adalah tujuan klik Web Push; meneruskan ke daftar surat yang sesuai peran (atau "Surat Saya" bila penerima adalah pemohon). Notifikasi non-surat diarahkan `features/notifikasi/utils/notificationTarget.ts`: `citizen_data_submission_submitted` → `/admin/pengajuan-data?pengajuan=<id>` (Staf SIDUTama/Kasi Pemerintahan), keputusan pendaftaran akun → `/surat-saya` (warga; tampil sebagai halaman status bila belum disetujui), `password_reset_requested` → `/admin/pengajuan-reset` (Staf SIDUTama).
- Halaman informasi (Kebijakan Privasi, Aksesibilitas, PPID) aktif di produksi; isian khas desa dari menu Halaman Informasi. Tidak ada konten atau route khusus mode dev.
- Respons 403 `code: role_forbidden` memancarkan event `sid:role-forbidden`; AuthContext memeriksa `/api/user` tanpa loader dan, bila perannya berubah (mis. dirotasi), memuat ulang ke `/login` sehingga `GuestRoute` meneruskan ke dashboard peran baru. Staf SIDUTama yang merotasi dirinya sendiri langsung dibawa ke `/surat-saya`.
- Nama aplikasi (`VITE_APP_NAME`, default SIDUTama) dipakai di judul login, `<title>` (plugin kecil di `vite.config.ts`), manifest PWA, dan label peran `staf_sid` ("Staf {nama aplikasi}").

| Kelompok | Route utama |
|---|---|
| Publik | `/`, `/berita`, `/berita/:id`, `/profil-desa` (`#peraturan-desa`, `#perangkat-desa`), `/bpd`, `/lembaga-desa` (`?lembaga=lpm\|karang_taruna\|pkk`), `/kebijakan-privasi`, `/aksesibilitas`, `/ppid`; `/peraturan-desa` diarahkan ke `/profil-desa#peraturan-desa` |
| Auth | `/login`, `/register`, `/forgot-password`, `/forgot-password/nik`, `/reset-password/:token`, `/change-password`; `/pengajuan-data` (`HAL_PENGAJUAN_DATA`, `GuestRoute`: pengajuan data penduduk untuk warga yang belum terdata, ditautkan dari halaman Daftar) |
| Warga | `/surat-saya` (Beranda: ringkasan Surat Saya), `/jenis-surat` (Ajukan Surat: form pengajuan), `/pengajuan-surat/:kode?`, `/surat-saya/daftar`, `/profil` |
| RT/RW/Kadus/Kades | `/admin/{rt,rw,kadus,kades}`, `/admin/{rt,rw,kadus,kades}/surat`, `/admin/{rt,rw,kadus,kades}/data-penduduk`, `/admin/{rt,rw,kadus}/manajemen-akun` (aktivasi akun & ganti foto warga) |
| Operator | `/admin/operator-desa`, `/admin/operator-desa/surat`, `/admin/data-warga`, `/admin/manajemen-user`, `/admin/pejabat-desa`, `/admin/kelola-{wilayah,pekerjaan,berita,peraturan,profil-desa}`, `/admin/pengaturan-persetujuan`, `/admin/alur-persetujuan`, `/admin/log-aktivitas`, `/admin/pengajuan-reset` (lupa sandi tanpa email), `/admin/pengajuan-data` (pengajuan data penduduk; Staf SIDUTama dan Kasi Pemerintahan, `?pengajuan=<id>` membuka rincian), `/admin/pelanggan-notifikasi`, `/admin/data-usaha` (+ `/:id`), `/admin/data-cpmi` (+ `/:id`; juga Kasi/Kaur/Kades/Sekdes sesuai flag backend), `/admin/integrasi` (token aplikasi pihak ketiga, khusus Staf SIDUTama), `/admin/organisasi/{bpd,lembaga}`, `/admin/pengumuman` (`?bagian=desa` Pengumuman Desa, `?bagian=sigap` Peringatan SIGAP), `/admin/halaman-informasi` |
| Pejabat (umum, termasuk Staf SIDUTama) | `/admin/profil`, `/admin/surat-saya` |

---

## 6. Komponen Kunci

### 6.1 `ApprovalStepRenderer`
Merender tombol Setuju/Tolak (tahap final: "Setujui & terbitkan") di footer popup detail hanya bila `canDecideOnLetter` terpenuhi: step aktif (`current_step.approver_position`) cocok dengan role user (`rt` → rt; `kepala_desa` → kepala_desa/sekretaris_desa), status surat masih dapat diputuskan (`pending` atau `in_progress`, termasuk surat RT yang tahap RT-nya dilewati), dan belum ada keputusan untuk level itu. RW, Kadus, Kasi/Kaur tidak pernah mendapat tombol. Tolak membuka kotak alasan wajib; Escape/Batal meminta konfirmasi bila alasan sudah diketik.

### 6.2 `DynamicSuratForm`
Membangun form pengajuan dari `letter_type.form_fields` (text, textarea, date, number, nik, select, file, occupation, repeater, family_members; isian bersyarat `visible_when` disembunyikan, begitu pula opsi `select` ber-`visible_when` yang syaratnya tidak terpenuhi; anggota KK yang sudah dipilih di baris repeater lain dan Kepala Keluarga yang sudah dipilih (aturan `one_head`) tetap tampil sebagai pilihan nonaktif bertanda `SelectOptions`, lihat bagian 7; isian ber-`section` dikelompokkan di bawah judul bagian dengan kartu data diri pemohon di atasnya; isian tanggal ber-`report_deadline` menampilkan peringatan tidak memblokir bila tanggal peristiwa melewati batas pelaporan, `utils/reportDeadline.ts`), lalu mengirim `multipart/form-data` (`payload[...]`, `files[...]`). Tidak ada slot tanda tangan: surat ditandatangani basah setelah terbit. Validasi akhir tetap di backend.

### 6.3 Saksi & Terapkan
`SignatureRequestsCard` ("Permintaan Saksi": setujui dengan kata sandi/tolak/blokir permintaan saksi dan persetujuan; profil warga & pejabat), `LetterExtrasPanel` (status saksi, ganti saksi yang menolak/kedaluwarsa), `FulfillmentPanel` (tinjau & Terapkan perubahan data untuk Kasi/Kaur/Petugas; tabel usulan `.sid-fulfillment-table` dan `MemberChangesForm` rata tengah seluruhnya, isian NIK/No. KK hanya menerima 16 digit angka, galat Terapkan seperti NIK sudah terdaftar tampil tepat di atas tombol Terapkan dan digulir ke layar), `LetterTypeSettingsPanel` (masa berlaku, kategori Persuratan Desa / Layanan Kependudukan dengan petugas yang mengikutinya, status aktif).

### 6.4 Web Push
`useWebPushSubscription` + `WebPushControls`: meminta izin, `PushManager.subscribe()` dengan kunci publik VAPID dari `GET /api/push-subscriptions/config` (dimuat sebelum tombol ditekan), lalu `POST /api/push-subscriptions`; menonaktifkan memanggil `DELETE`. `push-handler.js` menampilkan notifikasi dan membuka URL same-origin saat diklik.

### 6.5 Daftar berhalaman
Bar pagination memakai `PageNumbers` (jendela tiga nomor bergeser dengan elipsis, `pageWindow.ts`), teks rentang `formatPageRange` ("1–50 dari 266 data"), dan `PageSizeSelect`. Pilihan baris per halaman (10/25/50; Kelola Berita 6/12/24) disimpan per daftar oleh `usePageSize` di `localStorage` (`sid-page-size:<daftar>`) dan dikirim sebagai `per_page` untuk daftar yang berpaginasi di server; mengganti pilihan kembali ke halaman 1.

### 6.6 Daftar & popup detail surat
- `LetterTable` dipakai semua daftar surat pejabat (RT, RW, Kadus, Kades/Sekdes, Kasi/Kaur/Petugas). Header dan sel memakai perataan yang sama; di ≤767px baris menjadi kartu. Halaman tabel selebar kontainer navbar (1200px), Kasi/Kaur selebar area konten di samping sidebar. `.rw-page-content` memakai `box-sizing: border-box`, jadi padding tidak menambah lebar dan halaman tidak melewati area di samping sidebar (tanpa gulir menyamping, footer tabel tidak terpotong).
- Kepala halaman pejabat: judul `h1` + satu baris keterangan `p` tepat di bawahnya (dibungkus satu `div` bila ada tombol aksi di kanan); tanpa breadcrumb atau label di atas judul. Gayanya satu sumber di akhir `sid-global.css` (`.sid-operator-layout .sid-operator-main-content h1` dan `h1 + p`: 24px/700 dan 14px abu-abu).
- Tabel dashboard (`.sid-operator-table`, `.sid-wilayah-table`, `LetterTable`): judul kolom selalu rata tengah. Isi sel rata kiri bila panjangnya beda-beda (nama, email, alamat, judul, keterangan, daftar perubahan log) dan rata tengah (kelas `center` / `sid-letter-table-center`) bila seragam (nomor urut, kode, NIK/No. KK, tanggal, jumlah, RT/RW, jabatan, pil status). Di Log Aktivitas semua kolom tengah kecuali Perubahan/Keterangan; tabel Terapkan (`.sid-fulfillment-table`) tengah seluruhnya, termasuk isiannya. Kolom Aksi selebar grup tombol terlengkap (`width: 1%`). Di `.sid-operator-table` dan `.sid-wilayah-table` tombol rata kanan, sehingga baris yang tombolnya tidak lengkap sejajar ujung kanan. Di `LetterTable` tombol rata kiri dan tombol Detail/Proses minimal 6,25rem, sehingga tombol itu sejajar di setiap baris walau hanya sebagian baris punya Unduh. Di kartu `LetterTable` (layar sempit) tombol aksi memenuhi lebar kartu dan pindah ke baris berikutnya bila tidak muat.
- Modal (`.sid-modal`): input/select/textarea tanpa kelas, serta `<h2>`/`<p>` polos, otomatis memakai gaya form bersama (garis tepi, fokus, readonly abu-abu); pilihan radio organisasi (`.sid-org-choice`) berupa kartu pilihan.
- `LetterRowActions` mengisi kolom Aksi sesuai peran: **Proses** (primer) bila giliran pengguna memutus (RT di tahap RT, Kades/Sekdes di tahap final), selain itu **Detail**; **Unduh** hanya bagi yang lolos LetterPolicy::download (pemohon, Kades/Sekdes, Kasi/Kaur, Petugas) untuk surat final; pemohon juga mendapat **Hapus** untuk surat yang belum terbit.
- `LetterDossierModal` adalah kerangka popup "meja dokumen": surat di kiri (`PdfCanvasPreview`), panel berkas di kanan, aksi di footer. Isinya per peran: pemohon (`DetailSuratModal`) melihat progres generik tanpa nama pejabat, alasan penolakan, masa berlaku, dan keadaan kosong bila surat belum terbit/kedaluwarsa; approver dan pemantau (`SuratDetailModal`) melihat pratinjau draf, tahapan lengkap dengan pemutus dan catatan, serta Setuju/Tolak bila berwenang; Kasi/Kaur (`OperatorSuratPreviewModal`) melihat riwayat persetujuan dan menu unduh. Data label–isi (pemohon, isian surat, saksi) tampil lewat `DossierFacts` sebagai tabel dua kolom bergaris: label di kiri, isi di kanan. Di ≤900px popup memenuhi layar setinggi `100dvh`; hanya isi di tengah yang bergulir dan footer aksi (Setuju/Tolak, Unduh) tetap di bawah. `useBodyScrollLock` mengunci gulir halaman di belakang popup selama popup terbuka.
- Tahapan di popup (`FlowTimeline`, lewat `getLetterTrackingState`) dihitung dari `getLetterProgress`, sama dengan daftar dan halaman Surat Saya: surat berstatus Menunggu sudah di tahap RT, surat yang masih menunggu saksi masih di tahap Diajukan. Pemohon dan pejabat melihat posisi yang sama; pejabat juga melihat siapa yang memutus.
- Pratinjau selalu dirender sebagai canvas pdf.js di dalam halaman (klik kanan diblok), tidak pernah di tab/iframe viewer PDF browser yang punya tombol unduh. Pemohon hanya melihat pratinjau setelah surat terbit; pejabat yang memutus melihatnya selama proses (lihat `GET /letters/{letter}/preview`).
- `DownloadSuratMenu`: tanpa pilihan format TTD (surat terbit tanpa TTD dan stempel, dibubuhkan basah di kantor desa). Menu selalu dibuka: baris pertama `PaperSizeToggle` (A4 | F4, bawaan F4 = `DEFAULT_PAPER` di `utils/paperSize.ts`, peran `menuitemradio`), lalu dokumen (`surat.documents`, petunjuk menyebut kertas template `documents[].paper`). Pilihan kertas dikirim sebagai `?paper=`; backend menskalakan PDF utuh sehingga tampilan sama, hanya ukurannya berubah. `PdfCanvasPreview` punya toggle yang sama di atas pratinjau (tetap saat berpindah tab dokumen), begitu pula dokumen pendukung (`LetterExtrasPanel`) dan formulir isi tangan (`LetterTypePicker`). Pilihan tidak disimpan; tiap menu/pratinjau mulai dari F4. Selama berkas disiapkan, ikon tombol berganti pemutar dan labelnya tetap (status dibacakan lewat teks tersembunyi), jadi lebar tombol tidak berubah. Petunjuk di detail surat (`LETTER_PICKUP_HINT`, `FORM_DOWNLOAD_HINT`) mengarahkan pemohon mengambil surat/formulir bertanda tangan di kantor desa.

### 6.7 Layanan tanpa surat (F11 Pendataan CPMI)
Jenis surat dengan `produces_letter = false` tidak punya pratinjau atau unduhan. Popup detail menampilkan rincian isian per section (tabel dua kolom `DossierFacts` per blok, repeater dipecah per entri, tombol buka lampiran), dan `DownloadSuratMenu` diganti label **Data tersimpan**. Kelola Jenis Surat menampilkan hasilnya sebagai "Data (tanpa surat)". Form F11 diisi awal dari pendataan sebelumnya (`GET /profile/migrant-workers/prefill`) dan menampilkan hubungan penanggung jawab dari KK (`GuardianRelationHint`) sebelum dikirim. Menu Data CPMI (`/admin/data-cpmi`, `/admin/data-cpmi/:id`) dan Data Usaha (`/admin/data-usaha`, `/admin/data-usaha/:id`) dijaga dua lapis: peran operator di `roleNavigation`, lalu flag dari `/api/user` (`can_view_migrant_workers`, `can_view_citizen_businesses`) lewat komponen AccessGate. Keduanya tampil untuk peran pembaca Data Penduduk: Staf SIDUTama, Kasi Pemerintahan, Kaur TU & Umum, dan Kades/Sekdes (seluruh desa), serta RT, RW, dan Kadus (isinya dibatasi wilayah oleh backend; filter dusun Data CPMI disembunyikan). Di halaman detail, tautan ke SKU/pengajuan F11 hanya tampil bila `can_view_letter` bernilai `true`; dokumen CPMI tetap bisa dibuka. Tab Aktivasi Akun dan Ganti Foto di RW/Kadus menampilkan keterangan kapan permintaan naik ke jenjangnya (`fallbackNote`).

### 6.8 Permintaan akun
`ManajemenAkunPage` (`/admin/{rt,rw,kadus}/manajemen-akun`, dan bagian dari `/admin/manajemen-user` untuk Staf SIDUTama) memuat `AktivasiAkunSection` dan `FotoProfilRequestSection`: daftar permintaan berhalaman dengan foto (zoom), jenjang pemegang, dan tombol Setujui/Tolak hanya bila `can_decide`. Halaman Daftar mewajibkan foto wajah dari kamera (dipotong 1:1). `/forgot-password/nik` (`PasswordResetRequestPage`) untuk akun tanpa email: mengirim NIK + tanggal lahir, menyimpan token klaim di browser, memeriksa status, lalu membuat kata sandi baru setelah disetujui; Staf SIDUTama memutuskannya di `/admin/pengajuan-reset`. Pendaftar yang baru mendaftar bisa langsung masuk: `AccountVerificationPage` menampilkan status (menunggu/ditolak + catatan + sisa kesempatan), memeriksa ulang sesi (`revalidateUser`) saat notifikasi baru masuk atau sinyal realtime pendaftaran miliknya datang, dan bila ditolak menyediakan form ajukan ulang dengan foto kamera baru (`POST /api/account-registration/reapply`). Disetujui = fitur penuh terbuka tanpa login ulang; NIK diblokir = sesi ditolak 403 dan pengguna keluar.

### 6.8a Pengajuan data penduduk
`PengajuanDataPage` (`/pengajuan-data`, publik) memandu warga yang belum terdata: pilih per orang atau satu KK, isi data KK (RT dari `GET /api/public/citizen-data-submissions/options`), anggota (maks. sesuai `max_members`; pilihan hubungan keluarga disaring menurut jenis kelamin dan status kawin, dan Kepala Keluarga yang sudah dipilih anggota lain ditandai nonaktif (`familyHeadTakenBy`); foto KTP wajib bagi yang berusia 17+ atau pernah kawin), foto KK, dan foto wajah dari kamera (1:1). Foto diperkecil `shrinkImage` sebelum diunggah. Setelah terkirim, token klaim disimpan di `localStorage` dan kode `PD-XXXX-XXXX` ditampilkan untuk dicatat; status bisa dicek dari perangkat lain dengan kode + No KK. `PengajuanDataPendudukPage` (`/admin/pengajuan-data`) adalah antrean pemeriksa: filter status dan kode, rincian (`SubmissionDetail`: anggota, tanda NIK sudah terdata, tanda KK sudah ada, foto KK/KTP/wajah lewat endpoint terlindung), Setujui, dan Tolak dengan catatan; antrean ikut berubah lewat sinyal realtime `citizen-data-submissions`.

### 6.9 Surat Saya
`MyLettersList` dipakai halaman Surat Saya pejabat (`/admin/surat-saya`) dan warga (`/surat-saya/daftar`): filter status dengan jumlah dari `GET /letters/summary?scope=mine`, dan jalur tahapan per surat (Diajukan → RT → Desa → Terbit) yang dihitung `letterProgress.ts` dari `status`, `current_step`, dan `rejected_at_step`. Pelacak surat per tanggal di halaman Surat Saya warga (`SuratDateTracker`, `/surat-saya`) memakai jalur yang sama (`getLetterProgress` + `getStageState`), termasuk tahap Unggah hasil → Verifikasi untuk formulir pelayanan. Di bawah tahapan tampil kalimat posisi surat; untuk surat ditolak, kalimat itu diganti kotak berisi tahap penolakan dan alasannya. Halaman ajukan surat pejabat memakai `LetterTypePicker` (kartu jenis surat) sebelum `DynamicSuratForm`. Ringkasan jenis surat terpilih menampilkan persyaratan, `carry_documents`, dan bagian "Formulir yang diisi tangan" (`HandwrittenForms`) bila `handwritten_forms` tidak kosong: tombol Unduh per formulir memanggil `downloadFile(handwrittenFormUrl(id, key), 'formulir-<kode>-<key>.pdf', { download: 1 })` (sesi login, PDF berisi identitas pemohon), galatnya dibaca `downloadErrorMessage`. Isian tanggal `upcoming` dibatasi `min` hari ini di input dan ditolak skema zod bila sebelum hari ini (kebalikan `past`). Nilai awal isian `prefill_from_applicant` dibaca dari `user.citizen`, termasuk `domicile_duration_hint` (saran lama berdomisili Pengantar SKCK dari backend: "Sejak lahir" untuk warga lokal, lama sejak tercatat untuk pendatang); isian `from_applicant` seperti status perkawinan SKCK disembunyikan bila datanya ada dan baru ditanyakan bila kosong.

### 6.10 Realtime (Laravel Echo + Reverb)
Pengganti polling untuk data yang berubah karena aksi orang lain.

- **Koneksi** (`features/realtime/realtimeClient.ts`): satu instance Echo untuk seluruh aplikasi, dibuat saat langganan pertama dan hanya bila `GET /api/realtime/config` mengembalikan `enabled: true`. `host`/`port`/`scheme` `null` berarti ikut origin halaman (stack Docker: Nginx meneruskan `/app/` ke Reverb). Channel private diotorisasi lewat instance axios bersama (`POST /api/broadcasting/auth`, cookie sesi + XSRF), bukan pengirim bawaan pusher-js. Gagal memuat konfigurasi berarti tetap polling dan dicoba lagi pada langganan berikutnya.
- **Listener terpusat** (`RealtimeBridge`, dipasang di `App.tsx` di dalam `AuthProvider`):

| Channel | Siapa | Event → invalidasi |
|---|---|---|
| `disaster-alerts` (publik) | semua, termasuk tanpa login | `.disaster-alerts.changed` → `disasterAlerts.staffAll` segera, `disasterAlerts.public` setelah jeda acak ≤3 detik (bar publik bisa terbuka di banyak perangkat sekaligus) |
| `announcements` (publik) | semua, termasuk tanpa login | `.announcement.changed` → sinyal `announcements` segera (menu Pengumuman milik Staf), lalu `invalidatePublicVillageInfo()` setelah jeda acak ≤3 detik (bar pengumuman publik) |
| `App.Models.User.{id}` (private) | akun aktif yang tidak wajib ganti sandi | `.notification.created` → `notifications.all`; `.letter.changed` → surat (lihat baris berikut); `.account.changed` → `revalidateUser()` (akun nonaktif langsung keluar, peran baru langsung memakai menunya) |
| `letters.staff` (private) | akun non-warga | `.letter.changed` → `surat.all` + `dashboard.letterStats`, digabung bila datang beruntun dalam 300 ms |
| `citizen-data-submissions.staff` (private) | Staf SIDUTama, Kasi Pemerintahan | `.citizen-data-submission.changed` → sinyal `citizen-data-submissions` |
| `area-requests.staff` (private) | RT, RW, Kadus, Staf SIDUTama | `.account-registration.changed` → sinyal `account-registrations`; `.profile-photo-request.changed` → sinyal `profile-photo-requests` |
| `web-push-subscribers.staff` (private) | Staf SIDUTama | `.web-push-subscriber.changed` → `webPushSubscribers.all` (Pelanggan Notifikasi), digabung bila beruntun dalam 1 detik (satu langganan mengirim dua sinyal; pengumuman massal bisa mengubah status banyak perangkat) |

  Halaman antrean (Pengajuan Data, Aktivasi Akun, Ganti Foto) dan menu Pengumuman memuat datanya sendiri, bukan React Query, jadi event diteruskan sebagai sinyal lokal (`features/realtime/realtimeSignals.ts`); halaman mendengarkan lewat `useRealtimeSignal(sinyal, muatUlang)`, digabung bila beruntun dalam 300 ms. Channel akun juga menerima `.account-registration.changed` dan `.profile-photo-request.changed` untuk permintaan milik warga itu: sesi diperiksa ulang tanpa loader (`revalidateUser`) dan status ganti foto di Profil (`ProfilePhoto`) dimuat ulang. Saat tersambung kembali, semua sinyal dikirim ulang.

  Channel private ditinggalkan saat logout atau akun berganti.
- **Cakupan dan polling cadangan**: tiap channel memasok cakupan (`notifications`, `letters`, `disaster-alerts`, `announcements`, `citizen-data-submissions`, `account-requests`, `web-push-subscribers`); channel akun warga memasok `notifications` + `letters`, pejabat mendapat `letters` dari `letters.staff`. `useLiveRefetchInterval(cakupan, ms)` mengembalikan `REALTIME_SAFETY_INTERVAL` (5 menit) selama WebSocket tersambung **dan** channel cakupan itu berhasil di-subscribe; selain itu interval polling biasa (`ms`). Dipakai `useNotifications` (30 detik), `useSuratListQuery`/`useSuratSummaryQuery` (30 detik), `SuratStatChart` (60 detik), `usePublicDisasterAlerts`, `PeringatanSigapPanel`, dan `PelangganNotifikasiPage` (60 detik).
- **Tersambung kembali**: query ber-`meta: REALTIME_QUERY_META` di-invalidate karena Reverb tidak mengirim ulang event selama putus.
- **Pengumuman beranda**: `usePublicVillageInfo` (identitas desa, kontak, pengumuman) memakai satu permintaan bersama di level modul, bukan React Query. `invalidatePublicVillageInfo()` membuang permintaan itu dan memuat ulang hanya bila ada komponen publik yang terpasang; tanpa pendengar, komponen publik berikutnya yang memuat data baru (layar admin tidak ikut menembak `/api/public/home`). Cadangan selama ada pendengar: muat ulang saat tab kembali dilihat bila data berumur ≥60 detik, saat WebSocket tersambung kembali, dan polling `PUBLIC_INFO_POLL_MS` (2 menit) bila cakupan `announcements` tidak hidup (hidup: hanya bila berumur ≥`REALTIME_SAFETY_INTERVAL`). Tab disembunyikan tidak di-polling.
- **Peringatan bencana**: bar publik dan tab staf memakai React Query (`queryKeys.disasterAlerts`). `useUnexpiredAlerts` menyembunyikan peringatan tepat saat `expires_at` lewat tanpa menunggu pemuatan ulang; data terakhir tetap tampil bila pemuatan gagal.

### 6.11 Pola form dan halaman admin
- **Tombol simpan tidak dimatikan diam-diam.** Tombol Tetapkan dan Rotasi di Pejabat Desa tetap aktif; bila NIK belum dicek (Cari), calon tidak lolos, atau foto belum diunggah, klik dijawab toast peringatan yang menyebut syarat yang kurang. Input foto karena itu tidak `required` (validasi bawaan browser akan mendahului peringatan cek NIK).
- **Galat di dekat aksinya.** Pesan gagal simpan tampil di dekat tombol yang memicunya, bukan hanya di atas halaman: Terapkan (`FulfillmentPanel`), form Kelola Jenis Jabatan (`OfficialPositionTypeManager`: galat tabel di atas tabel, galat form di atas tombolnya), dan baris tahap di Pengaturan Batas Waktu Persetujuan (`ApprovalSettingPage`).
- **Form di bawah daftar.** Tombol Ubah di Kelola Jenis Jabatan menggulir form ubah ke layar (`scrollIntoView`, tanpa animasi bila `prefers-reduced-motion`), memfokuskan isian nama, dan menandai barisnya (`tr.is-editing`). Modalnya selebar 760px agar kolom Aksi terlihat tanpa digeser di desktop.
- **Satu tata letak untuk semua layar.** `sid-desktop-page` disembunyikan di ≤767px, jadi hanya dipakai berpasangan dengan `sid-mobile-page` (dashboard RT/RW/Kadus/Kades). Halaman lain memakai satu tata letak responsif; Pengaturan Batas Waktu Persetujuan memakai grid dua kolom di ponsel dan kolom tetap di desktop sehingga semua tahap sejajar.
- **Tombol toolbar tidak menyusut.** Di kartu aplikasi Integrasi, grup tombol `shrink-0` dan deskripsi di kiri yang terlipat, sehingga Nonaktifkan/Terbitkan token baru tetap sebaris saat sidebar terbuka; di ponsel tombol mengisi barisnya. Tombol modal berita (`.sid-berita-modal-actions`) tidak melipat labelnya; di ponsel Hapus Berita selebar modal lalu Batal + Simpan berbagi satu baris.
- **Aset produktif tanpa JSON.** Survei sosio-ekonomi KK mengisi `productive_assets` lewat `ProductiveAssetsField` (`features/data-warga`): satu baris per aset (jenis dengan saran `ASSET_SUGGESTIONS` + keterangan), kartu dua baris di ≤480px, dan daftar teks pada mode baca. `utils/productiveAssets.ts` mengubah objek API `{ jenis: keterangan | null }` menjadi baris (data lama berupa daftar atau nilai bukan teks dibaca sebagai teks) dan kembali; jenis kosong atau ganda ditolak. Aset hanya dikirim bila barisnya diubah (data lama tersimpan apa adanya); semua baris dihapus = `null`.
- **Judul halaman publik dari data desa.** Halaman Berita memakai `usePublicVillageInfo` + `formatVillageName` untuk judul dan keterangan ("Berita Desa …"), dengan cadangan "Berita Desa" bila data desa belum ada.

---

## 7. Design System

Tailwind v4 CSS-first. Token warna aplikasi didefinisikan di `src/index.css` (`@theme static`, palet `pb-*` seperti `pb-ink`, `pb-laut`, `pb-padi`) dan variabel `--sid-*` di `styles/sid-global.css` (mis. `--sid-primary: #185fa5`). Komponen memakai utility dari token tersebut, bukan hex arbitrer.

Area dashboard yang bisa digeser menyamping (tabel, tab wilayah, filter Surat Saya, stepper) diberi penanda oleh `HorizontalScrollHints` (dipasang sekali di `main.tsx`). Komponen ini mengamati wadah dari daftar selektor `HSCROLL_SELECTOR` (`components/ui/hscroll.ts`, bersama `getHScrollState`; `.sid-operator-table-wrapper`, `.sid-table-wrapper`, `.sid-letter-table-wrap`, dll.; wadah lain cukup diberi atribut `data-hscroll-area`), menulis `data-hscroll="start|middle|end"` pada wadah, lalu menggambar bayangan + panah di tepi yang masih bisa digeser: di ujung kiri panah kanan, di ujung kanan panah kiri, di tengah keduanya. Penanda berposisi `fixed` (tidak ikut terpotong `overflow` wadah), z-index tepat di atas lapisan wadahnya (termasuk di dalam popup), tidak menangkap klik, dan disembunyikan saat cetak. Tombol primer `.sid-primary-button` setinggi minimal 2,5rem dengan label tebal.

Pilihan dropdown yang tidak bisa dipilih karena sudah dipakai dirender lewat `SelectOptions` (`components/ui/SelectOptions.tsx`): pilihan yang masih bebas di atas, yang sudah dipakai dikumpulkan di `<optgroup>` paling bawah (`.sid-optgroup-taken`, judul merah tebal) sebagai `<option disabled>` `.sid-option-taken` (miring, merah di latar merah muda) beserta pemakainya. Dipakai di Tetapkan Pejabat (jabatan tunggal dan Dusun/RW/RT yang sudah dijabat, grup "Sudah dijabat (ganti lewat tombol Rotasi)", mis. "Kepala Desa - Budi Santoso"; `WilayahCascadeFields` menerima `takenNote` + `takenLabel`), Peran dalam KK di form Data Warga (Kepala Keluarga bila KK sudah punya kepala aktif selain warga yang diedit; pilihan itu dikosongkan bila KK diganti ke KK yang sudah berkepala), Hubungan dalam Keluarga di Pengajuan Data, serta anggota KK dan SHDK Kepala Keluarga di form surat ("Anggota ke-1", `repeaterRowTitle`, `headTakenBy`). Pilihan yang tidak cocok (jenis kelamin, status kawin, usia, wilayah nonaktif) tetap disaring, bukan ditandai. Warna `<option>` hanya tampil di daftar pilihan Chrome/Edge/Firefox desktop; picker bawaan ponsel dan macOS tetap menampilkan judul grup dan pilihan nonaktif berwarna abu-abu. Di kartu auth berfoto (`color-scheme: dark`) judul grup memakai merah muda terang agar terbaca.

Toast (`shared/lib/toast.ts`, `ToastHost`) punya nada `success`, `info`, `warning` (ikon segitiga, 6 detik, dipakai penolakan kata kasar/emoji dan syarat yang belum dipenuhi), dan `error` (5 detik). Aksi yang berhasil memanggil `notifySuccess`; aksi yang gagal (simpan, hapus, setujui, unggah) membaca pesannya lewat `notifyApiError(error, cadangan)` (`shared/lib/apiError.ts`), yang mengembalikan pesan yang sama dengan `getApiErrorMessage` untuk ditampilkan inline sekaligus menampilkan toast `error`, sehingga kegagalan tetap terlihat walau pesan inline di luar layar (mis. modal panjang). Galat yang sudah ditangani interceptor (`inappropriate_content`, `password_change_required`) tidak di-toast lagi. Galat memuat data dan aksi yang sudah memakai `alertDialog` tetap memakai `getApiErrorMessage`. Logo aplikasi SIDUTama: `public/assets/image/Logo-SID.webp` (penuh), `Logo-SID-full.webp`, dan `Logo-SID-mark.webp` (lambang tanpa tulisan, dipakai `AuthLogo` dan favicon).

---

## 8. Build, PWA & Environment

- `.env`: `VITE_APP_NAME`, `VITE_API_URL`. Realtime dan Web Push tidak butuh env frontend: alamat dan key Reverb dibaca saat runtime dari `GET /api/realtime/config`, kunci publik VAPID dari `GET /api/push-subscriptions/config`, jadi image `sid-web` tetap satu untuk semua lingkungan.
- Dev server `127.0.0.1:5173` mem-proxy `/api` dan `/sanctum` ke `127.0.0.1:8000`. WebSocket lokal langsung ke `php artisan reverb:start` (`127.0.0.1:8080`, dari `REVERB_CLIENT_*` backend).
- PWA manifest (nama "SIDUTama Cibenda", ikon 192/512/maskable dibuat `src/lib/utils/generatePWAIcons.mjs` dari logo SIDUTama berlatar putih agar tidak tampil hitam di launcher; favicon dari `Logo-SID-mark.webp` tetap transparan), `navigateFallback` ke `index.html` kecuali `/api`, `/sanctum`, `/storage`, `/up`; gambar di-cache `StaleWhileRevalidate` 7 hari; chunk pdfjs tidak di-precache.
- Image Docker `sid-web` menyajikan hasil build lewat Nginx bersama proxy ke PHP-FPM (lihat `deploy/`).

---

## 9. Referensi Silang

| Kebutuhan | Dokumen |
|---|---|
| Aturan kode | `DEV-CODE-001` |
| Testing | `DEV-TEST-001` |
| Kontrak API | `docs/api_spec/openapi.yaml` |
| Pipeline & otorisasi backend | `SID-ARCH-BE-001` S3, S4 |

---

## 10. Riwayat Revisi

| Versi | Tanggal | Perubahan |
|---|---|---|
| 1.0 | - | Penyusunan awal |
| 1.1 | - | Terminologi `flow_steps`, RW tanpa tombol keputusan, catatan scope Tier 2 |
| 1.2 | 2026-10-16 | Diselaraskan ke source: stack aktual (React 19, Vite 8, Tailwind 4, PWA), struktur folder aktual, API client & format error Laravel, routing berbasis layout route + `roleNavigation`, komponen form dinamis/TTD/Terapkan/Web Push, token desain `pb-*` |
| 1.3 | 2026-10-20 | Komponen daftar berhalaman (pilihan baris per halaman, teks rentang) dan Surat Saya (`MyLettersList`, `LetterTypePicker`) |
| 1.4 | 2026-10-30 | Source frontend kini TypeScript (`.ts`/`.tsx`): baris Bahasa di tech stack, nama file di struktur folder dan rujukan diselaraskan |
| 1.5 | 2026-10-30 | Folder `src/types/` (tipe domain & API dari API Resource backend) dan tabel tipe respons di S4 |
| 1.6 | 2026-10-30 | Komponen yang tidak dipakai dihapus (antara lain `NewsCard`, `PageWatermark`, `QuickNavButtons`, komponen statis `profil-desa`), juga `authService` dan fungsi alur lama di `statusFlow` |
| 1.7 | 2026-10-31 | Hook `useSuratDetail` bersama (pengganti 4 hook per peran), satu `NotificationPopover`, `lib/downloadFile` untuk semua berkas terlindung; alasan penolakan, anggota KK, dan label wilayah jabatan dari API v5.4; id UUID di `src/types` |
| 1.8 | 2026-10-31 | `features/surat` bebas `any` implisit: tipe usulan Terapkan, tanda tangan, dan ringkasan surat (`LetterSummary`); salinan lokal `serverMessage` diganti `getApiErrorMessage`; `SURAT_STATUS` bertipe literal |
| 1.9 | 2026-10-31 | Organisasi, profil-desa-admin, kelola-wilayah, beranda, dan kelola-berita bebas `any` implisit: `src/types/news.ts`, `types.ts` per fitur (organisasi, profil-desa-admin, kelola-wilayah), context wilayah bertipe; `EditInformasiUmumModal` dan `dummyBerita` yang tidak dipakai dihapus |
| 1.10 | 2026-10-31 | `pages` bebas `any` implisit: tipe respons log aktivitas, pengumuman, halaman info, peraturan, pengaturan & alur persetujuan, calon pejabat; form Edit Warga diisi lengkap lewat `citizenToForm` (sebelumnya data di luar 10 isian terhapus saat disimpan); `toDetail` yang tidak dipakai dihapus |
| 1.11 | 2026-10-31 | `noImplicitAny: true` di `tsconfig.json` (kode aplikasi dan test bebas `any` implisit); `DeepPartial` diekspor dari `src/test/fixtures.ts` |
| 1.12 | 2026-10-31 | `strictNullChecks: true` di `tsconfig.json`; helper test `present()` di `src/test/fixtures.ts`; `FamilyNumberValue` untuk No. KK di Data Warga; relasi wilayah pejabat (`rt`/`rw`/`hamlet`) boleh `null` |
| 1.13 | 2026-10-31 | `strict: true` di `tsconfig.json`, migrasi TypeScript selesai; galat `catch` dibaca lewat `getApiErrorMessage`, `apiErrorStatus`, dan `apiErrorBody` (`shared/lib/apiError.ts`) |
| 1.26 | 2026-12-13 | Pilihan dropdown yang sudah dipakai ditandai lewat `SelectOptions` (grup bawah `.sid-optgroup-taken`, pilihan nonaktif `.sid-option-taken` beserta pemakainya): Tetapkan Pejabat (jabatan, Dusun/RW/RT), Peran dalam KK di Data Warga, Hubungan dalam Keluarga di Pengajuan Data, anggota KK dan SHDK Kepala Keluarga di form surat (sebelumnya disembunyikan) (7) |
| 1.25 | 2026-12-13 | Menu Data Usaha Warga dan Data CPMI juga untuk Kasi Pemerintahan dan Kaur TU & Umum tanpa syarat petugas jenis surat (flag backend); tautan surat di detail mengikuti `can_view_letter` |
| 1.24 | 2026-12-12 | Realtime pengumuman beranda (`announcements`, `invalidatePublicVillageInfo`, cadangan fokus tab/polling, sinyal `announcements` di menu Pengumuman) dan akses akun (`.account.changed` → `revalidateUser`) (6.10); toast gagal lewat `notifyApiError` di semua aksi, toast sukses Terapkan/hapus surat warga/ajukan ulang akun/pengajuan data; Tetapkan dan Rotasi pejabat memberi peringatan sebelum cek NIK dan foto (6.11) |
| 1.23 | 2026-12-08 | Penanda gulir menyamping `HorizontalScrollHints` (7); Terapkan: tabel rata tengah, isian NIK/No. KK 16 digit, galat di atas tombol (6.3); judul halaman Berita dari data desa dan jarak kepala halaman; pola form admin (6.11): galat di dekat aksi, form Ubah jenis jabatan digulir ke layar, Pengaturan Batas Waktu Persetujuan tampil di ponsel, tombol Integrasi dan modal berita tidak terdorong, editor aset produktif `ProductiveAssetsField`; realtime Pelanggan Notifikasi (`web-push-subscribers.staff`, `queryKeys.webPushSubscribers`, 6.10); Kaur TU & Umum melihat survei sosio-ekonomi dari halaman Data Penduduk khusus-baca; helper tanggal lokal `shared/lib/localDate.ts` |
| 1.22 | 2026-12-08 | Perbaikan tampilan surat: `.rw-page-content` tidak lagi melebar melewati area konten (`border-box`); kolom Aksi `LetterTable` rata kiri dan kartu sempit dengan tombol selebar kartu; rincian popup sebagai tabel dua kolom `DossierFacts`; popup ≤900px setinggi `100dvh` dengan footer aksi tetap dan `useBodyScrollLock` (`shared/hooks`); tombol unduh tidak melebar saat menyiapkan berkas; tahapan `FlowTimeline` dan `SuratDateTracker` dari `getLetterProgress` |
| 1.21 | 2026-12-05 | Sinkron source `dev` e4e9ae35: halaman status akun berakses terbatas (`AccountVerificationPage`, `revalidateUser`, `WargaLayout restricted`, ajukan ulang); pengajuan data penduduk (`features/pengajuan-data`, `/pengajuan-data`, `/admin/pengajuan-data`, 6.8a); interceptor 422 `inappropriate_content` + toast `warning`; `notificationTarget` untuk notifikasi pengajuan data, keputusan pendaftaran, dan pengajuan reset; `AuthLogo` dan ikon PWA dari logo SIDUTama |
| 1.20 | 2026-12-01 | Menu Data Usaha Warga untuk Kades/Sekdes dan RT/RW/Kadus, Data CPMI untuk RT/RW/Kadus; keterangan jenjang di tab permintaan akun RW/Kadus; realtime antrean Pengajuan Data, Aktivasi Akun, dan Ganti Foto (`realtimeSignals`, channel `citizen-data-submissions.staff` dan `area-requests.staff`) |
| 1.19 | 2026-11-21 | Realtime Laravel Echo + Reverb (6.10): `features/realtime` (`realtimeClient`, `RealtimeBridge`, `useLiveRefetchInterval`), polling jadi cadangan untuk notifikasi, surat, grafik dashboard, dan peringatan bencana; peringatan bencana pindah ke React Query (`queryKeys.disasterAlerts`, `useUnexpiredAlerts`); `queryKeys.dashboard.letterStats`; `TestQueryProvider` |
| 1.18 | 2026-11-19 | Sinkronisasi dengan source: folder `aktivasi-akun`, `activity-log`, `pelanggan-notifikasi`, `data-usaha`, `data-cpmi`; route manajemen akun, pengajuan reset, pelanggan notifikasi, Data Usaha, Data CPMI, `/forgot-password/nik`; form ber-section dan opsi select bersyarat; layanan tanpa surat (6.7); permintaan akun (6.8) |
| 1.17 | 2026-11-19 | Pilihan kertas A4/F4 (bawaan F4) untuk unduh dan pratinjau semua PDF: `PaperSizeToggle`, `utils/paperSize.ts`, tipe `PaperSize` dan `LetterDocument.paper`; `DownloadSuratMenu` selalu membuka menu |
| 1.16 | 2026-11-18 | `Citizen.domicile_duration_hint` untuk nilai awal lama berdomisili (A13 Pengantar SKCK) |
| 1.15 | 2026-11-18 | Formulir isi tangan di `LetterTypePicker` (`HandwrittenForms`, `handwrittenFormUrl`), tipe `HandwrittenForm` dan `LetterType.handwritten_forms`/`paper_size`, isian tanggal `upcoming` |
| 1.14 | 2026-10-31 | TTD digital dihapus: `SignatureCard`, `PengesahanSuratCard`, slot TTD di form pengajuan, setter TTD Kades & stempel (Kelola Profil Desa), reset TTD (Manajemen User, Pengajuan Reset jadi reset kata sandi saja); `SignatureRequestsCard` jadi "Permintaan Saksi" (anchor `#permintaan-saksi`) |
