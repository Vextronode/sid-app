<?php

namespace App\Services;

use App\Enums\DataSource;
use App\Enums\UserRole;
use App\Models\Citizen;
use App\Models\CitizenDataSubmission;
use App\Models\CitizenDataSubmissionMember;
use App\Models\Family;
use App\Models\Rt;
use App\Models\User;
use App\Notifications\AccountApprovalNotification;
use App\Support\BlindIndex;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Pengajuan data penduduk oleh warga yang belum terdata di desa (mis. tidak
 * ikut impor data). Diajukan dari halaman publik dengan foto KK, foto KTP,
 * dan foto wajah; pengaju memantau status dengan token klaim (pola sama
 * dengan permintaan atur ulang kata sandi). Diperiksa Staf SIDUTama atau
 * Kasi Pemerintahan (yang berhak menambah warga). Disetujui = KK (bila
 * belum ada) dan warga dibuat di data induk lewat FamilyService dan
 * CitizenService; setelah itu warga mendaftar akun sendiri.
 *
 * NIK yang sudah terdata tetap diterima saat pengajuan (jawaban sama untuk
 * semua NIK, supaya endpoint publik tidak dipakai menebak data); petugas
 * melihat tandanya dan tidak bisa menyetujui sebelum anggota itu diselesaikan.
 */
class CitizenDataSubmissionService
{
    private const DISK = 'private_uploads';

    /** Peran pemeriksa: sama dengan yang boleh menambah warga (StoreCitizenRequest). */
    public const REVIEWER_ROLES = [UserRole::StafSid, UserRole::KasiPemerintahan];

    public function __construct(
        private readonly CitizenService $citizens,
        private readonly FamilyService $families,
    ) {}

    /**
     * @param  array<string, mixed>  $data  Hasil validasi tanpa berkas.
     * @param  array{kk: UploadedFile, face: UploadedFile, ktp: array<int, UploadedFile>}  $files
     * @return array{submission: CitizenDataSubmission, token: string}
     */
    public function submit(array $data, array $files, ?string $ip): array
    {
        $rt = Rt::query()->findOrFail($data['rt_id']);
        $folder = "citizen-data-submissions/{$rt->village_id}/".Str::uuid();
        $stored = [];

        $store = function (UploadedFile $file) use ($folder, &$stored): string {
            $path = $file->store($folder, self::DISK);
            $stored[] = $path;

            return $path;
        };

        $token = Str::random(64);

        try {
            $submission = DB::transaction(function () use ($data, $files, $rt, $ip, $token, $store): CitizenDataSubmission {
                $submission = CitizenDataSubmission::query()->create([
                    'village_id' => $rt->village_id,
                    'rt_id' => $rt->id,
                    'scope' => $data['scope'],
                    'no_kk' => $data['no_kk'],
                    'family_address' => $data['family_address'],
                    'residency_type' => $data['residency_type'],
                    'origin_region' => $data['residency_type'] === 'pendatang' ? ($data['origin_region'] ?? null) : null,
                    'phone' => $data['phone'],
                    'kk_photo_path' => $store($files['kk']),
                    'face_photo_path' => $store($files['face']),
                    'claim_token_hash' => CitizenDataSubmission::hashToken($token),
                    'code' => CitizenDataSubmission::generateCode(),
                    'status' => CitizenDataSubmission::STATUS_PENDING,
                    'requester_ip' => $ip,
                ]);

                foreach (array_values($data['members']) as $index => $member) {
                    $ktp = $files['ktp'][$index] ?? null;

                    $submission->members()->create([
                        ...collect($member)->only([
                            'nik', 'name', 'place_of_birth', 'date_of_birth', 'gender', 'religion',
                            'marital_status', 'last_education', 'family_role', 'occupation_id',
                            'father_name_text', 'mother_name_text',
                        ])->all(),
                        'is_applicant' => $index === (int) $data['applicant_index'],
                        'ktp_photo_path' => $ktp ? $store($ktp) : null,
                    ]);
                }

                return $submission;
            });
        } catch (\Throwable $exception) {
            Storage::disk(self::DISK)->delete($stored);

            // Satu pengajuan menunggu per No KK (juga dua kiriman bersamaan).
            if ($exception instanceof UniqueConstraintViolationException) {
                throw ValidationException::withMessages([
                    'no_kk' => ['Sudah ada pengajuan untuk No KK ini yang sedang diperiksa. Pantau statusnya dengan kode pengajuan Anda.'],
                ]);
            }

            throw $exception;
        }

        $applicant = $submission->members()->where('is_applicant', true)->value('name');

        Notification::send($this->reviewers($submission->village_id), new AccountApprovalNotification(
            'Pengajuan Data Penduduk',
            "{$applicant} mengajukan data penduduk ({$this->scopeLabel($submission)}) dan menunggu pemeriksaan Anda.",
            'citizen_data_submission_submitted',
            ['citizen_data_submission_id' => $submission->id],
        ));

        return ['submission' => $submission, 'token' => $token];
    }

    public function findByToken(string $token): CitizenDataSubmission
    {
        return CitizenDataSubmission::query()
            ->where('claim_token_hash', CitizenDataSubmission::hashToken($token))
            ->firstOr(fn () => abort(404, 'Pengajuan tidak ditemukan.'));
    }

    /**
     * Cek status dari perangkat lain: kode pengajuan + No KK yang diajukan.
     * Keduanya harus cocok; kode saja tidak cukup (kode pendek lebih mudah
     * ditebak), dan jawabannya sama untuk kode atau No KK yang salah.
     */
    public function findByCode(string $code, string $noKk): CitizenDataSubmission
    {
        $submission = CitizenDataSubmission::query()
            ->where('code', CitizenDataSubmission::normalizeCode($code))
            ->first();

        if (! $submission || ! hash_equals((string) $submission->no_kk, $noKk)) {
            abort(404, 'Kode pengajuan atau No KK tidak cocok.');
        }

        return $submission;
    }

    /**
     * @param  array{status?: string|null, code?: string|null, per_page?: int|null}  $filters
     */
    public function paginateFor(User $actor, array $filters): LengthAwarePaginator
    {
        $this->ensureReviewer($actor);

        return CitizenDataSubmission::query()
            ->where('village_id', $actor->village_id)
            ->when($filters['status'] ?? null, fn ($query, string $status) => $query->where('status', $status))
            // Kode yang disebutkan warga ke petugas.
            ->when($filters['code'] ?? null, fn ($query, string $code) => $query->where('code', CitizenDataSubmission::normalizeCode($code)))
            ->with(['members.occupation:id,name', 'rt.rw.hamlet', 'decider:id,name'])
            ->latest('id')
            ->paginate($filters['per_page'] ?? 15);
    }

    /**
     * Rincian untuk pemeriksa, dengan NIK, No KK, dan nomor HP utuh (di
     * daftar hanya tersamar). Setiap pembukaan dicatat di Log Aktivitas,
     * sama seperti tombol "lihat" identitas di Data Penduduk.
     */
    public function find(User $actor, CitizenDataSubmission $submission): CitizenDataSubmission
    {
        $this->ensureCanReview($actor, $submission);

        $submission->load(['members.occupation:id,name', 'rt.rw.hamlet', 'decider:id,name']);

        activity('citizen_data_submission')
            ->performedOn($submission)
            ->causedBy($actor)
            ->event('identity_viewed')
            ->withProperties([
                'village_id' => $submission->village_id,
                'subject_label' => $submission->members->firstWhere('is_applicant', true)?->name,
                'actor_role' => $actor->role,
                'field' => 'NIK, No KK, dan nomor HP pengajuan',
            ])
            ->log('Melihat NIK, No KK, dan nomor HP pengajuan');

        return $submission;
    }

    /**
     * Membuat KK (bila No KK belum ada) dan semua anggota di data induk.
     * Anggota yang NIK-nya sudah terdata membatalkan persetujuan (409):
     * petugas menolak pengajuan dengan catatan, atau warga itu diurus lewat
     * Data Warga.
     */
    public function approve(User $actor, CitizenDataSubmission $submission): CitizenDataSubmission
    {
        $this->ensureCanReview($actor, $submission);

        $files = [];

        $approved = DB::transaction(function () use ($actor, $submission, &$files): CitizenDataSubmission {
            $locked = $this->lockPending($submission);
            $members = $locked->members()->get();

            $registered = $members->filter(fn (CitizenDataSubmissionMember $member): bool => Citizen::query()->whereNik($member->nik)->exists());

            if ($registered->isNotEmpty()) {
                abort(409, 'NIK atas nama '.$registered->pluck('name')->join(', ', ' dan ').' sudah terdata di data warga. Tolak pengajuan ini dengan catatan, atau perbarui warga itu lewat Data Warga.');
            }

            $family = Family::query()->whereNoKk($locked->no_kk)->first();

            if ($family && $family->village_id !== $locked->village_id) {
                abort(409, 'No KK ini terdaftar di desa lain.');
            }

            $family ??= $this->families->create([
                'no_kk' => $locked->no_kk,
                'family_address' => $locked->family_address,
                'rt_id' => $locked->rt_id,
            ], $actor);

            foreach ($members as $member) {
                $citizen = $this->citizens->create([
                    'nik' => $member->nik,
                    'name' => $member->name,
                    'place_of_birth' => $member->place_of_birth,
                    'date_of_birth' => $member->date_of_birth->toDateString(),
                    'gender' => $member->gender,
                    'religion' => $member->religion,
                    'marital_status' => $member->marital_status,
                    'last_education' => $member->last_education,
                    'family_role' => $member->family_role,
                    'occupation_id' => $member->occupation_id,
                    'father_name_text' => $member->father_name_text,
                    'mother_name_text' => $member->mother_name_text,
                    'address' => $locked->family_address,
                    'rt_id' => $locked->rt_id,
                    'family_id' => $family->id,
                    'residency_type' => $locked->residency_type,
                    'origin_region' => $locked->origin_region,
                ], $actor, DataSource::PENGAJUAN_ONLINE->value);

                $files[] = $member->ktp_photo_path;
                $member->update(['citizen_id' => $citizen->id, 'ktp_photo_path' => null]);
            }

            $files[] = $locked->kk_photo_path;
            $files[] = $locked->face_photo_path;

            $locked->update([
                'status' => CitizenDataSubmission::STATUS_APPROVED,
                'family_id' => $family->id,
                'kk_photo_path' => null,
                'face_photo_path' => null,
                'decided_by' => $actor->id,
                'decided_at' => now(),
            ]);

            $this->log($locked, $actor, 'submission_approved', 'Pengajuan data penduduk disetujui');

            return $locked;
        });

        $this->deleteFiles($files);

        return $approved;
    }

    public function reject(User $actor, CitizenDataSubmission $submission, string $notes): CitizenDataSubmission
    {
        $this->ensureCanReview($actor, $submission);

        $files = [];

        $rejected = DB::transaction(function () use ($actor, $submission, $notes, &$files): CitizenDataSubmission {
            $locked = $this->lockPending($submission);

            $files = [$locked->kk_photo_path, $locked->face_photo_path];

            foreach ($locked->members()->get() as $member) {
                $files[] = $member->ktp_photo_path;
                $member->update(['ktp_photo_path' => null]);
            }
            $locked->update([
                'status' => CitizenDataSubmission::STATUS_REJECTED,
                'kk_photo_path' => null,
                'face_photo_path' => null,
                'decided_by' => $actor->id,
                'decided_at' => now(),
                'decision_notes' => $notes,
            ]);

            $this->log($locked, $actor, 'submission_rejected', 'Pengajuan data penduduk ditolak');

            return $locked;
        });

        $this->deleteFiles($files);

        return $rejected;
    }

    /**
     * Foto KK (kk), foto wajah pengaju (face), atau foto KTP anggota, hanya
     * selama pengajuan menunggu (dihapus begitu diputuskan).
     */
    public function photo(User $actor, CitizenDataSubmission $submission, string $kind, ?CitizenDataSubmissionMember $member = null): StreamedResponse
    {
        $this->ensureCanReview($actor, $submission);

        $path = match ($kind) {
            'kk' => $submission->kk_photo_path,
            'face' => $submission->face_photo_path,
            'ktp' => $member?->citizen_data_submission_id === $submission->id ? $member->ktp_photo_path : null,
            default => null,
        };

        if ($path === null) {
            abort(404, 'Foto tidak tersedia.');
        }

        return Storage::disk(self::DISK)->response($path, null, ['Cache-Control' => 'no-store, private']);
    }

    /**
     * Menghapus pengajuan yang sudah disetujui/ditolak lebih lama dari masa
     * simpan, beserta anggotanya. Foto sudah dihapus saat diputuskan; data
     * yang disetujui sudah ada di data induk, dan keputusannya tetap ada di
     * Log Aktivitas (nama pengaju disimpan di properties). Pengaju yang cek
     * status setelahnya mendapat 404 seperti token yang tidak dikenal.
     *
     * @return int Jumlah pengajuan yang dihapus.
     */
    public function pruneDecided(): int
    {
        $days = CitizenDataSubmission::retentionDays();

        if ($days === 0) {
            return 0;
        }

        $deleted = 0;

        CitizenDataSubmission::query()
            ->where('status', '!=', CitizenDataSubmission::STATUS_PENDING)
            ->where('decided_at', '<', now()->subDays($days))
            ->select('id')
            ->chunkById(200, function (Collection $submissions) use (&$deleted): void {
                $ids = $submissions->modelKeys();

                DB::transaction(function () use ($ids): void {
                    CitizenDataSubmissionMember::query()->whereIn('citizen_data_submission_id', $ids)->delete();
                    CitizenDataSubmission::query()->whereKey($ids)->delete();
                });

                $deleted += count($ids);
            });

        return $deleted;
    }

    /**
     * Tanda untuk pengajuan yang masih menunggu: No KK sudah ada di data
     * induk (anggota masuk ke KK itu) dan NIK anggota yang sudah terdata.
     * Dihitung sekaligus untuk satu halaman daftar (dua query), bukan per
     * baris. Pengajuan yang sudah diputuskan mendapat null.
     *
     * @param  iterable<CitizenDataSubmission>  $submissions  Dengan relasi members.
     * @return array<int, array{family_exists: bool|null, registered: array<int, bool|null>}>
     */
    public function reviewFlags(iterable $submissions): array
    {
        $index = app(BlindIndex::class);
        $kkHashes = [];
        $nikHashes = [];

        foreach ($submissions as $submission) {
            if ($submission->isPending()) {
                $kkHashes[$submission->id] = $index->noKk($submission->no_kk);

                foreach ($submission->members as $member) {
                    $nikHashes[$member->id] = $index->nik($member->nik);
                }
            }
        }

        $existingKk = $kkHashes === [] ? [] : array_flip(Family::query()->whereIn('no_kk_hash', array_values($kkHashes))->pluck('no_kk_hash')->all());
        $existingNik = $nikHashes === [] ? [] : array_flip(Citizen::query()->whereIn('nik_hash', array_values($nikHashes))->pluck('nik_hash')->all());

        $flags = [];

        foreach ($submissions as $submission) {
            $pending = isset($kkHashes[$submission->id]);
            $flags[$submission->id] = [
                'family_exists' => $pending ? isset($existingKk[$kkHashes[$submission->id]]) : null,
                'registered' => $submission->members->mapWithKeys(fn (CitizenDataSubmissionMember $member): array => [
                    $member->id => $pending ? isset($existingNik[$nikHashes[$member->id]]) : null,
                ])->all(),
            ];
        }

        return $flags;
    }

    public function isReviewer(User $user): bool
    {
        return $user->is_active && in_array(UserRole::tryFrom((string) $user->role), self::REVIEWER_ROLES, true);
    }

    private function ensureReviewer(User $actor): void
    {
        if (! $this->isReviewer($actor) || ! $actor->village_id) {
            abort(403, 'Pengajuan data penduduk hanya diperiksa '.UserRole::stafSidLabel().' atau Kasi Pemerintahan.');
        }
    }

    private function ensureCanReview(User $actor, CitizenDataSubmission $submission): void
    {
        $this->ensureReviewer($actor);

        // Desa lain: 404, tidak dibocorkan.
        if ($submission->village_id !== $actor->village_id) {
            abort(404, 'Pengajuan tidak ditemukan.');
        }
    }

    private function lockPending(CitizenDataSubmission $submission): CitizenDataSubmission
    {
        $locked = CitizenDataSubmission::query()->whereKey($submission->id)->lockForUpdate()->firstOrFail();

        if (! $locked->isPending()) {
            abort(409, 'Pengajuan ini sudah diputuskan.');
        }

        return $locked;
    }

    /**
     * @return Collection<int, User>
     */
    private function reviewers(string $villageId)
    {
        return User::query()
            ->where('village_id', $villageId)
            ->where('is_active', true)
            ->whereIn('role', array_map(fn (UserRole $role): string => $role->value, self::REVIEWER_ROLES))
            ->get();
    }

    private function scopeLabel(CitizenDataSubmission $submission): string
    {
        return $submission->scope === CitizenDataSubmission::SCOPE_FAMILY ? 'satu KK' : 'perorangan';
    }

    /**
     * @param  array<int, string|null>  $files
     */
    private function deleteFiles(array $files): void
    {
        $paths = array_values(array_filter($files));

        if ($paths !== []) {
            Storage::disk(self::DISK)->delete($paths);
        }
    }

    private function log(CitizenDataSubmission $submission, User $actor, string $event, string $description): void
    {
        $applicant = $submission->members()->where('is_applicant', true)->value('name');

        activity('citizen_data_submission')
            ->performedOn($submission)
            ->causedBy($actor)
            ->event($event)
            ->withProperties([
                'village_id' => $submission->village_id,
                'subject_label' => $applicant,
                'scope' => $submission->scope,
                'members_count' => $submission->members()->count(),
                'notes' => $submission->decision_notes,
                'changes' => [],
            ])
            ->log($description);
    }
}
