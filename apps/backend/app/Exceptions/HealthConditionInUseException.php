<?php

namespace App\Exceptions;

use Symfony\Component\HttpKernel\Exception\ConflictHttpException;

class HealthConditionInUseException extends ConflictHttpException
{
    public function __construct(int $citizenCount)
    {
        parent::__construct(
            "Disabilitas/penyakit ini masih tercatat pada {$citizenCount} warga. Nonaktifkan saja bila tidak ingin ditampilkan lagi."
        );
    }
}
