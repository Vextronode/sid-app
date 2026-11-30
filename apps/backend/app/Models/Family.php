<?php

namespace App\Models;

use App\Enums\FamilyStatus;
use App\Support\BlindIndex;
use Database\Factories\FamilyFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Family extends Model
{
    /** @use HasFactory<FamilyFactory> */
    use HasFactory, HasUuids;

    protected $fillable = [
        'village_id',
        'no_kk',
        'no_kk_hash',
        'family_address',
        'family_status',
        'rt_id',
        'rw_id',
        'hamlet_id',
    ];

    protected $casts = [
        'family_status' => FamilyStatus::class,
        'no_kk' => 'encrypted',
        'family_address' => 'encrypted',
    ];

    protected static function booted(): void
    {
        static::saving(function (Family $family) {

            if ($family->isDirty('no_kk')) {
                $family->no_kk_hash = app(BlindIndex::class)->noKk($family->no_kk);
            }

            // RW dan Dusun KK (ikut tercetak di surat) selalu induk dari
            // RT-nya; KK tanpa RT berarti RW dan Dusun-nya juga kosong.
            if ($family->isDirty(['rt_id', 'rw_id', 'hamlet_id'])) {
                $area = Rt::parentIds($family->rt_id);
                $family->rw_id = $area['rw_id'];
                $family->hamlet_id = $area['hamlet_id'];
            }

        });
    }

    /**
     * KK ber-No KK ini, dicari lewat blind index (no_kk_hash). No KK harus
     * 16 digit; pemanggil memvalidasinya lebih dulu (BlindIndex menolak
     * nilai lain).
     */
    public function scopeWhereNoKk(Builder $query, string $noKk): Builder
    {
        return $query->where('no_kk_hash', app(BlindIndex::class)->noKk($noKk));
    }

    public function village(): BelongsTo
    {
        return $this->belongsTo(Village::class);
    }

    public function rt(): BelongsTo
    {
        return $this->belongsTo(Rt::class);
    }

    public function rw(): BelongsTo
    {
        return $this->belongsTo(Rw::class);
    }

    public function hamlet(): BelongsTo
    {
        return $this->belongsTo(Hamlet::class);
    }

    // Kepala KK = anggota aktif ber-SHDK Kepala Keluarga (satu sumber, ikut
    // berubah saat susunan KK diubah lewat Data Penduduk maupun Terapkan).
    public function headMember(): HasOne
    {
        return $this->hasOne(Citizen::class, 'family_id')
            ->where('family_role', 'kepala_keluarga')
            ->where('is_active', true);
    }

    public function members(): HasMany
    {
        return $this->hasMany(Citizen::class, 'family_id');
    }

    public function socioeconomics(): HasOne
    {
        return $this->hasOne(FamilySocioeconomic::class);
    }
}
