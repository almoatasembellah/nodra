<?php

namespace App\Services;

use Illuminate\Http\JsonResponse;
use RuntimeException;

/** Stock or prices changed between the bag preview and "Place order". */
class CartChangedException extends RuntimeException
{
    public function __construct(public array $quote)
    {
        parent::__construct('Cart changed');
    }

    public function render(): JsonResponse
    {
        return response()->json([
            'message' => __('messages.cart_changed'),
            'code' => 'CART_CHANGED',
            'quote' => CartPricer::public($this->quote),
        ], 409);
    }
}
