<?php

namespace Tests\Unit;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

/**
 * Migration blind index: letter_signatures.target_nik dan prefix NIK di
 * citizens ditambah, letters.applicant_nik_hash (dan index-nya) dihapus,
 * dan down() mengembalikan struktur.
 */
class BlindIndexSchemaMigrationTest extends TestCase
{
    use RefreshDatabase;

    private const MIGRATION = 'database/migrations/2026_11_26_090000_prepare_blind_index_columns.php';

    private const APPLICANT_HASH_INDEX = 'letters_applicant_nik_hash_index';

    private const PREFIX_MIGRATION = 'database/migrations/2026_11_26_100000_add_nik_prefix_blind_index_columns.php';

    public function test_witness_nik_column_exists_and_applicant_hash_is_gone(): void
    {
        $this->assertTrue(Schema::hasColumn('letter_signatures', 'target_nik'));
        $this->assertTrue(Schema::hasColumn('letter_signatures', 'target_nik_hash'));
        $this->assertFalse(Schema::hasColumn('letters', 'applicant_nik_hash'));
        $this->assertFalse(Schema::hasIndex('letters', self::APPLICANT_HASH_INDEX));
    }

    public function test_down_restores_the_structure_and_up_can_run_again(): void
    {
        $migration = require base_path(self::MIGRATION);

        $migration->down();

        $this->assertFalse(Schema::hasColumn('letter_signatures', 'target_nik'));
        $this->assertTrue(Schema::hasColumn('letters', 'applicant_nik_hash'));
        $this->assertTrue(Schema::hasIndex('letters', self::APPLICANT_HASH_INDEX));

        $migration->up();

        $this->assertTrue(Schema::hasColumn('letter_signatures', 'target_nik'));
        $this->assertFalse(Schema::hasColumn('letters', 'applicant_nik_hash'));
        $this->assertFalse(Schema::hasIndex('letters', self::APPLICANT_HASH_INDEX));
    }

    public function test_nik_prefix_columns_are_indexed_and_down_removes_them(): void
    {
        foreach (['nik_prefix6_hash', 'nik_prefix12_hash'] as $column) {
            $this->assertTrue(Schema::hasColumn('citizens', $column));
            $this->assertTrue(Schema::hasIndex('citizens', "citizens_{$column}_index"));
        }

        $migration = require base_path(self::PREFIX_MIGRATION);
        $migration->down();

        $this->assertFalse(Schema::hasColumn('citizens', 'nik_prefix6_hash'));
        $this->assertFalse(Schema::hasColumn('citizens', 'nik_prefix12_hash'));

        $migration->up();

        $this->assertTrue(Schema::hasColumns('citizens', ['nik_prefix6_hash', 'nik_prefix12_hash']));
    }
}
