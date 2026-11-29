<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\ProductVariant;
use App\Support\OrderStatus;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Small numbers for the dashboard overview. Each block only if the user may see it. */
class StatsController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $user = $request->user();
        $out = [];

        if ($user->can('orders.view')) {
            $live = fn () => Order::whereNotIn('status', [OrderStatus::CANCELLED, OrderStatus::RETURNED]);
            $out['orders'] = [
                'today' => $live()->whereDate('placed_at', today())->count(),
                'pending' => Order::where('status', OrderStatus::PENDING)->count(),
                'to_ship' => Order::whereIn('status', [OrderStatus::CONFIRMED, OrderStatus::PREPARING])->count(),
                'month_sales' => (float) $live()->where('placed_at', '>=', now()->startOfMonth())->sum('total'),
                'month_orders' => $live()->where('placed_at', '>=', now()->startOfMonth())->count(),
            ];
        }

        if ($user->can('products.view') || $user->can('products.manage')) {
            $threshold = (int) config('nodra.low_stock_threshold', 5);
            $out['stock'] = [
                // variants (colour × size) that are running low / sold out, on published products
                'low' => ProductVariant::where('is_active', true)->whereBetween('stock', [1, $threshold])
                    ->whereHas('product', fn ($p) => $p->where('status', 'active'))->count(),
                'out' => ProductVariant::where('is_active', true)->where('stock', 0)
                    ->whereHas('product', fn ($p) => $p->where('status', 'active'))->count(),
            ];
        }

        return response()->json(['data' => $out]);
    }
}
