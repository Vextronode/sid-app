<?php

namespace App\Models;

use App\Enums\HealthConditionCategory;
use Database\Factories\HealthConditionFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Item Katalog Disabilitas & Penyakit desa. Warga menyimpan id item ini di
 * citizens.health_condition_ids (terenkripsi), jadi tidak ada relasi
 * database ke warga; pemakaiannya dihitung lewat HealthConditionUsage.
 */
class HealthCondition extends Model
{
    /** @use HasFactory<HealthConditionFactory> */
    use HasFactory;

    protected $fillable = [
        'village_id',
        'category',
        'name',
        'is_active',
        'sort_order',
    ];

    protected $casts = [
        'category' => HealthConditionCategory::class,
        'is_active' => 'boolean',
        'sort_order' => 'integer',
    ];

    public function village(): BelongsTo
    {
        return $this->belongsTo(Village::class);
    }
}
