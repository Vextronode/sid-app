<?php

namespace App\Models;

use App\Casts\EncryptedBoolean;
use App\Casts\EncryptedDate;
use App\Enums\BloodType;
use App\Enums\DataSource;
use App\Enums\DomicileStatus;
use App\Enums\FamilyRole;
use App\Enums\LastEducation;
use App\Enums\Religion;
use App\Enums\ResidencyType;
use App\Enums\SyncStatus;
use App\Support\BlindIndex;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\Relations\HasOneThrough;

class Citizen extends Model
{
    use HasFactory, HasUuids;

    protected $fillable = [
        'village_id',
        'nik',
        'nik_hash',
        'nik_prefix6_hash',
        'nik_prefix12_hash',
        'name',
        'date_of_birth',
        'place_of_birth',
        'gender',
        'blood_type',
        'address',
        'rt_id',
        'hamlet_id',
        'family_id',
        'family_role',
        'father_id',
        'mother_id',
        'father_name_text',
        'mother_name_text',
        'marital_status',
        'occupation_id',
        'religion',
        'last_education',
        'domicile_status',
        'current_domicile',
        'residency_type',
        'origin_region',
        'title_front',
        'title_back',
        'birth_certificate_number',
        'marriage_certificate_number',
        'marriage_date',
        'divorce_certificate_number',
        'divorce_date',
        'has_disorder',
        'disability',
        'data_source',
        'last_verified_at',
        'sync_status',
        'is_active',
    ];

    /**
     * Data pribadi disimpan terenkripsi (kolom `text`) sehingga tidak bisa
     * dipakai di WHERE/ORDER BY; pengurutan menurut umur dilakukan di PHP.
     * Kolom yang tetap plaintext (nama, jenis kelamin, enum bernilai
     * sedikit, relasi wilayah) dibutuhkan untuk pencarian dan statistik.
     */
    protected $casts = [
        'nik' => 'encrypted',
        'birth_certificate_number' => 'encrypted',
        'marriage_certificate_number' => 'encrypted',
        'divorce_certificate_number' => 'encrypted',
        'disability' => 'encrypted',
        'place_of_birth' => 'encrypted',
        'address' => 'encrypted',
        'father_name_text' => 'encrypted',
        'mother_name_text' => 'encrypted',
        'current_domicile' => 'encrypted',
        'date_of_birth' => EncryptedDate::class,
        'marriage_date' => EncryptedDate::class,
        'divorce_date' => EncryptedDate::class,
        'has_disorder' => EncryptedBoolean::class,
        'is_active' => 'boolean',
        'blood_type' => BloodType::class,
        'religion' => Religion::class,
        'last_education' => LastEducation::class,
        'domicile_status' => DomicileStatus::class,
        'family_role' => FamilyRole::class,
        'residency_type' => ResidencyType::class,
        'data_source' => DataSource::class,
        'sync_status' => SyncStatus::class,
        'last_verified_at' => 'datetime',
    ];

    protected static function booted(): void
    {
        static::saving(function (Citizen $citizen) {
            // Blind index NIK lengkap dan prefix-nya (pencarian sebagian di
            // Data Penduduk); NIK sendiri tersimpan terenkripsi.
            if ($citizen->isDirty('nik')) {
                $citizen->forceFill(self::nikIndexes($citizen->nik));
            }

            // Dusun warga selalu dusun milik RW dari RT-nya, bukan isian
            // terpisah: daftar surat Kadus, salinan wilayah di surat, dan cek
            // hapus Dusun jadi membaca wilayah yang sama dengan RT.
            if ($citizen->isDirty(['rt_id', 'hamlet_id'])) {
                $citizen->hamlet_id = Rt::parentIds($citizen->rt_id)['hamlet_id'];
            }

            // Kolom terenkripsi tidak punya default di database.
            $citizen->has_disorder ??= false;

            // Jenis cacat hanya tercatat bila ada kelainan fisik & mental.
            if (! $citizen->has_disorder) {
                $citizen->disability = null;
            }
        });
    }

    /**
     * Semua kolom blind index NIK: lengkap dan kedua prefix. Satu sumber
     * untuk hook `saving`, seeder (DatabaseSeeder mematikan event model,
     * jadi hook tidak jalan), dan `blind-index:rehash`.
     *
     * @return array{nik_hash: string, nik_prefix6_hash: string, nik_prefix12_hash: string}
     */
    public static function nikIndexes(string $nik): array
    {
        $index = app(BlindIndex::class);

        return [
            'nik_hash' => $index->nik($nik),
            'nik_prefix6_hash' => $index->nikPrefix($nik, 6),
            'nik_prefix12_hash' => $index->nikPrefix($nik, 12),
        ];
    }

    /**
     * Warga ber-NIK ini, dicari lewat blind index (nik_hash). NIK harus
     * 16 digit; pemanggil memvalidasinya lebih dulu (BlindIndex menolak
     * nilai lain).
     */
    public function scopeWhereNik(Builder $query, string $nik): Builder
    {
        return $query->where('nik_hash', app(BlindIndex::class)->nik($nik));
    }

    /**
     * Apakah NIK ini milik warga ini (mis. cek "saksi bukan pemohon
     * sendiri"). Dibandingkan dengan NIK yang sudah didekripsi, tanpa
     * blind index.
     */
    public function hasNik(string $nik): bool
    {
        return $this->nik !== null && hash_equals($this->nik, $nik);
    }

    public function village(): BelongsTo
    {
        return $this->belongsTo(Village::class);
    }

    public function rt(): BelongsTo
    {
        return $this->belongsTo(Rt::class);
    }

    public function rw(): HasOneThrough
    {
        return $this->hasOneThrough(
            Rw::class,
            Rt::class,
            'id',
            'id',
            'rt_id',
            'rw_id',
        );
    }

    public function hamlet(): BelongsTo
    {
        return $this->belongsTo(Hamlet::class);
    }

    public function family(): BelongsTo
    {
        return $this->belongsTo(Family::class);
    }

    public function father(): BelongsTo
    {
        return $this->belongsTo(self::class, 'father_id');
    }

    public function mother(): BelongsTo
    {
        return $this->belongsTo(self::class, 'mother_id');
    }

    public function occupation(): BelongsTo
    {
        return $this->belongsTo(Occupation::class);
    }

    public function user(): HasOne
    {
        return $this->hasOne(User::class);
    }

    public function officials(): HasMany
    {
        return $this->hasMany(Official::class);
    }

    /** @return HasMany<CitizenBusiness, $this> */
    public function businesses(): HasMany
    {
        return $this->hasMany(CitizenBusiness::class);
    }

    /** Riwayat pendataan CPMI, satu baris per keberangkatan. */
    public function migrantWorkers(): HasMany
    {
        return $this->hasMany(MigrantWorker::class);
    }
}
