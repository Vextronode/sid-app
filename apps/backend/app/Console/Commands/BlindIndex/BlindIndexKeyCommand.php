<?php

namespace App\Console\Commands\BlindIndex;

use App\Support\BlindIndex;
use Illuminate\Console\Command;

class BlindIndexKeyCommand extends Command
{
    protected $signature = 'blind-index:key';

    protected $description = 'Mencetak kunci blind index baru (BLIND_INDEX_KEY) tanpa menulisnya ke file env.';

    public function handle(): int
    {
        // Hanya kunci yang ke stdout, supaya bisa dipakai di skrip;
        // pengingat ke stderr.
        $this->line(BlindIndex::generateKey());
        $this->output->getErrorStyle()->writeln(
            '<comment>Isi ke BLIND_INDEX_KEY di env (terpisah dari APP_KEY). Jangan simpan bersama backup database. '
            .'Bila mengganti kunci yang sudah dipakai, jalankan blind-index:rehash.</comment>'
        );

        return self::SUCCESS;
    }
}
