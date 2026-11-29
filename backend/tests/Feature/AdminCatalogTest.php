<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Color;
use App\Models\Product;
use App\Models\Size;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class AdminCatalogTest extends TestCase
{
    use RefreshDatabase;

    protected bool $seed = true;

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

    /** A real 1×1 PNG (no GD needed to build it). */
    private function png(string $name = 'photo.png'): UploadedFile
    {
        return UploadedFile::fake()->createWithContent($name, base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='));
    }

    private function payload(array $over = []): array
    {
        return array_merge([
            'name_ar' => 'فستان كتان', 'name_en' => 'Linen Dress', 'price' => 1850, 'status' => 'active',
            'variants' => [['stock' => 4]],
        ], $over);
    }

    public function test_permissions_are_enforced_per_area(): void
    {
        $viewer = $this->staff(['products.view']);
        $this->actingAs($viewer, 'sanctum')->getJson('/api/v1/admin/products')->assertOk();
        $this->actingAs($viewer, 'sanctum')->getJson('/api/v1/admin/categories')->assertOk();
        $this->actingAs($viewer, 'sanctum')->postJson('/api/v1/admin/products', $this->payload())->assertForbidden();
        $this->actingAs($viewer, 'sanctum')->postJson('/api/v1/admin/categories', ['name_ar' => 'أ', 'name_en' => 'A'])->assertForbidden();

        $catManager = $this->staff(['categories.manage']);
        $this->actingAs($catManager, 'sanctum')->postJson('/api/v1/admin/categories', ['name_ar' => 'فساتين', 'name_en' => 'Dresses'])->assertCreated();
        $this->actingAs($catManager, 'sanctum')->getJson('/api/v1/admin/products')->assertForbidden();

        $orders = $this->staff(['orders.view']);
        $this->actingAs($orders, 'sanctum')->getJson('/api/v1/admin/categories')->assertForbidden();

        $customer = User::factory()->create();
        $this->actingAs($customer, 'sanctum')->getJson('/api/v1/admin/products')->assertForbidden();
    }

    public function test_category_crud_slug_tree_rules_and_reorder(): void
    {
        $a = $this->admin();
        $dresses = $this->actingAs($a, 'sanctum')->postJson('/api/v1/admin/categories', ['name_ar' => 'فساتين', 'name_en' => 'Summer Dresses'])
            ->assertCreated()->assertJsonPath('data.slug', 'summer-dresses')->json('data');
        $this->actingAs($a, 'sanctum')->postJson('/api/v1/admin/categories', ['name_ar' => 'فساتين 2', 'name_en' => 'Summer Dresses'])
            ->assertCreated()->assertJsonPath('data.slug', 'summer-dresses-2');
        $maxi = $this->actingAs($a, 'sanctum')->postJson('/api/v1/admin/categories', ['name_ar' => 'ماكسي', 'name_en' => 'Maxi', 'parent_id' => $dresses['id']])
            ->assertCreated()->json('data');

        // no third level, no self-parent
        $this->actingAs($a, 'sanctum')->postJson('/api/v1/admin/categories', ['name_ar' => 'x', 'name_en' => 'x', 'parent_id' => $maxi['id']])->assertStatus(422);
        $this->actingAs($a, 'sanctum')->putJson("/api/v1/admin/categories/{$dresses['id']}", ['name_ar' => 'فساتين', 'name_en' => 'Dresses', 'parent_id' => $dresses['id']])->assertStatus(422);
        // bad slug format
        $this->actingAs($a, 'sanctum')->putJson("/api/v1/admin/categories/{$dresses['id']}", ['name_ar' => 'فساتين', 'name_en' => 'Dresses', 'slug' => 'Bad Slug!'])->assertStatus(422);

        // can't delete while it has children / products
        $this->actingAs($a, 'sanctum')->deleteJson("/api/v1/admin/categories/{$dresses['id']}")->assertStatus(422);
        Product::create(['name_ar' => 'أ', 'name_en' => 'A', 'slug' => 'a', 'price' => 1, 'category_id' => $maxi['id']]);
        $this->actingAs($a, 'sanctum')->deleteJson("/api/v1/admin/categories/{$maxi['id']}")->assertStatus(422)->assertJsonValidationErrors('category');

        $list = $this->actingAs($a, 'sanctum')->getJson('/api/v1/admin/categories')->assertOk()->json('data');
        $this->assertSame([$dresses['id'], $maxi['id']], array_slice(array_column($list, 'id'), 0, 2)); // child right after parent

        $second = Category::where('slug', 'summer-dresses-2')->value('id');
        $this->actingAs($a, 'sanctum')->postJson('/api/v1/admin/categories/reorder', ['ids' => [$second, $dresses['id']]])->assertOk()->assertJsonPath('data.0.id', $second);
    }

    public function test_product_create_update_with_variants_and_sku_rules(): void
    {
        $a = $this->admin();
        $black = Color::create(['name_ar' => 'أسود', 'name_en' => 'Black', 'hex' => '#000000']);
        $s = Size::create(['name' => 'S']);
        $m = Size::create(['name' => 'M']);

        $res = $this->actingAs($a, 'sanctum')->postJson('/api/v1/admin/products', $this->payload([
            'compare_at_price' => 2200,
            'variants' => [
                ['color_id' => $black->id, 'size_id' => $s->id, 'stock' => 3, 'sku' => 'ND-LIN-BLK-S'],
                ['color_id' => $black->id, 'size_id' => $m->id, 'stock' => 0, 'sku' => 'ND-LIN-BLK-M'],
            ],
        ]))->assertCreated()->assertJsonPath('data.slug', 'linen-dress')->assertJsonPath('data.total_stock', 3)->assertJsonCount(2, 'data.variants');
        $id = $res->json('data.id');
        $this->assertNotNull(Product::find($id)->published_at);

        // update: change stock of S, drop M, add a new size-less row is a different combo
        $this->actingAs($a, 'sanctum')->putJson("/api/v1/admin/products/{$id}", $this->payload([
            'variants' => [['color_id' => $black->id, 'size_id' => $s->id, 'stock' => 7, 'sku' => 'ND-LIN-BLK-S']],
        ]))->assertOk()->assertJsonPath('data.total_stock', 7)->assertJsonCount(1, 'data.variants');

        // duplicates and taken SKUs
        $this->actingAs($a, 'sanctum')->postJson('/api/v1/admin/products', $this->payload(['name_en' => 'Dup', 'variants' => [
            ['color_id' => $black->id, 'size_id' => $s->id, 'stock' => 1], ['color_id' => $black->id, 'size_id' => $s->id, 'stock' => 2],
        ]]))->assertStatus(422)->assertJsonValidationErrors('variants');
        $this->actingAs($a, 'sanctum')->postJson('/api/v1/admin/products', $this->payload(['name_en' => 'Other', 'variants' => [['stock' => 1, 'sku' => 'ND-LIN-BLK-S']]]))
            ->assertStatus(422)->assertJsonValidationErrors('variants');
        // compare-at must be above price; at least one variant
        $this->actingAs($a, 'sanctum')->postJson('/api/v1/admin/products', $this->payload(['compare_at_price' => 100]))->assertStatus(422)->assertJsonValidationErrors('compare_at_price');
        $this->actingAs($a, 'sanctum')->postJson('/api/v1/admin/products', $this->payload(['variants' => []]))->assertStatus(422);

        // the colour is now in use → can't be deleted
        $this->actingAs($a, 'sanctum')->deleteJson("/api/v1/admin/options/colors/{$black->id}")->assertStatus(422);
        $this->actingAs($a, 'sanctum')->deleteJson("/api/v1/admin/options/sizes/{$m->id}")->assertOk();

        // admin list filters
        $this->actingAs($a, 'sanctum')->getJson('/api/v1/admin/products?q=ND-LIN')->assertOk()->assertJsonCount(1, 'data');
        $this->actingAs($a, 'sanctum')->getJson('/api/v1/admin/products?stock=out')->assertOk()->assertJsonCount(0, 'data');
        $this->actingAs($a, 'sanctum')->getJson('/api/v1/admin/products?stock=low')->assertOk()->assertJsonCount(0, 'data'); // 7 > 5
    }

    public function test_images_upload_reorder_assign_colour_and_delete_files(): void
    {
        Storage::fake('uploads');
        $a = $this->admin();
        $black = Color::create(['name_ar' => 'أسود', 'name_en' => 'Black', 'hex' => '#000000']);
        $id = $this->actingAs($a, 'sanctum')->postJson('/api/v1/admin/products', $this->payload())->json('data.id');

        $imgs = $this->actingAs($a, 'sanctum')->post("/api/v1/admin/products/{$id}/images", ['images' => [$this->png('a.png'), $this->png('b.png')]], ['Accept' => 'application/json'])
            ->assertCreated()->assertJsonCount(2, 'data')->assertJsonPath('data.0.width', 1)->json('data');
        foreach ($imgs as $img) {
            Storage::disk('uploads')->assertExists(ltrim(substr($img['url'], strlen('/uploads/')), '/'));
        }

        // not an image → rejected
        $this->actingAs($a, 'sanctum')->post("/api/v1/admin/products/{$id}/images", ['images' => [UploadedFile::fake()->createWithContent('x.php', '<?php echo 1;')]], ['Accept' => 'application/json'])
            ->assertStatus(422);

        $this->actingAs($a, 'sanctum')->postJson("/api/v1/admin/products/{$id}/images/reorder", ['ids' => [$imgs[1]['id'], $imgs[0]['id']]])
            ->assertOk()->assertJsonPath('data.0.id', $imgs[1]['id']);
        $this->actingAs($a, 'sanctum')->patchJson("/api/v1/admin/products/{$id}/images/{$imgs[0]['id']}", ['color_id' => $black->id, 'alt_ar' => 'صورة'])
            ->assertOk();

        // an image of another product can't be touched through this product
        $other = $this->actingAs($a, 'sanctum')->postJson('/api/v1/admin/products', $this->payload(['name_en' => 'Other']))->json('data.id');
        $this->actingAs($a, 'sanctum')->deleteJson("/api/v1/admin/products/{$other}/images/{$imgs[0]['id']}")->assertNotFound();

        $path = ltrim(substr($imgs[0]['url'], strlen('/uploads/')), '/');
        $this->actingAs($a, 'sanctum')->deleteJson("/api/v1/admin/products/{$id}/images/{$imgs[0]['id']}")->assertOk()->assertJsonCount(1, 'data');
        Storage::disk('uploads')->assertMissing($path);

        // deleting the product removes the remaining files
        $last = ltrim(substr($imgs[1]['url'], strlen('/uploads/')), '/');
        $this->actingAs($a, 'sanctum')->deleteJson("/api/v1/admin/products/{$id}")->assertOk();
        Storage::disk('uploads')->assertMissing($last);
    }

    public function test_options_crud_and_reorder(): void
    {
        $a = $this->admin();
        $c = $this->actingAs($a, 'sanctum')->postJson('/api/v1/admin/options/colors', ['name_ar' => 'زيتي', 'name_en' => 'Olive', 'hex' => '#6b705c'])
            ->assertCreated()->assertJsonPath('data.hex', '#6B705C')->json('data');
        $this->actingAs($a, 'sanctum')->postJson('/api/v1/admin/options/colors', ['name_ar' => 'x', 'name_en' => 'x', 'hex' => 'red'])->assertStatus(422);
        $s1 = $this->actingAs($a, 'sanctum')->postJson('/api/v1/admin/options/sizes', ['name' => 'S'])->assertCreated()->json('data');
        $s2 = $this->actingAs($a, 'sanctum')->postJson('/api/v1/admin/options/sizes', ['name' => 'M'])->assertCreated()->json('data');
        $this->actingAs($a, 'sanctum')->postJson('/api/v1/admin/options/sizes', ['name' => 'S'])->assertStatus(422);
        $this->actingAs($a, 'sanctum')->postJson('/api/v1/admin/options/reorder', ['type' => 'sizes', 'ids' => [$s2['id'], $s1['id']]])
            ->assertOk()->assertJsonPath('sizes.0.name', 'M')->assertJsonPath('colors.0.id', $c['id']);
    }
}
