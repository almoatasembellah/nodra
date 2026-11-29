<?php

namespace App\Services;

use App\Models\User;
use App\Support\Permissions;
use Illuminate\Validation\ValidationException;

/**
 * Guard rails for managing staff accounts:
 *  - at least one active Super admin must always remain;
 *  - nobody can demote, deactivate or delete themselves;
 *  - only a Super admin can touch a Super admin or grant the super-admin role;
 *  - nobody can grant a permission they don't have themselves.
 */
class StaffGuard
{
    public function assertCanManage(User $actor, User $target): void
    {
        if ($target->isSuperAdmin() && ! $actor->isSuperAdmin()) {
            $this->fail('user', 'only_super_admin_can_edit_super_admin');
        }
    }

    /** @param list<string> $roles @param list<string> $permissions */
    public function assertCanGrant(User $actor, array $roles, array $permissions): void
    {
        if ($actor->isSuperAdmin()) {
            return;
        }

        if (in_array(Permissions::SUPER_ADMIN_ROLE, $roles, true)) {
            $this->fail('roles', 'only_super_admin_can_grant_super_admin');
        }

        $mine = $actor->effectivePermissions();
        $fromRoles = \App\Models\Role::whereIn('name', $roles)->with('permissions')->get()
            ->flatMap(fn ($r) => $r->permissions->pluck('name'))->all();

        if (array_diff(array_unique([...$permissions, ...$fromRoles]), $mine)) {
            $this->fail('permissions', 'cannot_grant_unowned_permission');
        }
    }

    /**
     * @param  array{roles?: list<string>, permissions?: list<string>, is_active?: bool}  $changes
     */
    public function assertSafeUpdate(User $actor, User $target, array $changes): void
    {
        $isSelf = $actor->is($target);
        $wasSuper = $target->isSuperAdmin();
        $willBeSuper = array_key_exists('roles', $changes)
            ? in_array(Permissions::SUPER_ADMIN_ROLE, $changes['roles'], true)
            : $wasSuper;
        $willBeActive = $changes['is_active'] ?? $target->is_active;

        if ($isSelf) {
            $rolesChanged = array_key_exists('roles', $changes)
                && collect($changes['roles'])->sort()->values()->all() !== $target->roles->pluck('name')->sort()->values()->all();
            $permsChanged = array_key_exists('permissions', $changes)
                && collect($changes['permissions'])->sort()->values()->all() !== $target->permissions->pluck('name')->sort()->values()->all();

            if ($rolesChanged || $permsChanged) {
                $this->fail('roles', 'cannot_change_own_access');
            }
            if (! $willBeActive) {
                $this->fail('is_active', 'cannot_deactivate_self');
            }
        }

        if ($wasSuper && $target->is_active && (! $willBeSuper || ! $willBeActive)) {
            $this->assertAnotherActiveSuperAdmin($target);
        }
    }

    public function assertSafeDelete(User $actor, User $target): void
    {
        if ($actor->is($target)) {
            $this->fail('user', 'cannot_delete_self');
        }

        if ($target->isSuperAdmin() && $target->is_active) {
            $this->assertAnotherActiveSuperAdmin($target);
        }
    }

    private function assertAnotherActiveSuperAdmin(User $except): void
    {
        $others = User::role(Permissions::SUPER_ADMIN_ROLE)
            ->where('is_active', true)
            ->whereKeyNot($except->getKey())
            ->count();

        if ($others === 0) {
            $this->fail('roles', 'last_super_admin');
        }
    }

    private function fail(string $field, string $key): never
    {
        throw ValidationException::withMessages([$field => __("messages.$key")]);
    }
}
