<?php

namespace App\Payments;

use App\Models\Order;
use App\Models\Payment;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use RuntimeException;

/** Paymob Unified Checkout (Intention API): https://developers.paymob.com */
class PaymobGateway implements Gateway
{
    public function __construct(private array $cfg) {}

    public function name(): string
    {
        return 'paymob';
    }

    public function supports(string $method): bool
    {
        $base = $this->cfg['secret_key'] && $this->cfg['public_key'] && $this->cfg['hmac_secret'];

        return $base && match ($method) {
            'card' => (bool) $this->cfg['card_integration_id'],
            'wallet' => (bool) $this->cfg['wallet_integration_id'],
            default => false,
        };
    }

    public function hmacSecret(): ?string
    {
        return $this->cfg['hmac_secret'] ?: null;
    }

    public function createIntention(Order $order, Payment $payment): array
    {
        $integration = $payment->method === 'wallet' ? $this->cfg['wallet_integration_id'] : $this->cfg['card_integration_id'];
        [$first, $last] = array_pad(preg_split('/\s+/u', trim($order->customer_name), 2), 2, '');
        $email = $order->email ?: config('mail.from.address');

        $body = [
            'amount' => $payment->amount_cents,
            'currency' => 'EGP',
            'payment_methods' => [(int) $integration],
            // One line for the whole order: Paymob requires items to add up to "amount"
            'items' => [[
                'name' => 'Nodra order '.$order->number,
                'amount' => $payment->amount_cents,
                'description' => 'Order '.$order->number,
                'quantity' => 1,
            ]],
            'billing_data' => [
                'first_name' => $first ?: 'Customer',
                'last_name' => $last ?: 'Nodra',
                'phone_number' => '+2'.$order->phone,
                'email' => $email,
                'street' => mb_substr($order->address, 0, 200),
                'city' => $order->city,
                'state' => $order->governorate_name,
                'country' => 'EG',
                'apartment' => 'NA', 'floor' => 'NA', 'building' => 'NA',
            ],
            'customer' => ['first_name' => $first ?: 'Customer', 'last_name' => $last ?: 'Nodra', 'email' => $email],
            'special_reference' => $payment->reference,
            'notification_url' => rtrim(config('app.url'), '/').'/api/v1/payments/paymob/webhook',
            'redirection_url' => rtrim(config('app.url'), '/').'/payments/paymob/return',
            'expiration' => max(300, (int) config('services.paymob.payment_window_minutes', 30) * 60),
        ];

        $res = Http::withHeaders(['Authorization' => 'Token '.$this->cfg['secret_key']])
            ->acceptJson()->timeout(20)
            ->post(rtrim($this->cfg['base_url'], '/').'/v1/intention/', $body);

        if (! $res->successful() || ! $res->json('client_secret')) {
            Log::error('Paymob intention failed', ['status' => $res->status(), 'body' => mb_substr($res->body(), 0, 1000), 'order' => $order->number]);
            throw new RuntimeException('PAYMENT_PROVIDER_ERROR');
        }

        return [
            'redirect_url' => rtrim($this->cfg['base_url'], '/').'/unifiedcheckout/?publicKey='.urlencode($this->cfg['public_key']).'&clientSecret='.urlencode($res->json('client_secret')),
            'intention_id' => (string) $res->json('id'),
            'provider_order_id' => $res->json('intention_order_id') ? (string) $res->json('intention_order_id') : null,
        ];
    }
}
