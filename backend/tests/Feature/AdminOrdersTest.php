<?php

namespace Tests\Feature;

use App\Models\Coupon;
use App\Models\Governorate;
use App\Models\Order;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\Setting;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AdminOrdersTest extends TestCase
{
    use RefreshDatabase;

    protected bool $seed = true;

    private ProductVariant $variant;

    protected function setUp(): void
    {
        parent::setUp();
        $p = Product::create(['name_ar' => 'فستان', 'name_en' => 'Dress', 'slug' => 'dress', 'price' => 500, 'status' => 'active']);
        $this->variant = $p->variants()->create(['stock' => 10]);
    }

    private function admin(): User
    {
        return User::where('email', 'almutasim.bellah@nodra.test')->firstOrFail();
    }

    private function staff(array $perms): User
    {
        $u = User::factory()->create(['name' => 'Al-Mutasim Bellah (staff)']);
        $u->syncPermissions(['dashboard.view', ...$perms]);

        return $u->fresh();
    }

    private function placeOrder(string $phone = '01012345678', int $qty = 2): Order
    {
        $this->withHeaders(['Origin' => 'http://localhost:5173', 'Accept' => 'application/json'])->postJson('/api/v1/checkout', [
            'items' => [['variant_id' => $this->variant->id, 'quantity' => $qty]],
            'customer_name' => 'Al-Mutasim Bellah', 'phone' => $phone,
            'governorate_id' => Governorate::first()->id, 'city' => 'المعادي', 'address' => '5 شارع 9، الدور الأول',
        ])->assertCreated();

        return Order::latest('id')->first();
    }

    public function test_status_flow_restock_and_cod_paid(): void
    {
        $order = $this->placeOrder();
        $a = $this->admin();
        $this->assertSame(8, $this->variant->fresh()->stock);

        // can't jump from pending to delivered
        $this->actingAs($a, 'sanctum')->postJson("/api/v1/admin/orders/{$order->id}/status", ['status' => 'delivered'])->assertStatus(422);

        foreach (['confirmed', 'preparing', 'shipped'] as $s) {
            $this->actingAs($a, 'sanctum')->postJson("/api/v1/admin/orders/{$order->id}/status", ['status' => $s, 'note' => "to $s"])->assertOk()->assertJsonPath('data.status', $s);
        }
        $this->actingAs($a, 'sanctum')->postJson("/api/v1/admin/orders/{$order->id}/status", ['status' => 'delivered'])
            ->assertOk()->assertJsonPath('data.payment_status', 'paid')->assertJsonPath('data.next_statuses', ['returned']);
        $this->assertSame(8, $this->variant->fresh()->stock);

        $res = $this->actingAs($a, 'sanctum')->postJson("/api/v1/admin/orders/{$order->id}/status", ['status' => 'returned'])
            ->assertOk()->assertJsonPath('data.payment_status', 'refunded');
        $this->assertSame(10, $this->variant->fresh()->stock); // back in stock
        $this->assertCount(6, $res->json('data.history'));
        $this->assertSame('Al-Mutasim Bellah', $res->json('data.history.1.user'));
        // terminal
        $this->actingAs($a, 'sanctum')->postJson("/api/v1/admin/orders/{$order->id}/status", ['status' => 'confirmed'])->assertStatus(422);
    }

    public function test_permissions_and_list_filters(): void
    {
        $this->placeOrder('01012345678');
        $o2 = $this->placeOrder('01112345678', 1);
        $viewer = $this->staff(['orders.view']);

        $res = $this->actingAs($viewer, 'sanctum')->getJson('/api/v1/admin/orders')->assertOk();
        $res->assertJsonPath('meta.counts.pending', 2)->assertJsonCount(2, 'data');
        $this->actingAs($viewer, 'sanctum')->getJson('/api/v1/admin/orders?q=0111234')->assertJsonCount(1, 'data')->assertJsonPath('data.0.number', $o2->number);
        $this->actingAs($viewer, 'sanctum')->getJson('/api/v1/admin/orders?q='.$o2->number)->assertJsonCount(1, 'data');
        $this->actingAs($viewer, 'sanctum')->getJson("/api/v1/admin/orders/{$o2->id}")->assertOk()->assertJsonPath('data.orders_by_phone', 1);
        $this->actingAs($viewer, 'sanctum')->postJson("/api/v1/admin/orders/{$o2->id}/status", ['status' => 'confirmed'])->assertForbidden();
        $this->actingAs($viewer, 'sanctum')->getJson('/api/v1/admin/coupons')->assertForbidden();
        $this->actingAs($viewer, 'sanctum')->getJson('/api/v1/admin/shipping')->assertForbidden();
        $this->actingAs($viewer, 'sanctum')->getJson('/api/v1/admin/customers')->assertForbidden();
        $this->actingAs($viewer, 'sanctum')->getJson('/api/v1/admin/stats')->assertOk()->assertJsonPath('data.orders.pending', 2)->assertJsonMissingPath('data.stock');

        $manager = $this->staff(['orders.view', 'orders.manage']);
        $this->actingAs($manager, 'sanctum')->patchJson("/api/v1/admin/orders/{$o2->id}/note", ['admin_note' => 'اتصلت بيها — Al-Mutasim Bellah'])->assertOk()->assertJsonPath('data.admin_note', 'اتصلت بيها — Al-Mutasim Bellah');

        $customer = User::factory()->create();
        $this->actingAs($customer, 'sanctum')->getJson('/api/v1/admin/orders')->assertForbidden();
    }

    public function test_coupon_crud_validation(): void
    {
        $a = $this->admin();
        $this->actingAs($a, 'sanctum')->postJson('/api/v1/admin/coupons', ['code' => 'summer 10', 'type' => 'percent', 'value' => 10])->assertStatus(422); // space
        $this->actingAs($a, 'sanctum')->postJson('/api/v1/admin/coupons', ['code' => 'SUMMER', 'type' => 'percent', 'value' => 150])->assertStatus(422)->assertJsonValidationErrors('value');
        $this->actingAs($a, 'sanctum')->postJson('/api/v1/admin/coupons', ['code' => 'FIX', 'type' => 'fixed'])->assertStatus(422);
        $c = $this->actingAs($a, 'sanctum')->postJson('/api/v1/admin/coupons', ['code' => 'summer10', 'type' => 'percent', 'value' => 10, 'ends_at' => now()->addMonth()->toDateString()])
            ->assertCreated()->assertJsonPath('data.code', 'SUMMER10')->assertJsonPath('data.state', 'live')->json('data');
        $this->actingAs($a, 'sanctum')->postJson('/api/v1/admin/coupons', ['code' => 'SUMMER10', 'type' => 'fixed', 'value' => 5])->assertStatus(422);
        $this->actingAs($a, 'sanctum')->putJson("/api/v1/admin/coupons/{$c['id']}", ['code' => 'SUMMER10', 'type' => 'free_shipping', 'is_active' => false])
            ->assertOk()->assertJsonPath('data.state', 'off');
        $this->actingAs($a, 'sanctum')->deleteJson("/api/v1/admin/coupons/{$c['id']}")->assertOk();
        $this->assertSame(0, Coupon::count());
    }

    public function test_shipping_update_customers_and_stats(): void
    {
        $a = $this->admin();
        $list = $this->actingAs($a, 'sanctum')->getJson('/api/v1/admin/shipping')->assertOk()->assertJsonCount(27, 'data')->json('data');
        $list[0]['shipping_fee'] = 45;
        $list[1]['is_active'] = false;
        $this->actingAs($a, 'sanctum')->putJson('/api/v1/admin/shipping', ['free_shipping_threshold' => 3000, 'governorates' => $list])
            ->assertOk()->assertJsonPath('data.0.shipping_fee', 45)->assertJsonPath('free_shipping_threshold', 3000);
        $this->assertSame(3000.0, Setting::freeShippingThreshold());
        $this->getJson('/api/v1/governorates')->assertJsonCount(26, 'data'); // the disabled one is hidden
        $list[0]['delivery_days_max'] = 0;
        $list[0]['delivery_days_min'] = 3;
        $this->actingAs($a, 'sanctum')->putJson('/api/v1/admin/shipping', ['free_shipping_threshold' => 0, 'governorates' => $list])->assertStatus(422);

        $this->placeOrder('01012345678', 1);
        $this->placeOrder('01012345678', 1);
        $c = $this->actingAs($a, 'sanctum')->getJson('/api/v1/admin/customers')->assertOk();
        $c->assertJsonPath('data.0.phone', '01012345678')->assertJsonPath('data.0.orders', 2)->assertJsonPath('data.0.name', 'Al-Mutasim Bellah');

        $this->actingAs($a, 'sanctum')->getJson('/api/v1/admin/stats')->assertOk()
            ->assertJsonPath('data.orders.today', 2)->assertJsonPath('data.stock.low', 0);
    }

    public function test_ordered_variant_is_deactivated_not_deleted(): void
    {
        $this->placeOrder();
        $p = Product::first();
        $this->actingAs($this->admin(), 'sanctum')->putJson("/api/v1/admin/products/{$p->id}", [
            'name_ar' => 'فستان', 'name_en' => 'Dress', 'price' => 500, 'status' => 'active',
            'variants' => [['size_id' => \App\Models\Size::create(['name' => 'L'])->id, 'stock' => 4]],
        ])->assertOk();

        $old = ProductVariant::find($this->variant->id);
        $this->assertNotNull($old);
        $this->assertFalse($old->is_active);
        // cancelling the old order still restocks the (inactive) row
        $order = Order::first();
        $this->actingAs($this->admin(), 'sanctum')->postJson("/api/v1/admin/orders/{$order->id}/status", ['status' => 'cancelled'])->assertOk();
        $this->assertSame(10, $old->fresh()->stock);
    }
}
