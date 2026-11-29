<?php

namespace App\Http\Controllers;

use App\Models\Payment;
use App\Payments\FakeGateway;
use App\Payments\PaymobHmac;
use App\Services\PaymentService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\View\View;

class PaymentController extends Controller
{
    public function __construct(private PaymentService $payments) {}

    /** Paymob → server callback (POST JSON {type, obj}, ?hmac=…). */
    public function webhook(Request $request): JsonResponse
    {
        $obj = $request->input('obj');
        if (! is_array($obj)) {
            return response()->json(['ok' => false], 400);
        }
        $res = $this->payments->handle($obj, $request->query('hmac'));

        return response()->json(['ok' => $res['ok']], $res['ok'] ? 200 : 400);
    }

    /** Paymob → the shopper's browser comes back here (GET, flat query + hmac). */
    public function return(Request $request): RedirectResponse
    {
        // Back to the address she shopped on (e.g. a phone on the shop Wi-Fi), but only a trusted one
        $host = $request->getHttpHost();
        $front = in_array($host, (array) config('sanctum.stateful'), true)
            ? $request->getSchemeAndHttpHost()
            : rtrim(config('nodra.frontend_url'), '/');
        $tx = $request->query();
        $res = $this->payments->handle($tx, $request->query('hmac'));

        // Only a correctly signed return may open the order page (the link carries the private token)
        if (! $res['ok'] || ! $res['order']) {
            return redirect()->away($front.'/?payment=unknown');
        }

        return redirect()->away($front.'/order/'.$res['order']->number.'?token='.$res['order']->access_token
            .'&payment='.($res['paid'] ? 'success' : 'failed'));
    }

    // ── Local test gateway (registered only when PAYMOB_DRIVER=fake in local/testing) ──

    public function fakePage(Request $request): View
    {
        $payment = Payment::with('order')->where('reference', $request->query('reference'))->firstOrFail();

        return view('payments.fake', ['payment' => $payment]);
    }

    public function fakeComplete(Request $request): RedirectResponse
    {
        $data = $request->validate(['reference' => ['required', 'string'], 'outcome' => ['required', 'in:pay,decline']]);
        $payment = Payment::where('reference', $data['reference'])->firstOrFail();
        $ok = $data['outcome'] === 'pay';

        // Same flat shape Paymob uses on the browser redirect
        $tx = [
            'id' => (string) random_int(10_000_000, 99_999_999),
            'pending' => 'false',
            'amount_cents' => (string) $payment->amount_cents,
            'success' => $ok ? 'true' : 'false',
            'is_auth' => 'false', 'is_capture' => 'false', 'is_standalone_payment' => 'true',
            'is_voided' => 'false', 'is_refunded' => 'false', 'is_3d_secure' => 'true',
            'integration_id' => '0', 'has_parent_transaction' => 'false',
            'order' => $payment->provider_order_id, 'merchant_order_id' => $payment->reference,
            'created_at' => now()->toIso8601String(), 'currency' => 'EGP', 'error_occured' => 'false', 'owner' => '0',
            'source_data.pan' => $payment->method === 'wallet' ? '01010101010' : '2346', 'source_data.sub_type' => $payment->method === 'wallet' ? 'Wallet' : 'MasterCard',
            'source_data.type' => $payment->method === 'wallet' ? 'wallet' : 'card',
            'data.message' => $ok ? 'Approved' : 'Do not honour',
        ];
        // 1) the "server callback" (what Paymob would POST), 2) the browser return
        $this->payments->handle($tx, PaymobHmac::sign($tx, FakeGateway::SECRET));

        return redirect()->route('payments.return', $tx + ['hmac' => PaymobHmac::sign($tx, FakeGateway::SECRET)]);
    }
}
