<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Services\StaffGuard;
use App\Support\Permissions;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use App\Models\Role;
use Spatie\Permission\PermissionRegistrar;

class RoleController extends Controller
{
    public function __construct(private StaffGuard $guard) {}

    /** Permission catalogue grouped by area (labels are translated on the frontend). */
    public function permissions(): JsonResponse
    {
        return response()->json([
            'data' => collect(Permissions::grouped())
                ->map(fn ($perms, $area) => ['area' => $area, 'permissions' => $perms])
                ->values(),
        ]);
    }

    public function index(): JsonResponse
    {
        $roles = Role::where('guard_name', 'web')->with('permissions')->withCount('users')->orderBy('id')->get();

        return response()->json(['data' => $roles->map(fn (Role $r) => $this->present($r))]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request);
        $this->guard->assertCanGrant($request->user(), [], $data['permissions']);

        $role = Role::create(['name' => $data['name'], 'guard_name' => 'web']);
        $role->syncPermissions($data['permissions']);

        return response()->json(['data' => $this->present($role->load('permissions')->loadCount('users'))], 201);
    }

    public function update(Request $request, Role $role): JsonResponse
    {
        $this->assertEditable($role);
        $data = $this->validated($request, $role);
        $this->guard->assertCanGrant($request->user(), [], $data['permissions']);

        $role->update(['name' => $data['name']]);
        $role->syncPermissions($data['permissions']);
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        return response()->json(['data' => $this->present($role->fresh()->load('permissions')->loadCount('users'))]);
    }

    public function destroy(Role $role): JsonResponse
    {
        $this->assertEditable($role);
        $role->delete();
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        return response()->json(['message' => __('messages.deleted')]);
    }

    private function validated(Request $request, ?Role $role = null): array
    {
        $request->merge(['name' => Str::slug((string) $request->input('name'))]);

        return $request->validate([
            'name' => ['required', 'string', 'max:60', 'not_in:'.Permissions::SUPER_ADMIN_ROLE,
                Rule::unique('roles', 'name')->where('guard_name', 'web')->ignore($role?->id)],
            'permissions' => ['present', 'array'],
            'permissions.*' => ['string', Rule::in(Permissions::all())],
        ]);
    }

    private function assertEditable(Role $role): void
    {
        if ($role->name === Permissions::SUPER_ADMIN_ROLE) {
            throw ValidationException::withMessages(['name' => __('messages.super_admin_role_locked')]);
        }
    }

    private function present(Role $r): array
    {
        return [
            'id' => $r->id,
            'name' => $r->name,
            'locked' => $r->name === Permissions::SUPER_ADMIN_ROLE,
            'permissions' => $r->name === Permissions::SUPER_ADMIN_ROLE ? Permissions::all() : $r->permissions->pluck('name')->values(),
            'users_count' => $r->users_count ?? 0,
        ];
    }
}
