<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\OrderResource;
use App\Models\Order;
use App\Services\OrderService;
use App\Support\OrderStatus;
use App\Support\Phone;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class OrderController extends Controller
{
    public function __construct(private OrderService $orders) {}

    public function index(Request $request): JsonResponse
    {
        $f = $request->validate([
            'status' => ['nullable', Rule::in(OrderStatus::ALL)],
            'q' => ['nullable', 'string', 'max:100'],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        $base = Order::query()
            ->when($f['q'] ?? null, function ($q, $term) {
                $digits = Phone::normalize($term);
                $like = '%'.str_replace(['%', '_'], ['\%', '\_'], $term).'%';
                $q->where(fn ($w) => $w->where('number', 'like', $like)->orWhere('customer_name', 'like', $like)
                    ->when(strlen($digits) >= 4, fn ($x) => $x->orWhere('phone', 'like', "%{$digits}%")));
            })
            ->when($f['from'] ?? null, fn ($q, $d) => $q->whereDate('placed_at', '>=', $d))
            ->when($f['to'] ?? null, fn ($q, $d) => $q->whereDate('placed_at', '<=', $d));

        $counts = (clone $base)->selectRaw('status, COUNT(*) as n')->groupBy('status')->pluck('n', 'status');
        $page = (clone $base)->when($f['status'] ?? null, fn ($q, $s) => $q->where('status', $s))
            ->withSum('items as items_count', 'quantity')->latest('placed_at')->latest('id')->paginate(25);

        return response()->json([
            'data' => OrderResource::collection($page->items()),
            'meta' => [
                'current_page' => $page->currentPage(),
                'last_page' => $page->lastPage(),
                'total' => $page->total(),
                'counts' => collect(OrderStatus::ALL)->mapWithKeys(fn ($s) => [$s => (int) ($counts[$s] ?? 0)]),
            ],
        ]);
    }

    public function show(Order $order): OrderResource
    {
        // How many orders this phone has placed (repeat customer / suspicious duplicates)
        $order->orders_by_phone = Order::where('phone', $order->phone)->count();

        return new OrderResource($order->load('items.product', 'history.user', 'governorate', 'payments'));
    }

    public function refunded(Request $request, Order $order): OrderResource
    {
        $this->orders->markRefunded($order, $request->user());

        return $this->show($order->fresh());
    }

    public function status(Request $request, Order $order): OrderResource
    {
        $data = $request->validate([
            'status' => ['required', Rule::in(OrderStatus::ALL)],
            'note' => ['nullable', 'string', 'max:500'],
        ]);
        $order = $this->orders->transition($order, $data['status'], $request->user(), $data['note'] ?? null);

        return $this->show($order);
    }

    public function note(Request $request, Order $order): OrderResource
    {
        $data = $request->validate(['admin_note' => ['nullable', 'string', 'max:2000']]);
        $order->update($data);

        return $this->show($order);
    }
}
