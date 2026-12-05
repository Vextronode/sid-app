<?php

namespace App\Models;

use App\Support\BlindIndex;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * Pengajuan data penduduk dari halaman publik oleh warga yang belum terdata
 * di desa: satu orang (scope person, masuk ke KK yang ada atau KK baru) atau
 * satu KK (scope family). Lihat CitizenDataSubmissionService.
 */
class CitizenDataSubmission extends Model
{
    public const STATUS_PENDING = 'pending';

    public const STATUS_APPROVED = 'approved';

    public const STATUS_REJECTED = 'rejected';

    public const SCOPE_PERSON = 'person';

    public const SCOPE_FAMILY = 'family';

    /** Batas anggota per pengajuan (KK besar tetap muat). */
    public const MAX_MEMBERS = 15;

    protected $fillable = [
        'village_id',
        'rt_id',
        'scope',
        'no_kk',
        'family_address',
        'residency_type',
        'origin_region',
        'phone',
        'kk_photo_path',
        'face_photo_path',
        'claim_token_hash',
        'code',
        'status',
        'requester_ip',
        'family_id',
        'decided_by',
        'decided_at',
        'decision_notes',
    ];

    protected $hidden = [
        'no_kk',
        'no_kk_hash',
        'phone',
        'claim_token_hash',
    ];

    protected $casts = [
        'no_kk' => 'encrypted',
        'family_address' => 'encrypted',
        'phone' => 'encrypted',
        'decided_at' => 'datetime',
    ];

    protected static function booted(): void
    {
        static::saving(function (CitizenDataSubmission $submission): void {
            if ($submission->isDirty('no_kk')) {
                $submission->no_kk_hash = app(BlindIndex::class)->noKk($submission->no_kk);
            }
        });
    }

    public static function hashToken(string $token): string
    {
        return hash('sha256', $token);
    }

    /**
     * Kode pengajuan PD-XXXX-XXXX dari huruf/angka yang tidak mirip satu
     * sama lain (tanpa 0/O, 1/I/L). 31^8 kemungkinan; cek status tetap
     * butuh No KK, jadi kode saja tidak membuka pengajuan.
     */
    public static function generateCode(): string
    {
        $alphabet = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
        $pick = fn (): string => $alphabet[random_int(0, strlen($alphabet) - 1)];
        $part = fn (): string => $pick().$pick().$pick().$pick();

        do {
            $code = 'PD-'.$part().'-'.$part();
        } while (static::query()->where('code', $code)->exists());

        return $code;
    }

    /** Kode yang diketik warga: huruf besar, tanpa spasi, tanda hubung opsional. */
    public static function normalizeCode(string $input): string
    {
        $raw = preg_replace('/[^A-Z0-9]/', '', strtoupper($input)) ?? '';
        $raw = str_starts_with($raw, 'PD') ? substr($raw, 2) : $raw;

        return strlen($raw) === 8 ? 'PD-'.substr($raw, 0, 4).'-'.substr($raw, 4) : $input;
    }

    public function members(): HasMany
    {
        return $this->hasMany(CitizenDataSubmissionMember::class)->orderByDesc('is_applicant')->orderBy('id');
    }

    public function rt(): BelongsTo
    {
        return $this->belongsTo(Rt::class);
    }

    public function family(): BelongsTo
    {
        return $this->belongsTo(Family::class);
    }

    public function decider(): BelongsTo
    {
        return $this->belongsTo(User::class, 'decided_by');
    }

    public function isPending(): bool
    {
        return $this->status === self::STATUS_PENDING;
    }

    /**
     * Masa simpan pengajuan yang sudah diputuskan, dalam hari
     * (config sid.citizen_data_submissions.decided_retention_days). 0 = tidak
     * dihapus.
     */
    public static function retentionDays(): int
    {
        return max(0, (int) config('sid.citizen_data_submissions.decided_retention_days'));
    }

    /**
     * Kapan pengajuan ini dihapus `citizen-data-submissions:prune`; null bila
     * masih menunggu atau masa simpan dimatikan. Prune berjalan harian, jadi
     * barisnya hilang paling lambat sehari setelah tanggal ini.
     */
    public function purgeAt(): ?Carbon
    {
        $days = self::retentionDays();

        return $this->isPending() || $days === 0 || ! $this->decided_at
            ? null
            : $this->decided_at->copy()->addDays($days);
    }
}
