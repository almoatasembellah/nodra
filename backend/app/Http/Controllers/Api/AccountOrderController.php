<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\OrderResource;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/** "My orders" for a signed-in customer. */
class AccountOrderController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        return OrderResource::collection(
            $request->user()->hasMany(\App\Models\Order::class)->with('items', 'governorate')->latest('placed_at')->paginate(20)
        );
    }

    /** Prefill checkout with the address of her last order. */
    public function lastAddress(Request $request): JsonResponse
    {
        $o = \App\Models\Order::where('user_id', $request->user()->id)->latest('placed_at')->first();

        return response()->json(['data' => $o ? [
            'customer_name' => $o->customer_name,
            'phone' => $o->phone,
            'alt_phone' => $o->alt_phone,
            'email' => $o->email,
            'governorate_id' => $o->governorate_id,
            'city' => $o->city,
            'address' => $o->address,
        ] : null]);
    }
}
