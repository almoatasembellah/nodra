<?php

namespace Tests\Feature;

use App\Models\Color;
use App\Models\Governorate;
use App\Models\Look;
use App\Models\Order;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\Size;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class LooksTest extends TestCase
{
    use RefreshDatabase;

    protected bool $seed = true;

    private Product $dress;

    private Product $bag;

    private ProductVariant $dressM;

    private ProductVariant $bagV;

    private Color $sand;

    protected function setUp(): void
    {
        parent::setUp();
        $this->sand = Color::create(['name_ar' => 'رملي', 'name_en' => 'Sand', 'hex' => '#D9C4A7']);
        $m = Size::create(['name' => 'M']);
        $this->dress = Product::create(['name_ar' => 'فستان', 'name_en' => 'Dress', 'slug' => 'dress', 'price' => 1000, 'status' => 'active']);
        $this->dressM = $this->dress->variants()->create(['color_id' => $this->sand->id, 'size_id' => $m->id, 'stock' => 5]);
        $this->bag = Product::create(['name_ar' => 'شنطة', 'name_en' => 'Bag', 'slug' => 'bag', 'price' => 500, 'status' => 'active']);
        $this->bagV = $this->bag->variants()->create(['stock' => 5]);
    }

    private function admin(): User
    {
        return User::where('email', 'almutasim.bellah@nodra.test')->firstOrFail();
    }

    private function payload(array $over = []): array
    {
        return array_merge([
            'name_ar' => 'لوك المدينة', 'name_en' => 'City look', 'description_ar' => 'وصف', 'image_path' => 'content/look-1.webp',
            'bundle_discount' => 10, 'is_active' => true,
            'items' => [
                ['product_id' => $this->dress->id, 'color_id' => $this->sand->id, 'pin_x' => 48.5, 'pin_y' => 40],
                ['product_id' => $this->bag->id, 'pin_x' => 70, 'pin_y' => 62],
            ],
        ], $over);
    }

    public function test_admin_builds_a_look_and_it_shows_publicly(): void
    {
        $a = $this->admin();
        $look = $this->actingAs($a, 'sanctum')->postJson('/api/v1/admin/looks', $this->payload())->assertCreated()
            ->assertJsonPath('data.items.0.pin_x', 48.5)->assertJsonPath('data.items.0.product.colors.0.name', 'Sand')->json('data');

        $this->app['auth']->forgetGuards();
        $res = $this->withHeader('X-Locale', 'en')->getJson('/api/v1/looks')->assertOk();
        $res->assertJsonPath('data.0.name', 'City look')
            ->assertJsonPath('data.0.image', '/uploads/content/look-1.webp')
            ->assertJsonPath('data.0.items.0.n', 1)
            ->assertJsonPath('data.0.items.0.pin', ['x' => 48.5, 'y' => 40])
            ->assertJsonPath('data.0.items.0.color_id', $this->sand->id)
            ->assertJsonPath('data.0.items.0.product.slug', 'dress')
            ->assertJsonPath('data.0.items.0.product.sizes.0.name', 'M')
            ->assertJsonPath('data.0.bundle_discount', 10);

        // a draft product disappears from the look; a look with no visible pieces disappears
        $this->bag->update(['status' => 'draft']);
        $this->getJson('/api/v1/looks')->assertJsonCount(1, 'data.0.items');
        $this->dress->update(['status' => 'draft']);
        $this->getJson('/api/v1/looks')->assertJsonCount(0, 'data');

        // hidden looks don't show
        $this->dress->update(['status' => 'active']);
        Look::whereKey($look['id'])->update(['is_active' => false]);
        $this->getJson('/api/v1/looks')->assertJsonCount(0, 'data');
    }

    public function test_validation_and_permissions(): void
    {
        $a = $this->admin();
        $this->actingAs($a, 'sanctum')->postJson('/api/v1/admin/looks', $this->payload(['image_path' => null]))->assertStatus(422)->assertJsonValidationErrors('image_path');
        $this->actingAs($a, 'sanctum')->postJson('/api/v1/admin/looks', $this->payload(['image_path' => '../../.env']))->assertStatus(422);
        $this->actingAs($a, 'sanctum')->postJson('/api/v1/admin/looks', $this->payload(['items' => [['product_id' => $this->dress->id, 'pin_x' => 120, 'pin_y' => 5]]]))->assertStatus(422);
        $this->actingAs($a, 'sanctum')->postJson('/api/v1/admin/looks', $this->payload(['items' => [
            ['product_id' => $this->dress->id, 'pin_x' => 1, 'pin_y' => 1], ['product_id' => $this->dress->id, 'pin_x' => 2, 'pin_y' => 2],
        ]]))->assertStatus(422);
        $this->actingAs($a, 'sanctum')->postJson('/api/v1/admin/looks', $this->payload(['bundle_discount' => 80]))->assertStatus(422);
        // a hidden draft look may be saved without photo or pieces
        $this->actingAs($a, 'sanctum')->postJson('/api/v1/admin/looks', $this->payload(['is_active' => false, 'image_path' => null, 'items' => []]))->assertCreated();

        $editor = User::factory()->create();
        $editor->syncPermissions(['dashboard.view', 'content.manage']);
        $this->actingAs($editor, 'sanctum')->getJson('/api/v1/admin/looks')->assertForbidden();
        $stylist = User::factory()->create();
        $stylist->syncPermissions(['dashboard.view', 'looks.manage']);
        $this->actingAs($stylist, 'sanctum')->getJson('/api/v1/admin/looks')->assertOk();
        $this->actingAs($stylist, 'sanctum')->getJson('/api/v1/admin/looks-products?q=Dress')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.colors.0.name', 'Sand');
    }

    public function test_complete_the_look_bundle_discount_in_bag_and_checkout(): void
    {
        $this->actingAs($this->admin(), 'sanctum')->postJson('/api/v1/admin/looks', $this->payload())->assertCreated();
        $this->app['auth']->forgetGuards();
        $cairo = Governorate::where('name_en', 'Cairo')->value('id');

        // only the dress → no bundle
        $this->postJson('/api/v1/cart/quote', ['items' => [['variant_id' => $this->dressM->id, 'quantity' => 1]]])
            ->assertJsonPath('data.bundle_discount', 0)->assertJsonPath('data.bundles', []);

        // dress ×2 + bag → 10% off ONE of each (1000 + 500) = 150
        $q = $this->postJson('/api/v1/cart/quote', ['items' => [
            ['variant_id' => $this->dressM->id, 'quantity' => 2], ['variant_id' => $this->bagV->id, 'quantity' => 1],
        ], 'governorate_id' => $cairo])->assertOk();
        $q->assertJsonPath('data.subtotal', 2500)->assertJsonPath('data.bundle_discount', 150)
            ->assertJsonPath('data.bundles.0.name', 'City look')->assertJsonPath('data.total', 2500 - 150 + 60);

        $order = $this->withHeaders(['Origin' => 'http://localhost:5173'])->postJson('/api/v1/checkout', [
            'items' => [['variant_id' => $this->dressM->id, 'quantity' => 2], ['variant_id' => $this->bagV->id, 'quantity' => 1]],
            'customer_name' => 'Al-Mutasim Bellah', 'phone' => '01012345678', 'governorate_id' => $cairo,
            'city' => 'مدينة نصر', 'address' => '12 شارع عباس العقاد، الدور 3', 'expected_total' => 2410,
        ])->assertCreated()->assertJsonPath('data.bundle_discount', 150)->assertJsonPath('data.total', 2410);
        $this->assertSame('150.00', Order::first()->bundle_discount);

        // a hidden look gives no discount
        Look::query()->update(['is_active' => false]);
        $this->postJson('/api/v1/cart/quote', ['items' => [['variant_id' => $this->dressM->id, 'quantity' => 1], ['variant_id' => $this->bagV->id, 'quantity' => 1]]])
            ->assertJsonPath('data.bundle_discount', 0);
    }
}
