<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Color;
use App\Models\Product;
use App\Models\Size;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CatalogTest extends TestCase
{
    use RefreshDatabase;

    private Category $dresses;

    private Category $maxi;

    private Color $black;

    private Color $sand;

    private Size $s;

    private Size $m;

    protected function setUp(): void
    {
        parent::setUp();
        $this->dresses = Category::create(['name_ar' => 'فساتين', 'name_en' => 'Dresses', 'slug' => 'dresses']);
        $this->maxi = Category::create(['name_ar' => 'ماكسي', 'name_en' => 'Maxi', 'slug' => 'maxi', 'parent_id' => $this->dresses->id]);
        $this->black = Color::create(['name_ar' => 'أسود', 'name_en' => 'Black', 'hex' => '#000000', 'sort_order' => 1]);
        $this->sand = Color::create(['name_ar' => 'رملي', 'name_en' => 'Sand', 'hex' => '#D8C3A5', 'sort_order' => 2]);
        $this->s = Size::create(['name' => 'S', 'sort_order' => 1]);
        $this->m = Size::create(['name' => 'M', 'sort_order' => 2]);
    }

    private function product(array $attrs, array $variants): Product
    {
        $p = Product::create($attrs + ['status' => 'active', 'published_at' => now()]);
        foreach ($variants as $v) {
            $p->variants()->create($v);
        }

        return $p;
    }

    public function test_only_visible_products_are_listed(): void
    {
        $this->product(['name_ar' => 'فستان', 'name_en' => 'Dress', 'slug' => 'dress', 'price' => 1000, 'category_id' => $this->dresses->id], [['stock' => 5]]);
        $this->product(['name_ar' => 'مسودة', 'name_en' => 'Draft', 'slug' => 'draft', 'price' => 1000, 'status' => 'draft'], [['stock' => 5]]);
        $hiddenCat = Category::create(['name_ar' => 'مخفي', 'name_en' => 'Hidden', 'slug' => 'hidden', 'is_active' => false]);
        $this->product(['name_ar' => 'مخفي', 'name_en' => 'In hidden cat', 'slug' => 'in-hidden', 'price' => 1000, 'category_id' => $hiddenCat->id], [['stock' => 5]]);

        $this->getJson('/api/v1/catalog/products')->assertOk()->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.slug', 'dress');
        $this->getJson('/api/v1/catalog/products/draft')->assertNotFound();
        $this->getJson('/api/v1/catalog/products/in-hidden')->assertNotFound();
        $this->getJson('/api/v1/catalog/products?category=hidden')->assertNotFound();
    }

    public function test_parent_category_includes_sub_category_products_and_facets(): void
    {
        $this->product(['name_ar' => 'ماكسي أسود', 'name_en' => 'Black Maxi', 'slug' => 'black-maxi', 'price' => 2000, 'category_id' => $this->maxi->id], [
            ['color_id' => $this->black->id, 'size_id' => $this->s->id, 'stock' => 2],
            ['color_id' => $this->black->id, 'size_id' => $this->m->id, 'stock' => 0],
        ]);
        $this->product(['name_ar' => 'فستان رملي', 'name_en' => 'Sand Dress', 'slug' => 'sand-dress', 'price' => 1200, 'category_id' => $this->dresses->id], [
            ['color_id' => $this->sand->id, 'size_id' => $this->m->id, 'stock' => 10],
        ]);

        $res = $this->withHeader('X-Locale', 'en')->getJson('/api/v1/catalog/products?category=dresses');
        $res->assertOk()->assertJsonPath('meta.total', 2)->assertJsonPath('meta.category.name', 'Dresses');
        $this->assertEqualsCanonicalizing(['Black', 'Sand'], collect($res->json('meta.facets.colors'))->pluck('name')->all());
        $this->assertEquals(['min' => 1200, 'max' => 2000], $res->json('meta.facets.price'));

        // Size M is in stock only for the sand dress (black maxi M has 0)
        $this->getJson('/api/v1/catalog/products?category=dresses&sizes[]='.$this->m->id)
            ->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.slug', 'sand-dress');
        $this->getJson('/api/v1/catalog/products?colors[]='.$this->black->id)->assertJsonPath('meta.total', 1);
        // black + M: the maxi has black (in S) and M (out of stock) but no in-stock black M → nothing
        $this->getJson('/api/v1/catalog/products?colors[]='.$this->black->id.'&sizes[]='.$this->m->id)->assertJsonPath('meta.total', 0);
        $this->getJson('/api/v1/catalog/products?colors[]='.$this->black->id.'&sizes[]='.$this->s->id)->assertJsonPath('meta.total', 1);
        $this->getJson('/api/v1/catalog/products?max=1500')->assertJsonPath('meta.total', 1);
        $this->getJson('/api/v1/catalog/products?sort=price_asc')->assertJsonPath('data.0.slug', 'sand-dress');
        $this->getJson('/api/v1/catalog/products?sort=price_desc')->assertJsonPath('data.0.slug', 'black-maxi');
        $this->getJson('/api/v1/catalog/products?category=maxi')->assertJsonPath('meta.total', 1);
        $this->getJson('/api/v1/catalog/products?q=رملي')->assertJsonPath('meta.total', 1);
    }

    public function test_rarity_badge_rules(): void
    {
        $this->product(['name_ar' => 'أ', 'name_en' => 'Plenty', 'slug' => 'plenty', 'price' => 100], [['stock' => 30]]);
        $this->product(['name_ar' => 'ب', 'name_en' => 'Low', 'slug' => 'low', 'price' => 100], [['size_id' => $this->s->id, 'stock' => 2], ['size_id' => $this->m->id, 'stock' => 1]]);
        $this->product(['name_ar' => 'ج', 'name_en' => 'Limited', 'slug' => 'limited', 'price' => 100, 'is_limited' => true], [['stock' => 20]]);
        $this->product(['name_ar' => 'د', 'name_en' => 'Gone', 'slug' => 'gone', 'price' => 100, 'is_limited' => true], [['stock' => 0]]);
        $this->product(['name_ar' => 'ه', 'name_en' => 'Inactive variant', 'slug' => 'inactive-variant', 'price' => 100], [['stock' => 50, 'is_active' => false], ['size_id' => $this->s->id, 'stock' => 4]]);

        $by = collect($this->getJson('/api/v1/catalog/products')->json('data'))->keyBy('slug');
        $this->assertSame(['sold_out' => false, 'limited' => false, 'left' => null], $by['plenty']['rarity']);
        $this->assertSame(['sold_out' => false, 'limited' => false, 'left' => 3], $by['low']['rarity']);
        $this->assertSame(['sold_out' => false, 'limited' => true, 'left' => null], $by['limited']['rarity']);
        $this->assertSame(['sold_out' => true, 'limited' => false, 'left' => null], $by['gone']['rarity']);
        $this->assertSame(4, $by['inactive-variant']['rarity']['left']); // inactive variant stock doesn't count
    }

    public function test_product_page_hides_exact_stock_unless_low(): void
    {
        $this->product(['name_ar' => 'فستان', 'name_en' => 'Dress', 'slug' => 'dress', 'price' => 1500, 'compare_at_price' => 1900, 'category_id' => $this->dresses->id], [
            ['color_id' => $this->black->id, 'size_id' => $this->s->id, 'stock' => 40],
            ['color_id' => $this->black->id, 'size_id' => $this->m->id, 'stock' => 2, 'price_override' => 1600],
            ['color_id' => $this->sand->id, 'size_id' => $this->m->id, 'stock' => 0],
        ]);
        $other = $this->product(['name_ar' => 'تاني', 'name_en' => 'Other', 'slug' => 'other', 'price' => 900, 'category_id' => $this->dresses->id], [['stock' => 3]]);

        $res = $this->getJson('/api/v1/catalog/products/dress')->assertOk();
        $v = collect($res->json('data.variants'))->keyBy(fn ($x) => $x['color_id'].'-'.$x['size_id']);
        $this->assertSame(['in_stock' => true, 'left' => null], array_intersect_key($v[$this->black->id.'-'.$this->s->id], ['in_stock' => 1, 'left' => 1]));
        $this->assertSame(2, $v[$this->black->id.'-'.$this->m->id]['left']);
        $this->assertEquals(1600, $v[$this->black->id.'-'.$this->m->id]['price']);
        $this->assertFalse($v[$this->sand->id.'-'.$this->m->id]['in_stock']);
        $this->assertArrayNotHasKey('stock', $v[$this->black->id.'-'.$this->s->id]);
        $res->assertJsonPath('data.compare_at_price', 1900)
            ->assertJsonPath('data.sizes.0.name', 'S')
            ->assertJsonPath('related.0.slug', $other->slug);
    }

    public function test_categories_tree_and_featured(): void
    {
        Category::create(['name_ar' => 'مخفي', 'name_en' => 'Off', 'slug' => 'off', 'is_active' => false]);
        $this->product(['name_ar' => 'مميز', 'name_en' => 'Featured', 'slug' => 'featured', 'price' => 100, 'is_featured' => true], [['stock' => 9]]);
        $this->product(['name_ar' => 'عادي', 'name_en' => 'Normal', 'slug' => 'normal', 'price' => 100], [['stock' => 9]]);

        $this->withHeader('X-Locale', 'ar')->getJson('/api/v1/catalog/categories')->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.name', 'فساتين')
            ->assertJsonPath('data.0.children.0.slug', 'maxi')
            ->assertJsonMissingPath('data.0.name_en'); // admin-only fields stay private

        $this->getJson('/api/v1/catalog/featured')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.slug', 'featured');
    }
}
