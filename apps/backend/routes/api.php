<?php

use App\Enums\IntegrationAbility;
use App\Enums\UserRole;
use App\Http\Controllers\Api\AccountRegistrationController;
use App\Http\Controllers\Api\ActivityLogController;
use App\Http\Controllers\Api\AnnouncementController;
use App\Http\Controllers\Api\ApprovalFlowController;
use App\Http\Controllers\Api\ApprovalSettingController;
use App\Http\Controllers\Api\CitizenBusinessController;
use App\Http\Controllers\Api\CitizenController;
use App\Http\Controllers\Api\CitizenDataSubmissionController;
use App\Http\Controllers\Api\CurrentUserController;
use App\Http\Controllers\Api\DashboardController;
use App\Http\Controllers\Api\DisasterAlertController;
use App\Http\Controllers\Api\FamilyController;
use App\Http\Controllers\Api\FamilySocioeconomicController;
use App\Http\Controllers\Api\HamletController;
use App\Http\Controllers\Api\HealthConditionController;
use App\Http\Controllers\Api\IdentityController;
use App\Http\Controllers\Api\InfoPageController;
use App\Http\Controllers\Api\Integration\AlertController;
use App\Http\Controllers\Api\Integration\PingController;
use App\Http\Controllers\Api\Integration\SellerApplicationController;
use App\Http\Controllers\Api\IntegrationClientController;
use App\Http\Controllers\Api\KadesApprovalController;
use App\Http\Controllers\Api\LetterAttachmentController;
use App\Http\Controllers\Api\LetterController;
use App\Http\Controllers\Api\LetterDownloadController;
use App\Http\Controllers\Api\LetterExpiryReminderSettingController;
use App\Http\Controllers\Api\LetterFulfillmentController;
use App\Http\Controllers\Api\LetterResultController;
use App\Http\Controllers\Api\LetterSignatureController;
use App\Http\Controllers\Api\LetterTypeController;
use App\Http\Controllers\Api\MigrantWorkerController;
use App\Http\Controllers\Api\NewsCategoryController;
use App\Http\Controllers\Api\NewsController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\OccupationController;
use App\Http\Controllers\Api\OfficialController;
use App\Http\Controllers\Api\OfficialPositionTypeController;
use App\Http\Controllers\Api\OwnAccountRegistrationController;
use App\Http\Controllers\Api\PasswordResetApprovalController;
use App\Http\Controllers\Api\ProfileController;
use App\Http\Controllers\Api\ProfilePhotoRequestController;
use App\Http\Controllers\Api\PublicCitizenDataSubmissionController;
use App\Http\Controllers\Api\PublicPageController;
use App\Http\Controllers\Api\PushSubscriptionController;
use App\Http\Controllers\Api\RealtimeConfigController;
use App\Http\Controllers\Api\RegulationController;
use App\Http\Controllers\Api\RtApprovalController;
use App\Http\Controllers\Api\RtController;
use App\Http\Controllers\Api\RwController;
use App\Http\Controllers\Api\SignatureRequestController;
use App\Http\Controllers\Api\UserController;
use App\Http\Controllers\Api\UserPhotoController;
use App\Http\Controllers\Api\VillageOrgMemberController;
use App\Http\Controllers\Api\VillageOrgPositionController;
use App\Http\Controllers\Api\VillageProfileController;
use App\Http\Controllers\Api\WebPushSubscriberController;
use App\Models\DisasterAlert;
use App\Models\VillageOrgPosition;
use App\Support\InfoPageFields;
use App\Support\PopulationScope;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Public Routes (UC-16 - tanpa login)
|--------------------------------------------------------------------------
*/

Route::prefix('public')->group(function () {
    Route::get('/home', [PublicPageController::class, 'home']);
    Route::get('/village-profile', [PublicPageController::class, 'villageProfile']);
    Route::get('/village-orgs/{orgType}', [PublicPageController::class, 'villageOrganization'])
        ->whereIn('orgType', VillageOrgPosition::ORG_TYPES);
    Route::get('/news', [PublicPageController::class, 'newsList']);
    Route::get('/letter-types', [PublicPageController::class, 'letterTypeList']);
    Route::get('/regulations', [PublicPageController::class, 'regulationList']);
    Route::get('/contact-us', [PublicPageController::class, 'contactUs']);
    Route::get('/info-pages/{page}', [PublicPageController::class, 'infoPage'])
        ->whereIn('page', array_keys(InfoPageFields::PAGES));
    // Peringatan bencana SIGAP untuk bar merah; tanpa cache halaman (lihat
    // PublicPageController::disasterAlerts). Dipanggil berkala tiap halaman
    // publik yang terbuka, jadi batasnya longgar: banyak warga bisa berbagi
    // satu IP (NAT operator seluler).
    Route::get('/disaster-alerts', [PublicPageController::class, 'disasterAlerts'])
        ->middleware('throttle:300,1');

    // Pengajuan data penduduk oleh warga yang belum terdata (tanpa login):
    // pilihan isian, kirim (menerima token klaim), dan cek status.
    Route::prefix('citizen-data-submissions')->group(function () {
        Route::get('/options', [PublicCitizenDataSubmissionController::class, 'options'])
            ->middleware('throttle:60,1');
        Route::post('/', [PublicCitizenDataSubmissionController::class, 'store'])
            ->middleware('throttle:citizen-data-submission');
        Route::post('/status', [PublicCitizenDataSubmissionController::class, 'showStatus'])
            ->middleware('throttle:30,1');
    });
});

// Konfigurasi Laravel Echo (Reverb) untuk browser; publik karena halaman
// tanpa login juga mendengarkan channel publik. Lihat RealtimeConfigController.
Route::get('/realtime/config', RealtimeConfigController::class);

/*
|--------------------------------------------------------------------------
| API Integrasi Pihak Ketiga (v1)
|--------------------------------------------------------------------------
| Server ke server dengan bearer token milik client integrasi (Cimart,
| SIGAP), bukan milik user SID. `auth:integration` hanya menerima token
| IntegrationClient; `integration.client` menolak session User SID dan
| client nonaktif. Hak akses per endpoint lewat Sanctum abilities.
| Kontrak: docs/thirdparty/{cimart,sigap}/api-spec/openapi.yaml.
*/
Route::prefix('integrations/v1')
    ->middleware(['auth:integration', 'integration.client', 'throttle:integration'])
    ->group(function () {
        Route::get('/ping', PingController::class);

        Route::middleware(IntegrationAbility::middleware(IntegrationAbility::SellerApplicationsRead))->group(function () {
            Route::get('/seller-applications', [SellerApplicationController::class, 'index']);
            Route::get('/seller-applications/{businessRef}', [SellerApplicationController::class, 'show'])
                ->whereUuid('businessRef');
        });

        Route::patch('/seller-applications/{businessRef}', [SellerApplicationController::class, 'update'])
            ->whereUuid('businessRef')
            ->middleware(IntegrationAbility::middleware(IntegrationAbility::SellerApplicationsUpdate));

        // Peringatan bencana dari SIGAP. Kontrak:
        // docs/thirdparty/sigap/api-spec/openapi.yaml.
        Route::middleware(IntegrationAbility::middleware(IntegrationAbility::AlertsWrite))->group(function () {
            Route::put('/alerts/{externalId}', [AlertController::class, 'upsert'])
                ->where('externalId', DisasterAlert::EXTERNAL_ID_PATTERN);
            Route::post('/alerts/{externalId}/end', [AlertController::class, 'end'])
                ->where('externalId', DisasterAlert::EXTERNAL_ID_PATTERN);
        });
    });

/*
|--------------------------------------------------------------------------
| Protected Routes
|--------------------------------------------------------------------------
| EV5-6-S2: role-check RBAC dipasang per-grup lewat middleware `role:...`
| (alias EnsureUserHasRole, lihat bootstrap/app.php). Middleware ini
| HANYA mengecek users.role terhadap daftar role yang diizinkan endpoint.
| Context check per-resource (wilayah RT, current_step_order surat, dst)
| TETAP di Service/Policy masing-masing (LetterPolicy, OfficialPolicy,
| RtApprovalService::decision(), dst) — tidak dipindah ke sini.
|
| Grup tanpa `role:` (hanya `auth:sanctum`) berarti endpoint tersebut
| memang lintas-role dengan scoping data dilakukan di dalam Service
| (mis. GET /letters, GET /dashboard/*, GET /notifications) — bukan
| berarti lupa diproteksi.
*/

Route::middleware(['auth:sanctum', 'account.active', 'password.changed'])->group(function () {

    /*
    |----------------------------------------------------------------------
    | Auth Token in Future: token-based auth (API) dipisah dari session-based auth (web)
    |----------------------------------------------------------------------
    */

    /*
    |----------------------------------------------------------------------
    | Current User
    |----------------------------------------------------------------------
    | Lintas-role: setiap user login berhak melihat datanya sendiri.
    */
    Route::get('/user', [CurrentUserController::class, 'show']);
    Route::patch('/profile', [ProfileController::class, 'update']);
    Route::put('/profile/password', [ProfileController::class, 'updatePassword']);
    // Anggota KK pemohon untuk isian family_members di form surat.
    Route::get('/profile/family-members', [ProfileController::class, 'familyMembers']);
    // Nama otomatis dari NIK di form surat (mis. saksi); dibatasi agar
    // tidak dipakai menebak NIK.
    Route::get('/profile/nik-lookup', [ProfileController::class, 'lookupNik'])->middleware('throttle:30,1');
    // Foto profil akun warga; akun yang menjabat ditolak (foto pejabat
    // dikelola Staf SIDUTama). Ganti foto lewat permintaan yang disetujui
    // petugas wilayah (D1/K4); hapus foto langsung.
    Route::get('/profile/photo-request', [ProfilePhotoRequestController::class, 'showOwn']);
    Route::post('/profile/photo-request', [ProfilePhotoRequestController::class, 'storeOwn']);
    Route::delete('/profile/photo', [UserPhotoController::class, 'destroyOwn']);
    // Usaha Saya: usaha dari SKU warga sendiri dan pendaftaran Cimart-nya;
    // pemilik dicek CitizenBusinessPolicy.
    Route::get('/profile/businesses', [CitizenBusinessController::class, 'ownIndex']);
    Route::post('/profile/businesses/{citizenBusiness}/cimart-application', [CitizenBusinessController::class, 'requestCimart']);
    Route::delete('/profile/businesses/{citizenBusiness}/cimart-application', [CitizenBusinessController::class, 'cancelCimart']);
    // Data CPMI Saya: riwayat pendataan CPMI (F11) warga sendiri, dan isian
    // dari pengajuan terakhir untuk mengisi awal form CPMI berikutnya.
    Route::get('/profile/migrant-workers', [MigrantWorkerController::class, 'ownIndex']);
    Route::get('/profile/migrant-workers/prefill', [MigrantWorkerController::class, 'ownPrefill']);

    // Tanda tangan pribadi akun: diisi sekali, tidak dapat diubah sendiri.
    // Pengajuan reset TTD ke Staf SIDUTama (satu pending per akun).

    // Permintaan tanda tangan yang ditujukan ke akun ini (pemilik NIK).
    Route::get('/signature-requests', [SignatureRequestController::class, 'index']);
    Route::post('/signature-requests/{signatureRequest}/accept', [SignatureRequestController::class, 'accept']);
    Route::post('/signature-requests/{signatureRequest}/reject', [SignatureRequestController::class, 'reject']);
    Route::get('/signature-blocks', [SignatureRequestController::class, 'blocks']);
    Route::post('/signature-blocks', [SignatureRequestController::class, 'block']);
    Route::delete('/signature-blocks/{signatureBlock}', [SignatureRequestController::class, 'unblock']);

    /*
    |----------------------------------------------------------------------
    | Approval Flows
    |----------------------------------------------------------------------
    | Hanya baca untuk Staf SIDUTama. Semua tipe surat memakai satu flow
    | RT -> Kepala Desa/Sekdes yang diset developer lewat seeder; tidak
    | ada endpoint tulis.
    */
    Route::middleware(UserRole::middleware(UserRole::StafSid))
        ->prefix('approval-flows')
        ->group(function () {
            Route::get('/', [ApprovalFlowController::class, 'index']);
            Route::get('/{id}', [ApprovalFlowController::class, 'show'])->whereNumber('id');
        });

    /*
    |----------------------------------------------------------------------
    | Approval Settings (UC-22)
    |----------------------------------------------------------------------
    | Eksklusif Staf SIDUTama.
    */
    Route::middleware(UserRole::middleware(UserRole::StafSid))
        ->prefix('approval-settings')
        ->group(function () {
            Route::get('/', [ApprovalSettingController::class, 'index']);
            Route::patch('/{id}', [ApprovalSettingController::class, 'update'])->whereNumber('id');
        });

    /*
    |----------------------------------------------------------------------
    | Pengingat Masa Berlaku Surat
    |----------------------------------------------------------------------
    | Nyala/mati titik H-30 s.d. H-1 dan jam kirimnya. Eksklusif Staf SIDUTama.
    */
    Route::middleware(UserRole::middleware(UserRole::StafSid))
        ->prefix('letter-expiry-reminder-settings')
        ->group(function () {
            Route::get('/', [LetterExpiryReminderSettingController::class, 'index']);
            Route::patch('/send-at', [LetterExpiryReminderSettingController::class, 'updateSendTime']);
            Route::patch('/{id}', [LetterExpiryReminderSettingController::class, 'update'])->whereNumber('id');
        });

    /*
    |----------------------------------------------------------------------
    | Data Usaha Warga
    |----------------------------------------------------------------------
    | Baca saja. Staf SIDUTama dan petugas SKU (assigned_role milik A01);
    | role petugas dinamis, jadi dicek CitizenBusinessPolicy, bukan `role:`.
    */
    Route::prefix('citizen-businesses')->group(function () {
        Route::get('/', [CitizenBusinessController::class, 'index']);
        Route::get('/{citizenBusiness}', [CitizenBusinessController::class, 'show']);
    });

    /*
    |----------------------------------------------------------------------
    | Data CPMI (Calon Pekerja Migran Indonesia)
    |----------------------------------------------------------------------
    | Baca saja, dari pengajuan F11 yang disetujui Kepala Desa. Staf
    | SIDUTama, Kepala Desa/Sekdes, dan petugas F11; dicek MigrantWorkerPolicy.
    */
    Route::prefix('migrant-workers')->group(function () {
        Route::get('/', [MigrantWorkerController::class, 'index']);
        Route::get('/{migrantWorker}', [MigrantWorkerController::class, 'show']);
    });

    /*
    |----------------------------------------------------------------------
    | Citizens (UC-09)
    |----------------------------------------------------------------------
    | Staf SIDUTama dan Kasi Pemerintahan (pemegang layanan kependudukan /
    | Layanan Kependudukan) boleh create/update/delete/import data kependudukan.
    | Kaur TU & Umum, Kepala Desa, Sekretaris Desa, Kepala Dusun, Ketua RW,
    | dan Ketua RT hanya membaca daftar warga dan KK; cakupannya (seluruh
    | desa / dusun / RW / RT) diatur PopulationScope. Perubahan data oleh
    | Kaur TU & Umum hanya lewat surat (POST /letters/{letter}/fulfillment).
    */
    Route::middleware(UserRole::middleware(...PopulationScope::readerRoles()))
        ->get('/citizens', [CitizenController::class, 'index']);

    Route::middleware(UserRole::middleware(UserRole::StafSid, UserRole::KasiPemerintahan))
        ->prefix('citizens')
        ->group(function () {
            Route::post('/', [CitizenController::class, 'store']);
            Route::post('/import', [CitizenController::class, 'import']);
            Route::post('/import/preview', [CitizenController::class, 'previewImport']);
            Route::get('/import-template', [CitizenController::class, 'importTemplate']);
            //            Route::put('/{citizen}', [CitizenController::class, 'update']);
            Route::patch('/{citizen}', [CitizenController::class, 'update']);
            Route::delete('/{citizen}', [CitizenController::class, 'destroy']);
            Route::get('/wilayah', [CitizenController::class, 'wilayah']);
        });

    /*
    |----------------------------------------------------------------------
    | Families / Kartu Keluarga (UC-09 sub-flow)
    |----------------------------------------------------------------------
    | Sama seperti Citizens: Staf SIDUTama dan Kasi Pemerintahan mengelola,
    | peran pembaca lain hanya membaca dalam cakupan PopulationScope. Survei
    | sosio-ekonomi dibaca Staf, Kasi Pemerintahan, dan Kaur TU & Umum, dan
    | diisi Staf serta Kasi Pemerintahan (sama dengan FormRequest-nya).
    */
    Route::middleware(UserRole::middleware(...PopulationScope::readerRoles()))
        ->prefix('families')
        ->group(function () {
            Route::get('/', [FamilyController::class, 'index']);
            Route::get('/options', [FamilyController::class, 'options']);
            Route::get('/{family}', [FamilyController::class, 'show']);
        });

    Route::middleware(UserRole::middleware(UserRole::StafSid, UserRole::KasiPemerintahan, UserRole::KaurTuUmum))
        ->get('/families/{id}/socioeconomic', [FamilySocioeconomicController::class, 'show'])
        ->whereUuid('id');

    Route::middleware(UserRole::middleware(UserRole::StafSid, UserRole::KasiPemerintahan))
        ->prefix('families')
        ->group(function () {
            Route::post('/', [FamilyController::class, 'store']);
            Route::put('/{id}/socioeconomic', [FamilySocioeconomicController::class, 'upsert'])->whereUuid('id');
            Route::patch('/{family}', [FamilyController::class, 'update']);
            Route::delete('/{family}', [FamilyController::class, 'destroy']);
        });

    /*
    |----------------------------------------------------------------------
    | Log Aktivitas (S-05): riwayat data warga & KK, tindakan atas akun,
    | dan status surat desa
    |----------------------------------------------------------------------
    */
    Route::middleware(UserRole::middleware(UserRole::StafSid))
        ->prefix('activity-logs')
        ->group(function () {
            Route::get('/population', [ActivityLogController::class, 'population']);
            Route::get('/accounts', [ActivityLogController::class, 'accounts']);
            Route::get('/letters', [ActivityLogController::class, 'letters']);
            // Pejabat, buka NIK di surat, data usaha, bencana, integrasi.
            Route::get('/others', [ActivityLogController::class, 'others']);
        });

    /*
    |----------------------------------------------------------------------
    | Pelanggan Notifikasi (Web Push)
    |----------------------------------------------------------------------
    | Staf SIDUTama memantau akun desa yang mengaktifkan Web Push beserta
    | status perangkatnya. Hanya baca; endpoint & kunci push tidak dikirim.
    */
    Route::middleware(UserRole::middleware(UserRole::StafSid))
        ->get('/web-push-subscribers', [WebPushSubscriberController::class, 'index']);

    /*
    |----------------------------------------------------------------------
    | Integrasi Pihak Ketiga (menu Integrasi)
    |----------------------------------------------------------------------
    | Eksklusif Staf SIDUTama: aktif/nonaktif client, terbitkan token
    | baru (rotate), dan cabut token. Membuat client dan mengubah ability
    | hanya lewat artisan `integration:*`. Kata sandi diminta ulang saat
    | mengaktifkan, menerbitkan, dan mencabut token.
    */
    Route::middleware(UserRole::middleware(UserRole::StafSid))
        ->prefix('integration-clients')
        ->group(function () {
            Route::get('/', [IntegrationClientController::class, 'index']);

            Route::middleware('throttle:10,1')->group(function () {
                Route::patch('/{integrationClient}/status', [IntegrationClientController::class, 'updateStatus']);
                Route::post('/{integrationClient}/tokens', [IntegrationClientController::class, 'issueToken']);
                Route::delete('/{integrationClient}/tokens/{token}', [IntegrationClientController::class, 'revokeToken'])
                    ->whereUuid('token');
            });
        });

    // Daftar pekerjaan aktif juga dipakai pemohon surat untuk isian
    // bertipe pekerjaan; kelola katalog oleh pengelola Data Penduduk
    // (Staf SIDUTama dan Kasi Pemerintahan).
    Route::get('/occupations', [OccupationController::class, 'index']);

    Route::middleware(UserRole::middleware(...PopulationScope::managerRoles()))
        ->prefix('occupations')
        ->group(function () {
            Route::post('/', [OccupationController::class, 'store']);
            Route::patch('/{id}', [OccupationController::class, 'update'])->whereNumber('id');
            Route::delete('/{id}', [OccupationController::class, 'destroy'])->whereNumber('id');
        });

    // Katalog Disabilitas & Penyakit: item aktif dibaca pengguna desa (form
    // warga, filter Data Penduduk); dikelola pengelola Data Penduduk.
    Route::get('/health-conditions', [HealthConditionController::class, 'index']);

    Route::middleware(UserRole::middleware(...PopulationScope::managerRoles()))
        ->prefix('health-conditions')
        ->group(function () {
            Route::post('/', [HealthConditionController::class, 'store']);
            Route::patch('/{id}', [HealthConditionController::class, 'update'])->whereNumber('id');
            Route::delete('/{id}', [HealthConditionController::class, 'destroy'])->whereNumber('id');
        });

    /*
    |----------------------------------------------------------------------
    | Dashboard (UC-15)
    |----------------------------------------------------------------------
    | Statistik widget dashboard. Angka kartu surat diambil dari
    | /letters/summary; grafik letter-stats memakai scope yang sama
    | (LetterService::scopedQuery). Scoping per role dilakukan di
    | DashboardService, bukan lewat middleware role.
    */
    Route::prefix('dashboard')->group(function () {
        Route::get('/gender-stats', [DashboardController::class, 'genderStats']);
        Route::get('/letter-stats', [DashboardController::class, 'letterStats']);
    });

    // NIK / No. KK utuh untuk tombol "lihat" di samping nilai tersamar; hak
    // akses dan pencatatan di IdentityRevealService.
    Route::middleware('throttle:60,1')->group(function () {
        Route::get('/citizens/{citizen}/identity', [IdentityController::class, 'citizen']);
        Route::get('/families/{family}/identity', [IdentityController::class, 'family']);
        Route::get('/letters/{letter}/applicant-identity', [IdentityController::class, 'letterApplicant']);
        Route::get('/letters/{letter}/payload-identity', [IdentityController::class, 'letterPayload']);
    });

    // Pilihan Dusun -> RW -> RT desa untuk isian wilayah di form surat
    // (semua peran); kelola wilayah tetap khusus Staf SID di bawah.
    Route::get('/village-areas', [HamletController::class, 'areas']);

    /*
    |----------------------------------------------------------------------
    | Regions: Hamlets / RTs / RWs (UC-20)
    |----------------------------------------------------------------------
    | Kelola wilayah oleh pengelola Data Penduduk (Staf SIDUTama dan Kasi
    | Pemerintahan, PopulationScope::managerRoles). Daftarnya juga dibaca
    | pengelola/pembaca Data Penduduk untuk pilihan Dusun -> RW -> RT di
    | form dan filter; RT/RW/Kadus hanya mendapat wilayah dalam cakupannya
    | (PopulationScope).
    */
    Route::middleware(UserRole::middleware(...PopulationScope::readerRoles()))->group(function () {
        Route::get('/hamlets', [HamletController::class, 'index']);
        Route::get('/rws', [RwController::class, 'index']);
        Route::get('/rts', [RtController::class, 'index']);
    });

    Route::middleware(UserRole::middleware(...PopulationScope::managerRoles()))->group(function () {
        Route::prefix('hamlets')->group(function () {
            Route::post('/', [HamletController::class, 'store']);
            Route::patch('/{hamlet}', [HamletController::class, 'update']);
            Route::delete('/{hamlet}', [HamletController::class, 'destroy']);
        });

        Route::prefix('rts')->group(function () {
            Route::post('/', [RtController::class, 'store']);
            Route::patch('/{rt}', [RtController::class, 'update']);
            Route::delete('/{rt}', [RtController::class, 'destroy']);
        });

        Route::prefix('rws')->group(function () {
            Route::post('/', [RwController::class, 'store']);
            Route::patch('/{rw}', [RwController::class, 'update']);
            Route::delete('/{rw}', [RwController::class, 'destroy']);
        });
    });

    /*
    |----------------------------------------------------------------------
    | Letters (UC-03, UC-05, UC-06, UC-08)
    |----------------------------------------------------------------------
    */
    // Lintas-role: dipakai warga saat submit (pilih jenis surat) dan
    // Staf SIDUTama saat konfigurasi. ?include_inactive=1 (semua jenis
    // termasuk Draft/Nonaktif) khusus Staf SIDUTama - IndexLetterTypeRequest.
    Route::get('/letter-types', [LetterTypeController::class, 'index']);

    // Formulir isi tangan sebelum mengajukan (letter_types.handwritten_forms),
    // berisi identitas pemohon: khusus akun warga (LetterPolicy::create).
    Route::get('/letter-types/{letterType}/forms/{key}', [LetterTypeController::class, 'handwrittenForm'])
        ->whereNumber('letterType')
        ->where('key', '[a-z0-9_-]+');

    // UC-21: edit konfigurasi tipe surat eksklusif Staf SIDUTama.
    // PUT (bukan PATCH) mengikuti backlog - beda dari api_spec yang
    // menulis PATCH untuk endpoint ini.
    Route::middleware(UserRole::middleware(UserRole::StafSid))
        ->put('/letter-types/{letterType}', [LetterTypeController::class, 'update']);

    Route::prefix('letters')->group(function () {
        // Authorization to submit is handled by LetterPolicy::create.
        Route::post('/', [LetterController::class, 'store']);

        // RW dan Kadus membaca surat wilayahnya (yang sudah di-approve RT)
        // lewat endpoint ini; scoping di LetterService::getScopedLetters()
        // dan LetterPolicy::view.
        Route::get('/', [LetterController::class, 'index']);
        // Angka ringkasan atas scope yang sama dengan daftar di atas.
        Route::get('/summary', [LetterController::class, 'summary']);
        // Laporan Excel atas scope dan filter yang sama dengan daftar.
        Route::get('/export', [LetterController::class, 'export']);
        Route::get('/{id}', [LetterController::class, 'show'])->whereUuid('id');
        Route::delete('/{letter}', [LetterController::class, 'destroy']);
        //        Route::patch('/{letter}/resubmit', [LetterController::class, 'resubmit']);
        Route::get('/{letter}/download', [LetterDownloadController::class, 'download']);
        Route::get('/{letter}/attachments/{attachment}', [LetterAttachmentController::class, 'show']);

        // Terapkan perubahan data setelah final approve (Kasi/Kaur yang
        // ditugaskan, atau Staf SIDUTama sebagai cadangan) - LetterPolicy::fulfill.
        // Dokumen pendukung yang digenerate sistem dari isian form; dapat
        // di-preview maupun diunduh (?download=1) oleh siapa pun yang
        // berhak melihat suratnya.
        Route::get('/{letter}/supporting-document', [LetterDownloadController::class, 'supportingDocument']);

        // Pemohon mengisi ulang slot tanda tangan pihak lain.
        Route::post('/{letter}/signatures/{slot}', [LetterSignatureController::class, 'store']);

        // Hasil dari instansi luar setelah formulir pelayanan terbit: pemohon
        // mengunggah (LetterPolicy::uploadResult), Kasi/Kaur yang ditugaskan
        // atau Staf SIDUTama memverifikasi (LetterPolicy::reviewResult).
        // Berkasnya dibuka lewat /{letter}/attachments/{attachment}.
        Route::post('/{letter}/results', [LetterResultController::class, 'store']);
        Route::patch('/{letter}/results/{result}', [LetterResultController::class, 'update']);

        Route::get('/{letter}/fulfillment', [LetterFulfillmentController::class, 'show']);
        Route::post('/{letter}/fulfillment/preview', [LetterFulfillmentController::class, 'preview']);
        Route::post('/{letter}/fulfillment', [LetterFulfillmentController::class, 'store']);

        // Catatan refactor: sebelumnya closure inline yang langsung
        // memanggil PdfService, sekarang lewat
        // LetterDownloadController::preview() agar konsisten dengan
        // pola controller -> service.
        Route::get('/{letter}/preview', [LetterDownloadController::class, 'preview'])
            ->name('letters.preview');
    });

    /*
    |----------------------------------------------------------------------
    | News (UC-19)
    |----------------------------------------------------------------------
    | Eksklusif Staf SIDUTama (SID-ARCH-SYS-001 S2.3 - domain CMS tidak
    | meluas ke Kades/Sekdes meski satu "Tier" navigasi).
    */
    Route::middleware(UserRole::middleware(UserRole::StafSid))
        ->prefix('news')
        ->group(function () {
            Route::get('/', [NewsController::class, 'index']);
            Route::post('/', [NewsController::class, 'store']);
            Route::patch('/{id}', [NewsController::class, 'update'])->whereNumber('id');
            Route::delete('/{id}', [NewsController::class, 'destroy'])->whereNumber('id');
        });

    Route::middleware(UserRole::middleware(UserRole::StafSid))
        ->prefix('news-categories')
        ->group(function () {
            Route::get('/', [NewsCategoryController::class, 'index']);
            Route::post('/', [NewsCategoryController::class, 'store']);
            Route::patch('/{id}', [NewsCategoryController::class, 'update'])->whereNumber('id');
            Route::delete('/{id}', [NewsCategoryController::class, 'destroy'])->whereNumber('id');
        });

    /*
    |----------------------------------------------------------------------
    | Notifications
    |----------------------------------------------------------------------
    | Lintas-role: setiap user melihat notifikasinya sendiri
    | (NotificationService::getForUser scoped by notifiable_id = user login).
    */
    Route::prefix('notifications')->group(function () {
        Route::get('/', [NotificationController::class, 'index']);
        Route::get('/unread-count', [NotificationController::class, 'unreadCount']);
        Route::post('/read-all', [NotificationController::class, 'readAll']);
        Route::post('/{id}/read', [NotificationController::class, 'read'])->whereUuid('id');
    });

    /*
    |----------------------------------------------------------------------
    | Push Subscriptions (Web Push)
    |----------------------------------------------------------------------
    | Lintas-role: setiap user mengelola langganan push miliknya sendiri
    | (device/browser saat ini). Dipanggil frontend setelah
    | PushManager.subscribe() berhasil (store) atau saat user menonaktifkan
    | notifikasi push di browser (destroy).
    */
    Route::prefix('push-subscriptions')->group(function () {
        Route::get('/config', [PushSubscriptionController::class, 'config']);
        Route::post('/', [PushSubscriptionController::class, 'store']);
        Route::delete('/', [PushSubscriptionController::class, 'destroy']);
    });

    /*
    |----------------------------------------------------------------------
    | Village Regulations (UC-24)
    |----------------------------------------------------------------------
    | Eksklusif Staf SIDUTama.
    */
    Route::middleware(UserRole::middleware(UserRole::StafSid))
        ->prefix('regulations')
        ->group(function () {
            Route::get('/', [RegulationController::class, 'index']);
            Route::post('/', [RegulationController::class, 'store']);
            Route::patch('/{id}', [RegulationController::class, 'update'])->whereNumber('id');
            Route::delete('/{id}', [RegulationController::class, 'destroy'])->whereNumber('id');
        });

    /*
    |----------------------------------------------------------------------
    | Pengumuman beranda & Halaman Informasi
    |----------------------------------------------------------------------
    | Eksklusif Staf SIDUTama. Satu pengumuman per desa (PUT menggantikan).
    */
    /*
    |----------------------------------------------------------------------
    | Peringatan bencana SIGAP (tab Peringatan SIGAP di halaman Pengumuman)
    |----------------------------------------------------------------------
    | Eksklusif Staf SIDUTama, dibatasi ke desanya. Isi dari SIGAP tidak
    | bisa diubah; staf hanya menurunkan (alasan wajib) dan menampilkan lagi.
    */
    Route::middleware(UserRole::middleware(UserRole::StafSid))
        ->prefix('disaster-alerts')
        ->group(function () {
            Route::get('/', [DisasterAlertController::class, 'index']);
            Route::post('/{disasterAlert}/dismiss', [DisasterAlertController::class, 'dismiss']);
            Route::post('/{disasterAlert}/restore', [DisasterAlertController::class, 'restore']);
        });

    Route::middleware(UserRole::middleware(UserRole::StafSid))->group(function () {
        Route::get('/announcement', [AnnouncementController::class, 'show']);
        Route::put('/announcement', [AnnouncementController::class, 'save']);
        Route::delete('/announcement', [AnnouncementController::class, 'destroy']);

        Route::get('/info-pages', [InfoPageController::class, 'index']);
        Route::put('/info-pages/{page}', [InfoPageController::class, 'update'])
            ->whereIn('page', array_keys(InfoPageFields::PAGES));
    });

    /*
    |----------------------------------------------------------------------
    | RT Approvals (UC-04a - Tahap 1)
    |----------------------------------------------------------------------
    | Daftar/detail surat dibaca lewat /letters; section ini hanya untuk
    | aksi decision. Context check wilayah tetap di RtApprovalService.
    */
    Route::middleware(UserRole::middleware(UserRole::Rt))
        ->prefix('rt')
        ->group(function () {
            Route::patch('/letters/{letter}/decision', [RtApprovalController::class, 'decision']);
        });

    /*
    |----------------------------------------------------------------------
    | Kades Approvals (UC-04c)
    |----------------------------------------------------------------------
    | Diakses oleh official position 'kepala_desa' ATAU
    | 'sekretaris_desa' — keduanya saling menggantikan (first-action-wins),
    | lihat docblock KadesApprovalService dan SID-ARCH-BE-001 S3.3.
    | Status keputusan ini masih rekomendasi/asumsi default (belum
    | keputusan final eksplisit dari desa) - lihat
    | TDD-05_Roadmap_Risks_OpenQuestions Section 3.1. Daftar/detail
    | surat dibaca lewat /letters; section ini hanya untuk aksi decision.
    */
    Route::middleware(UserRole::middleware(UserRole::KepalaDesa, UserRole::SekretarisDesa))
        ->prefix('kades')
        ->group(function () {
            Route::patch('/letters/{letter}/decision', [KadesApprovalController::class, 'decision']);
        });

    /*
    |----------------------------------------------------------------------
    | Officials
    |----------------------------------------------------------------------
    | Fondasi CRUD data pejabat/petugas desa (RT, RW, Kasi, dll — termasuk
    | Kadus sebagai jabatan struktural non-approval, lihat TDD-01 §3).
    | Role-check di sini SENGAJA dilonggarkan ke seluruh role
    | authenticated - context check granular (siapa boleh apa) tetap
    | didelegasikan ke OfficialPolicy lewat $this->authorize() di
    | OfficialController (MANAGER_ROLES: staf_sid). Ini contoh sah:
    | Policy tetap dipertahankan sebagai
    | defense-in-depth kedua di belakang middleware yang lebih permisif,
    | bukan duplikasi peran.
    */
    Route::middleware(UserRole::middleware(UserRole::StafSid))
        ->prefix('officials')
        ->group(function () {
            Route::post('/{official}/photo', [OfficialController::class, 'uploadPhoto']);
            Route::delete('/{official}/photo', [OfficialController::class, 'destroyPhoto']);
            Route::post('/promote', [OfficialController::class, 'promote']);
            // Cari calon pejabat lewat NIK (POST agar NIK tidak tercatat di URL).
            Route::post('/candidates/lookup', [OfficialController::class, 'candidate']);
            Route::get('/', [OfficialController::class, 'index']);
            Route::post('/', [OfficialController::class, 'store']);
            Route::get('/{official}', [OfficialController::class, 'show']);
            Route::patch('/{official}', [OfficialController::class, 'update']);
            Route::post('/{official}/demote', [OfficialController::class, 'demote']);
            Route::post('/{official}/rotate', [OfficialController::class, 'rotate']);
            Route::delete('/{official}', [OfficialController::class, 'destroy']);
        });

    /*
    |----------------------------------------------------------------------
    | Users (UC-14)
    |----------------------------------------------------------------------
    | Eksklusif Staf SIDUTama (Kelola User & Role).
    */
    Route::middleware(UserRole::middleware(UserRole::StafSid))
        ->prefix('users')
        ->group(function () {
            Route::get('/', [UserController::class, 'index']);
            Route::post('/{user}/reset-password', [UserController::class, 'resetPassword']);
            Route::post('/{user}/photo', [UserPhotoController::class, 'store']);
            Route::delete('/{user}/photo', [UserPhotoController::class, 'destroy']);
            Route::patch('/{user}', [UserController::class, 'update']);
            Route::patch('/{user}/toggle-status', [UserController::class, 'updateStatus']);
        });

    /*
    |----------------------------------------------------------------------
    | Permintaan Atur Ulang Kata Sandi (tanpa email)
    |----------------------------------------------------------------------
    | Eksklusif Staf SIDUTama. Diajukan warga yang belum login lewat
    | POST /password-reset-requests (routes/auth.php). Kesamaan desa
    | diperiksa di PasswordResetRequestService.
    */
    Route::middleware(UserRole::middleware(UserRole::StafSid))
        ->prefix('password-reset-requests')
        ->group(function () {
            Route::get('/', [PasswordResetApprovalController::class, 'index']);
            Route::post('/{resetRequest}/approve', [PasswordResetApprovalController::class, 'approve']);
            Route::post('/{resetRequest}/reject', [PasswordResetApprovalController::class, 'reject']);
        });

    /*
    |----------------------------------------------------------------------
    | Aktivasi Akun Warga (D1/K4)
    |----------------------------------------------------------------------
    | Pendaftaran online menunggu RT wilayahnya, lalu RW, Kepala Dusun, atau
    | Staf SIDUTama bila jenjang di bawahnya kosong. Wewenang tiap permintaan
    | dan aktivasi manual (khusus Staf) diperiksa AccountActivationService.
    */
    Route::middleware(UserRole::middleware(UserRole::Rt, UserRole::Rw, UserRole::Kadus, UserRole::StafSid))
        ->prefix('account-registrations')
        ->group(function () {
            Route::get('/', [AccountRegistrationController::class, 'index']);
            Route::get('/{accountRegistration}/photo', [AccountRegistrationController::class, 'photo']);
            Route::post('/{accountRegistration}/approve', [AccountRegistrationController::class, 'approve']);
            Route::post('/{accountRegistration}/reject', [AccountRegistrationController::class, 'reject']);
            Route::post('/{accountRegistration}/manual-activation', [AccountRegistrationController::class, 'manualActivation']);
        });

    /*
    |----------------------------------------------------------------------
    | Pengajuan Data Penduduk
    |----------------------------------------------------------------------
    | Diajukan warga yang belum terdata lewat halaman publik; diperiksa Staf
    | SIDUTama atau Kasi Pemerintahan (yang berhak menambah warga).
    | Disetujui = KK dan warga dibuat di data induk penduduk.
    */
    Route::middleware(UserRole::middleware(UserRole::StafSid, UserRole::KasiPemerintahan))
        ->prefix('citizen-data-submissions')
        ->group(function () {
            Route::get('/', [CitizenDataSubmissionController::class, 'index']);
            Route::get('/{citizenDataSubmission}', [CitizenDataSubmissionController::class, 'show']);
            Route::get('/{citizenDataSubmission}/photos/{kind}', [CitizenDataSubmissionController::class, 'photo'])
                ->whereIn('kind', ['kk', 'face']);
            Route::get('/{citizenDataSubmission}/members/{member}/ktp', [CitizenDataSubmissionController::class, 'memberPhoto']);
            Route::post('/{citizenDataSubmission}/approve', [CitizenDataSubmissionController::class, 'approve']);
            Route::post('/{citizenDataSubmission}/reject', [CitizenDataSubmissionController::class, 'reject']);
        });

    // Pendaftar yang ditolak (belum diblokir) mengajukan ulang dari dalam
    // aplikasi dengan foto baru. Terbuka untuk akses terbatas
    // (EnsureUserIsActive::UNVERIFIED_PATHS).
    Route::middleware([UserRole::middleware(UserRole::Warga), 'throttle:6,1'])
        ->post('/account-registration/reapply', [OwnAccountRegistrationController::class, 'reapply']);

    /*
    |----------------------------------------------------------------------
    | Permintaan Ganti Foto Profil Warga (D1/K4)
    |----------------------------------------------------------------------
    | Jenjang pemegangnya sama dengan aktivasi akun. Wewenang tiap
    | permintaan diperiksa ProfilePhotoRequestService.
    */
    Route::middleware(UserRole::middleware(UserRole::Rt, UserRole::Rw, UserRole::Kadus, UserRole::StafSid))
        ->prefix('profile-photo-requests')
        ->group(function () {
            Route::get('/', [ProfilePhotoRequestController::class, 'index']);
            Route::get('/{profilePhotoRequest}/photo', [ProfilePhotoRequestController::class, 'photo']);
            Route::post('/{profilePhotoRequest}/approve', [ProfilePhotoRequestController::class, 'approve']);
            Route::post('/{profilePhotoRequest}/reject', [ProfilePhotoRequestController::class, 'reject']);
        });

    /*
    |----------------------------------------------------------------------
    | Villages: Profile (UC-18)
    |----------------------------------------------------------------------
    | show(): lintas-role, dipakai halaman mana pun yang perlu tampilkan
    | identitas desa. update(): EKSKLUSIF Staf SIDUTama - ditegaskan
    | ulang di SID-ARCH-SYS-001 S2.3, Kepala Desa & Sekretaris Desa
    | TIDAK memiliki akses ke domain CMS meski keduanya approver aktif
    | di domain Surat-Menyurat.
    */
    Route::prefix('villages')->group(function () {
        Route::get('/profile', [VillageProfileController::class, 'show']);

        Route::middleware(UserRole::middleware(UserRole::StafSid))->group(function () {
            Route::patch('/profile', [VillageProfileController::class, 'update']);
            // Titik kantor dari link Google Maps (server membuka link Google).
            Route::post('/profile/resolve-map-link', [VillageProfileController::class, 'resolveMapLink'])
                ->middleware('throttle:10,1');
            // Tampilan halaman publik (logo di header, foto di beranda).
            Route::post('/profile/logo', [VillageProfileController::class, 'uploadImage'])
                ->defaults('column', 'logo');
            Route::post('/profile/hero-image', [VillageProfileController::class, 'uploadImage'])
                ->defaults('column', 'hero_image');
        });
    });

    /*
    |--------------------------------------------------------------------------
    | Jenis Jabatan Desa Tanpa Akun
    |--------------------------------------------------------------------------
    | Eksklusif Staf SIDUTama. Jabatan yang punya akun tetap di enum
    | OfficialPosition dan tidak dikelola dari sini.
    */
    Route::middleware(UserRole::middleware(UserRole::StafSid))
        ->prefix('official-position-types')
        ->group(function () {
            Route::get('/', [OfficialPositionTypeController::class, 'index']);
            Route::post('/', [OfficialPositionTypeController::class, 'store']);
            Route::patch('/{id}', [OfficialPositionTypeController::class, 'update'])->whereNumber('id');
            Route::delete('/{id}', [OfficialPositionTypeController::class, 'destroy'])->whereNumber('id');
        });

    /*
    |--------------------------------------------------------------------------
    | Village Org (Organisasi Non-Struktural: BPD/BUMDES/LPM/Karang Taruna/PKK)
    |--------------------------------------------------------------------------
    | UC-23. Eksklusif Staf SIDUTama. Jabatan (village_org_positions) berupa
    | slot tetap Ketua/Wakil Ketua/Anggota yang dibuat otomatis, jadi hanya
    | bisa dibaca; anggota (village_org_members) dikelola lewat route nested
    | sesuai api_spec paths/village-org/*.yaml.
    */
    Route::middleware(UserRole::middleware(UserRole::StafSid))
        ->prefix('village-org-positions')
        ->group(function () {
            Route::get('/', [VillageOrgPositionController::class, 'index']);
            Route::get('/citizen-lookup', [VillageOrgMemberController::class, 'citizenLookup'])->middleware('throttle:30,1');
            Route::get('/{id}', [VillageOrgPositionController::class, 'show'])->whereNumber('id');

            Route::post('/{position}/members', [VillageOrgMemberController::class, 'store']);
            Route::patch('/{position}/members/{id}', [VillageOrgMemberController::class, 'update'])->whereNumber('id');
            Route::post('/{position}/members/{id}/end', [VillageOrgMemberController::class, 'end'])->whereNumber('id');
            Route::post('/{position}/members/{id}/photo', [VillageOrgMemberController::class, 'uploadPhoto'])->whereNumber('id');
            Route::delete('/{position}/members/{id}/photo', [VillageOrgMemberController::class, 'destroyPhoto'])->whereNumber('id');
        });
});
