<?php

namespace App\Http\Requests;

use App\Enums\FamilyRole;
use App\Enums\LastEducation;
use App\Enums\Religion;
use App\Enums\ResidencyType;
use App\Models\CitizenDataSubmission;
use App\Support\CitizenLabels;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * Pengajuan data penduduk dari halaman publik (tanpa login). Multipart:
 * data KK, foto KK, foto wajah pengaju (kamera, 1:1), dan anggota
 * (`members[i][...]`). `applicant_index` menunjuk anggota yang mengajukan.
 * Foto KTP wajib untuk anggota berusia 17 tahun ke atas atau yang pernah
 * kawin (yang wajib ber-KTP); anak boleh tanpa KTP.
 */
class StoreCitizenDataSubmissionRequest extends FormRequest
{
    private const PHOTO = ['image', 'mimes:jpeg,png,webp', 'max:5120'];

    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'scope' => ['required', Rule::in([CitizenDataSubmission::SCOPE_PERSON, CitizenDataSubmission::SCOPE_FAMILY])],
            'no_kk' => ['required', 'digits:16'],
            'family_address' => ['required', 'string', 'max:255'],
            'rt_id' => ['required', 'bail', 'integer', Rule::exists('rts', 'id')->where('is_active', true)],
            'residency_type' => ['required', Rule::enum(ResidencyType::class)],
            'origin_region' => ['nullable', 'required_if:residency_type,pendatang', 'string', 'max:255'],
            'phone' => ['required', 'string', 'regex:/^(\+62|62|0)8[0-9]{7,12}$/'],
            'kk_photo' => ['required', ...self::PHOTO],
            'face_photo' => ['required', ...self::PHOTO, 'dimensions:ratio=1/1'],
            'applicant_index' => ['required', 'integer', 'min:0'],
            'members' => ['required', 'array', 'min:1', 'max:'.CitizenDataSubmission::MAX_MEMBERS],
            'members.*.nik' => ['required', 'digits:16', 'distinct'],
            'members.*.name' => ['required', 'string', 'max:100'],
            'members.*.place_of_birth' => ['nullable', 'string', 'max:100'],
            'members.*.date_of_birth' => ['required', 'date', 'before_or_equal:today'],
            'members.*.gender' => ['required', Rule::in(['L', 'P'])],
            'members.*.religion' => ['nullable', Rule::enum(Religion::class)],
            'members.*.marital_status' => ['required', Rule::in(array_keys(CitizenLabels::MARITAL_STATUS))],
            'members.*.last_education' => ['nullable', Rule::enum(LastEducation::class)],
            'members.*.family_role' => ['required', Rule::enum(FamilyRole::class)],
            'members.*.occupation_id' => ['nullable', 'integer', Rule::exists('occupations', 'id')->where('is_active', true)],
            'members.*.father_name_text' => ['nullable', 'string', 'max:255'],
            'members.*.mother_name_text' => ['nullable', 'string', 'max:255'],
            'members.*.ktp_photo' => ['nullable', ...self::PHOTO],
        ];
    }

    public function after(): array
    {
        return [function (Validator $validator): void {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }

            $members = $this->input('members', []);
            $scope = $this->input('scope');

            if ($scope === CitizenDataSubmission::SCOPE_PERSON && count($members) !== 1) {
                $validator->errors()->add('members', 'Pengajuan perorangan berisi tepat satu orang.');
            }

            if (! array_key_exists((int) $this->input('applicant_index'), $members)) {
                $validator->errors()->add('applicant_index', 'Pilih anggota yang mengajukan.');
            }

            $heads = collect($members)->where('family_role', FamilyRole::KEPALA_KELUARGA->value)->count();

            if ($scope === CitizenDataSubmission::SCOPE_FAMILY && $heads !== 1) {
                $validator->errors()->add('members', 'Pengajuan satu KK harus memuat tepat satu kepala keluarga.');
            }

            foreach ($members as $index => $member) {
                $roleError = $this->familyRoleError($member);
                if ($roleError !== null) {
                    $validator->errors()->add("members.{$index}.family_role", $roleError);
                }

                if ($this->requiresKtp($member) && ! $this->hasFile("members.{$index}.ktp_photo")) {
                    $validator->errors()->add("members.{$index}.ktp_photo", 'Foto KTP wajib untuk anggota berusia 17 tahun ke atas atau yang pernah kawin.');
                }
            }
        }];
    }

    /**
     * Hubungan dalam keluarga harus cocok dengan jenis kelamin dan status
     * perkawinan: suami laki-laki dan istri perempuan, keduanya pernah
     * kawin; menantu, orang tua, dan mertua pernah kawin. Frontend
     * menyaring pilihannya dengan aturan yang sama.
     *
     * @param  array<string, mixed>  $member
     */
    private function familyRoleError(array $member): ?string
    {
        $role = FamilyRole::tryFrom((string) $member['family_role']);
        $label = $role?->label() ?? (string) $member['family_role'];

        $gender = match ($role) {
            FamilyRole::SUAMI => 'L',
            FamilyRole::ISTRI => 'P',
            default => null,
        };

        if ($gender !== null && $member['gender'] !== $gender) {
            return "Hubungan \"{$label}\" hanya untuk ".($gender === 'L' ? 'laki-laki.' : 'perempuan.');
        }

        $everMarried = [FamilyRole::SUAMI, FamilyRole::ISTRI, FamilyRole::MENANTU, FamilyRole::ORANG_TUA, FamilyRole::MERTUA];

        if (in_array($role, $everMarried, true) && $member['marital_status'] === 'belum_kawin') {
            return "Hubungan \"{$label}\" tidak cocok dengan status Belum Kawin.";
        }

        return null;
    }

    /**
     * @param  array<string, mixed>  $member
     */
    private function requiresKtp(array $member): bool
    {
        $married = isset($member['marital_status']) && $member['marital_status'] !== 'belum_kawin';

        return $married || Carbon::parse($member['date_of_birth'])->age >= 17;
    }

    public function messages(): array
    {
        return [
            'no_kk.digits' => 'No KK harus 16 digit angka.',
            'rt_id.exists' => 'RT tidak ditemukan.',
            'origin_region.required_if' => 'Daerah asal wajib diisi untuk pendatang.',
            'phone.regex' => 'Nomor HP tidak valid (contoh: 081234567890).',
            'kk_photo.required' => 'Foto Kartu Keluarga wajib diunggah.',
            'face_photo.required' => 'Ambil foto wajah Anda dengan kamera.',
            'face_photo.dimensions' => 'Foto wajah harus persegi (1:1). Ambil ulang dengan kamera.',
            'members.required' => 'Isi minimal satu anggota.',
            'members.max' => 'Maksimal '.CitizenDataSubmission::MAX_MEMBERS.' anggota per pengajuan.',
            'members.*.nik.digits' => 'NIK harus 16 digit angka.',
            'members.*.nik.distinct' => 'NIK anggota tidak boleh sama.',
            'members.*.date_of_birth.before_or_equal' => 'Tanggal lahir tidak boleh di masa depan.',
            'kk_photo.max' => 'Ukuran foto maksimal 5 MB.',
            'face_photo.max' => 'Ukuran foto maksimal 5 MB.',
            'members.*.ktp_photo.max' => 'Ukuran foto maksimal 5 MB.',
        ];
    }

    public function attributes(): array
    {
        return [
            'members.*.nik' => 'NIK',
            'members.*.name' => 'nama',
            'members.*.date_of_birth' => 'tanggal lahir',
            'members.*.gender' => 'jenis kelamin',
            'members.*.family_role' => 'hubungan dalam keluarga',
            'members.*.ktp_photo' => 'foto KTP',
            'family_address' => 'alamat',
            'rt_id' => 'RT',
            'phone' => 'nomor HP',
        ];
    }
}
