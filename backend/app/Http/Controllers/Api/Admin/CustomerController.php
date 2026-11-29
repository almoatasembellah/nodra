<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\User;
use App\Support\OrderStatus;
use App\Support\Phone;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Customers = everyone who ordered (by phone, guests included) or registered.
 * Grouped by phone because most Egyptian COD shoppers check out as guests.
 */
class CustomerController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $q = trim((string) $request->query('q', ''));
        $done = [OrderStatus::CANCELLED, OrderStatus::RETURNED];

        $rows = Order::query()
            ->selectRaw('phone, MAX(customer_name) as name, MAX(email) as email, MAX(user_id) as user_id, COUNT(*) as orders,
                SUM(CASE WHEN status NOT IN (?, ?) THEN total ELSE 0 END) as spent, MAX(placed_at) as last_order,
                MAX(governorate_name) as governorate', $done)
            ->when($q !== '', function ($w) use ($q) {
                $digits = Phone::normalize($q);
                $like = '%'.str_replace(['%', '_'], ['\%', '\_'], $q).'%';
                $w->where(fn ($x) => $x->where('customer_name', 'like', $like)->orWhere('email', 'like', $like)
                    ->when(strlen($digits) >= 4, fn ($y) => $y->orWhere('phone', 'like', "%{$digits}%")));
            })
            ->groupBy('phone')
            ->orderByDesc('last_order')
            ->paginate(30);

        // Registered customers with no orders yet
        $registeredOnly = $q === '' && $rows->currentPage() === 1
            ? User::whereDoesntHave('roles')->whereDoesntHave('permissions')
                ->whereNotIn('id', Order::whereNotNull('user_id')->pluck('user_id'))
                ->latest()->limit(50)->get(['id', 'name', 'email', 'phone', 'created_at'])
            : collect();

        return response()->json([
            'data' => collect($rows->items())->map(fn ($r) => [
                'phone' => $r->phone,
                'name' => $r->name,
                'email' => $r->email,
                'registered' => (bool) $r->user_id,
                'orders' => (int) $r->orders,
                'spent' => (float) $r->spent,
                'last_order' => $r->last_order ? \Illuminate\Support\Carbon::parse($r->last_order)->toIso8601String() : null,
                'governorate' => $r->governorate,
            ]),
            'registered_without_orders' => $registeredOnly->map(fn ($u) => [
                'name' => $u->name, 'email' => $u->email, 'phone' => $u->phone, 'joined' => $u->created_at?->toIso8601String(),
            ]),
            'meta' => ['current_page' => $rows->currentPage(), 'last_page' => $rows->lastPage(), 'total' => $rows->total()],
        ]);
    }
}
