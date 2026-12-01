<?php

namespace App\Models;

use App\Support\BlindIndex;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Satu orang dalam pengajuan data penduduk. NIK terenkripsi + blind index
 * (nik_hash) untuk memeriksa NIK yang sudah terdata atau sedang diajukan.
 */
class CitizenDataSubmissionMember extends Model
{
    protected $fillable = [
        'citizen_data_submission_id',
        'nik',
        'name',
        'place_of_birth',
        'date_of_birth',
        'gender',
        'religion',
        'marital_status',
        'last_education',
        'family_role',
        'occupation_id',
        'father_name_text',
        'mother_name_text',
        'is_applicant',
        'ktp_photo_path',
        'citizen_id',
    ];

    protected $hidden = [
        'nik',
        'nik_hash',
    ];

    protected $casts = [
        'nik' => 'encrypted',
        'date_of_birth' => 'date',
        'is_applicant' => 'boolean',
    ];

    protected static function booted(): void
    {
        static::saving(function (CitizenDataSubmissionMember $member): void {
            if ($member->isDirty('nik')) {
                $member->nik_hash = app(BlindIndex::class)->nik($member->nik);
            }
        });
    }

    public function submission(): BelongsTo
    {
        return $this->belongsTo(CitizenDataSubmission::class, 'citizen_data_submission_id');
    }

    public function occupation(): BelongsTo
    {
        return $this->belongsTo(Occupation::class);
    }

    public function citizen(): BelongsTo
    {
        return $this->belongsTo(Citizen::class);
    }
}
