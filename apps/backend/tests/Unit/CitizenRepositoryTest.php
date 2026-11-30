<?php

namespace Tests\Unit;

use App\Models\Citizen;
use App\Models\Family;
use App\Repositories\CitizenRepository;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CitizenRepositoryTest extends TestCase
{
    use RefreshDatabase;

    private CitizenRepository $repository;

    protected function setUp(): void
    {
        parent::setUp();

        $this->repository = new CitizenRepository;
    }

    public function test_all_with_wilayah_returns_citizens_ordered_by_name(): void
    {
        Citizen::factory()->create(['name' => 'Zainal']);
        Citizen::factory()->create(['name' => 'Anisa']);

        $result = $this->repository->paginateWithWilayah($citizenVillage = Citizen::query()->firstOrFail()->village_id);

        $this->assertCount(2, $result);
        $this->assertSame('Anisa', $result->first()->name);
        $this->assertTrue($result->first()->relationLoaded('rt'));
        $this->assertTrue($result->first()->relationLoaded('village'));
    }

    public function test_delete_removes_citizen(): void
    {
        $citizen = Citizen::factory()->create();

        $this->repository->delete($citizen);

        $this->assertDatabaseMissing('citizens', ['id' => $citizen->id]);
    }

    public function test_distinct_wilayah_returns_unique_rt_rw_pairs(): void
    {
        $citizenA = Citizen::factory()->create();
        Citizen::factory()->create(['rt_id' => $citizenA->rt_id]);

        $result = $this->repository->distinctWilayah($citizenA->village_id);

        $this->assertCount(1, $result);
    }

    public function test_exists_active_by_hamlet_counts_only_active_citizens(): void
    {
        $citizen = Citizen::factory()->create(['is_active' => false]);

        $this->assertFalse($this->repository->existsActiveByHamlet($citizen->hamlet_id));

        $citizen->update(['is_active' => true]);

        $this->assertTrue($this->repository->existsActiveByHamlet($citizen->hamlet_id));
    }

    public function test_exists_active_by_rw(): void
    {
        $citizen = Citizen::factory()->create(['is_active' => true]);

        $this->assertTrue($this->repository->existsActiveByRw($citizen->rt->rw_id));
    }

    public function test_exists_active_by_rt(): void
    {
        $citizen = Citizen::factory()->create(['is_active' => true]);

        $this->assertTrue($this->repository->existsActiveByRt($citizen->rt_id));
    }

    public function test_it_finds_a_citizen_by_nik_through_the_blind_index(): void
    {
        $citizen = Citizen::factory()->create(['nik' => '3207010101900009']);

        $result = (new CitizenRepository)->findByNik('3207010101900009');

        $this->assertTrue($result->is($citizen));
        $this->assertNull((new CitizenRepository)->findByNik('3207010101900008'));
    }

    public function test_it_returns_only_members_of_the_requested_family(): void
    {
        $family = Family::factory()->create();
        $member = Citizen::factory()->create(['family_id' => $family->id]);
        Citizen::factory()->create();

        $result = (new CitizenRepository)->findByFamilyId($family->id);

        $this->assertCount(1, $result);
        $this->assertTrue($result->first()->is($member));
    }
}
