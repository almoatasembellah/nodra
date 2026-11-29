<?php

namespace App\Payments;

use App\Models\Order;
use App\Models\Payment;
use Illuminate\Support\Facades\URL;

/**
 * LOCAL DEVELOPMENT ONLY: stands in for Paymob so the whole flow (redirect →
 * pay/decline → signed callback → return) can be tried without real keys.
 * It refuses to exist outside the local/testing environments.
 */
class FakeGateway implements Gateway
{
    public const SECRET = 'nodra-local-fake-hmac-secret';

    public function __construct()
    {
        if (! app()->environment(['local', 'testing'])) {
            throw new \LogicException('The fake payment gateway is only available locally.');
        }
    }

    public function name(): string
    {
        return 'fake';
    }

    public function supports(string $method): bool
    {
        return in_array($method, ['card', 'wallet'], true);
    }

    public function hmacSecret(): ?string
    {
        return self::SECRET;
    }

    public function createIntention(Order $order, Payment $payment): array
    {
        return [
            // signed so nobody can forge a fake-pay link for someone else's payment
            'redirect_url' => URL::temporarySignedRoute('payments.fake', now()->addHour(), ['reference' => $payment->reference]),
            'intention_id' => 'fake_'.$payment->reference,
            'provider_order_id' => (string) (900000 + $payment->id),
        ];
    }
}
