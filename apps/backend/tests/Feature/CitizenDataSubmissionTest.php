<?php

namespace Tests\Feature;

use App\Enums\DataSource;
use App\Events\CitizenDataSubmissionChanged;
use App\Models\Citizen;
use App\Models\CitizenDataSubmission;
use App\Models\Family;
use App\Models\Occupation;
use App\Models\User;
use App\Models\Village;
use App\Notifications\AccountApprovalNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use Spatie\Activitylog\Models\Activity;
use Tests\Concerns\BuildsLetterScenario;
use Tests\TestCase;

/**
 * Pengajuan data penduduk dari halaman publik oleh warga yang belum terdata:
 * per orang atau satu KK, dengan foto KK, KTP, dan wajah. Diperiksa Staf
 * SIDUTama/Kasi Pemerintahan; disetujui = KK dan warga masuk data induk.
 */
class CitizenDataSubmissionTest extends TestCase
{
    use BuildsLetterScenario, RefreshDatabase;

    private const NO_KK = '3207010101900099';

    private Village $village;

    private array $area;

    private User $staf;

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('private_uploads');
        Notification::fake();

        $this->village = Village::factory()->create();
        $this->area = $this->makeArea($this->village);
        $this->staf = User::factory()->create(['role' => 'staf_sid', 'village_id' => $this->village->id]);
    }

    public function test_options_list_active_rts_occupations_and_choices(): void
    {
        $occupation = Occupation::factory()->create(['village_id' => $this->village->id, 'name' => 'Petani', 'is_active' => true]);

        $this->getJson('/api/public/citizen-data-submissions/options')
            ->assertOk()
            ->assertJsonPath('data.rts.0.id', $this->area['rt']->id)
            ->assertJsonPath('data.occupations.0.id', $occupation->id)
            ->assertJsonPath('data.max_members', CitizenDataSubmission::MAX_MEMBERS)
            ->assertJsonFragment(['value' => 'kepala_keluarga'])
            ->assertJsonFragment(['value' => 'belum_kawin', 'label' => 'Belum Kawin']);
    }

    public function test_family_submission_is_stored_encrypted_and_notifies_reviewers(): void
    {
        $kasi = User::factory()->create(['role' => 'kasi_pemerintahan', 'village_id' => $this->village->id]);
        $rt = User::factory()->create(['role' => 'rt', 'village_id' => $this->village->id]);

        $token = $this->submit()->assertCreated()
            ->assertJsonPath('data.status', 'pending')
            ->assertJsonPath('data.members', ['Budi Pengaju', 'Siti Anak'])
            ->json('token');

        $this->assertSame(64, strlen($token));
        $submission = CitizenDataSubmission::query()->sole();
        $this->assertSame(self::NO_KK, $submission->no_kk);
        $this->assertStringNotContainsString(self::NO_KK, (string) $submission->getRawOriginal('no_kk'));
        // Kolom pribadi lain juga terenkripsi, seperti di citizens/families.
        $this->assertSame('Jl. Melati 1', $submission->family_address);
        $this->assertStringNotContainsString('Melati', (string) $submission->getRawOriginal('family_address'));
        $raw = (array) DB::table('citizen_data_submission_members')->where('name', 'Budi Pengaju')->first();
        foreach (['place_of_birth', 'date_of_birth'] as $column) {
            $this->assertNotNull($raw[$column]);
            $this->assertStringStartsWith('eyJ', $raw[$column], $column);
        }
        $this->assertSame('1990-01-01', $submission->members()->where('name', 'Budi Pengaju')->first()->date_of_birth->toDateString());
        $this->assertSame(2, $submission->members()->count());
        $this->assertTrue($submission->members()->where('name', 'Budi Pengaju')->value('is_applicant'));
        Storage::disk('private_uploads')->assertExists($submission->kk_photo_path);
        Storage::disk('private_uploads')->assertExists($submission->face_photo_path);
        // Anak tanpa KTP diterima.
        $this->assertNull($submission->members()->where('name', 'Siti Anak')->value('ktp_photo_path'));

        Notification::assertSentTo([$this->staf, $kasi], AccountApprovalNotification::class);
        Notification::assertNotSentTo($rt, AccountApprovalNotification::class);

        // Status dengan token: tanpa NIK/No KK.
        $status = $this->postJson('/api/public/citizen-data-submissions/status', ['token' => $token])
            ->assertOk()
            ->assertJsonPath('data.status', 'pending')
            ->json();
        $this->assertStringNotContainsString(self::NO_KK, json_encode($status));
        $this->postJson('/api/public/citizen-data-submissions/status', ['token' => str_repeat('a', 64)])->assertNotFound();
    }

    public function test_validation_requires_ktp_for_adults_one_head_and_one_person_for_person_scope(): void
    {
        $this->submit(fn (array $payload) => [
            ...$payload,
            'members' => [[...$payload['members'][0], 'ktp_photo' => null], $payload['members'][1]],
        ])->assertUnprocessable()->assertJsonValidationErrors('members.0.ktp_photo');

        $this->submit(fn (array $payload) => [
            ...$payload,
            'members' => [$payload['members'][0], [...$payload['members'][1], 'family_role' => 'kepala_keluarga']],
        ])->assertUnprocessable()->assertJsonValidationErrors('members');

        $this->submit(fn (array $payload) => [...$payload, 'scope' => 'person'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('members');

        $this->submit(fn (array $payload) => [...$payload, 'residency_type' => 'pendatang'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('origin_region');

        $this->assertSame(0, CitizenDataSubmission::query()->count());
        $this->assertSame([], Storage::disk('private_uploads')->allFiles());
    }

    public function test_short_code_with_no_kk_checks_status_from_another_device(): void
    {
        $code = $this->submit()->assertCreated()->json('data.code');

        $this->assertMatchesRegularExpression('/^PD-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/', $code);
        $this->assertSame($code, CitizenDataSubmission::query()->value('code'));

        // Huruf kecil, tanpa tanda hubung, dan spasi tetap dikenali.
        $typed = strtolower(str_replace('-', ' ', $code));
        $this->postJson('/api/public/citizen-data-submissions/status', ['code' => $typed, 'no_kk' => self::NO_KK])
            ->assertOk()
            ->assertJsonPath('data.code', $code)
            ->assertJsonPath('data.status', 'pending');

        // No KK salah dan kode salah dijawab sama.
        $wrongKk = $this->postJson('/api/public/citizen-data-submissions/status', ['code' => $code, 'no_kk' => '3207010101900000'])
            ->assertNotFound()->json('message');
        $wrongCode = $this->postJson('/api/public/citizen-data-submissions/status', ['code' => 'PD-2222-2222', 'no_kk' => self::NO_KK])
            ->assertNotFound()->json('message');
        $this->assertSame($wrongKk, $wrongCode);

        $this->postJson('/api/public/citizen-data-submissions/status', ['code' => $code])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('no_kk');

        // Petugas mencari dengan kode yang disebutkan warga.
        $this->actingAs($this->staf)
            ->getJson('/api/citizen-data-submissions?code='.strtolower($code))
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.code', $code);
    }

    public function test_family_role_must_match_gender_and_marital_status(): void
    {
        // Istri laki-laki.
        $this->submit(fn (array $payload) => [
            ...$payload,
            'members' => [$payload['members'][0], [...$payload['members'][1], 'gender' => 'L', 'marital_status' => 'kawin', 'family_role' => 'istri', 'date_of_birth' => '1992-02-02', 'ktp_photo' => UploadedFile::fake()->image('ktp2.jpg')]],
        ])->assertUnprocessable()->assertJsonValidationErrors('members.1.family_role');

        // Suami yang belum kawin.
        $this->submit(fn (array $payload) => [
            ...$payload,
            'members' => [$payload['members'][0], [...$payload['members'][1], 'gender' => 'L', 'family_role' => 'suami']],
        ])->assertUnprocessable()->assertJsonValidationErrors('members.1.family_role');

        // Status perkawinan wajib.
        $this->submit(fn (array $payload) => [
            ...$payload,
            'members' => [$payload['members'][0], [...$payload['members'][1], 'marital_status' => null]],
        ])->assertUnprocessable()->assertJsonValidationErrors('members.1.marital_status');

        $this->assertSame(0, CitizenDataSubmission::query()->count());
    }

    public function test_inappropriate_words_are_rejected_like_every_other_form(): void
    {
        $this->submit(fn (array $payload) => [
            ...$payload,
            'members' => [[...$payload['members'][0], 'name' => 'Kontol Surontol'], $payload['members'][1]],
        ])
            ->assertUnprocessable()
            ->assertJsonPath('code', 'inappropriate_content')
            ->assertJsonValidationErrors('members.0.name');

        $this->assertSame(0, CitizenDataSubmission::query()->count());
        $this->assertSame([], Storage::disk('private_uploads')->allFiles());
    }

    public function test_only_one_pending_submission_per_no_kk(): void
    {
        $this->submit()->assertCreated();
        $this->submit()->assertUnprocessable()->assertJsonValidationErrors('no_kk');

        $this->assertSame(1, CitizenDataSubmission::query()->count());
    }

    public function test_approval_creates_family_and_citizens_and_deletes_photos(): void
    {
        $this->submit()->assertCreated();
        $submission = CitizenDataSubmission::query()->sole();
        $paths = [$submission->kk_photo_path, $submission->face_photo_path, ...$submission->members()->pluck('ktp_photo_path')->filter()];

        $this->actingAs($this->staf)
            ->getJson('/api/citizen-data-submissions?status=pending')
            ->assertOk()
            ->assertJsonPath('data.0.id', $submission->id)
            ->assertJsonPath('data.0.no_kk_masked', '************0099')
            ->assertJsonMissingPath('data.0.no_kk')
            ->assertJsonMissingPath('data.0.phone')
            ->assertJsonPath('data.0.family_exists', false)
            ->assertJsonPath('data.0.members.0.nik_masked', '************0011')
            ->assertJsonMissingPath('data.0.members.0.nik')
            ->assertJsonPath('data.0.members.0.registered', false);
        $this->get("/api/citizen-data-submissions/{$submission->id}/photos/kk")->assertOk();
        $memberId = $submission->members()->where('is_applicant', true)->value('id');
        $this->get("/api/citizen-data-submissions/{$submission->id}/members/{$memberId}/ktp")->assertOk();

        $this->postJson("/api/citizen-data-submissions/{$submission->id}/approve")->assertOk();

        $family = Family::query()->whereNoKk(self::NO_KK)->sole();
        $this->assertSame($this->area['rt']->id, $family->rt_id);
        $head = Citizen::query()->whereNik('3207010101900011')->sole();
        $this->assertSame($family->id, $head->family_id);
        $this->assertSame(DataSource::PENGAJUAN_ONLINE, $head->data_source);
        $this->assertSame('Jl. Melati 1', $head->address);
        $this->assertTrue(Citizen::query()->whereNik('3207010101900012')->exists());

        $submission->refresh();
        $this->assertSame(CitizenDataSubmission::STATUS_APPROVED, $submission->status);
        $this->assertSame($family->id, $submission->family_id);
        $this->assertNull($submission->kk_photo_path);
        foreach ($paths as $path) {
            Storage::disk('private_uploads')->assertMissing($path);
        }
        $this->assertSame(1, Activity::query()->where('log_name', 'citizen_data_submission')->where('event', 'submission_approved')->count());
        $this->postJson("/api/citizen-data-submissions/{$submission->id}/approve")->assertStatus(409);
        $this->get("/api/citizen-data-submissions/{$submission->id}/photos/kk")->assertNotFound();

        // Setelah disetujui warga bisa daftar akun sendiri (NIK sudah terdata).
        $this->assertTrue(Citizen::query()->whereNik('3207010101900011')->where('is_active', true)->exists());
    }

    public function test_detail_reveals_identity_and_logs_the_view(): void
    {
        $this->submit()->assertCreated();
        $submission = CitizenDataSubmission::query()->sole();

        $this->actingAs($this->staf)
            ->getJson("/api/citizen-data-submissions/{$submission->id}")
            ->assertOk()
            ->assertJsonPath('data.no_kk', self::NO_KK)
            ->assertJsonPath('data.phone', '081234567890')
            ->assertJsonPath('data.members.0.nik', '3207010101900011');

        $log = Activity::query()->where('log_name', 'citizen_data_submission')->where('event', 'identity_viewed')->sole();
        $this->assertTrue($log->causer->is($this->staf));
        $this->assertSame('Budi Pengaju', $log->properties['subject_label']);

        // Daftar tidak membuka identitas, jadi tidak dicatat.
        $this->getJson('/api/citizen-data-submissions')->assertOk();
        $this->assertSame(1, Activity::query()->where('event', 'identity_viewed')->count());
    }

    public function test_list_checks_registration_flags_per_page_not_per_row(): void
    {
        foreach (['3207010101900097', '3207010101900098', '3207010101900099'] as $i => $noKk) {
            $this->submit(fn (array $payload) => [
                ...$payload,
                'no_kk' => $noKk,
                'members' => array_map(fn (array $member) => [...$member, 'nik' => substr($member['nik'], 0, 14).$i.substr($member['nik'], -1)], $payload['members']),
            ])->assertCreated();
        }

        $this->actingAs($this->staf);
        DB::enableQueryLog();
        $this->getJson('/api/citizen-data-submissions')->assertOk()->assertJsonCount(3, 'data');
        $citizenOrFamilyChecks = collect(DB::getQueryLog())
            ->filter(fn (array $query): bool => preg_match('/from "(citizens|families)"/', $query['query']) === 1)
            ->count();
        DB::disableQueryLog();

        $this->assertSame(2, $citizenOrFamilyChecks);
    }

    public function test_non_numeric_submission_id_is_not_found(): void
    {
        $this->actingAs($this->staf)->getJson('/api/citizen-data-submissions/abc')->assertNotFound();
        $this->getJson('/api/citizen-data-submissions/1/members/abc/ktp')->assertNotFound();
    }

    public function test_person_submission_joins_an_existing_family(): void
    {
        $family = Family::factory()->create(['village_id' => $this->village->id, 'no_kk' => self::NO_KK, 'rt_id' => $this->area['rt']->id]);

        $this->submit(fn (array $payload) => [
            ...$payload,
            'scope' => 'person',
            'members' => [[...$payload['members'][0], 'family_role' => 'anak']],
        ])->assertCreated();
        $submission = CitizenDataSubmission::query()->sole();

        $this->actingAs($this->staf)
            ->getJson("/api/citizen-data-submissions/{$submission->id}")
            ->assertJsonPath('data.family_exists', true);
        $this->postJson("/api/citizen-data-submissions/{$submission->id}/approve")->assertOk();

        $this->assertSame(1, Family::query()->count());
        $this->assertSame($family->id, Citizen::query()->whereNik('3207010101900011')->value('family_id'));
    }

    public function test_registered_nik_blocks_approval_but_not_submission(): void
    {
        Citizen::factory()->create(['village_id' => $this->village->id, 'nik' => '3207010101900012']);

        // Jawaban sama seperti NIK baru: endpoint publik tidak membocorkan data.
        $this->submit()->assertCreated();
        $submission = CitizenDataSubmission::query()->sole();

        $this->actingAs($this->staf)
            ->getJson("/api/citizen-data-submissions/{$submission->id}")
            ->assertJsonPath('data.members.1.registered', true);
        $this->postJson("/api/citizen-data-submissions/{$submission->id}/approve")
            ->assertStatus(409)
            ->assertJsonPath('message', fn (string $message): bool => str_contains($message, 'Siti Anak'));

        // Tidak ada yang tersimpan sebagian.
        $this->assertFalse(Family::query()->whereNoKk(self::NO_KK)->exists());
        $this->assertFalse(Citizen::query()->whereNik('3207010101900011')->exists());
        $this->assertTrue($submission->fresh()->isPending());
    }

    public function test_reviewers_get_a_realtime_signal_when_a_submission_arrives_and_is_decided(): void
    {
        Event::fake([CitizenDataSubmissionChanged::class]);

        $this->submit()->assertCreated();
        $submission = CitizenDataSubmission::query()->sole();

        Event::assertDispatchedTimes(CitizenDataSubmissionChanged::class, 1);

        $this->actingAs($this->staf)
            ->postJson("/api/citizen-data-submissions/{$submission->id}/reject", ['notes' => 'Foto KK tidak terbaca'])
            ->assertOk();

        Event::assertDispatchedTimes(CitizenDataSubmissionChanged::class, 2);
        Event::assertDispatched(
            CitizenDataSubmissionChanged::class,
            fn (CitizenDataSubmissionChanged $event) => $event->submissionId === (string) $submission->id,
        );
    }

    public function test_rejection_requires_notes_and_is_shown_to_the_submitter(): void
    {
        $token = $this->submit()->json('token');
        $submission = CitizenDataSubmission::query()->sole();
        $kk = $submission->kk_photo_path;

        $this->actingAs($this->staf)
            ->postJson("/api/citizen-data-submissions/{$submission->id}/reject", ['notes' => ''])
            ->assertUnprocessable();
        $this->postJson("/api/citizen-data-submissions/{$submission->id}/reject", ['notes' => 'Foto KK tidak terbaca'])
            ->assertOk();

        Storage::disk('private_uploads')->assertMissing($kk);
        auth()->forgetGuards();
        $this->postJson('/api/public/citizen-data-submissions/status', ['token' => $token])
            ->assertJsonPath('data.status', 'rejected')
            ->assertJsonPath('data.notes', 'Foto KK tidak terbaca');

        // Ditolak: boleh mengajukan lagi untuk No KK yang sama.
        $this->submit()->assertCreated();
    }

    public function test_only_reviewers_of_the_same_village_can_review(): void
    {
        $this->submit()->assertCreated();
        $submission = CitizenDataSubmission::query()->sole();

        $rt = User::factory()->create(['role' => 'rt', 'village_id' => $this->village->id]);
        $this->actingAs($rt)->getJson('/api/citizen-data-submissions')->assertForbidden();

        $otherVillage = Village::factory()->create();
        $otherStaf = User::factory()->create(['role' => 'staf_sid', 'village_id' => $otherVillage->id]);
        auth()->forgetGuards();
        $this->actingAs($otherStaf)->getJson('/api/citizen-data-submissions')->assertOk()->assertJsonCount(0, 'data');
        $this->actingAs($otherStaf)->getJson("/api/citizen-data-submissions/{$submission->id}")->assertNotFound();
        $this->actingAs($otherStaf)->postJson("/api/citizen-data-submissions/{$submission->id}/approve")->assertNotFound();
    }

    public function test_decided_submissions_are_pruned_after_the_retention_period(): void
    {
        $tokens = [];

        foreach (['3207010101900091', '3207010101900092', '3207010101900093', '3207010101900094'] as $noKk) {
            $tokens[] = $this->submit(fn (array $payload): array => ['no_kk' => $noKk] + $payload)->assertCreated()->json('token');
        }

        [$oldRejected, $recentRejected, $oldApproved, $oldPending] = CitizenDataSubmission::query()->orderBy('id')->pluck('id')->all();
        $decide = fn (int $id, string $status, int $daysAgo) => DB::table('citizen_data_submissions')
            ->where('id', $id)
            ->update(['status' => $status, 'decided_at' => now()->subDays($daysAgo), 'created_at' => now()->subDays(120)]);
        $decide($oldRejected, 'rejected', 91);
        $decide($recentRejected, 'rejected', 89);
        $decide($oldApproved, 'approved', 91);
        DB::table('citizen_data_submissions')->where('id', $oldPending)->update(['created_at' => now()->subDays(400)]);

        // 0 = masa simpan dimatikan.
        config(['sid.citizen_data_submissions.decided_retention_days' => 0]);
        $this->artisan('citizen-data-submissions:prune')->doesntExpectOutputToContain('dihapus')->assertSuccessful();
        $this->assertSame(4, CitizenDataSubmission::query()->count());

        config(['sid.citizen_data_submissions.decided_retention_days' => 90]);
        $this->artisan('citizen-data-submissions:prune')
            ->expectsOutput('Pengajuan data penduduk lama dihapus: 2.')
            ->assertSuccessful();

        $this->assertEqualsCanonicalizing([$recentRejected, $oldPending], CitizenDataSubmission::query()->pluck('id')->all());
        $this->assertSame(0, DB::table('citizen_data_submission_members')->whereIn('citizen_data_submission_id', [$oldRejected, $oldApproved])->count());
        $this->assertSame(4, DB::table('citizen_data_submission_members')->count());

        $this->postJson('/api/public/citizen-data-submissions/status', ['token' => $tokens[0]])->assertNotFound();
        // Pengaju dan pemeriksa diberi tahu kapan pengajuan dihapus.
        $this->postJson('/api/public/citizen-data-submissions/status', ['token' => $tokens[1]])
            ->assertJsonPath('data.status', 'rejected')
            // JSON memuat waktu UTC (...Z); bandingkan sebagai titik waktu, bukan
            // tanggal kalender, agar tidak meleset di zona waktu aplikasi (WIB).
            ->assertJsonPath('data.purge_at', fn (?string $date): bool => $date !== null
                && Carbon::parse($date)->between(now()->addDay()->subMinute(), now()->addDay()->addMinute()));
        $this->postJson('/api/public/citizen-data-submissions/status', ['token' => $tokens[3]])
            ->assertJsonPath('data.purge_at', null);
        $this->actingAs($this->staf)->getJson('/api/citizen-data-submissions?status=rejected')
            ->assertJsonPath('meta.retention_days', 90)
            ->assertJsonPath('data.0.purge_at', fn (?string $date): bool => $date !== null);
    }

    /**
     * @param  (callable(array<string, mixed>): array<string, mixed>)|null  $mutate
     */
    private function submit(?callable $mutate = null): TestResponse
    {
        auth()->forgetGuards();
        $this->flushSession();
        // Batas 3 kiriman/menit per IP berlaku; tiap kasus di sini dianggap kiriman terpisah.
        Cache::flush();

        $payload = [
            'scope' => 'family',
            'no_kk' => self::NO_KK,
            'family_address' => 'Jl. Melati 1',
            'rt_id' => $this->area['rt']->id,
            'residency_type' => 'lokal',
            'phone' => '081234567890',
            'kk_photo' => UploadedFile::fake()->image('kk.jpg', 800, 600),
            'face_photo' => UploadedFile::fake()->image('wajah.jpg', 640, 640),
            'applicant_index' => 0,
            'members' => [
                [
                    'nik' => '3207010101900011',
                    'name' => 'Budi Pengaju',
                    'place_of_birth' => 'Pangandaran',
                    'date_of_birth' => '1990-01-01',
                    'gender' => 'L',
                    'religion' => 'islam',
                    'marital_status' => 'kawin',
                    'last_education' => 'sma',
                    'family_role' => 'kepala_keluarga',
                    'ktp_photo' => UploadedFile::fake()->image('ktp.jpg', 800, 500),
                ],
                [
                    'nik' => '3207010101900012',
                    'name' => 'Siti Anak',
                    'date_of_birth' => now()->subYears(8)->toDateString(),
                    'gender' => 'P',
                    'marital_status' => 'belum_kawin',
                    'family_role' => 'anak',
                ],
            ],
        ];

        $payload = $mutate ? $mutate($payload) : $payload;
        $payload['members'] = array_map(
            fn (array $member): array => array_filter($member, fn (mixed $value): bool => $value !== null),
            $payload['members'],
        );

        return $this->post('/api/public/citizen-data-submissions', $payload, ['Accept' => 'application/json']);
    }
}
