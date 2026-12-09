<?php

namespace App\Enums;

/** Kategori item Katalog Disabilitas & Penyakit. */
enum HealthConditionCategory: string
{
    case Disabilitas = 'disabilitas';
    case Penyakit = 'penyakit';

    public function label(): string
    {
        return match ($this) {
            self::Disabilitas => 'Disabilitas',
            self::Penyakit => 'Penyakit',
        };
    }
}
