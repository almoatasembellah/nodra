<?php

namespace Tests\Feature;

use App\Models\Color;
use App\Models\Coupon;
use App\Models\Governorate;
use App\Models\Order;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\Setting;
use App\Models\Size;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CheckoutTest extends TestCase
{
    use RefreshDatabase;

    protected bool $seed = true; // governorates + roles

    private Governorate $cairo;

    private ProductVariant $blackS;

    private ProductVariant $blackM;

    private ProductVariant $last;

    protected function setUp(): void
    {
        parent::setUp();
        $this->cairo = Governorate::where('name_en', 'Cairo')->firstOrFail();
        $this->cairo->update(['shipping_fee' => 60]);
        $black = Color::create(['name_ar' => 'أسود', 'name_en' => 'Black', 'hex' => '#000000']);
        $s = Size::create(['name' => 'S']);
        $m = Size::create(['name' => 'M']);

        $dress = Product::create(['name_ar' => 'فستان', 'name_en' => 'Dress', 'slug' => 'dress', 'price' => 1000, 'status' => 'active']);
        $this->blackS = $dress->variants()->create(['color_id' => $black->id, 'size_id' => $s->id, 'stock' => 5, 'sku' => 'D-S']);
        $this->blackM = $dress->variants()->create(['color_id' => $black->id, 'size_id' => $m->id, 'stock' => 3, 'price_override' => 1100]);
        $scarf = Product::create(['name_ar' => 'شال', 'name_en' => 'Scarf', 'slug' => 'scarf', 'price' => 300, 'status' => 'active']);
        $this->last = $scarf->variants()->create(['stock' => 1]);
    }

    private function spa(): static
    {
        return $this->withHeaders(['Origin' => 'http://localhost:5173', 'Accept' => 'application/json']);
    }

    private function orderPayload(array $over = []): array
    {
        return array_merge([
            'items' => [['variant_id' => $this->blackS->id, 'quantity' => 2]],
            'customer_name' => 'Al-Mutasim Bellah',
            'phone' => '01012345678',
            'governorate_id' => $this->cairo->id,
            'city' => 'مدينة نصر',
            'address' => '12 شارع عباس العقاد، الدور 3',
        ], $over);
    }

    public function test_quote_prices_from_database_and_caps_to_stock(): void
    {
        $res = $this->postJson('/api/v1/cart/quote', [
            'items' => [
                ['variant_id' => $this->blackS->id, 'quantity' => 1, 'price' => 1], // client price ignored
                ['variant_id' => $this->blackS->id, 'quantity' => 1],                // merged → 2
                ['variant_id' => $this->blackM->id, 'quantity' => 9],                // only 3 in stock
                ['variant_id' => 999999, 'quantity' => 1],                           // doesn't exist
            ],
            'governorate_id' => $this->cairo->id,
        ])->assertOk();

        $lines = collect($res->json('data.lines'))->keyBy('variant_id');
        $this->assertSame(2, $lines[$this->blackS->id]['quantity']);
        $this->assertSame(3, $lines[$this->blackM->id]['quantity']);
        $this->assertSame('reduced', $lines[$this->blackM->id]['issue']);
        $this->assertEquals(1100, $lines[$this->blackM->id]['unit_price']);
        $this->assertSame('unavailable', $lines[999999]['issue']);
        $res->assertJsonPath('data.subtotal', 5300)   // 2×1000 + 3×1100
            ->assertJsonPath('data.shipping', 60)
            ->assertJsonPath('data.total', 5360)
            ->assertJsonPath('data.has_issues', true)
            ->assertJsonMissingPath('data.lines.0.sku');
    }

    public function test_free_shipping_threshold_and_coupons(): void
    {
        Setting::put('free_shipping_threshold', 2000);
        $items = [['variant_id' => $this->blackS->id, 'quantity' => 2]]; // 2000

        $this->postJson('/api/v1/cart/quote', ['items' => $items, 'governorate_id' => $this->cairo->id])
            ->assertJsonPath('data.shipping', 0)->assertJsonPath('data.free_shipping.applied', true);

        Coupon::create(['code' => 'bellah10', 'type' => 'percent', 'value' => 10, 'max_discount' => 150]);
        // 10% of 2000 = 200, capped at 150 → 1850 < 2000 so shipping is charged again
        $this->postJson('/api/v1/cart/quote', ['items' => $items, 'governorate_id' => $this->cairo->id, 'coupon' => ' Bellah10 '])
            ->assertJsonPath('data.coupon.applied', true)->assertJsonPath('data.discount', 150)
            ->assertJsonPath('data.shipping', 60)->assertJsonPath('data.total', 1910)
            ->assertJsonPath('data.free_shipping.remaining', 150);

        Coupon::create(['code' => 'SHIPFREE', 'type' => 'free_shipping']);
        $this->postJson('/api/v1/cart/quote', ['items' => [['variant_id' => $this->last->id, 'quantity' => 1]], 'governorate_id' => $this->cairo->id, 'coupon' => 'shipfree'])
            ->assertJsonPath('data.shipping', 0)->assertJsonPath('data.total', 300);

        Coupon::create(['code' => 'BIG', 'type' => 'fixed', 'value' => 500, 'min_subtotal' => 1500]);
        $this->withHeader('X-Locale', 'en')->postJson('/api/v1/cart/quote', ['items' => [['variant_id' => $this->last->id, 'quantity' => 1]], 'coupon' => 'BIG'])
            ->assertJsonPath('data.coupon.applied', false)->assertJsonPath('data.coupon.reason', 'min_subtotal')
            ->assertJsonPath('data.coupon.message', 'This code needs a subtotal of at least EGP 1,500.');

        Coupon::create(['code' => 'OLD', 'type' => 'fixed', 'value' => 50, 'ends_at' => now()->subDay()]);
        Coupon::create(['code' => 'SOON', 'type' => 'fixed', 'value' => 50, 'starts_at' => now()->addDay()]);
        Coupon::create(['code' => 'OFF', 'type' => 'fixed', 'value' => 50, 'is_active' => false]);
        foreach (['OLD' => 'expired', 'SOON' => 'not_started', 'OFF' => 'invalid', 'NOPE' => 'invalid'] as $code => $reason) {
            $this->postJson('/api/v1/cart/quote', ['items' => $items, 'coupon' => $code])->assertJsonPath('data.coupon.reason', $reason);
        }
        // a fixed discount never goes below zero
        Coupon::create(['code' => 'HUGE', 'type' => 'fixed', 'value' => 99999]);
        $this->postJson('/api/v1/cart/quote', ['items' => $items, 'coupon' => 'HUGE'])->assertJsonPath('data.discount', 2000)->assertJsonPath('data.total', 0);
    }

    public function test_guest_places_order_stock_is_taken_and_private_link_works(): void
    {
        $res = $this->spa()->postJson('/api/v1/checkout', $this->orderPayload([
            'phone' => '+20 ١٠١ ٢٣٤ ٥٦٧٨', // Arabic digits and +20 are normalised
            'expected_total' => 2060,
        ]))->assertCreated()
            ->assertJsonPath('data.status', 'pending')
            ->assertJsonPath('data.total', 2060)
            ->assertJsonPath('data.phone', '01012345678')
            ->assertJsonPath('data.items.0.size', 'S');
        $token = $res->json('token');
        $number = $res->json('data.number');
        $this->assertSame('ND-'.(10000 + Order::firstOrFail()->id), $number);

        $this->assertSame(3, $this->blackS->fresh()->stock);
        $order = Order::firstOrFail();
        $this->assertSame('Al-Mutasim Bellah', $order->customer_name);
        $this->assertSame('القاهرة', $order->governorate_name);
        $this->assertCount(1, $order->history);

        $this->getJson("/api/v1/orders/{$number}?token={$token}")->assertOk()->assertJsonPath('data.can_cancel', true)->assertJsonMissingPath('data.admin_note');
        $this->getJson("/api/v1/orders/{$number}?token=wrong")->assertNotFound();
        $this->getJson("/api/v1/orders/{$number}")->assertNotFound();
    }

    public function test_customer_cancels_pending_order_and_stock_returns(): void
    {
        Coupon::create(['code' => 'TEN', 'type' => 'fixed', 'value' => 10]);
        $res = $this->spa()->postJson('/api/v1/checkout', $this->orderPayload(['coupon' => 'TEN']))->assertCreated();
        [$token, $number] = [$res->json('token'), $res->json('data.number')];
        $this->assertSame(1, Coupon::first()->used_count);

        $this->postJson("/api/v1/orders/{$number}/cancel", ['token' => $token])->assertOk()->assertJsonPath('data.status', 'cancelled')->assertJsonPath('data.can_cancel', false);
        $this->assertSame(5, $this->blackS->fresh()->stock);
        $this->assertSame(0, Coupon::first()->used_count);
        $this->postJson("/api/v1/orders/{$number}/cancel", ['token' => $token])->assertStatus(422)->assertJsonPath('code', 'CANNOT_CANCEL');
    }

    public function test_signed_in_customer_sees_own_orders_only(): void
    {
        $user = User::factory()->create(['name' => 'Al-Mutasim Bellah', 'email' => 'bellah.buyer@nodra.test']);
        $guest = $this->spa()->postJson('/api/v1/checkout', $this->orderPayload(['phone' => '01112345678']))->assertCreated()->json('data.number'); // someone else
        $mine = $this->actingAs($user)->spa()->postJson('/api/v1/checkout', $this->orderPayload())->assertCreated()->json('data.number');

        $this->actingAs($user)->getJson('/api/v1/account/orders')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.number', $mine);
        $this->actingAs($user)->getJson("/api/v1/orders/{$mine}")->assertOk(); // owner needs no token
        $this->actingAs($user)->getJson("/api/v1/orders/{$guest}")->assertNotFound();
        $this->actingAs($user)->getJson('/api/v1/account/last-address')->assertJsonPath('data.city', 'مدينة نصر');
        $this->assertSame('bellah.buyer@nodra.test', Order::where('number', $mine)->value('email'));
    }

    public function test_cart_changed_and_no_overselling(): void
    {
        // the last scarf: first order takes it, the second gets CART_CHANGED
        $this->spa()->postJson('/api/v1/checkout', $this->orderPayload(['items' => [['variant_id' => $this->last->id, 'quantity' => 1]]]))->assertCreated();
        $this->spa()->postJson('/api/v1/checkout', $this->orderPayload(['phone' => '01112345678', 'items' => [['variant_id' => $this->last->id, 'quantity' => 1]]]))
            ->assertStatus(409)->assertJsonPath('code', 'CART_CHANGED')->assertJsonPath('quote.lines.0.issue', 'sold_out');
        $this->assertSame(0, $this->last->fresh()->stock);

        // price changed after the shopper saw the total
        Product::where('slug', 'dress')->update(['price' => 1200]);
        $this->spa()->postJson('/api/v1/checkout', $this->orderPayload(['phone' => '01212345678', 'expected_total' => 2060]))
            ->assertStatus(409)->assertJsonPath('code', 'CART_CHANGED');

        // a coupon that stopped working is reported, not silently dropped
        $this->spa()->postJson('/api/v1/checkout', $this->orderPayload(['phone' => '01512345678', 'coupon' => 'GONE']))
            ->assertStatus(422)->assertJsonValidationErrors('coupon');
        $this->assertSame(1, Order::count());
    }

    public function test_checkout_validation_messages(): void
    {
        $this->spa()->withHeader('X-Locale', 'ar')->postJson('/api/v1/checkout', $this->orderPayload([
            'phone' => '123', 'address' => 'قصير', 'alt_phone' => '01012345678', 'items' => [],
        ]))->assertStatus(422)->assertJsonValidationErrors(['phone', 'address', 'items'])
            ->assertJsonPath('errors.address.0', 'اكتبي العنوان بالتفصيل (الشارع، رقم العمارة، الدور).');

        // per-customer coupon limit is checked by phone number
        Coupon::create(['code' => 'ONCE', 'type' => 'fixed', 'value' => 10, 'per_customer_limit' => 1]);
        $this->spa()->postJson('/api/v1/checkout', $this->orderPayload(['coupon' => 'ONCE', 'items' => [['variant_id' => $this->blackS->id, 'quantity' => 1]]]))->assertCreated();
        $this->spa()->postJson('/api/v1/checkout', $this->orderPayload(['coupon' => 'ONCE', 'items' => [['variant_id' => $this->blackS->id, 'quantity' => 1]]]))
            ->assertStatus(422)->assertJsonValidationErrors('coupon');
    }
}
