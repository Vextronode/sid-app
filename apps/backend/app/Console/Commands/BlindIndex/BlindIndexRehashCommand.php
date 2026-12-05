<?php

namespace App\Console\Commands\BlindIndex;

use App\Models\Citizen;
use App\Models\CitizenDataSubmission;
use App\Models\CitizenDataSubmissionMember;
use App\Models\Family;
use App\Models\Letter;
use App\Models\LetterSignature;
use App\Support\BlindIndex;
use Closure;
use Illuminate\Console\Command;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;
use RuntimeException;

/**
 * Menghitung ulang semua blind index dari nilai asal terenkripsi (didekripsi
 * dengan APP_KEY): citizens.nik_hash beserta kedua prefix NIK,
 * families.no_kk_hash, letter_signatures.target_nik_hash, serta
 * citizen_data_submissions.no_kk_hash dan citizen_data_submission_members.nik_hash
 * (tanpa ini partial unique "satu pengajuan menunggu per No KK" tidak lagi
 * menangkap pengajuan ganda setelah kunci diganti). Dipakai saat
 * peralihan dari SHA-256, setelah kunci blind index atau
 * BLIND_INDEX_PREFIX_BITS diganti, dan setelah restore dump demo. Kunci
 * lama tidak diperlukan.
 *
 * Index disimpan per model tanpa event (tanpa entri audit; kolom hash ada
 * di daftar abaikan audit) dan tanpa mengubah updated_at. Aman diulang.
 */
class BlindIndexRehashCommand extends Command
{
    protected $signature = 'blind-index:rehash
        {--force : Jalankan walau aplikasi tidak dalam maintenance mode (layanan penulis sudah dihentikan)}
        {--chunk=500 : Jumlah baris per batch}';

    protected $description = 'Menghitung ulang semua blind index (NIK, No KK, NIK saksi) dari data terenkripsi.';

    private BlindIndex $index;

    private int $chunk;

    /** @var array<string, true> hash SHA-256 lama milik saksi tanpa target_nik */
    private array $legacyHashes = [];

    /** @var array<string, string> hash SHA-256 lama => NIK warga pemiliknya */
    private array $legacyNiks = [];

    /** @var array{citizens: int, payload: int, lost: int} */
    private array $recovered = ['citizens' => 0, 'payload' => 0, 'lost' => 0];

    public function handle(BlindIndex $index): int
    {
        if (! $this->option('force') && ! $this->laravel->isDownForMaintenance()) {
            $this->error('Index yang sedang dihitung ulang tidak boleh dipakai request. Jalankan dalam maintenance mode (php artisan down), atau dengan --force bila layanan penulis sudah dihentikan.');

            return self::FAILURE;
        }

        $chunk = (string) $this->option('chunk');

        if (! ctype_digit($chunk) || (int) $chunk < 1) {
            $this->error('--chunk harus bilangan bulat positif.');

            return self::FAILURE;
        }

        // Instance command dipakai ulang dalam satu proses (Artisan::call), jadi state diawali bersih.
        $this->index = $index;
        $this->chunk = (int) $chunk;
        $this->legacyNiks = [];
        $this->recovered = ['citizens' => 0, 'payload' => 0, 'lost' => 0];

        // Saksi lama dibaca lebih dulu: NIK asalnya dicari sambil warga
        // didekripsi, sehingga data warga cukup dibaca sekali.
        $legacy = LetterSignature::query()
            ->whereNull('target_nik')
            ->whereNotNull('target_nik_hash')
            ->orderBy('id')
            ->get(['id', 'letter_id', 'slot_key', 'target_nik_hash']);
        $this->legacyHashes = array_fill_keys($legacy->pluck('target_nik_hash')->all(), true);

        $this->table(['Tabel', 'Baris', 'Diperbarui', 'Durasi (ms)'], [
            $this->measure('citizens', fn () => $this->rehashCitizens()),
            $this->measure('families', fn () => $this->rehashFamilies()),
            $this->measure('letter_signatures', fn () => $this->rehashSignatures($legacy)),
            $this->measure('citizen_data_submissions', fn () => $this->rehashSubmissions()),
            $this->measure('citizen_data_submission_members', fn () => $this->rehashSubmissionMembers()),
        ]);

        $this->line(sprintf(
            'Saksi lama tanpa NIK asal: %d dipulihkan dari data warga, %d dari isian surat, %d tidak terpulihkan (target_nik_hash dikosongkan).',
            $this->recovered['citizens'],
            $this->recovered['payload'],
            $this->recovered['lost'],
        ));

        return self::SUCCESS;
    }

    /** @return array{0: int, 1: int} jumlah baris, jumlah yang diperbarui */
    private function rehashCitizens(): array
    {
        $columns = ['id', 'nik', 'nik_hash', 'nik_prefix6_hash', 'nik_prefix12_hash'];

        return $this->each(Citizen::query()->select($columns), function (Citizen $citizen): void {
            if ($this->legacyHashes !== []) {
                $legacyHash = $this->legacyHash($citizen->nik);

                if (isset($this->legacyHashes[$legacyHash])) {
                    $this->legacyNiks[$legacyHash] = $citizen->nik;
                }
            }

            // Kolom yang sama dengan hook `saving` Citizen.
            $citizen->forceFill(Citizen::nikIndexes($citizen->nik));
        });
    }

    /** @return array{0: int, 1: int} */
    private function rehashFamilies(): array
    {
        return $this->each(Family::query()->select(['id', 'no_kk', 'no_kk_hash']), function (Family $family): void {
            $family->no_kk_hash = $this->index->noKk($family->no_kk);
        });
    }

    /** @return array{0: int, 1: int} */
    private function rehashSubmissions(): array
    {
        return $this->each(
            CitizenDataSubmission::query()->select(['id', 'no_kk', 'no_kk_hash']),
            function (CitizenDataSubmission $submission): void {
                $submission->no_kk_hash = $this->index->noKk($submission->no_kk);
            },
        );
    }

    /** @return array{0: int, 1: int} */
    private function rehashSubmissionMembers(): array
    {
        return $this->each(
            CitizenDataSubmissionMember::query()->select(['id', 'nik', 'nik_hash']),
            function (CitizenDataSubmissionMember $member): void {
                $member->nik_hash = $this->index->nik($member->nik);
            },
        );
    }

    /**
     * Saksi dengan target_nik dihitung ulang dari NIK itu. Saksi lama (hanya
     * hash SHA-256) dipulihkan sekali: dari NIK warga desa, lalu dari isian
     * surat pada slot yang sama; sisanya (saksi manual yang sudah diganti)
     * dikosongkan karena tidak dipakai alur mana pun.
     *
     * @param  Collection<int, LetterSignature>  $legacy
     * @return array{0: int, 1: int}
     */
    private function rehashSignatures(Collection $legacy): array
    {
        [$total, $updated] = $this->each(
            LetterSignature::query()->whereNotNull('target_nik')->select(['id', 'target_nik', 'target_nik_hash']),
            function (LetterSignature $signature): void {
                $signature->target_nik_hash = $this->index->nik($signature->target_nik);
            },
        );

        $payloads = [];

        foreach ($legacy->chunk($this->chunk) as $rows) {
            DB::transaction(function () use ($rows, &$payloads, &$total, &$updated): void {
                foreach ($rows as $signature) {
                    $total++;
                    $nik = $this->legacyNiks[$signature->target_nik_hash] ?? null;

                    if ($nik !== null) {
                        $this->recovered['citizens']++;
                    } else {
                        $payloads[$signature->letter_id] ??= Letter::query()->whereKey($signature->letter_id)->value('payload') ?? [];
                        $candidate = $payloads[$signature->letter_id][$signature->slot_key] ?? null;
                        $nik = is_string($candidate) && preg_match('/^\d{16}$/', $candidate)
                            && hash_equals($signature->target_nik_hash, $this->legacyHash($candidate)) ? $candidate : null;
                        $this->recovered[$nik !== null ? 'payload' : 'lost']++;
                    }

                    $signature->target_nik = $nik;
                    $signature->target_nik_hash = $nik !== null ? $this->index->nik($nik) : null;
                    $updated += $this->saveIndex($signature);
                }
            });
        }

        return [$total, $updated];
    }

    /**
     * Menjalankan $compute per baris (per batch dalam satu transaksi), lalu
     * menyimpan baris yang index-nya berubah.
     *
     * @return array{0: int, 1: int}
     */
    private function each(Builder $query, Closure $compute): array
    {
        $total = 0;
        $updated = 0;

        $query->chunkById($this->chunk, function (Collection $models) use ($compute, &$total, &$updated): void {
            DB::transaction(function () use ($models, $compute, &$total, &$updated): void {
                foreach ($models as $model) {
                    $total++;

                    try {
                        $compute($model);
                    } catch (InvalidArgumentException $exception) {
                        throw new RuntimeException("Nilai asal {$model->getTable()} {$model->getKey()} tidak valid untuk blind index: {$exception->getMessage()}", 0, $exception);
                    }

                    $updated += $this->saveIndex($model);
                }
            });
        });

        return [$total, $updated];
    }

    /** Menyimpan tanpa event dan tanpa menyentuh updated_at; 1 bila ada perubahan. */
    private function saveIndex(Model $model): int
    {
        if (! $model->isDirty()) {
            return 0;
        }

        $model->timestamps = false;
        $model->saveQuietly();

        return 1;
    }

    /** @return array{0: string, 1: int, 2: int, 3: int} */
    private function measure(string $table, Closure $work): array
    {
        $start = hrtime(true);
        [$total, $updated] = $work();

        return [$table, $total, $updated, (int) round((hrtime(true) - $start) / 1e6)];
    }

    /**
     * SHA-256 tanpa kunci (skema sebelum blind index berkunci). Hanya untuk
     * mencocokkan saksi lama dengan NIK asalnya saat peralihan.
     */
    private function legacyHash(string $nik): string
    {
        return hash('sha256', $nik);
    }
}
