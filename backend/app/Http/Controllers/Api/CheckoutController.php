<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\OrderResource;
use App\Models\Governorate;
use App\Models\Order;
use App\Services\CartPricer;
use App\Models\Setting;
use App\Services\OrderService;
use App\Services\PaymentService;
use App\Support\OrderStatus;
use App\Support\Phone;
use App\Support\Slug;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CheckoutController extends Controller
{
    public function __construct(private CartPricer $pricer, private OrderService $orders, private PaymentService $payments) {}

    /** What the checkout may offer right now. */
    public function config(): JsonResponse
    {
        return response()->json(['data' => [
            'payment_methods' => $this->payments->availableMethods(),
            'payment_window_minutes' => (int) config('services.paymob.payment_window_minutes', 30),
        ]]);
    }

    public function storeInfo(): JsonResponse
    {
        return response()->json(['data' => [
            'contact_phone' => Setting::get('contact_phone') ?: null,
            'contact_whatsapp' => Setting::get('contact_whatsapp') ?: null,
        ]]);
    }

    /** Pay (or retry paying) an online order: returns Paymob's URL. */
    public function pay(Request $request, string $number): JsonResponse
    {
        $order = $this->findAccessible($request, $number);

        return response()->json(['redirect_url' => $this->payments->start($order)]);
    }

    public function governorates(): JsonResponse
    {
        return response()->json(['data' => Governorate::active()->orderBy('sort_order')->orderBy('id')->get()
            ->map(fn ($g) => [
                'id' => $g->id,
                'name' => Slug::tr($g, 'name'),
                'fee' => (float) $g->shipping_fee,
                'days' => [$g->delivery_days_min, $g->delivery_days_max],
            ])]);
    }

    /** Live bag preview: prices, stock, coupon, shipping. Never trusts browser prices. */
    public function quote(Request $request): JsonResponse
    {
        $data = $request->validate($this->itemRules() + [
            'coupon' => ['nullable', 'string', 'max:40'],
            'governorate_id' => ['nullable', 'integer'],
            'phone' => ['nullable', 'string', 'max:30'],
        ]);
        $phone = ! empty($data['phone']) ? Phone::normalize($data['phone']) : null;

        return response()->json(['data' => CartPricer::public(
            $this->pricer->price($data['items'] ?? [], $data['coupon'] ?? null, $data['governorate_id'] ?? null, $phone)
        )]);
    }

    public function place(Request $request): JsonResponse
    {
        $request->merge([
            'phone' => Phone::normalize($request->input('phone')),
            'alt_phone' => $request->filled('alt_phone') ? Phone::normalize($request->input('alt_phone')) : null,
        ]);

        $data = $request->validate($this->itemRules(required: true) + [
            'customer_name' => ['required', 'string', 'min:2', 'max:120'],
            'phone' => ['required', 'regex:'.config('nodra.phone_regex')],
            'alt_phone' => ['nullable', 'regex:'.config('nodra.phone_regex'), 'different:phone'],
            'email' => ['nullable', 'email:rfc', 'max:190'],
            'governorate_id' => ['required', 'integer', 'exists:governorates,id'],
            'city' => ['required', 'string', 'min:2', 'max:120'],
            'address' => ['required', 'string', 'min:8', 'max:500'],
            'notes' => ['nullable', 'string', 'max:500'],
            'coupon' => ['nullable', 'string', 'max:40'],
            'expected_total' => ['nullable', 'numeric'],
            'payment_method' => ['nullable', 'in:'.implode(',', $this->payments->availableMethods() ?: ['cod'])],
        ]);

        $order = $this->orders->place($data, $request->user(), (string) $request->ip(), app()->getLocale());

        // Card / wallet: send her to Paymob. If starting fails, the order page offers "Pay now" again.
        $redirect = null;
        $paymentError = null;
        if ($order->canPay()) {
            try {
                $redirect = $this->payments->start($order);
            } catch (\Illuminate\Validation\ValidationException $e) {
                $paymentError = collect($e->errors())->flatten()->first();
            }
        }

        return response()->json([
            'data' => new OrderResource($order->load('items.product', 'history')),
            'token' => $order->access_token,
            'payment' => ['redirect_url' => $redirect, 'error' => $paymentError],
        ], 201);
    }

    /** Order page: the owner (signed in) or anyone holding the private link token. */
    public function show(Request $request, string $number): OrderResource
    {
        return new OrderResource($this->findAccessible($request, $number)->load('items.product', 'history', 'governorate'));
    }

    public function cancel(Request $request, string $number): OrderResource
    {
        $order = $this->findAccessible($request, $number);
        if (! $order->canBeCancelledByCustomer()) {
            abort(response()->json(['message' => __('messages.cannot_cancel'), 'code' => 'CANNOT_CANCEL'], 422));
        }
        $order = $this->orders->transition($order, OrderStatus::CANCELLED, $request->user(), null, 'customer');

        return new OrderResource($order->load('items.product', 'history', 'governorate'));
    }

    private function findAccessible(Request $request, string $number): Order
    {
        $order = Order::where('number', $number)->firstOrFail();
        $token = (string) ($request->query('token') ?? $request->input('token'));
        $owner = $request->user() && $order->user_id === $request->user()->id;

        if (! $owner && ($token === '' || ! hash_equals($order->access_token, $token))) {
            abort(404); // don't reveal that the number exists
        }

        return $order;
    }

    private function itemRules(bool $required = false): array
    {
        return [
            'items' => [$required ? 'required' : 'nullable', 'array', 'max:'.CartPricer::MAX_LINES],
            'items.*.variant_id' => ['required', 'integer'],
            'items.*.quantity' => ['required', 'integer', 'min:1', 'max:99'],
        ];
    }
}
