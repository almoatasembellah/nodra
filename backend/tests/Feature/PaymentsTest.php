<?php

namespace Tests\Feature;

use App\Mail\NewOrderMail;
use App\Mail\OrderPlacedMail;
use App\Mail\OrderStatusMail;
use App\Models\Governorate;
use App\Models\Order;
use App\Models\Payment;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\Setting;
use App\Models\User;
use App\Payments\FakeGateway;
use App\Payments\PaymobHmac;
use App\Services\PaymentService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class PaymentsTest extends TestCase
{
    use RefreshDatabase;

    protected bool $seed = true;

    private ProductVariant $variant;

    protected function setUp(): void
    {
        parent::setUp();
        config(['services.paymob.driver' => 'fake']);
        $this->withoutDefer(); // run "after response" emails immediately
        Mail::fake();
        Setting::put('notify_emails', 'bellah.team@nodra.test');
        $p = Product::create(['name_ar' => 'فستان', 'name_en' => 'Dress', 'slug' => 'dress', 'price' => 1000, 'status' => 'active']);
        $this->variant = $p->variants()->create(['stock' => 3]);
    }

    private function place(string $method = 'card', array $over = []): array
    {
        $res = $this->withHeaders(['Origin' => 'http://localhost:5173', 'Accept' => 'application/json'])->postJson('/api/v1/checkout', array_merge([
            'items' => [['variant_id' => $this->variant->id, 'quantity' => 1]],
            'customer_name' => 'Al-Mutasim Bellah', 'phone' => '01012345678', 'email' => 'bellah.buyer@nodra.test',
            'governorate_id' => Governorate::where('name_en', 'Cairo')->value('id'), 'city' => 'مدينة نصر', 'address' => '12 شارع عباس العقاد، الدور 3',
            'payment_method' => $method,
        ], $over));
        $res->assertCreated();

        return [$res, Order::latest('id')->first()];
    }

    /** A Paymob-shaped transaction for a payment (nested, like the server callback). */
    private function tx(Payment $p, bool $success = true, ?int $cents = null, string $id = '777001'): array
    {
        return [
            'id' => $id, 'pending' => false, 'amount_cents' => $cents ?? $p->amount_cents, 'success' => $success,
            'is_auth' => false, 'is_capture' => false, 'is_standalone_payment' => true, 'is_voided' => false, 'is_refunded' => false,
            'is_3d_secure' => true, 'integration_id' => 123, 'has_parent_transaction' => false, 'created_at' => '2026-11-25T10:00:00',
            'currency' => 'EGP', 'error_occured' => false, 'owner' => 1,
            'order' => ['id' => 555, 'merchant_order_id' => $p->reference],
            'source_data' => ['pan' => '2346', 'sub_type' => 'MasterCard', 'type' => 'card'],
        ];
    }

    private function webhook(array $tx, ?string $hmac = null)
    {
        return $this->postJson('/api/v1/payments/paymob/webhook?hmac='.($hmac ?? PaymobHmac::sign($tx, FakeGateway::SECRET)), ['type' => 'TRANSACTION', 'obj' => $tx]);
    }

    public function test_checkout_config_follows_settings(): void
    {
        $this->getJson('/api/v1/checkout/config')->assertOk()->assertJsonPath('data.payment_methods', ['cod', 'card', 'wallet']);
        Setting::put('online_enabled', '0');
        $this->getJson('/api/v1/checkout/config')->assertJsonPath('data.payment_methods', ['cod']);
        // a disabled method can't be forced through the API
        $this->withHeaders(['Origin' => 'http://localhost:5173'])->postJson('/api/v1/checkout', [
            'items' => [['variant_id' => $this->variant->id, 'quantity' => 1]], 'customer_name' => 'Al-Mutasim Bellah', 'phone' => '01012345678',
            'governorate_id' => Governorate::first()->id, 'city' => 'x x', 'address' => '12 شارع عباس العقاد', 'payment_method' => 'card',
        ])->assertStatus(422)->assertJsonValidationErrors('payment_method');
    }

    public function test_card_order_reserves_stock_then_paid_callback_makes_it_a_new_order(): void
    {
        [$res, $order] = $this->place('card');
        $res->assertJsonPath('data.status', 'awaiting_payment')->assertJsonPath('data.can_pay', true);
        $this->assertStringContainsString('/payments/fake?', $res->json('payment.redirect_url'));
        $this->assertSame(2, $this->variant->fresh()->stock); // reserved
        Mail::assertNothingSent(); // no "order placed" before payment

        $payment = $order->payments()->first();
        $this->assertSame(106000, $payment->amount_cents); // 1000 + 60 Cairo shipping

        $this->webhook($this->tx($payment))->assertOk();
        $order->refresh();
        $this->assertSame('pending', $order->status);
        $this->assertSame('paid', $order->payment_status);
        $this->assertNotNull($order->paid_at);
        $this->assertSame('paid', $payment->fresh()->status);
        $this->assertSame('2346', $payment->fresh()->card_last4);
        Mail::assertSent(OrderPlacedMail::class, fn ($m) => $m->hasTo('bellah.buyer@nodra.test'));
        Mail::assertSent(NewOrderMail::class, fn ($m) => $m->hasTo('bellah.team@nodra.test'));

        // the same callback again (Paymob retries / browser return) changes nothing
        $this->webhook($this->tx($payment))->assertOk();
        $this->assertCount(2, $order->fresh()->history); // awaiting_payment, pending
        Mail::assertSent(OrderPlacedMail::class, 1);
    }

    public function test_bad_hmac_and_wrong_amount_are_refused(): void
    {
        [, $order] = $this->place('card');
        $payment = $order->payments()->first();

        $this->webhook($this->tx($payment), str_repeat('a', 128))->assertStatus(400);
        $tampered = $this->tx($payment);
        $signed = PaymobHmac::sign($tampered, FakeGateway::SECRET);
        $tampered['amount_cents'] = 100; // changed after signing
        $this->webhook($tampered, $signed)->assertStatus(400);
        $this->assertSame('awaiting_payment', $order->fresh()->status);

        // correctly signed but for less money → failed, never paid
        $this->webhook($this->tx($payment, true, 100))->assertOk();
        $this->assertSame('failed', $payment->fresh()->status);
        $this->assertSame('awaiting_payment', $order->fresh()->status);
        $this->assertSame('failed', $order->fresh()->payment_status);
    }

    public function test_declined_card_can_retry_with_a_new_payment(): void
    {
        [$res, $order] = $this->place('card');
        $token = $res->json('token');
        $this->webhook($this->tx($order->payments()->first(), false))->assertOk();

        $this->getJson("/api/v1/orders/{$order->number}?token={$token}")->assertJsonPath('data.can_pay', true)->assertJsonPath('data.payment_status', 'failed');
        $this->postJson("/api/v1/orders/{$order->number}/pay", ['token' => $token])->assertOk()->assertJsonStructure(['redirect_url']);
        $this->postJson("/api/v1/orders/{$order->number}/pay", ['token' => 'nope'])->assertNotFound();
        $this->assertSame(2, $order->payments()->count());

        $this->webhook($this->tx($order->payments()->first(), true, null, '777002'))->assertOk();
        $this->assertSame('pending', $order->fresh()->status);
    }

    public function test_browser_return_redirects_to_the_order_page_only_when_signed(): void
    {
        config(['nodra.frontend_url' => 'http://localhost:5173', 'sanctum.stateful' => []]);
        [, $order] = $this->place('card');
        $payment = $order->payments()->first();
        $flat = ['id' => '777003', 'pending' => 'false', 'amount_cents' => (string) $payment->amount_cents, 'success' => 'true',
            'is_auth' => 'false', 'is_capture' => 'false', 'is_standalone_payment' => 'true', 'is_voided' => 'false', 'is_refunded' => 'false',
            'is_3d_secure' => 'true', 'integration_id' => '123', 'has_parent_transaction' => 'false', 'created_at' => '2026-11-25T10:00:00',
            'currency' => 'EGP', 'error_occured' => 'false', 'owner' => '1', 'order' => '555', 'merchant_order_id' => $payment->reference,
            'source_data.pan' => '2346', 'source_data.sub_type' => 'MasterCard', 'source_data.type' => 'card'];

        $this->get('/payments/paymob/return?'.http_build_query($flat + ['hmac' => 'bad']))->assertRedirect('http://localhost:5173/?payment=unknown');
        $this->get('/payments/paymob/return?'.http_build_query($flat + ['hmac' => PaymobHmac::sign($flat, FakeGateway::SECRET)]))
            ->assertRedirect("http://localhost:5173/order/{$order->number}?token={$order->access_token}&payment=success");
        $this->assertSame('pending', $order->fresh()->status);

        // a trusted LAN host (phone on the shop Wi-Fi) comes back to the same host; an unknown host doesn't
        config(['sanctum.stateful' => ['192.168.100.83:5173']]);
        $q = http_build_query($flat + ['hmac' => PaymobHmac::sign($flat, FakeGateway::SECRET)]);
        $this->get('http://192.168.100.83:5173/payments/paymob/return?'.$q)->assertRedirect("http://192.168.100.83:5173/order/{$order->number}?token={$order->access_token}&payment=success");
        $this->get('http://evil.example/payments/paymob/return?'.$q)->assertRedirect("http://localhost:5173/order/{$order->number}?token={$order->access_token}&payment=success");
    }

    public function test_local_fake_gateway_page_and_complete(): void
    {
        [$res, $order] = $this->place('wallet');
        $this->get($res->json('payment.redirect_url'))->assertOk()->assertSee('LOCAL TEST', false);
        $this->get('/payments/fake?reference='.$order->payments()->first()->reference)->assertForbidden(); // unsigned link

        $this->post('/payments/fake/complete', ['reference' => $order->payments()->first()->reference, 'outcome' => 'pay'])->assertRedirect();
        $this->assertSame('paid', $order->fresh()->payment_status);
        $this->assertSame('1010', $order->payments()->first()->card_last4);
    }

    public function test_unpaid_orders_expire_and_late_payment_needs_refund(): void
    {
        [, $order] = $this->place('card');
        $payment = $order->payments()->first();
        $this->travel(31)->minutes();
        $this->artisan('orders:expire-unpaid')->assertSuccessful();

        $order->refresh();
        $this->assertSame('cancelled', $order->status);
        $this->assertSame('failed', $order->payment_status);
        $this->assertSame(3, $this->variant->fresh()->stock); // back in stock
        Mail::assertNotSent(OrderStatusMail::class); // nobody emailed about a dropped unpaid order

        // Paymob confirms the payment late → the money must go back
        $this->webhook($this->tx($payment))->assertOk();
        $order->refresh();
        $this->assertSame('cancelled', $order->status);
        $this->assertSame('refund_pending', $order->payment_status);

        $admin = User::where('email', 'almutasim.bellah@nodra.test')->first();
        $this->actingAs($admin, 'sanctum')->postJson("/api/v1/admin/orders/{$order->id}/refunded")->assertOk()->assertJsonPath('data.payment_status', 'refunded');
        $this->actingAs($admin, 'sanctum')->postJson("/api/v1/admin/orders/{$order->id}/refunded")->assertStatus(422);
    }

    public function test_cancelling_a_paid_online_order_marks_refund_pending(): void
    {
        [, $order] = $this->place('card');
        $this->webhook($this->tx($order->payments()->first()))->assertOk();
        $admin = User::where('email', 'almutasim.bellah@nodra.test')->first();
        $this->actingAs($admin, 'sanctum')->postJson("/api/v1/admin/orders/{$order->id}/status", ['status' => 'cancelled'])
            ->assertOk()->assertJsonPath('data.payment_status', 'refund_pending')->assertJsonPath('data.payments.0.status', 'paid');
        Mail::assertSent(OrderStatusMail::class, fn ($m) => $m->status === 'cancelled');
    }

    public function test_cod_emails_and_status_emails(): void
    {
        [, $order] = $this->place('cod');
        $this->assertSame('pending', $order->status);
        Mail::assertSent(OrderPlacedMail::class, 1);
        Mail::assertSent(NewOrderMail::class, 1);

        $admin = User::where('email', 'almutasim.bellah@nodra.test')->first();
        $this->actingAs($admin, 'sanctum')->postJson("/api/v1/admin/orders/{$order->id}/status", ['status' => 'confirmed'])->assertOk();
        Mail::assertSent(OrderStatusMail::class, fn ($m) => $m->status === 'confirmed' && $m->hasTo('bellah.buyer@nodra.test'));

        // the mail renders in Arabic with the order details
        $html = (new OrderStatusMail($order->fresh('items'), 'confirmed'))->locale('ar')->render();
        $this->assertStringContainsString('طلبك اتأكد', $html);
        $this->assertStringContainsString($order->number, $html);
        $this->assertStringContainsString('dir="rtl"', $html);
        $en = (new OrderPlacedMail($order->fresh('items')))->locale('en')->render();
        $this->assertStringContainsString('Thank you, your order is in!', $en);
    }

    public function test_no_email_no_customer_mail_but_team_still_alerted(): void
    {
        $this->place('cod', ['email' => null]);
        Mail::assertNotSent(OrderPlacedMail::class);
        Mail::assertSent(NewOrderMail::class, 1);
    }

    public function test_real_paymob_gateway_builds_the_intention(): void
    {
        config(['services.paymob' => array_merge(config('services.paymob'), [
            'driver' => 'paymob', 'secret_key' => 'sk_test_x', 'public_key' => 'pk_test_y', 'hmac_secret' => 'h',
            'card_integration_id' => '111', 'wallet_integration_id' => null,
        ])]);
        Http::fake(['accept.paymob.com/*' => Http::sequence()
            ->push(['id' => 'pi_123', 'client_secret' => 'cs_abc', 'intention_order_id' => 999], 201)
            ->push(['detail' => 'nope'], 500)]);

        $this->assertSame(['cod', 'card'], app(PaymentService::class)->availableMethods()); // no wallet id → no wallet
        [$res, $order] = $this->place('card');
        $this->assertSame('https://accept.paymob.com/unifiedcheckout/?publicKey=pk_test_y&clientSecret=cs_abc', $res->json('payment.redirect_url'));

        Http::assertSent(fn ($req) => $req->hasHeader('Authorization', 'Token sk_test_x')
            && $req['amount'] === 106000 && $req['currency'] === 'EGP' && $req['payment_methods'] === [111]
            && $req['items'][0]['amount'] === 106000 && $req['billing_data']['phone_number'] === '+201012345678'
            && $req['special_reference'] === $order->payments()->first()->reference
            && str_ends_with($req['notification_url'], '/api/v1/payments/paymob/webhook'));
        $this->assertSame('999', $order->payments()->first()->provider_order_id);

        // Paymob down (2nd response) → order kept, error reported, she can retry from the order page
        [$res2, $order2] = $this->place('card', ['phone' => '01112345678']);
        $res2->assertJsonPath('payment.redirect_url', null);
        $this->assertNotNull($res2->json('payment.error'));
        $this->assertSame('awaiting_payment', $order2->status);
    }
}
