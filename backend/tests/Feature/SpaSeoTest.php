<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Product;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\File;
use Tests\TestCase;

class SpaSeoTest extends TestCase
{
    use RefreshDatabase;

    private string $shell;

    private ?string $backup = null;

    protected function setUp(): void
    {
        parent::setUp();
        $this->shell = public_path('spa/index.html');
        if (is_file($this->shell)) {
            $this->backup = file_get_contents($this->shell);
        }
        File::ensureDirectoryExists(dirname($this->shell));
        file_put_contents($this->shell, '<!doctype html><html lang="ar" dir="rtl"><head><!--seo--><title>x</title><!--/seo--></head><body><div id="root"></div></body></html>');
    }

    protected function tearDown(): void
    {
        if ($this->backup !== null) {
            file_put_contents($this->shell, $this->backup);
        } else {
            @unlink($this->shell);
        }
        parent::tearDown();
    }

    public function test_spa_shell_gets_arabic_meta_by_default(): void
    {
        $res = $this->get('/looks');
        $res->assertOk()
            ->assertSee('<title>اللوكات | نُدرة</title>', false)
            ->assertSee('rel="canonical"', false)
            ->assertSee('hreflang="en"', false)
            ->assertDontSee('<title>x</title>', false);
    }

    public function test_pages_carry_a_share_image_for_link_previews(): void
    {
        $this->get('/')->assertOk()
            ->assertSee('<meta property="og:site_name" content="نُدرة">', false)
            ->assertSee('/og-image.jpg?v=', false)
            ->assertSee('<meta property="og:image:width" content="1200">', false)
            ->assertSee('<meta name="twitter:image"', false);
    }

    public function test_english_meta_and_ltr_with_lang_param(): void
    {
        $this->get('/?lang=en')->assertOk()
            ->assertSee('<title>Nodra | Womenswear</title>', false)
            ->assertSee('lang="en"', false)
            ->assertSee('dir="ltr"', false);
    }

    public function test_robots_and_sitemap(): void
    {
        $this->get('/robots.txt')->assertOk()->assertSee('Disallow: /admin')->assertSee('Sitemap:');
        $this->get('/sitemap.xml')->assertOk()->assertHeader('Content-Type', 'application/xml; charset=UTF-8')->assertSee('<urlset', false);
    }

    public function test_product_page_gets_its_own_meta_jsonld_and_sitemap_entry(): void
    {
        $cat = Category::create(['name_ar' => 'فساتين', 'name_en' => 'Dresses', 'slug' => 'dresses']);
        $p = Product::create(['name_ar' => 'فستان كتان', 'name_en' => 'Linen Dress', 'slug' => 'linen-dress', 'price' => 1850,
            'status' => 'active', 'category_id' => $cat->id, 'description_ar' => 'فستان </script><b>كتان</b> خفيف']);
        $p->variants()->create(['stock' => 3]);

        $res = $this->get('/product/linen-dress')->assertOk()
            ->assertSee('<title>فستان كتان | نُدرة</title>', false)
            ->assertSee('"@type":"Product"', false)
            ->assertSee('"priceCurrency":"EGP"', false)
            ->assertSee('InStock', false);
        // product text can't break out of the JSON-LD script tag
        $this->assertStringNotContainsString('</script><b>', $res->getContent());

        $this->get('/shop/dresses?lang=en')->assertOk()->assertSee('<title>Dresses | Nodra</title>', false);
        $this->get('/product/no-such-thing')->assertNotFound()->assertSee('noindex', false);

        $this->get('/sitemap.xml')->assertSee('/product/linen-dress', false)->assertSee('/shop/dresses', false);

        // drafts are not public
        $p->update(['status' => 'draft']);
        $this->get('/product/linen-dress')->assertNotFound();
        $this->get('/sitemap.xml')->assertDontSee('/product/linen-dress', false);
    }

    public function test_api_paths_are_not_swallowed_by_the_spa(): void
    {
        $this->getJson('/api/v1/nope')->assertNotFound()->assertJsonPath('code', 'NOT_FOUND');
    }
}
