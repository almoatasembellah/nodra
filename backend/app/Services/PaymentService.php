<?php

namespace App\Services;

use App\Models\Order;
use App\Models\Payment;
use App\Models\Setting;
use App\Payments\FakeGateway;
use App\Payments\Gateway;
use App\Payments\PaymobGateway;
use App\Payments\PaymobHmac;
use App\Support\OrderStatus;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Throwable;

class PaymentService
{
    public function __construct(private OrderService $orders) {}

    public function gateway(): Gateway
    {
        $cfg = config('services.paymob');

        return ($cfg['driver'] ?? 'paymob') === 'fake' && app()->environment(['local', 'testing'])
            ? new FakeGateway
            : new PaymobGateway($cfg);
    }

    /** Payment methods the checkout may offer right now. @return list<string> */
    public function availableMethods(): array
    {
        $methods = [];
        if (Setting::get('cod_enabled', '1') !== '0') {
            $methods[] = 'cod';
        }
        if (Setting::get('online_enabled', '1') !== '0') {
            $gw = $this->gateway();
            foreach (['card', 'wallet'] as $m) {
                if ($gw->supports($m)) {
                    $methods[] = $m;
                }
            }
        }

        return $methods;
    }

    /** Start (or retry) paying an online order. @return string where to send the shopper */
    public function start(Order $order): string
    {
        if (! $order->canPay()) {
            throw ValidationException::withMessages(['payment' => __('messages.cannot_pay')]);
        }

        $gw = $this->gateway();
        $payment = $order->payments()->create([
            'provider' => $gw->name(),
            'method' => $order->payment_method,
            'reference' => $order->number.'-'.Str::upper(Str::random(8)),
            'amount_cents' => (int) round(((float) $order->total) * 100),
            'currency' => 'EGP',
            'status' => 'initiated',
        ]);

        try {
            $res = $gw->createIntention($order, $payment);
        } catch (Throwable $e) {
            $payment->update(['status' => 'failed', 'failure_reason' => 'start: '.mb_substr($e->getMessage(), 0, 200)]);
            Log::error('Payment start failed', ['order' => $order->number, 'error' => $e->getMessage()]);
            throw ValidationException::withMessages(['payment' => __('messages.payment_start_failed')]);
        }

        $payment->update(['intention_id' => $res['intention_id'], 'provider_order_id' => $res['provider_order_id']]);

        return $res['redirect_url'];
    }

    /**
     * Handle a transaction from Paymob (server callback or browser redirect).
     * Safe to receive twice (callback + redirect, or Paymob retries).
     *
     * @return array{ok: bool, payment: ?Payment, order: ?Order, paid: bool}
     */
    public function handle(array $tx, ?string $hmac): array
    {
        if (! PaymobHmac::verify($tx, $hmac, $this->gateway()->hmacSecret())) {
            Log::warning('Payment callback with a bad HMAC', ['id' => $tx['id'] ?? null]);

            return ['ok' => false, 'payment' => null, 'order' => null, 'paid' => false];
        }

        $reference = data_get($tx, 'order.merchant_order_id') ?? ($tx['merchant_order_id'] ?? null);
        $providerOrder = is_array($tx['order'] ?? null) ? ($tx['order']['id'] ?? null) : ($tx['order'] ?? null);

        return DB::transaction(function () use ($tx, $reference, $providerOrder) {
            $payment = Payment::query()
                ->when($reference, fn ($q) => $q->where('reference', $reference), fn ($q) => $q->where('provider_order_id', (string) $providerOrder))
                ->lockForUpdate()->first();
            if (! $payment) {
                Log::warning('Payment callback for an unknown payment', ['reference' => $reference, 'order' => $providerOrder]);

                return ['ok' => false, 'payment' => null, 'order' => null, 'paid' => false];
            }
            $order = $payment->order()->lockForUpdate()->first();

            if ($payment->status === 'paid') {
                return ['ok' => true, 'payment' => $payment, 'order' => $order, 'paid' => true]; // already handled
            }

            $bool = fn ($v) => $v === true || $v === 'true' || $v === 1 || $v === '1';
            $amountOk = (int) ($tx['amount_cents'] ?? -1) === $payment->amount_cents;
            $success = $bool($tx['success'] ?? false) && ! $bool($tx['pending'] ?? false)
                && ! $bool($tx['is_voided'] ?? false) && ! $bool($tx['is_refunded'] ?? false) && $amountOk;

            // nested (callback JSON), dotted, or underscored (PHP query parsing) keys
            $src = fn (string $k) => (string) (data_get($tx, "source_data.$k") ?? $tx["source_data.$k"] ?? $tx["source_data_$k"] ?? '');
            $card = [
                'card_brand' => mb_substr($src('sub_type'), 0, 40) ?: null,
                'card_last4' => mb_substr($src('pan'), -4) ?: null,
            ];
            $payload = collect($tx)->except(['hmac'])->all();

            if (! $success) {
                if ($bool($tx['pending'] ?? false)) {
                    $payment->update(['payload' => $payload] + $card); // still processing: wait for the next callback

                    return ['ok' => true, 'payment' => $payment, 'order' => $order, 'paid' => false];
                }
                $payment->update([
                    'status' => 'failed',
                    'transaction_id' => $payment->transaction_id ?: (isset($tx['id']) ? (string) $tx['id'] : null),
                    'failure_reason' => $amountOk ? mb_substr((string) (data_get($tx, 'data.message') ?? 'declined'), 0, 250) : 'amount mismatch',
                    'payload' => $payload,
                ] + $card);
                if ($order->payment_status !== 'paid') {
                    $order->update(['payment_status' => 'failed']);
                }

                return ['ok' => true, 'payment' => $payment, 'order' => $order, 'paid' => false];
            }

            $payment->update(['status' => 'paid', 'transaction_id' => (string) ($tx['id'] ?? ''), 'paid_at' => now(), 'payload' => $payload] + $card);

            if ($order->status === OrderStatus::AWAITING_PAYMENT) {
                $order->update(['payment_status' => 'paid', 'paid_at' => now()]);
                $order = $this->orders->transition($order, OrderStatus::PENDING, null, __('messages.paid_online_note'), 'system');
            } else {
                // Paid after the order expired/was cancelled: the money must go back
                $order->update([
                    'payment_status' => 'refund_pending',
                    'paid_at' => now(),
                    'admin_note' => trim(($order->admin_note ? $order->admin_note."\n" : '').__('messages.paid_after_cancel_note')),
                ]);
                $order->history()->create(['from_status' => $order->status, 'to_status' => $order->status, 'note' => __('messages.paid_after_cancel_note'), 'by' => 'system']);
            }

            return ['ok' => true, 'payment' => $payment, 'order' => $order, 'paid' => true];
        });
    }

    /** Cancel online orders nobody paid in time (pieces go back to stock). */
    public function expireUnpaid(): int
    {
        $n = 0;
        Order::where('status', OrderStatus::AWAITING_PAYMENT)->where('payment_due_at', '<', now())
            ->orderBy('id')->each(function (Order $order) use (&$n) {
                try {
                    $this->orders->transition($order, OrderStatus::CANCELLED, null, __('messages.payment_expired_note'), 'system');
                    $n++;
                } catch (Throwable $e) {
                    Log::error('Expire unpaid order failed', ['order' => $order->number, 'error' => $e->getMessage()]);
                }
            });

        return $n;
    }
}
