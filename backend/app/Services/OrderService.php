<?php

namespace App\Services;

use App\Models\Coupon;
use App\Models\Order;
use App\Models\ProductVariant;
use App\Models\User;
use App\Support\OrderStatus;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class OrderService
{
    public function __construct(private CartPricer $pricer, private Notifier $notify) {}

    /**
     * Place an order atomically: re-price with locked stock rows, refuse if anything
     * changed since the shopper's last look, then take the stock.
     *
     * @throws CartChangedException when stock/availability changed (UI refreshes the bag)
     */
    public function place(array $data, ?User $user, string $ip, string $locale): Order
    {
        return DB::transaction(function () use ($data, $user, $ip, $locale) {
            $quote = $this->pricer->price($data['items'], $data['coupon'] ?? null, $data['governorate_id'], $data['phone'], lock: true);

            // Changed lines first: a bag whose only piece just sold out must refresh, not say "empty"
            if ($quote['has_issues']) {
                throw new CartChangedException($quote);
            }
            if ($quote['count'] === 0) {
                throw ValidationException::withMessages(['items' => __('messages.cart_empty')]);
            }
            if (! $quote['_governorate']) {
                throw ValidationException::withMessages(['governorate_id' => __('messages.governorate_unavailable')]);
            }
            // A coupon she typed must still be valid; otherwise tell her instead of silently charging more
            if (! empty($data['coupon']) && ! ($quote['coupon']['applied'] ?? false)) {
                throw ValidationException::withMessages(['coupon' => $quote['coupon']['message'] ?? __('messages.coupon_invalid')]);
            }
            // The total she confirmed must match (prices could change between quote and submit)
            if (isset($data['expected_total']) && abs((float) $data['expected_total'] - $quote['total']) > 0.009) {
                throw new CartChangedException($quote);
            }

            /** @var Coupon|null $coupon */
            $coupon = $quote['_coupon'];
            $gov = $quote['_governorate'];
            $method = $data['payment_method'] ?? 'cod';
            $online = in_array($method, ['card', 'wallet'], true);
            if ($online && $quote['total'] <= 0) {
                $method = 'cod'; // nothing to pay online (100% coupon)
                $online = false;
            }

            $order = Order::create([
                'access_token' => Str::random(48),
                'user_id' => $user?->id,
                'customer_name' => $data['customer_name'],
                'phone' => $data['phone'],
                'alt_phone' => $data['alt_phone'] ?? null,
                'email' => $data['email'] ?? $user?->email,
                'governorate_id' => $gov->id,
                'governorate_name' => $gov->name_ar,
                'city' => $data['city'],
                'address' => $data['address'],
                'notes' => $data['notes'] ?? null,
                'subtotal' => $quote['subtotal'],
                'discount' => $quote['discount'],
                'bundle_discount' => $quote['bundle_discount'],
                'shipping_fee' => $quote['shipping'] ?? 0,
                'total' => $quote['total'],
                'coupon_id' => $coupon?->id,
                'coupon_code' => $coupon?->code,
                'payment_method' => $method,
                'payment_status' => 'pending',
                // card / wallet: pieces are reserved while she pays; unpaid orders expire
                'status' => $online ? OrderStatus::AWAITING_PAYMENT : OrderStatus::PENDING,
                'payment_due_at' => $online ? now()->addMinutes((int) config('services.paymob.payment_window_minutes', 30)) : null,
                'locale' => $locale,
                'ip' => $ip,
                'placed_at' => now(),
            ]);
            $order->update(['number' => 'ND-'.(10000 + $order->id)]);

            foreach ($quote['lines'] as $l) {
                $order->items()->create([
                    'product_id' => $l['product_id'],
                    'variant_id' => $l['variant_id'],
                    'name_ar' => $l['name_ar'],
                    'name_en' => $l['name_en'],
                    'color_ar' => $l['color_ar'],
                    'color_en' => $l['color_en'],
                    'size' => $l['size'],
                    'sku' => $l['sku'],
                    'image' => $l['image'],
                    'unit_price' => $l['unit_price'],
                    'quantity' => $l['quantity'],
                    'line_total' => $l['line_total'],
                ]);
                // rows are locked: this can't oversell
                ProductVariant::whereKey($l['variant_id'])->decrement('stock', $l['quantity']);
            }

            $coupon?->increment('used_count');
            $order->history()->create(['to_status' => $order->status, 'by' => 'customer', 'user_id' => $user?->id]);

            // COD: tell her and the team now. Online: after the payment succeeds.
            if (! $online) {
                $this->notify->orderPlaced($order);
            }

            return $order;
        });
    }

    /** Move an order to a new status; puts stock back on cancel/return. */
    public function transition(Order $order, string $to, ?User $by, ?string $note = null, string $actor = 'staff'): Order
    {
        return DB::transaction(function () use ($order, $to, $by, $note, $actor) {
            $order = Order::whereKey($order->id)->lockForUpdate()->firstOrFail();
            $from = $order->status;

            if (! OrderStatus::canMove($from, $to)) {
                throw ValidationException::withMessages(['status' => __('messages.status_not_allowed')]);
            }

            if (OrderStatus::restocks($to)) {
                foreach ($order->items as $item) {
                    if ($item->variant_id) {
                        ProductVariant::whereKey($item->variant_id)->increment('stock', $item->quantity);
                    }
                }
                if ($order->coupon_id) {
                    Coupon::whereKey($order->coupon_id)->where('used_count', '>', 0)->decrement('used_count');
                }
            }

            $updates = ['status' => $to];
            if ($to === OrderStatus::DELIVERED && $order->payment_method === 'cod') {
                $updates['payment_status'] = 'paid';
                $updates['paid_at'] = now();
            }
            if (OrderStatus::restocks($to) && $order->payment_status === 'paid') {
                // COD cash comes back at the door; online money is refunded from the Paymob dashboard
                $updates['payment_status'] = $order->isOnline() ? 'refund_pending' : 'refunded';
            }
            if ($to === OrderStatus::CANCELLED && $order->payment_status === 'pending' && $order->isOnline()) {
                $updates['payment_status'] = 'failed';
            }
            $order->update($updates);
            $order->history()->create(['from_status' => $from, 'to_status' => $to, 'note' => $note, 'user_id' => $by?->id, 'by' => $actor]);

            $this->notify->statusChanged($order, $from, $to);

            return $order->fresh(['items', 'history.user']);
        });
    }

    /** Admin: the money of a cancelled/returned online order was sent back. */
    public function markRefunded(Order $order, ?User $by): Order
    {
        if ($order->payment_status !== 'refund_pending') {
            throw ValidationException::withMessages(['payment_status' => __('messages.refund_not_pending')]);
        }
        $order->update(['payment_status' => 'refunded']);
        $order->history()->create(['from_status' => $order->status, 'to_status' => $order->status, 'note' => __('messages.refund_done_note'), 'user_id' => $by?->id, 'by' => 'staff']);

        return $order->fresh(['items', 'history.user']);
    }
}
