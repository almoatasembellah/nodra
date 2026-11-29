<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\Governorate;
use App\Models\Setting;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** Shipping fee per governorate + the free-shipping threshold. */
class ShippingController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json([
            'data' => Governorate::orderBy('sort_order')->orderBy('id')->get()->map(fn ($g) => $this->present($g)),
            'free_shipping_threshold' => Setting::freeShippingThreshold(),
        ]);
    }

    /** Save every governorate in one go (the screen is one editable list). */
    public function update(Request $request): JsonResponse
    {
        $data = $request->validate([
            'free_shipping_threshold' => ['required', 'numeric', 'min:0', 'max:1000000'],
            'governorates' => ['required', 'array'],
            'governorates.*.id' => ['required', 'integer', 'exists:governorates,id'],
            'governorates.*.shipping_fee' => ['required', 'numeric', 'min:0', 'max:100000'],
            'governorates.*.delivery_days_min' => ['required', 'integer', 'min:0', 'max:60'],
            'governorates.*.delivery_days_max' => ['required', 'integer', 'min:0', 'max:60', 'gte:governorates.*.delivery_days_min'],
            'governorates.*.is_active' => ['required', 'boolean'],
        ]);

        DB::transaction(function () use ($data) {
            foreach ($data['governorates'] as $g) {
                Governorate::whereKey($g['id'])->update(collect($g)->except('id')->all());
            }
            Setting::put('free_shipping_threshold', $data['free_shipping_threshold']);
        });

        return $this->index();
    }

    private function present(Governorate $g): array
    {
        return [
            'id' => $g->id,
            'name_ar' => $g->name_ar,
            'name_en' => $g->name_en,
            'shipping_fee' => (float) $g->shipping_fee,
            'delivery_days_min' => $g->delivery_days_min,
            'delivery_days_max' => $g->delivery_days_max,
            'is_active' => $g->is_active,
        ];
    }
}
