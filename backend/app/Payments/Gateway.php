<?php

namespace App\Payments;

use App\Models\Order;
use App\Models\Payment;

interface Gateway
{
    public function name(): string;

    /** Is everything needed for this method configured? */
    public function supports(string $method): bool;

    /**
     * Start a payment for the order and return where to send the shopper.
     *
     * @return array{redirect_url: string, intention_id: ?string, provider_order_id: ?string}
     */
    public function createIntention(Order $order, Payment $payment): array;

    public function hmacSecret(): ?string;
}
