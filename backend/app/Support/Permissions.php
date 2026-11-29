<?php

namespace App\Support;

/**
 * Single source of truth for every admin permission.
 * Grouped by area so the admin UI can show them as sections.
 * Adding a permission here + running the seeder makes it assignable.
 */
final class Permissions
{
    public const SUPER_ADMIN_ROLE = 'super-admin';

    /** @return array<string, list<string>> area => permissions */
    public static function grouped(): array
    {
        return [
            'dashboard'  => ['dashboard.view'],
            'products'   => ['products.view', 'products.manage'],
            'categories' => ['categories.manage'],
            'orders'     => ['orders.view', 'orders.manage'],
            'customers'  => ['customers.view'],
            'shipping'   => ['shipping.manage'],
            'coupons'    => ['coupons.manage'],
            'reviews'    => ['reviews.manage'],
            'content'    => ['content.manage'],   // hero, home sections order, pages
            'looks'      => ['looks.manage'],     // Looks Builder (Runway)
            'settings'   => ['settings.manage'],
            'users'      => ['users.manage'],     // staff accounts, roles, permissions
        ];
    }

    /** @return list<string> */
    public static function all(): array
    {
        return array_merge(...array_values(self::grouped()));
    }

    /**
     * Starter roles (the Super admin can edit or delete these later).
     *
     * @return array<string, list<string>>
     */
    public static function starterRoles(): array
    {
        return [
            'store-manager' => array_values(array_diff(self::all(), ['users.manage', 'settings.manage'])),
            'order-handler' => ['dashboard.view', 'orders.view', 'orders.manage', 'customers.view', 'products.view'],
            'content-editor' => ['dashboard.view', 'products.view', 'content.manage', 'looks.manage', 'reviews.manage'],
        ];
    }
}
