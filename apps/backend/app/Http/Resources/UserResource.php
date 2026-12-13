<?php

namespace App\Http\Resources;

use App\Enums\UserRole;
use App\Models\CitizenBusiness;
use App\Models\MigrantWorker;
use App\Services\AccountActivationService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Storage;

class UserResource extends JsonResource
{
    /** @var array<string, mixed>|null|false false = belum dihitung. */
    private array|null|false $verification = false;

    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $self = (bool) $request->user()?->is($this->resource);
        // Pendaftar online yang belum diverifikasi: data warganya tertutup,
        // karena NIK saja belum membuktikan pendaftar pemilik data itu.
        $unverified = $self && $this->verification() !== null;

        return [
            'id' => $this->id,
            'village_id' => $this->village_id,
            'citizen_id' => $this->citizen_id,
            'name' => $this->name,
            'username' => $this->username,
            'role' => $this->role,
            'role_label' => UserRole::tryFrom((string) $this->role)?->label(),
            // Foto akun warga. Akun yang menjabat memakai official.photo_img.
            'photo_url' => $this->photo_img ? Storage::disk('public')->url($this->photo_img) : null,
            'email' => $this->email,
            // NIK utuh hanya untuk pemilik akun sendiri; orang lain hanya
            // mendapat citizen.nik_masked.
            'nik' => $this->when(
                $self && ! $unverified,
                fn () => $this->citizen?->nik,
            ),
            // Pendaftar online yang belum diverifikasi: status pendaftarannya
            // (menunggu/ditolak). Null bila akun sudah bisa dipakai penuh.
            'account_verification' => $this->when($self, fn () => $this->verification()),
            // Menu Data Usaha Warga: peran pembaca Data Penduduk, tetapi
            // RT/RW/Kepala Dusun butuh wilayah jabatan, jadi frontend membaca
            // hak aksesnya dari sini.
            'can_view_citizen_businesses' => $this->when(
                $request->user()?->is($this->resource),
                fn () => $this->resource->can('viewAny', CitizenBusiness::class),
            ),
            // Menu Data CPMI: sama dengan Data Usaha Warga (peran berlingkup
            // desa, dan RT/RW/Kepala Dusun yang punya wilayah jabatan).
            'can_view_migrant_workers' => $this->when(
                $request->user()?->is($this->resource),
                fn () => $this->resource->can('viewAny', MigrantWorker::class),
            ),
            'is_active' => $this->is_active,
            'must_change_password' => $this->must_change_password,
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
            'citizen' => $this->when(! $unverified, fn () => new CitizenResource($this->whenLoaded('citizen'))),
            'official' => new OfficialResource($this->whenLoaded('official')),
        ];
    }

    /**
     * @return array<string, mixed>|null
     */
    private function verification(): ?array
    {
        if ($this->verification === false) {
            $this->verification = app(AccountActivationService::class)->verificationState($this->resource);
        }

        return $this->verification;
    }
}
