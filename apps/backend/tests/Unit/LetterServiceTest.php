<?php

namespace Tests\Unit;

use App\Enums\LetterFlowLogReason;
use App\Models\ApprovalFlow;
use App\Models\Citizen;
use App\Models\FlowStep;
use App\Models\Hamlet;
use App\Models\Letter;
use App\Models\LetterApproval;
use App\Models\LetterType;
use App\Models\Official;
use App\Models\Rt;
use App\Models\Rw;
use App\Models\User;
use App\Models\Village;
use App\Notifications\LetterStatusNotification;
use App\Repositories\ApprovalFlowRepository;
use App\Repositories\ApprovalSettingRepository;
use App\Repositories\CitizenRepository;
use App\Repositories\LetterRepository;
use App\Repositories\LetterStatusLogRepository;
use App\Repositories\LetterTypeRepository;
use App\Repositories\OfficialRepository;
use App\Repositories\UserRepository;
use App\Services\ApprovalSettingService;
use App\Services\LetterAttachmentService;
use App\Services\LetterFlowService;
use App\Services\LetterService;
use App\Services\LetterSignatureService;
use App\Services\OfficialService;
use App\Support\BlindIndex;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Tests\TestCase;

class LetterServiceTest extends TestCase
{
    use RefreshDatabase;

    private LetterService $service;

    protected function setUp(): void
    {
        parent::setUp();

        $officialService = new OfficialService(new OfficialRepository, new UserRepository, new LetterRepository);
        $letterRepository = new LetterRepository;
        $statusLogRepository = new LetterStatusLogRepository;

        $this->service = new LetterService(
            $officialService,
            $letterRepository,
            $statusLogRepository,
            new LetterTypeRepository,
            new ApprovalSettingService(new ApprovalSettingRepository),
            new LetterFlowService($officialService, new ApprovalFlowRepository, $statusLogRepository),
            new LetterAttachmentService,
            new LetterSignatureService(new CitizenRepository, new UserRepository, $letterRepository, $this->app->make(BlindIndex::class)),
        );
    }

    public function test_create_letter_persists_letter_status_log_and_first_approval(): void
    {
        Notification::fake();

        $rt = Rt::factory()->create();
        $citizen = Citizen::factory()->create(['rt_id' => $rt->id]);
        $rtOfficialUser = User::factory()->create();
        Official::factory()->create([
            'rt_id' => $rt->id,
            'position' => 'rt',
            'is_active' => true,
            'user_id' => $rtOfficialUser->id,
        ]);

        // step pertama dibaca dari flow yang di-snapshot ke
        // letter.flow_id, bukan lagi hardcode 'rt' — flow di sini
        // sengaja diberi FlowStep eksplisit (step_order 1,
        // approver_position 'rt') supaya first approval yang
        // dihasilkan sesuai skenario ini.
        $flow = ApprovalFlow::factory()->create();
        $firstStep = FlowStep::factory()->create([
            'flow_id' => $flow->id,
            'step_order' => 1,
            'approver_position' => 'rt',
        ]);
        $letterType = LetterType::factory()->create(['flow_id' => $flow->id]);

        $user = User::factory()->create([
            'citizen_id' => $citizen->id,
            'village_id' => $citizen->village_id,
        ]);
        $this->actingAs($user);

        $letter = $this->service->createLetter([
            'letter_type_id' => $letterType->id,
            'purpose' => 'Keperluan administrasi',
        ]);

        $this->assertDatabaseHas('letters', [
            'id' => $letter->id,
            'status' => 'pending',
            'citizen_id' => $citizen->id,
        ]);

        $this->assertDatabaseHas('letter_status_logs', [
            'letter_id' => $letter->id,
            'new_status' => 'pending',
        ]);

        // approved_by SENGAJA null (placeholder menunggu keputusan) —
        // lihat docblock LetterService::createFirstApproval().
        $this->assertDatabaseHas('letter_approvals', [
            'letter_id' => $letter->id,
            'approval_level' => 'rt',
            'flow_step_id' => $firstStep->id,
            'approved_by' => null,
        ]);
    }

    public function test_overdue_flag_uses_only_pending_approval_for_current_active_step(): void
    {
        $village = Village::factory()->create();
        $citizen = Citizen::factory()->create(['village_id' => $village->id]);
        $flow = ApprovalFlow::factory()->create();
        $firstStep = FlowStep::factory()->create([
            'flow_id' => $flow->id,
            'step_order' => 1,
            'approver_position' => 'rt',
        ]);
        $currentStep = FlowStep::factory()->create([
            'flow_id' => $flow->id,
            'step_order' => 2,
            'approver_position' => 'kepala_desa',
            'is_final' => true,
        ]);
        $activeLetter = Letter::factory()->create([
            'flow_id' => $flow->id,
            'current_step_order' => 2,
            'village_id' => $village->id,
            'citizen_id' => $citizen->id,
            'status' => 'in_progress',
        ]);
        $activeLetter->approvals()->create([
            'approval_level' => 'rt',
            'flow_step_id' => $firstStep->id,
            'deadline_at' => now()->subDay(),
        ]);
        $activeLetter->approvals()->create([
            'approval_level' => 'kepala_desa',
            'flow_step_id' => $currentStep->id,
            'deadline_at' => now()->addDay(),
        ]);

        $rejectedLetter = Letter::factory()->create([
            'flow_id' => $flow->id,
            'current_step_order' => 1,
            'village_id' => $village->id,
            'citizen_id' => $citizen->id,
            'status' => 'rejected',
        ]);
        $rejectedLetter->approvals()->create([
            'approval_level' => 'rt',
            'flow_step_id' => $firstStep->id,
            'deadline_at' => now()->subDay(),
        ]);

        $user = User::factory()->create(['role' => 'staf_sid', 'village_id' => $village->id]);
        Official::factory()->forUser($user)->position('staf_sid')->create([
            'village_id' => $village->id,
        ]);
        $letters = $this->service->paginateScopedLetters($user)->keyBy('id');

        $this->assertFalse($letters[$activeLetter->id]->is_overdue);
        $this->assertFalse($letters[$rejectedLetter->id]->is_overdue);
    }

    public function test_create_letter_notifies_all_officials_resolved_for_first_step(): void
    {
        Notification::fake();

        $rt = Rt::factory()->create();
        $citizen = Citizen::factory()->create(['rt_id' => $rt->id]);
        $rtOfficialUser = User::factory()->create();
        Official::factory()->create([
            'rt_id' => $rt->id,
            'position' => 'rt',
            'is_active' => true,
            'user_id' => $rtOfficialUser->id,
        ]);

        $flow = ApprovalFlow::factory()->create();
        FlowStep::factory()->create([
            'flow_id' => $flow->id,
            'step_order' => 1,
            'approver_position' => 'rt',
        ]);
        $letterType = LetterType::factory()->create(['flow_id' => $flow->id]);

        $user = User::factory()->create([
            'citizen_id' => $citizen->id,
            'village_id' => $citizen->village_id,
        ]);
        $this->actingAs($user);

        $this->service->createLetter([
            'letter_type_id' => $letterType->id,
            'purpose' => 'Keperluan administrasi',
        ]);

        Notification::assertSentTo(
            $rtOfficialUser,
            LetterStatusNotification::class,
        );
    }

    public function test_create_letter_is_rejected_when_flow_has_no_steps(): void
    {
        Notification::fake();

        $citizen = Citizen::factory()->create();

        // Flow tanpa FlowStep tidak punya approver: surat akan menggantung
        // selamanya, jadi pengajuan ditolak dan tidak ada surat yang dibuat.
        $flow = ApprovalFlow::factory()->create();
        $letterType = LetterType::factory()->create(['flow_id' => $flow->id]);

        $user = User::factory()->create([
            'citizen_id' => $citizen->id,
            'village_id' => $citizen->village_id,
        ]);
        $this->actingAs($user);

        try {
            $this->service->createLetter([
                'letter_type_id' => $letterType->id,
                'purpose' => 'Keperluan administrasi',
            ]);
            $this->fail('Pengajuan ke flow tanpa step seharusnya ditolak.');
        } catch (HttpException $exception) {
            $this->assertSame(422, $exception->getStatusCode());
        }

        $this->assertDatabaseCount('letters', 0);
    }

    public function test_create_letter_skips_applicant_rt_and_starts_at_next_step(): void
    {
        Notification::fake();

        $rt = Rt::factory()->create();
        $citizen = Citizen::factory()->create(['rt_id' => $rt->id]);
        $flow = ApprovalFlow::factory()->create();
        FlowStep::factory()->create([
            'flow_id' => $flow->id,
            'step_order' => 1,
            'approver_position' => 'rt',
            'is_final' => false,
        ]);
        $finalStep = FlowStep::factory()->create([
            'flow_id' => $flow->id,
            'step_order' => 2,
            'approver_position' => 'kepala_desa',
            'is_final' => true,
        ]);
        $letterType = LetterType::factory()->create(['flow_id' => $flow->id]);
        $user = User::factory()->create([
            'citizen_id' => $citizen->id,
            'village_id' => $citizen->village_id,
        ]);
        Official::factory()->forUser($user)->position('rt')->create([
            'rt_id' => $rt->id,
        ]);
        $sekdesUser = User::factory()->create(['village_id' => $citizen->village_id]);
        Official::factory()->forUser($sekdesUser)->position('sekretaris_desa')->create();

        $this->actingAs($user);

        $letter = $this->service->createLetter([
            'letter_type_id' => $letterType->id,
            'purpose' => 'Keperluan administrasi',
        ]);

        $this->assertSame(2, $letter->current_step_order);
        $this->assertDatabaseHas('letter_approvals', [
            'letter_id' => $letter->id,
            'flow_step_id' => $finalStep->id,
        ]);
        $this->assertDatabaseHas('letter_status_logs', [
            'letter_id' => $letter->id,
            'actor_id' => $user->id,
            'old_status' => 'pending',
            'new_status' => 'pending',
            'reason' => 'Tahap RT dilewati: pemohon adalah pejabat pada tahap tersebut',
        ]);
        Notification::assertNotSentTo($user, LetterStatusNotification::class);
        Notification::assertSentTo($sekdesUser, LetterStatusNotification::class);
    }

    public function test_create_letter_is_held_at_final_step_without_an_eligible_approver(): void
    {
        $rt = Rt::factory()->create();
        $citizen = Citizen::factory()->create(['rt_id' => $rt->id]);
        $flow = ApprovalFlow::factory()->create();
        FlowStep::factory()->create([
            'flow_id' => $flow->id,
            'step_order' => 1,
            'approver_position' => 'rt',
            'is_final' => false,
        ]);
        FlowStep::factory()->create([
            'flow_id' => $flow->id,
            'step_order' => 2,
            'approver_position' => 'kepala_desa',
            'is_final' => true,
        ]);
        $letterType = LetterType::factory()->create(['flow_id' => $flow->id]);
        $user = User::factory()->create([
            'citizen_id' => $citizen->id,
            'village_id' => $citizen->village_id,
        ]);
        Official::factory()->forUser($user)->position('rt')->create(['rt_id' => $rt->id]);
        $this->actingAs($user);

        // RT pemohon dilewati, tahap final belum punya pejabat: surat ditahan.
        $letter = $this->service->createLetter([
            'letter_type_id' => $letterType->id,
            'purpose' => 'Keperluan administrasi',
        ]);

        $this->assertSame(2, $letter->current_step_order);
        $this->assertSame('in_progress', $letter->status->value);
        $this->assertDatabaseHas('letter_status_logs', [
            'letter_id' => $letter->id,
            'reason' => LetterFlowLogReason::HeldForVacantFinalApprover->value,
        ]);
    }

    public function test_create_letter_rejects_user_without_citizen(): void
    {
        $user = User::factory()->create(['citizen_id' => null]);
        $this->actingAs($user);

        $this->expectException(HttpException::class);
        $this->expectExceptionMessage('Akun Anda belum terhubung ke data kependudukan.');

        $this->service->createLetter(['letter_type_id' => 1, 'purpose' => 'Test']);
    }

    public function test_get_scoped_letters_for_warga_only_returns_own_letters(): void
    {
        $user = User::factory()->create(['role' => 'warga']);
        $ownLetter = Letter::factory()->create(['submitted_by' => $user->id]);
        Letter::factory()->create();

        $result = $this->service->paginateScopedLetters($user);

        $this->assertCount(1, $result);
        $this->assertSame($ownLetter->id, $result->first()->id);
    }

    /**
     * @return array{0: Letter, 1: FlowStep} surat yang sedang berada di
     *                                       step $stepOrder dengan approver_position $position,
     *                                       beserta FlowStep-nya.
     */
    private function makeLetterAtStep(string $position, int $stepOrder, array $letterAttributes = []): array
    {
        $flow = ApprovalFlow::factory()->create();

        for ($order = 1; $order < $stepOrder; $order++) {
            FlowStep::factory()->create([
                'flow_id' => $flow->id,
                'step_order' => $order,
                'approver_position' => 'rt',
                'is_final' => false,
            ]);
        }

        FlowStep::factory()->create([
            'flow_id' => $flow->id,
            'step_order' => $stepOrder,
            'approver_position' => $position,
            'is_final' => false,
        ]);

        $letter = Letter::factory()->create(array_merge([
            'flow_id' => $flow->id,
            'current_step_order' => $stepOrder,
        ], $letterAttributes));

        if ($position !== 'rt') {
            $approver = User::factory()->create(['village_id' => $letter->village_id]);
            LetterApproval::query()->create([
                'letter_id' => $letter->id,
                'approved_by' => $approver->id,
                'approval_level' => 'rt',
                'action' => 'approved',
            ]);
        }

        return [$letter, $flow];
    }

    public function test_get_scoped_letters_for_rt_includes_pending_and_processed_letters_in_own_rt(): void
    {
        $rt = Rt::factory()->create();
        $citizen = Citizen::factory()->create(['rt_id' => $rt->id]);
        [$letter] = $this->makeLetterAtStep('rt', 1, ['citizen_id' => $citizen->id]);

        // Surat dari wilayah RT tetap muncul setelah melewati step RT.
        [$processedLetter] = $this->makeLetterAtStep('kepala_desa', 2, [
            'citizen_id' => $citizen->id,
            'status' => 'in_progress',
        ]);

        // surat di RT lain, tetap di step RT (harus tidak ikut muncul).
        $otherCitizen = Citizen::factory()->create();
        $this->makeLetterAtStep('rt', 1, ['citizen_id' => $otherCitizen->id]);

        $official = Official::factory()->create(['position' => 'rt', 'rt_id' => $rt->id]);
        $user = User::factory()->create(['role' => 'rt']);
        $user->official()->save($official);

        $result = $this->service->paginateScopedLetters($user->fresh());

        $this->assertCount(2, $result);
        $this->assertContains($letter->id, $result->modelKeys());
        $this->assertSame('pending', $letter->status->value);
        $this->assertContains($processedLetter->id, $result->modelKeys());
    }

    public function test_get_scoped_letters_for_rw_returns_full_history_without_status_filter(): void
    {
        $rw = Rw::factory()->create();
        $rt = Rt::factory()->create(['rw_id' => $rw->id]);
        $citizen = Citizen::factory()->create(['rt_id' => $rt->id]);

        // RW bukan approver - histori FYI harus tetap menampilkan surat
        // yang sudah approved/rejected, bukan cuma yang masih aktif.
        $approvedLetter = Letter::factory()->approved()->create(['citizen_id' => $citizen->id]);
        $rejectedLetter = Letter::factory()->rejected()->create(['citizen_id' => $citizen->id]);
        foreach ([$approvedLetter, $rejectedLetter] as $rwLetter) {
            $approver = User::factory()->create(['village_id' => $rwLetter->village_id]);
            LetterApproval::query()->create([
                'letter_id' => $rwLetter->id,
                'approved_by' => $approver->id,
                'approval_level' => 'rt',
                'action' => 'approved',
            ]);
        }

        $otherCitizen = Citizen::factory()->create();
        Letter::factory()->create(['citizen_id' => $otherCitizen->id]);

        $official = Official::factory()->create(['position' => 'rw', 'rw_id' => $rw->id]);
        $user = User::factory()->create(['role' => 'rw']);
        $user->official()->save($official);

        $result = $this->service->paginateScopedLetters($user->fresh());

        $this->assertCount(2, $result);
        $this->assertContains($approvedLetter->id, $result->pluck('id'));
        $this->assertContains($rejectedLetter->id, $result->pluck('id'));
    }

    public function test_get_scoped_letters_for_kades_returns_rt_approved_letters_in_own_village(): void
    {
        $village = Village::factory()->create();
        [$letter] = $this->makeLetterAtStep('kepala_desa', 1, ['village_id' => $village->id, 'status' => 'in_progress']);
        $unapprovedLetter = Letter::factory()->create(['village_id' => $village->id]);

        $otherVillage = Village::factory()->create();
        $this->makeLetterAtStep('kepala_desa', 1, ['village_id' => $otherVillage->id, 'status' => 'in_progress']);

        $official = Official::factory()->create(['position' => 'kepala_desa', 'village_id' => $village->id]);
        $user = User::factory()->create(['role' => 'kepala_desa', 'village_id' => $village->id]);
        $user->official()->save($official);

        $result = $this->service->paginateScopedLetters($user->fresh());

        $this->assertCount(1, $result);
        $this->assertSame($letter->id, $result->first()->id);
        $this->assertNotContains($unapprovedLetter->id, $result->modelKeys());
    }

    public function test_get_scoped_letters_for_sekretaris_desa_reads_the_same_kepala_desa_step(): void
    {
        $village = Village::factory()->create();
        [$letter] = $this->makeLetterAtStep('kepala_desa', 1, ['village_id' => $village->id, 'status' => 'in_progress']);

        $official = Official::factory()->create(['position' => 'sekretaris_desa', 'village_id' => $village->id]);
        $user = User::factory()->create(['role' => 'sekretaris_desa', 'village_id' => $village->id]);
        $user->official()->save($official);

        $result = $this->service->paginateScopedLetters($user->fresh());

        $this->assertCount(1, $result);
        $this->assertSame($letter->id, $result->first()->id);
    }

    public function test_get_scoped_letters_for_kasi_pemerintahan_scopes_to_own_position_and_village(): void
    {
        $village = Village::factory()->create();
        [$letter] = $this->makeLetterAtStep('kasi_pemerintahan', 1, [
            'village_id' => $village->id,
            'status' => 'approved',
        ]);

        // step final untuk posisi LAIN (kaur_tu_umum) tidak boleh ikut.
        $this->makeLetterAtStep('kaur_tu_umum', 1, ['village_id' => $village->id]);

        $official = Official::factory()->create(['position' => 'kasi_pemerintahan', 'village_id' => $village->id]);
        $user = User::factory()->create(['role' => 'kasi_pemerintahan']);
        $user->official()->save($official);

        $result = $this->service->paginateScopedLetters($user->fresh());

        $this->assertCount(1, $result);
        $this->assertSame($letter->id, $result->first()->id);
    }

    public function test_get_scoped_letters_for_staf_sid_is_limited_to_own_village(): void
    {
        $village = Village::factory()->create();
        $otherVillage = Village::factory()->create();
        $ownLetter = Letter::factory()->create(['village_id' => $village->id]);
        Letter::factory()->create(['village_id' => $otherVillage->id]);
        $user = User::factory()->create(['role' => 'staf_sid', 'village_id' => $village->id]);
        Official::factory()->forUser($user)->position('staf_sid')->create([
            'village_id' => $village->id,
        ]);

        $result = $this->service->paginateScopedLetters($user);

        $this->assertCount(1, $result);
        $this->assertSame($ownLetter->id, $result->first()->id);
    }

    public function test_get_scoped_letters_for_kadus_is_scoped_to_own_hamlet(): void
    {
        $hamlet = Hamlet::factory()->create();
        $ownCitizen = $this->makeCitizenInHamlet($hamlet);
        $otherHamlet = Hamlet::factory()->create();
        $otherCitizen = $this->makeCitizenInHamlet($otherHamlet);
        [$ownLetter] = $this->makeLetterAtStep('kepala_desa', 2, ['citizen_id' => $ownCitizen->id]);
        [$otherLetter] = $this->makeLetterAtStep('kepala_desa', 2, ['citizen_id' => $otherCitizen->id]);
        $official = Official::factory()->create(['position' => 'kadus', 'hamlet_id' => $hamlet->id]);
        $user = User::factory()->create(['role' => 'kadus', 'village_id' => $official->village_id]);
        $user->official()->save($official);

        $result = $this->service->paginateScopedLetters($user->fresh());

        $this->assertSame([$ownLetter->id], $result->modelKeys());
        $this->assertNotContains($otherLetter->id, $result->modelKeys());
    }

    public function test_scope_mine_is_available_to_rt_and_kadus(): void
    {
        $ownLetter = Letter::factory()->create();
        Letter::factory()->create();

        foreach (['rt', 'kadus'] as $role) {
            $user = User::factory()->create(['role' => $role]);
            $ownLetter->update(['submitted_by' => $user->id]);

            $result = $this->service->paginateScopedLetters($user, ['scope' => 'mine']);

            $this->assertCount(1, $result);
            $this->assertSame($ownLetter->id, $result->first()->id);
        }
    }

    public function test_kades_scope_excludes_own_submissions(): void
    {
        $village = Village::factory()->create();
        $user = User::factory()->create(['role' => 'kepala_desa', 'village_id' => $village->id]);
        $official = Official::factory()->forUser($user)->position('kepala_desa')->create();
        $flow = ApprovalFlow::factory()->create();
        FlowStep::factory()->create([
            'flow_id' => $flow->id,
            'step_order' => 1,
            'approver_position' => 'kepala_desa',
        ]);
        $own = Letter::factory()->create([
            'flow_id' => $flow->id,
            'current_step_order' => 1,
            'village_id' => $village->id,
            'submitted_by' => $user->id,
        ]);
        Letter::factory()->create([
            'flow_id' => $flow->id,
            'current_step_order' => 1,
            'village_id' => $village->id,
        ]);
        foreach (Letter::query()->where('village_id', $village->id)->get() as $villageLetter) {
            $approver = User::factory()->create(['village_id' => $village->id]);
            LetterApproval::query()->create([
                'letter_id' => $villageLetter->id,
                'approved_by' => $approver->id,
                'approval_level' => 'rt',
                'action' => 'approved',
            ]);
        }

        $result = $this->service->paginateScopedLetters($user);

        $this->assertCount(2, $result);
        $this->assertContains($own->id, $result->modelKeys());
        $this->assertTrue($official->is_active);
    }

    public function test_kasi_scope_only_returns_approved_letters_matching_assigned_role(): void
    {
        $village = Village::factory()->create();
        $user = User::factory()->create(['role' => 'kasi_pemerintahan', 'village_id' => $village->id]);
        Official::factory()->forUser($user)->position('kasi_pemerintahan')->create();
        $allowed = Letter::factory()->approved()->create([
            'village_id' => $village->id,
            'letter_type_id' => LetterType::factory()->create(['assigned_role' => 'kasi_pemerintahan'])->id,
        ]);
        Letter::factory()->approved()->create([
            'village_id' => $village->id,
            'letter_type_id' => LetterType::factory()->create(['assigned_role' => 'kaur_tu_umum'])->id,
        ]);
        Letter::factory()->create([
            'village_id' => $village->id,
            'letter_type_id' => LetterType::factory()->create(['assigned_role' => 'kasi_pemerintahan'])->id,
        ]);

        $result = $this->service->paginateScopedLetters($user);

        $this->assertCount(1, $result);
        $this->assertSame($allowed->id, $result->first()->id);
    }

    public function test_get_scoped_letters_applies_status_filter(): void
    {
        $village = Village::factory()->create();
        $user = User::factory()->create(['role' => 'staf_sid', 'village_id' => $village->id]);
        Official::factory()->forUser($user)->position('staf_sid')->create([
            'village_id' => $village->id,
        ]);

        Letter::factory()->create(['status' => 'pending', 'village_id' => $village->id]);
        Letter::factory()->create(['status' => 'approved', 'village_id' => $village->id]);

        $result = $this->service->paginateScopedLetters($user, ['status' => 'approved']);

        $this->assertCount(1, $result);
        $this->assertSame('approved', $result->first()->status->value);
    }

    public function test_delete_allowed_for_owner(): void
    {
        $user = User::factory()->create();
        $letter = Letter::factory()->create(['submitted_by' => $user->id]);

        $result = $this->service->delete($letter, $user);

        $this->assertTrue($result);
        $this->assertDatabaseMissing('letters', ['id' => $letter->id]);
    }

    public function test_delete_forbidden_for_staff(): void
    {
        $owner = User::factory()->create();
        $village = Village::factory()->create();
        $staff = User::factory()->create(['role' => 'staf_sid', 'village_id' => $village->id]);
        Official::factory()->forUser($staff)->position('staf_sid')->create([
            'village_id' => $village->id,
        ]);
        $letter = Letter::factory()->create(['submitted_by' => $owner->id, 'village_id' => $village->id]);

        try {
            $this->service->delete($letter, $staff);
            $this->fail('Staf seharusnya tidak dapat menghapus surat warga.');
        } catch (HttpException $exception) {
            $this->assertSame(403, $exception->getStatusCode());
        }

        $this->assertDatabaseHas('letters', ['id' => $letter->id]);
    }

    public function test_delete_rechecks_the_letter_after_locking(): void
    {
        $user = User::factory()->create();
        $stale = Letter::factory()->create(['submitted_by' => $user->id]);

        // RT baru saja menyetujui setelah daftar surat dimuat pemohon.
        Letter::query()->whereKey($stale->id)->update(['status' => 'in_progress', 'current_step_order' => 2]);

        try {
            $this->service->delete($stale, $user);
            $this->fail('Surat yang sudah diproses seharusnya tidak dapat dihapus.');
        } catch (HttpException $exception) {
            $this->assertSame(409, $exception->getStatusCode());
        }

        $this->assertDatabaseHas('letters', ['id' => $stale->id]);
    }

    public function test_delete_forbidden_for_unrelated_user(): void
    {
        $owner = User::factory()->create();
        $stranger = User::factory()->create(['role' => 'warga']);
        $letter = Letter::factory()->create(['submitted_by' => $owner->id]);

        $this->expectException(HttpException::class);

        $this->service->delete($letter, $stranger);
    }

    public function test_get_for_show_eager_loads_letter_type_and_approvals(): void
    {
        $letter = Letter::factory()->create();

        $result = $this->service->getForShow($letter->id);

        $this->assertTrue($result->relationLoaded('letterType'));
        $this->assertTrue($result->relationLoaded('approvals'));
    }
}
