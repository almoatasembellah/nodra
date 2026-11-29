<?php

namespace App\Services;

use App\Models\Coupon;
use App\Models\Governorate;
use App\Models\Look;
use App\Models\Order;
use App\Models\ProductVariant;
use App\Models\Setting;
use App\Support\OrderStatus;
use App\Support\Slug;
use Illuminate\Support\Collection;

/**
 * Prices a bag from the database (never trusts prices sent by the browser).
 * The same code is used for the live bag preview ("quote") and for placing the
 * order, so the shopper always pays exactly what she was shown.
 */
class CartPricer
{
    public const MAX_QTY = 10;

    public const MAX_LINES = 30;

    /**
     * @param  array<int, array{variant_id:int, quantity:int}>  $items
     * @param  bool  $lock  lock the variant rows (inside the checkout transaction)
     */
    public function price(array $items, ?string $couponCode = null, ?int $governorateId = null, ?string $phone = null, bool $lock = false): array
    {
        // Merge duplicate variants, cap quantities
        $wanted = collect($items)
            ->filter(fn ($i) => ! empty($i['variant_id']))
            ->groupBy(fn ($i) => (int) $i['variant_id'])
            ->map(fn ($g) => min(self::MAX_QTY, max(1, (int) $g->sum('quantity'))))
            ->take(self::MAX_LINES);

        $query = ProductVariant::with(['product.images', 'product.category', 'color', 'size'])->whereIn('id', $wanted->keys());
        $variants = ($lock ? $query->lockForUpdate() : $query)->get()->keyBy('id');

        $lines = $wanted->map(function ($qty, $id) use ($variants) {
            $v = $variants->get($id);
            $p = $v?->product;
            $sellable = $v && $v->is_active && $p && $p->status === 'active'
                && (! $p->category || $p->category->is_active);

            if (! $sellable) {
                return ['variant_id' => (int) $id, 'available' => false, 'issue' => 'unavailable', 'quantity' => $qty, 'line_total' => 0.0];
            }

            $stock = (int) $v->stock;
            $max = min(self::MAX_QTY, $stock);
            $finalQty = min($qty, $max);
            $unit = (float) ($v->price_override ?? $p->price);
            $image = $p->images->firstWhere('color_id', $v->color_id) ?? $p->images->first();

            return [
                'variant_id' => $v->id,
                'product_id' => $p->id,
                'slug' => $p->slug,
                'name' => Slug::tr($p, 'name'),
                'name_ar' => $p->name_ar,
                'name_en' => $p->name_en,
                'color' => $v->color ? Slug::tr($v->color, 'name') : null,
                'color_ar' => $v->color?->name_ar,
                'color_en' => $v->color?->name_en,
                'color_hex' => $v->color?->hex,
                'size' => $v->size?->name,
                'sku' => $v->sku,
                'image' => $image?->url(),
                'image_path' => $image?->path,
                'unit_price' => $unit,
                'compare_at_price' => $p->compare_at_price !== null ? (float) $p->compare_at_price : null,
                'quantity' => $finalQty,
                'requested' => $qty,
                'max_quantity' => $max,
                'available' => $finalQty > 0,
                'issue' => $finalQty === 0 ? 'sold_out' : ($finalQty < $qty ? 'reduced' : null),
                'line_total' => round($unit * $finalQty, 2),
            ];
        })->values();

        $subtotal = round($lines->where('available', true)->sum('line_total'), 2);

        [$coupon, $couponResult] = $this->coupon($couponCode, $subtotal, $phone);
        $discount = $couponResult['discount'] ?? 0.0;
        $bundles = $this->bundles($lines->where('available', true)->values()->all());
        $bundleDiscount = round(min(array_sum(array_column($bundles, 'discount')), max(0, $subtotal - $discount)), 2);

        $gov = $governorateId ? Governorate::active()->find($governorateId) : null;
        $threshold = Setting::freeShippingThreshold();
        $afterDiscount = max(0, $subtotal - $discount - $bundleDiscount);
        $freeByThreshold = $threshold > 0 && $afterDiscount >= $threshold;
        $freeByCoupon = $coupon && $coupon->type === 'free_shipping' && ($couponResult['applied'] ?? false);
        $shipping = $gov ? (($freeByThreshold || $freeByCoupon || $subtotal <= 0) ? 0.0 : (float) $gov->shipping_fee) : null;

        return [
            'lines' => $lines->all(),
            'count' => (int) $lines->where('available', true)->sum('quantity'),
            'subtotal' => $subtotal,
            'discount' => $discount,
            'bundle_discount' => $bundleDiscount,
            'bundles' => $bundles,
            'shipping' => $shipping,
            'total' => round($afterDiscount + ($shipping ?? 0), 2),
            'coupon' => $couponResult,
            'governorate' => $gov ? [
                'id' => $gov->id,
                'name' => Slug::tr($gov, 'name'),
                'fee' => (float) $gov->shipping_fee,
                'days' => [$gov->delivery_days_min, $gov->delivery_days_max],
            ] : null,
            'free_shipping' => [
                'threshold' => $threshold,
                'remaining' => $threshold > 0 ? max(0, round($threshold - $afterDiscount, 2)) : null,
                'applied' => (bool) ($gov && $shipping === 0.0 && $subtotal > 0),
            ],
            'has_issues' => $lines->contains(fn ($l) => $l['issue'] !== null),
            // internal (stripped from the public response)
            '_coupon' => $couponResult['applied'] ?? false ? $coupon : null,
            '_governorate' => $gov,
        ];
    }

    /**
     * "Complete the look": when the bag holds every piece of a look that has a bundle %,
     * that % comes off one of each of its pieces (the cheapest matching line).
     * Each unit counts for one look only.
     *
     * @return list<array{look_id:int, name:string, percent:int, discount:float}>
     */
    private function bundles(array $lines): array
    {
        if (count($lines) < 2) {
            return [];
        }
        $pool = [];
        foreach ($lines as $l) {
            $pool[$l['product_id']][] = ['price' => $l['unit_price'], 'left' => $l['quantity']];
        }
        foreach ($pool as &$units) {
            usort($units, fn ($a, $b) => $a['price'] <=> $b['price']);
        }
        unset($units);

        $out = [];
        $looks = Look::active()->where('bundle_discount', '>', 0)->with('items:id,look_id,product_id')->orderBy('sort_order')->orderBy('id')->get();
        foreach ($looks as $look) {
            $products = $look->items->pluck('product_id')->unique()->values();
            if ($products->count() < 2) {
                continue;
            }
            // every piece available?
            $ok = $products->every(fn ($pid) => collect($pool[$pid] ?? [])->sum('left') > 0);
            if (! $ok) {
                continue;
            }
            $sum = 0.0;
            foreach ($products as $pid) {
                foreach ($pool[$pid] as &$u) {
                    if ($u['left'] > 0) {
                        $sum += $u['price'];
                        $u['left']--;
                        break;
                    }
                }
                unset($u);
            }
            $out[] = [
                'look_id' => $look->id,
                'name' => Slug::tr($look, 'name'),
                'percent' => $look->bundle_discount,
                'discount' => round($sum * min(90, $look->bundle_discount) / 100, 2),
            ];
        }

        return $out;
    }

    /** @return array{0: ?Coupon, 1: ?array} */
    private function coupon(?string $code, float $subtotal, ?string $phone): array
    {
        $code = strtoupper(trim((string) $code));
        if ($code === '') {
            return [null, null];
        }

        $coupon = Coupon::where('code', $code)->first();
        $fail = fn (string $reason, array $params = []) => [$coupon, [
            'code' => $code, 'applied' => false, 'discount' => 0.0, 'reason' => $reason,
            'message' => __("messages.coupon_$reason", $params),
        ]];

        if (! $coupon || ! $coupon->is_active) {
            return $fail('invalid');
        }
        if ($coupon->starts_at && $coupon->starts_at->isFuture()) {
            return $fail('not_started');
        }
        if ($coupon->ends_at && $coupon->ends_at->isPast()) {
            return $fail('expired');
        }
        if ($coupon->usage_limit !== null && $coupon->used_count >= $coupon->usage_limit) {
            return $fail('used_up');
        }
        if ($coupon->min_subtotal !== null && $subtotal < (float) $coupon->min_subtotal) {
            return $fail('min_subtotal', ['amount' => number_format((float) $coupon->min_subtotal)]);
        }
        if ($coupon->per_customer_limit !== null && $phone) {
            $used = Order::where('coupon_id', $coupon->id)->where('phone', $phone)
                ->whereNotIn('status', [OrderStatus::CANCELLED, OrderStatus::RETURNED])->count();
            if ($used >= $coupon->per_customer_limit) {
                return $fail('per_customer');
            }
        }

        $discount = match ($coupon->type) {
            'percent' => $subtotal * min(100, (float) $coupon->value) / 100,
            'fixed' => (float) $coupon->value,
            default => 0.0,
        };
        if ($coupon->type === 'percent' && $coupon->max_discount !== null) {
            $discount = min($discount, (float) $coupon->max_discount);
        }
        $discount = round(min($discount, $subtotal), 2);

        return [$coupon, [
            'code' => $coupon->code, 'applied' => true, 'type' => $coupon->type,
            'discount' => $discount, 'reason' => null, 'message' => __('messages.coupon_applied'),
        ]];
    }

    /** Public shape of a quote (no internal models). */
    public static function public(array $quote): array
    {
        unset($quote['_coupon'], $quote['_governorate']);
        $quote['lines'] = array_map(fn ($l) => collect($l)->except(['image_path', 'name_ar', 'name_en', 'color_ar', 'color_en', 'sku'])->all(), $quote['lines']);

        return $quote;
    }

    public static function summarizeIssues(Collection|array $lines): array
    {
        return collect($lines)->filter(fn ($l) => $l['issue'] !== null)->values()->all();
    }
}
