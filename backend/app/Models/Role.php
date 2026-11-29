<?php

namespace App\Models;

use Spatie\Permission\Models\Role as SpatieRole;

/**
 * Pinned to the "web" guard: under auth:sanctum the default guard becomes
 * "sanctum" (no user provider), which would break role → users lookups.
 */
class Role extends SpatieRole
{
    protected $guard_name = 'web';
}
