<?php

namespace App\Http\Resources;

use App\Support\OrderStatus;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * An order as the customer sees it (order page, my orders). Admin adds internal fields.
 *
 * @mixin \App\Models\Order
 */
class OrderResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $en = app()->getLocale() === 'en';
        $admin = $request->is('api/v1/admin/*');

        return [
            'number' => $this->number,
            'status' => $this->status,
            'payment_method' => $this->payment_method,
            'payment_status' => $this->payment_status,
            'placed_at' => $this->placed_at?->toIso8601String(),
            'customer_name' => $this->customer_name,
            'phone' => $this->phone,
            'alt_phone' => $this->alt_phone,
            'email' => $this->email,
            'governorate' => $this->governorate ? ($en ? $this->governorate->name_en : $this->governorate->name_ar) : $this->governorate_name,
            'city' => $this->city,
            'address' => $this->address,
            'notes' => $this->notes,
            'subtotal' => (float) $this->subtotal,
            'discount' => (float) $this->discount,
            'bundle_discount' => (float) $this->bundle_discount,
            'shipping_fee' => (float) $this->shipping_fee,
            'total' => (float) $this->total,
            'coupon_code' => $this->coupon_code,
            'can_cancel' => $this->canBeCancelledByCustomer(),
            'can_pay' => $this->canPay(),
            'payment_due_at' => $this->payment_due_at?->toIso8601String(),
            'paid_at' => $this->paid_at?->toIso8601String(),
            // number of pieces (sum of quantities), from the loaded items or a withSum() alias
            'items_count' => $this->whenLoaded('items', fn () => (int) $this->items->sum('quantity'), isset($this->items_count) ? (int) $this->items_count : null),
            // (mergeWhen only works at the top level, so nested admin fields use plain array unions)
            'items' => $this->whenLoaded('items', fn () => $this->items->map(fn ($i) => [
                'name' => ($en ? $i->name_en : $i->name_ar) ?: $i->name_ar,
                'color' => ($en ? $i->color_en : $i->color_ar) ?: $i->color_ar,
                'size' => $i->size,
                'image' => $i->image,
                'unit_price' => (float) $i->unit_price,
                'quantity' => $i->quantity,
                'line_total' => (float) $i->line_total,
                'slug' => $i->product?->slug,
            ] + ($admin ? ['sku' => $i->sku, 'variant_id' => $i->variant_id, 'product_id' => $i->product_id] : []))->values()),
            'history' => $this->whenLoaded('history', fn () => $this->history->map(fn ($h) => [
                'from' => $h->from_status,
                'to' => $h->to_status,
                'at' => $h->created_at?->toIso8601String(),
                'by' => $h->by,
            ] + ($admin ? ['note' => $h->note, 'user' => $h->user?->name] : []))->values()),
            $this->mergeWhen($admin, fn () => [
                'id' => $this->id,
                'admin_note' => $this->admin_note,
                'next_statuses' => OrderStatus::next($this->status),
                'user_id' => $this->user_id,
                'ip' => $this->ip,
                'locale' => $this->locale,
                'orders_by_phone' => $this->orders_by_phone ?? null,
                'payments' => $this->whenLoaded('payments', fn () => $this->payments->map(fn ($p) => [
                    'provider' => $p->provider, 'method' => $p->method, 'reference' => $p->reference,
                    'transaction_id' => $p->transaction_id, 'amount' => $p->amount_cents / 100, 'status' => $p->status,
                    'failure_reason' => $p->failure_reason, 'card' => trim(($p->card_brand ?? '').' '.($p->card_last4 ? '•••• '.$p->card_last4 : '')) ?: null,
                    'at' => ($p->paid_at ?? $p->updated_at)?->toIso8601String(),
                ])->values()),
            ]),
        ];
    }
}
