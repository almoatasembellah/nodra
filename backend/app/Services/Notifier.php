<?php

namespace App\Services;

use App\Mail\NewOrderMail;
use App\Mail\OrderPlacedMail;
use App\Mail\OrderStatusMail;
use App\Models\Order;
use App\Models\Setting;
use App\Support\OrderStatus;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Throwable;

use function Illuminate\Support\defer;

/**
 * Order emails. Sent AFTER the response (and only after the DB commit),
 * so a slow or broken mail server never slows down or breaks checkout.
 * Failures are logged, never shown to the shopper.
 */
class Notifier
{
    /** Statuses the customer hears about by email. */
    private const CUSTOMER_STATUSES = [OrderStatus::CONFIRMED, OrderStatus::SHIPPED, OrderStatus::DELIVERED, OrderStatus::CANCELLED];

    public function orderPlaced(Order $order): void
    {
        $id = $order->id;
        $this->later(function () use ($id) {
            $order = Order::with('items')->find($id);
            if (! $order) {
                return;
            }
            if ($order->email) {
                Mail::to($order->email)->locale($order->locale ?: 'ar')->send(new OrderPlacedMail($order));
            }
            foreach (self::teamEmails() as $to) {
                Mail::to($to)->locale('ar')->send(new NewOrderMail($order));
            }
        });
    }

    public function statusChanged(Order $order, string $from, string $to): void
    {
        // A paid online order becomes a normal new order: that's the "order placed" moment
        if ($from === OrderStatus::AWAITING_PAYMENT && $to === OrderStatus::PENDING) {
            $this->orderPlaced($order);

            return;
        }
        // Nobody needs an email for an unpaid online order that expired / was dropped
        if ($from === OrderStatus::AWAITING_PAYMENT) {
            return;
        }
        if (! in_array($to, self::CUSTOMER_STATUSES, true) || ! $order->email) {
            return;
        }
        $id = $order->id;
        $this->later(function () use ($id, $to) {
            $order = Order::with('items')->find($id);
            if ($order?->email) {
                Mail::to($order->email)->locale($order->locale ?: 'ar')->send(new OrderStatusMail($order, $to));
            }
        });
    }

    /** @return list<string> */
    public static function teamEmails(): array
    {
        $raw = (string) (Setting::get('notify_emails') ?: config('nodra.notify_emails'));

        return collect(preg_split('/[\s,;]+/', $raw))
            ->filter(fn ($e) => filter_var($e, FILTER_VALIDATE_EMAIL))
            ->unique()->values()->all();
    }

    private function later(callable $send): void
    {
        DB::afterCommit(function () use ($send) {
            defer(function () use ($send) {
                try {
                    $send();
                } catch (Throwable $e) {
                    Log::error('Order email failed: '.$e->getMessage());
                }
            });
        });
    }
}
