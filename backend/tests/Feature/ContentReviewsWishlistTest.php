<?php

namespace Tests\Feature;

use App\Models\Order;
use App\Models\Page;
use App\Models\Product;
use App\Models\Review;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class ContentReviewsWishlistTest extends TestCase
{
    use RefreshDatabase;

    protected bool $seed = true; // roles, governorates, pages

    private Product $dress;

    private Product $draft;

    protected function setUp(): void
    {
        parent::setUp();
        $this->dress = Product::create(['name_ar' => 'فستان', 'name_en' => 'Dress', 'slug' => 'dress', 'price' => 1000, 'status' => 'active', 'is_featured' => true, 'published_at' => now()]);
        $this->dress->variants()->create(['stock' => 5]);
        $this->draft = Product::create(['name_ar' => 'مسودة', 'name_en' => 'Draft', 'slug' => 'draft', 'price' => 10, 'status' => 'draft']);
    }

    private function admin(): User
    {
        return User::where('email', 'almutasim.bellah@nodra.test')->firstOrFail();
    }

    private function customer(string $email = 'bellah.buyer@nodra.test'): User
    {
        return User::factory()->create(['name' => 'Al-Mutasim Bellah', 'email' => $email]);
    }

    public function test_wishlist_add_remove_sync_and_guest_ids(): void
    {
        $u = $this->customer();
        $this->getJson('/api/v1/account/wishlist')->assertUnauthorized();
        $this->actingAs($u, 'sanctum')->postJson("/api/v1/account/wishlist/{$this->dress->id}")->assertOk()->assertJsonPath('ids', [$this->dress->id]);
        $this->actingAs($u, 'sanctum')->postJson("/api/v1/account/wishlist/{$this->dress->id}")->assertOk()->assertJsonCount(1, 'ids'); // no duplicates
        $this->actingAs($u, 'sanctum')->postJson("/api/v1/account/wishlist/{$this->draft->id}")->assertNotFound();
        $this->actingAs($u, 'sanctum')->getJson('/api/v1/account/wishlist')->assertOk()->assertJsonPath('data.0.slug', 'dress');
        $this->actingAs($u, 'sanctum')->deleteJson("/api/v1/account/wishlist/{$this->dress->id}")->assertOk()->assertJsonPath('ids', []);

        // guest list merged on sign-in: drafts and unknown ids are dropped
        $this->actingAs($u, 'sanctum')->postJson('/api/v1/account/wishlist/sync', ['product_ids' => [$this->dress->id, $this->draft->id, 99999]])
            ->assertOk()->assertJsonPath('ids', [$this->dress->id]);

        // guests load their cards by id
        $this->getJson('/api/v1/catalog/products?ids[]='.$this->dress->id.'&ids[]='.$this->draft->id)->assertJsonPath('meta.total', 1);
    }

    public function test_reviews_need_sign_in_and_approval(): void
    {
        $this->postJson('/api/v1/catalog/products/dress/reviews', ['rating' => 5])->assertUnauthorized();
        $u = $this->customer();

        $this->actingAs($u, 'sanctum')->postJson('/api/v1/catalog/products/dress/reviews', ['rating' => 6])->assertStatus(422);
        $this->actingAs($u, 'sanctum')->postJson('/api/v1/catalog/products/dress/reviews', [
            'rating' => 5, 'title' => '<b>حلو</b>', 'body' => 'قماش ممتاز <script>alert(1)</script>',
        ])->assertCreated()->assertJsonPath('data.status', 'pending')->assertJsonPath('data.verified', false)->assertJsonPath('data.name', 'Al-Mutasim');
        $review = Review::first();
        $this->assertSame('حلو', $review->title);
        $this->assertStringNotContainsString('<script>', $review->body);

        // not public until approved, but she sees her own pending review
        $this->getJson('/api/v1/catalog/products/dress/reviews')->assertJsonCount(0, 'data')->assertJsonPath('meta.count', 0);
        $this->actingAs($u, 'sanctum')->getJson('/api/v1/catalog/products/dress/reviews')->assertJsonPath('meta.mine.status', 'pending');

        $this->actingAs($this->admin(), 'sanctum')->patchJson("/api/v1/admin/reviews/{$review->id}", ['status' => 'approved'])->assertOk();
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/v1/catalog/products/dress/reviews')->assertJsonCount(1, 'data')
            ->assertJsonPath('meta.average', 5)->assertJsonPath('meta.distribution.5', 1);
        $this->getJson('/api/v1/catalog/products')->assertJsonPath('data.0.rating', ['average' => 5, 'count' => 1]);
        $this->getJson('/api/v1/catalog/products/dress')->assertJsonPath('data.rating.count', 1);

        // editing sends it back to moderation; still one review per product
        $this->actingAs($u, 'sanctum')->postJson('/api/v1/catalog/products/dress/reviews', ['rating' => 3])->assertCreated();
        $this->assertSame(1, Review::count());
        $this->assertSame('pending', Review::first()->status);
    }

    public function test_verified_purchase_and_moderation_permissions(): void
    {
        $u = $this->customer();
        $order = Order::create([
            'access_token' => 'x', 'user_id' => $u->id, 'customer_name' => 'Al-Mutasim Bellah', 'phone' => '01012345678', 'governorate_name' => 'القاهرة',
            'city' => 'x', 'address' => 'xxxxxxxx', 'subtotal' => 1000, 'total' => 1000, 'status' => 'delivered', 'placed_at' => now(),
        ]);
        $order->items()->create(['product_id' => $this->dress->id, 'name_ar' => 'فستان', 'name_en' => 'Dress', 'unit_price' => 1000, 'quantity' => 1, 'line_total' => 1000]);
        $this->actingAs($u, 'sanctum')->postJson('/api/v1/catalog/products/dress/reviews', ['rating' => 4])->assertCreated()->assertJsonPath('data.verified', true);

        $editor = User::factory()->create();
        $editor->syncPermissions(['dashboard.view', 'products.view']);
        $this->actingAs($editor, 'sanctum')->getJson('/api/v1/admin/reviews')->assertForbidden();
        $mod = User::factory()->create();
        $mod->syncPermissions(['dashboard.view', 'reviews.manage']);
        $this->actingAs($mod, 'sanctum')->getJson('/api/v1/admin/reviews?status=pending')->assertOk()->assertJsonPath('meta.counts.pending', 1)->assertJsonPath('data.0.product.slug', 'dress');
        $this->actingAs($mod, 'sanctum')->deleteJson('/api/v1/admin/reviews/'.Review::first()->id)->assertOk();
    }

    public function test_pages_public_admin_and_seo(): void
    {
        $this->assertSame(7, Page::count()); // seeded placeholders
        $this->withHeader('X-Locale', 'ar')->getJson('/api/v1/pages/returns')->assertOk()->assertJsonPath('data.title', 'الاستبدال والاسترجاع');
        $this->withHeader('X-Locale', 'en')->getJson('/api/v1/pages/returns')->assertJsonPath('data.title', 'Exchanges & returns');

        $a = $this->admin();
        $page = Page::where('slug', 'returns')->first();
        $this->actingAs($a, 'sanctum')->putJson("/api/v1/admin/pages/{$page->id}", [
            'slug' => 'returns', 'title_ar' => 'الاسترجاع', 'title_en' => 'Returns', 'body_ar' => "# عنوان\n\nكلام", 'is_published' => false,
        ])->assertOk();
        $this->getJson('/api/v1/pages/returns')->assertNotFound();
        $this->actingAs($a, 'sanctum')->postJson('/api/v1/admin/pages', ['slug' => 'Bad Slug', 'title_ar' => 'x', 'title_en' => 'x', 'is_published' => true])->assertStatus(422);
        $this->actingAs($a, 'sanctum')->postJson('/api/v1/admin/pages', ['slug' => 'faq', 'title_ar' => 'أسئلة', 'title_en' => 'FAQ', 'body_ar' => 'نص', 'is_published' => true])->assertCreated();

        $shell = public_path('spa/index.html');
        $backup = is_file($shell) ? file_get_contents($shell) : null;
        File::ensureDirectoryExists(dirname($shell));
        file_put_contents($shell, '<!doctype html><html lang="ar" dir="rtl"><head><!--seo--><title>x</title><!--/seo--></head><body></body></html>');
        try {
            $this->get('/page/faq')->assertOk()->assertSee('<title>أسئلة | نُدرة</title>', false);
            $this->get('/page/returns')->assertNotFound();
            $this->get('/sitemap.xml')->assertSee('/page/faq', false)->assertDontSee('/page/returns', false);
        } finally {
            $backup !== null ? file_put_contents($shell, $backup) : @unlink($shell);
        }

        $orders = User::factory()->create();
        $orders->syncPermissions(['dashboard.view', 'orders.view']);
        $this->actingAs($orders, 'sanctum')->getJson('/api/v1/admin/pages')->assertForbidden();
    }

    public function test_home_layout_defaults_update_and_sanitizing(): void
    {
        $res = $this->withHeader('X-Locale', 'ar')->getJson('/api/v1/home')->assertOk();
        $types = collect($res->json('data'))->pluck('type')->all();
        $this->assertSame(['hero', 'featured', 'categories', 'new_arrivals', 'values'], $types); // banner off by default
        $this->assertSame('dress', $res->json('data.1.products.0.slug'));

        $a = $this->admin();
        $layout = $this->actingAs($a, 'sanctum')->getJson('/api/v1/admin/home')->assertOk()->json('data');
        $byType = collect($layout)->keyBy('type');
        $hero = $byType['hero'];
        $hero['title_ar'] = 'عنوان جديد — Al-Mutasim Bellah';
        $hero['cta_link'] = 'javascript:alert(1)';          // unsafe → replaced
        $hero['image'] = '../../.env';                       // not an uploaded image → dropped
        $banner = $byType['banner'];
        $banner['enabled'] = true;
        $new = [$banner, $hero, $byType['featured'], $byType['categories'], $byType['new_arrivals'], array_merge($byType['values'], ['enabled' => false])];
        $saved = $this->actingAs($a, 'sanctum')->putJson('/api/v1/admin/home', ['sections' => $new])->assertOk()->json('data');
        $this->assertSame('/shop', $saved[1]['cta_link']);
        $this->assertSame('عنوان جديد — Al-Mutasim Bellah', $saved[1]['title_ar']); // edits are really kept
        $this->assertTrue($saved[0]['enabled']);
        $this->assertNull($saved[1]['image']);

        $this->app['auth']->forgetGuards();
        $public = $this->withHeader('X-Locale', 'ar')->getJson('/api/v1/home')->json('data');
        $this->assertSame(['banner', 'hero', 'featured', 'categories', 'new_arrivals'], collect($public)->pluck('type')->all());
        $this->assertSame('عنوان جديد — Al-Mutasim Bellah', $public[1]['title']);

        // a missing or duplicated section is refused
        $this->actingAs($a, 'sanctum')->putJson('/api/v1/admin/home', ['sections' => [$hero, $hero]])->assertStatus(422);
        $this->actingAs($a, 'sanctum')->postJson('/api/v1/admin/home/reset')->assertOk()->assertJsonPath('data.0.type', 'hero');
    }

    public function test_media_upload_and_category_image(): void
    {
        Storage::fake('uploads');
        $a = $this->admin();
        $png = UploadedFile::fake()->createWithContent('hero.png', base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='));
        $path = $this->actingAs($a, 'sanctum')->post('/api/v1/admin/media', ['image' => $png], ['Accept' => 'application/json'])->assertCreated()->json('data.path');
        $this->assertStringStartsWith('content/', $path);
        Storage::disk('uploads')->assertExists($path);

        $this->actingAs($a, 'sanctum')->postJson('/api/v1/admin/categories', ['name_ar' => 'فساتين', 'name_en' => 'Dresses', 'image_path' => $path])
            ->assertCreated()->assertJsonPath('data.image', '/uploads/'.$path);
        $this->actingAs($a, 'sanctum')->postJson('/api/v1/admin/categories', ['name_ar' => 'x', 'name_en' => 'x', 'image_path' => '../secret.png'])->assertStatus(422);
        $this->getJson('/api/v1/home')->assertJsonPath('data.2.categories.0.image', '/uploads/'.$path);

        $this->actingAs($a, 'sanctum')->post('/api/v1/admin/media', ['image' => UploadedFile::fake()->createWithContent('x.php', '<?php echo 1;')], ['Accept' => 'application/json'])->assertStatus(422);
    }
}
