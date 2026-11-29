<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Models\User;
use App\Services\StaffGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;

/** Staff accounts (users who have at least one role or permission). */
class StaffController extends Controller
{
    public function __construct(private StaffGuard $guard) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        $q = trim((string) $request->query('q', ''));

        $users = User::staff()
            ->with('roles', 'permissions')
            ->when($q !== '', fn ($query) => $query->where(fn ($w) => $w
                ->where('name', 'like', "%{$q}%")
                ->orWhere('email', 'like', "%{$q}%")
                ->orWhere('phone', 'like', "%{$q}%")))
            ->orderByDesc('is_active')
            ->orderBy('name')
            ->paginate(30);

        return UserResource::collection($users);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email:rfc', 'max:190', Rule::unique('users', 'email')],
            'phone' => ['nullable', 'string', 'regex:'.config('nodra.phone_regex')],
            'password' => ['required', Password::defaults()],
            'is_active' => ['sometimes', 'boolean'],
            ...$this->accessRules(),
        ]);

        $this->assertHasAccess($data);
        $this->guard->assertCanGrant($request->user(), $data['roles'] ?? [], $data['permissions'] ?? []);

        $user = DB::transaction(function () use ($data) {
            $user = User::create([
                'name' => trim($data['name']),
                'email' => Str::lower($data['email']),
                'phone' => $data['phone'] ?? null,
                'password' => $data['password'],
                'is_active' => $data['is_active'] ?? true,
            ]);
            $user->syncRoles($data['roles'] ?? []);
            $user->syncPermissions($data['permissions'] ?? []);

            return $user;
        });

        return (new UserResource($user->load('roles', 'permissions')))->response()->setStatusCode(201);
    }

    public function update(Request $request, User $user): UserResource
    {
        $actor = $request->user();
        $this->guard->assertCanManage($actor, $user);

        $data = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:120'],
            'email' => ['sometimes', 'required', 'email:rfc', 'max:190', Rule::unique('users', 'email')->ignore($user->id)],
            'phone' => ['sometimes', 'nullable', 'string', 'regex:'.config('nodra.phone_regex')],
            'is_active' => ['sometimes', 'boolean'],
            ...$this->accessRules(sometimes: true),
        ]);

        $roles = $data['roles'] ?? $user->roles->pluck('name')->all();
        $perms = $data['permissions'] ?? $user->permissions->pluck('name')->all();
        $this->assertHasAccess(['roles' => $roles, 'permissions' => $perms]);

        if (array_key_exists('roles', $data) || array_key_exists('permissions', $data)) {
            $this->guard->assertCanGrant($actor, $roles, $perms);
        }
        $this->guard->assertSafeUpdate($actor, $user, array_intersect_key($data, array_flip(['roles', 'permissions', 'is_active'])));

        DB::transaction(function () use ($user, $data) {
            $fields = collect($data)->only(['name', 'email', 'phone', 'is_active'])->all();
            if (isset($fields['email'])) {
                $fields['email'] = Str::lower($fields['email']);
            }
            $user->fill($fields)->save();

            if (array_key_exists('roles', $data)) {
                $user->syncRoles($data['roles']);
            }
            if (array_key_exists('permissions', $data)) {
                $user->syncPermissions($data['permissions']);
            }
            // Deactivated: end their sessions right away
            if (array_key_exists('is_active', $data) && ! $data['is_active']) {
                DB::table('sessions')->where('user_id', $user->id)->delete();
                $user->tokens()->delete();
            }
        });

        return new UserResource($user->fresh()->load('roles', 'permissions'));
    }

    public function resetPassword(Request $request, User $user): JsonResponse
    {
        $this->guard->assertCanManage($request->user(), $user);
        $data = $request->validate(['password' => ['required', Password::defaults()]]);

        $user->forceFill(['password' => $data['password'], 'remember_token' => Str::random(60)])->save();
        if (! $request->user()->is($user)) {
            DB::table('sessions')->where('user_id', $user->id)->delete();
        }
        $user->tokens()->delete();

        return response()->json(['message' => __('messages.password_reset_done')]);
    }

    public function destroy(Request $request, User $user): JsonResponse
    {
        $this->guard->assertCanManage($request->user(), $user);
        $this->guard->assertSafeDelete($request->user(), $user);

        DB::transaction(function () use ($user) {
            DB::table('sessions')->where('user_id', $user->id)->delete();
            $user->tokens()->delete();
            $user->syncRoles([]);
            $user->syncPermissions([]);
            $user->delete();
        });

        return response()->json(['message' => __('messages.deleted')]);
    }

    private function accessRules(bool $sometimes = false): array
    {
        $base = $sometimes ? ['sometimes', 'array'] : ['nullable', 'array'];

        return [
            'roles' => $base,
            'roles.*' => ['string', Rule::exists('roles', 'name')->where('guard_name', 'web')],
            'permissions' => $base,
            'permissions.*' => ['string', Rule::exists('permissions', 'name')->where('guard_name', 'web')],
        ];
    }

    /** A staff account with no role and no permission would silently become a customer. */
    private function assertHasAccess(array $data): void
    {
        if (empty($data['roles']) && empty($data['permissions'])) {
            throw ValidationException::withMessages(['roles' => __('messages.staff_needs_access')]);
        }
    }
}
