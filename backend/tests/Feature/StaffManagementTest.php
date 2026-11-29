<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class StaffManagementTest extends TestCase
{
    use RefreshDatabase;

    protected bool $seed = true;

    private function superAdmin(): User
    {
        return User::where('email', 'almutasim.bellah@nodra.test')->firstOrFail();
    }

    private function staff(array $perms = [], array $roles = [], array $attrs = []): User
    {
        $u = User::factory()->create($attrs);
        $u->syncRoles($roles);
        $u->syncPermissions($perms);

        return $u->fresh();
    }

    /** Real SPA requests authenticate through the "sanctum" guard, not "web". */
    public function test_admin_endpoints_work_through_the_sanctum_guard(): void
    {
        $admin = $this->superAdmin();
        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/admin/roles')->assertOk()->assertJsonPath('data.0.name', 'super-admin')->assertJsonPath('data.0.users_count', 1);
        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/admin/staff')->assertOk();
        $this->actingAs($admin, 'sanctum')->getJson('/api/v1/admin/permissions')->assertOk();

        $staff = $this->staff(roles: ['order-handler']);
        $this->actingAs($staff, 'sanctum')->getJson('/api/v1/admin/roles')->assertForbidden();
        $this->actingAs($staff, 'sanctum')->getJson('/api/v1/auth/me')->assertOk()->assertJsonPath('data.roles', ['order-handler']);
    }

    public function test_customer_cannot_reach_admin_api(): void
    {
        $customer = User::factory()->create();
        $this->actingAs($customer)->getJson('/api/v1/admin/staff')->assertForbidden()->assertJsonPath('code', 'FORBIDDEN');
    }

    public function test_staff_without_users_manage_cannot_manage_staff(): void
    {
        $editor = $this->staff(roles: ['content-editor']);
        $this->actingAs($editor)->getJson('/api/v1/admin/staff')->assertForbidden();
        $this->actingAs($editor)->postJson('/api/v1/admin/roles', ['name' => 'x', 'permissions' => []])->assertForbidden();
    }

    public function test_super_admin_creates_staff_with_custom_permissions(): void
    {
        $res = $this->actingAs($this->superAdmin())->postJson('/api/v1/admin/staff', [
            'name' => 'Al-Mutasim Bellah (orders)',
            'email' => 'bellah.orders@nodra.test',
            'password' => 'secret123',
            'roles' => ['order-handler'],
            'permissions' => ['coupons.manage'],
        ]);

        $res->assertCreated()->assertJsonPath('data.roles', ['order-handler'])->assertJsonPath('data.direct_permissions', ['coupons.manage']);
        $this->assertContains('orders.manage', $res->json('data.permissions'));

        $this->actingAs($this->superAdmin())->getJson('/api/v1/admin/staff')->assertOk()->assertJsonCount(2, 'data');
    }

    public function test_staff_must_have_some_access(): void
    {
        $this->actingAs($this->superAdmin())->postJson('/api/v1/admin/staff', [
            'name' => 'Al-Mutasim Bellah', 'email' => 'bellah.none@nodra.test', 'password' => 'secret123',
        ])->assertStatus(422)->assertJsonValidationErrors('roles');
    }

    public function test_super_admin_cannot_demote_deactivate_or_delete_self(): void
    {
        $me = $this->superAdmin();

        $this->actingAs($me)->patchJson("/api/v1/admin/staff/{$me->id}", ['roles' => ['store-manager']])->assertStatus(422);
        $this->actingAs($me)->patchJson("/api/v1/admin/staff/{$me->id}", ['is_active' => false])->assertStatus(422);
        $this->actingAs($me)->deleteJson("/api/v1/admin/staff/{$me->id}")->assertStatus(422);

        // Changing own name is fine
        $this->actingAs($me)->patchJson("/api/v1/admin/staff/{$me->id}", ['name' => 'Al-Mutasim Bellah'])->assertOk();
        $this->assertTrue($me->fresh()->isSuperAdmin());
    }

    public function test_last_active_super_admin_cannot_be_removed_by_another_super_admin(): void
    {
        $other = $this->staff(roles: ['super-admin'], attrs: ['email' => 'bellah.super2@nodra.test']);
        $first = $this->superAdmin();

        // With two super admins, the second can deactivate the first...
        $this->actingAs($other)->patchJson("/api/v1/admin/staff/{$first->id}", ['is_active' => false])->assertOk();
        // ...but then the first (now inactive) can't be the reason the second is removed: second is the last one
        $this->actingAs($other)->deleteJson("/api/v1/admin/staff/{$other->id}")->assertStatus(422);
    }

    public function test_manager_with_users_manage_cannot_escalate(): void
    {
        $manager = $this->staff(perms: ['dashboard.view', 'users.manage', 'orders.view']);

        // Can't grant the super-admin role
        $this->actingAs($manager)->postJson('/api/v1/admin/staff', [
            'name' => 'Al-Mutasim Bellah', 'email' => 'bellah.esc1@nodra.test', 'password' => 'secret123', 'roles' => ['super-admin'],
        ])->assertStatus(422);

        // Can't grant a permission they don't have
        $this->actingAs($manager)->postJson('/api/v1/admin/staff', [
            'name' => 'Al-Mutasim Bellah', 'email' => 'bellah.esc2@nodra.test', 'password' => 'secret123', 'permissions' => ['settings.manage'],
        ])->assertStatus(422)->assertJsonValidationErrors('permissions');

        // Can grant what they have
        $this->actingAs($manager)->postJson('/api/v1/admin/staff', [
            'name' => 'Al-Mutasim Bellah', 'email' => 'bellah.ok@nodra.test', 'password' => 'secret123', 'permissions' => ['orders.view'],
        ])->assertCreated();

        // Can't touch the Super admin
        $this->actingAs($manager)->patchJson('/api/v1/admin/staff/'.$this->superAdmin()->id, ['name' => 'x'])->assertStatus(422);
        $this->actingAs($manager)->deleteJson('/api/v1/admin/staff/'.$this->superAdmin()->id)->assertStatus(422);
    }

    public function test_deactivating_staff_blocks_their_next_request(): void
    {
        $staff = $this->staff(roles: ['order-handler']);
        $this->actingAs($this->superAdmin())->patchJson("/api/v1/admin/staff/{$staff->id}", ['is_active' => false])->assertOk();

        $this->app['auth']->forgetGuards();
        $this->actingAs($staff->fresh())->getJson('/api/v1/auth/me')->assertForbidden();
    }

    public function test_reset_password_and_delete(): void
    {
        $staff = $this->staff(roles: ['order-handler'], attrs: ['email' => 'bellah.reset@nodra.test']);
        $admin = $this->superAdmin();

        $this->actingAs($admin)->postJson("/api/v1/admin/staff/{$staff->id}/reset-password", ['password' => 'newpass99'])->assertOk();
        $this->assertTrue(\Hash::check('newpass99', $staff->fresh()->password));

        $this->actingAs($admin)->deleteJson("/api/v1/admin/staff/{$staff->id}")->assertOk();
        $this->assertDatabaseMissing('users', ['id' => $staff->id]);
    }

    public function test_roles_crud_and_super_admin_role_is_locked(): void
    {
        $admin = $this->superAdmin();

        $role = $this->actingAs($admin)->postJson('/api/v1/admin/roles', [
            'name' => 'Looks Stylist', 'permissions' => ['dashboard.view', 'looks.manage'],
        ])->assertCreated()->assertJsonPath('data.name', 'looks-stylist')->json('data');

        $this->actingAs($admin)->putJson("/api/v1/admin/roles/{$role['id']}", [
            'name' => 'looks-stylist', 'permissions' => ['dashboard.view'],
        ])->assertOk()->assertJsonPath('data.permissions', ['dashboard.view']);

        $this->actingAs($admin)->deleteJson("/api/v1/admin/roles/{$role['id']}")->assertOk();

        $superId = \App\Models\Role::where('name', 'super-admin')->value('id');
        $this->actingAs($admin)->deleteJson("/api/v1/admin/roles/{$superId}")->assertStatus(422);
        $this->actingAs($admin)->getJson('/api/v1/admin/permissions')->assertOk()->assertJsonPath('data.0.area', 'dashboard');
    }
}
