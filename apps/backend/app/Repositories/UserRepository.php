<?php

namespace App\Repositories;

use App\Events\AccountChanged;
use App\Models\AccountRegistration;
use App\Models\User;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Str;

class UserRepository
{
    public function __construct()
    {
        //
    }

    public function findByCitizenId(string $citizenId): ?User
    {
        return User::query()->where('citizen_id', $citizenId)->first();
    }

    public function findByUsername(string $username): ?User
    {
        $normalized = Str::lower(trim($username));

        return User::query()
            ->whereRaw('LOWER(username) = ?', [$normalized])
            ->first();
    }

    public function usernameExists(string $username, ?string $ignoreUserId = null): bool
    {
        $normalized = Str::lower(trim($username));

        $query = User::query()
            ->whereRaw('LOWER(username) = ?', [$normalized]);

        if ($ignoreUserId !== null) {
            $query->where(function ($innerQuery) use ($ignoreUserId) {
                $innerQuery->where('id', '!=', $ignoreUserId);
            });
        }

        return $query->exists();
    }

    public function allWithCitizenAndOfficial(string $villageId): Collection
    {
        return User::with([
            'citizen.rt',
            'citizen.rw',
            'citizen.occupation',
            'official',
        ])
            ->where('village_id', $villageId)
            // Pendaftaran online yang belum disetujui ada di menu Aktivasi Akun.
            ->where(fn ($query) => $query
                ->whereDoesntHave('accountRegistrations')
                ->orWhereHas('accountRegistrations', fn ($registrations) => $registrations->where('status', AccountRegistration::STATUS_APPROVED)))
            ->latest()
            ->get();
    }

    public function toggleActive(User $user): User
    {
        $user->update([
            'is_active' => ! $user->is_active,
        ]);

        return $user;
    }

    public function create(array $data): User
    {
        return User::create($data);
    }

    public function update(User $user, array $data): User
    {
        $user->update($data);

        return $user;
    }

    /**
     * Lewat query (tanpa event model), sehingga UserRealtimeObserver tidak
     * terpicu: sinyal perubahan akses dikirim di sini. Model di memori milik
     * pemanggil sengaja tidak ikut berubah (lihat rotasi Staf SIDUTama di
     * OfficialAssignmentService::rotate).
     */
    public function updateRole(string $userId, string $role): void
    {
        if (User::query()->whereKey($userId)->update(['role' => $role]) > 0) {
            AccountChanged::dispatch($userId);
        }
    }

    /**
     * @return Collection<int, User>
     */
    public function allActiveByRoleAndVillage(string $role, string $villageId): Collection
    {
        return User::query()
            ->where('role', $role)
            ->where('is_active', true)
            ->where('village_id', $villageId)
            ->get();
    }

    /**
     * Dipakai UserService::update() untuk guard "tidak dapat
     * menonaktifkan satu-satunya akun Staf SIDUTama yang masih aktif".
     */
    public function countActiveByRole(string $role, ?string $villageId = null): int
    {
        return User::query()
            ->where('role', $role)
            ->where('is_active', true)
            ->when($villageId !== null, fn ($query) => $query->where('village_id', $villageId))
            ->count();
    }

    /**
     * Mencerminkan query asli pada closure route GET /user:
     * eager-load profil lengkap (citizen beserta village/hamlet/rt/rw,
     * dan official) untuk user yang sedang login.
     */
    public function findWithFullProfile(User $user): User
    {
        return $user->load([
            'citizen.village',
            'citizen.hamlet',
            'citizen.rt',
            'citizen.rw',
            'citizen.occupation',
            // Nama ibu kandung di kartu Data Diri form CPMI (F11).
            'citizen.mother:id,name',
            'official.citizen.occupation',
            // Wilayah jabatan RT/RW/Kadus untuk label di dashboard.
            'official.rt',
            'official.rw',
            'official.hamlet',
        ]);
    }
}
