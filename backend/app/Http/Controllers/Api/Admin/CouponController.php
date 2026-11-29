<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\Coupon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class CouponController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json(['data' => Coupon::latest('id')->get()->map(fn ($c) => $this->present($c))]);
    }

    public function store(Request $request): JsonResponse
    {
        return response()->json(['data' => $this->present(Coupon::create($this->validated($request)))], 201);
    }

    public function update(Request $request, Coupon $coupon): JsonResponse
    {
        $coupon->update($this->validated($request, $coupon));

        return response()->json(['data' => $this->present($coupon->fresh())]);
    }

    public function destroy(Coupon $coupon): JsonResponse
    {
        // Orders keep their coupon_code snapshot; the link is nulled by the FK.
        $coupon->delete();

        return response()->json(['message' => __('messages.deleted')]);
    }

    private function validated(Request $request, ?Coupon $coupon = null): array
    {
        $request->merge(['code' => strtoupper(trim((string) $request->input('code')))]);
        $data = $request->validate([
            'code' => ['required', 'string', 'min:3', 'max:40', 'regex:/^[A-Z0-9_-]+$/', Rule::unique('coupons', 'code')->ignore($coupon?->id)],
            'type' => ['required', Rule::in(Coupon::TYPES)],
            'value' => ['nullable', 'numeric', 'min:0', 'max:1000000'],
            'min_subtotal' => ['nullable', 'numeric', 'min:0'],
            'max_discount' => ['nullable', 'numeric', 'min:0'],
            'starts_at' => ['nullable', 'date'],
            'ends_at' => ['nullable', 'date', 'after:starts_at'],
            'usage_limit' => ['nullable', 'integer', 'min:1'],
            'per_customer_limit' => ['nullable', 'integer', 'min:1'],
            'is_active' => ['sometimes', 'boolean'],
            'note' => ['nullable', 'string', 'max:200'],
        ]);

        $data['value'] = (float) ($data['value'] ?? 0);
        if ($data['type'] === 'percent' && ($data['value'] <= 0 || $data['value'] > 100)) {
            throw ValidationException::withMessages(['value' => __('messages.coupon_percent_range')]);
        }
        if ($data['type'] === 'fixed' && $data['value'] <= 0) {
            throw ValidationException::withMessages(['value' => __('messages.coupon_value_required')]);
        }
        if ($data['type'] !== 'percent') {
            $data['max_discount'] = null;
        }

        return $data;
    }

    private function present(Coupon $c): array
    {
        return [
            'id' => $c->id,
            'code' => $c->code,
            'type' => $c->type,
            'value' => (float) $c->value,
            'min_subtotal' => $c->min_subtotal !== null ? (float) $c->min_subtotal : null,
            'max_discount' => $c->max_discount !== null ? (float) $c->max_discount : null,
            'starts_at' => $c->starts_at?->toIso8601String(),
            'ends_at' => $c->ends_at?->toIso8601String(),
            'usage_limit' => $c->usage_limit,
            'per_customer_limit' => $c->per_customer_limit,
            'used_count' => $c->used_count,
            'is_active' => $c->is_active,
            'note' => $c->note,
            'state' => match (true) {
                ! $c->is_active => 'off',
                $c->ends_at && $c->ends_at->isPast() => 'expired',
                $c->starts_at && $c->starts_at->isFuture() => 'scheduled',
                $c->usage_limit !== null && $c->used_count >= $c->usage_limit => 'used_up',
                default => 'live',
            },
        ];
    }
}
