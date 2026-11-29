<?php

namespace Database\Seeders;

use App\Models\User;
use App\Support\Permissions;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;
use RuntimeException;
use App\Models\Permission;
use App\Models\Role;
use Spatie\Permission\PermissionRegistrar;

class DatabaseSeeder extends Seeder
{
    /**
     * Safe to run many times: permissions/roles are synced, the Super admin
     * is created only if missing (his password is never overwritten).
     */
    public function run(): void
    {
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        foreach (Permissions::all() as $name) {
            Permission::findOrCreate($name, 'web');
        }

        Role::findOrCreate(Permissions::SUPER_ADMIN_ROLE, 'web');

        foreach (Permissions::starterRoles() as $role => $perms) {
            $r = Role::where('name', $role)->where('guard_name', 'web')->first();
            if (! $r) {
                Role::create(['name' => $role, 'guard_name' => 'web'])->syncPermissions($perms);
            }
        }

        $this->call(GovernorateSeeder::class);
        $this->call(PageSeeder::class);

        $email = config('nodra.super_admin.email');
        $password = config('nodra.super_admin.password');

        if (! $email || ! $password) {
            throw new RuntimeException('Set SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD in .env before seeding.');
        }

        $admin = User::firstOrCreate(
            ['email' => $email],
            [
                'name' => config('nodra.super_admin.name'),
                'password' => Hash::make($password),
                'is_active' => true,
                'locale' => 'ar',
            ],
        );

        $admin->assignRole(Permissions::SUPER_ADMIN_ROLE);
    }
}
