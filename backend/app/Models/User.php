<?php

namespace App\Models;

use App\Support\Permissions;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;
use Spatie\Permission\Traits\HasRoles;

class User extends Authenticatable
{
    /** @use HasFactory<\Database\Factories\UserFactory> */
    use HasApiTokens, HasFactory, HasRoles, Notifiable;

    /** Roles/permissions always live on the session (web) guard, also for Sanctum requests. */
    protected $guard_name = 'web';

    protected $fillable = [
        'name',
        'email',
        'phone',
        'password',
        'is_active',
        'locale',
        'last_login_at',
    ];

    /** Mirror the DB defaults so a freshly created model isn't treated as inactive. */
    protected $attributes = [
        'is_active' => true,
        'locale' => 'ar',
    ];

    protected $hidden = [
        'password',
        'remember_token',
    ];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'last_login_at' => 'datetime',
            'is_active' => 'boolean',
            'password' => 'hashed',
        ];
    }

    /** Products she saved to her wishlist. */
    public function wishlist(): \Illuminate\Database\Eloquent\Relations\BelongsToMany
    {
        return $this->belongsToMany(Product::class, 'wishlists')->withTimestamps();
    }

    public function isSuperAdmin(): bool
    {
        return $this->hasRole(Permissions::SUPER_ADMIN_ROLE);
    }

    /** Staff = anyone with a role or a direct permission (customers have neither). */
    public function isStaff(): bool
    {
        return $this->roles->isNotEmpty() || $this->permissions->isNotEmpty();
    }

    public function scopeStaff(Builder $query): Builder
    {
        return $query->where(fn (Builder $q) => $q->has('roles')->orHas('permissions'));
    }

    /** @return list<string> */
    public function effectivePermissions(): array
    {
        if ($this->isSuperAdmin()) {
            return Permissions::all();
        }

        return $this->getAllPermissions()->pluck('name')->values()->all();
    }
}
