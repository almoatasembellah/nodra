<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\Catalog\CategoryResource;
use App\Http\Resources\Catalog\ProductCardResource;
use App\Http\Resources\Catalog\ProductResource;
use App\Models\Category;
use App\Models\Color;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\Size;
use App\Support\Slug;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Public, read-only store catalog. */
class CatalogController extends Controller
{
    private const CARD_WITH = ['images', 'activeVariants.color', 'category'];

    /** Everything a product card needs, incl. the approved-review stars (no N+1 queries). */
    public static function cardQuery(Builder $q): Builder
    {
        return $q->with(self::CARD_WITH)->withAvg('approvedReviews', 'rating')->withCount('approvedReviews');
    }

    public function categories(): JsonResponse
    {
        $roots = Category::active()->whereNull('parent_id')->ordered()
            ->with(['children' => fn ($q) => $q->active()])
            ->get();

        return response()->json(['data' => CategoryResource::collection($roots)]);
    }

    public function featured(): JsonResponse
    {
        $products = Product::visible()->where('is_featured', true)
            ->tap(fn ($q) => self::cardQuery($q))
            ->orderBy('sort_order')->latest('published_at')->limit(8)->get();

        return response()->json(['data' => ProductCardResource::collection($products)]);
    }

    public function products(Request $request): JsonResponse
    {
        $data = $request->validate([
            'category' => ['nullable', 'string', 'max:140'],
            'q' => ['nullable', 'string', 'max:100'],
            'sizes' => ['nullable', 'array'], 'sizes.*' => ['integer'],
            'colors' => ['nullable', 'array'], 'colors.*' => ['integer'],
            'min' => ['nullable', 'numeric', 'min:0'],
            'max' => ['nullable', 'numeric', 'min:0'],
            'sort' => ['nullable', 'in:featured,newest,price_asc,price_desc'],
            'page' => ['nullable', 'integer', 'min:1'],
            'ids' => ['nullable', 'array', 'max:200'], 'ids.*' => ['integer'], // guest wishlist
        ]);

        $category = null;
        $base = Product::visible();

        if (! empty($data['category'])) {
            $category = Category::active()->where('slug', $data['category'])->firstOrFail();
            $base->whereIn('category_id', $category->selfAndDescendantIds());
        }

        if (! empty($data['ids'])) {
            $base->whereIn('id', $data['ids']);
        }

        if (! empty($data['q'])) {
            $term = '%'.str_replace(['%', '_'], ['\%', '\_'], $data['q']).'%';
            $base->where(fn ($w) => $w->where('name_ar', 'like', $term)->orWhere('name_en', 'like', $term));
        }

        // Facets are computed from the category/search scope BEFORE size/colour/price filters,
        // so the shopper can always widen a filter again.
        $facets = $this->facets(clone $base);

        // Size + colour must match on the SAME in-stock variant (black L, not "has black" and "has L")
        $query = (clone $base)
            ->when(! empty($data['sizes']) || ! empty($data['colors']), fn (Builder $q) => $q->whereHas('activeVariants', fn ($v) => $v
                ->where('stock', '>', 0)
                ->when(! empty($data['sizes']), fn ($w) => $w->whereIn('size_id', $data['sizes']))
                ->when(! empty($data['colors']), fn ($w) => $w->whereIn('color_id', $data['colors']))))
            ->when(isset($data['min']), fn (Builder $q) => $q->where('price', '>=', $data['min']))
            ->when(isset($data['max']), fn (Builder $q) => $q->where('price', '<=', $data['max']));

        match ($data['sort'] ?? 'featured') {
            'newest' => $query->latest('published_at')->latest('id'),
            'price_asc' => $query->orderBy('price')->orderBy('id'),
            'price_desc' => $query->orderByDesc('price')->orderBy('id'),
            default => $query->orderByDesc('is_featured')->orderBy('sort_order')->latest('published_at')->latest('id'),
        };

        $page = $query->tap(fn ($q) => self::cardQuery($q))->paginate(24);

        return response()->json([
            'data' => ProductCardResource::collection($page->items()),
            'meta' => [
                'current_page' => $page->currentPage(),
                'last_page' => $page->lastPage(),
                'total' => $page->total(),
                'category' => $category ? [
                    'slug' => $category->slug,
                    'name' => Slug::tr($category, 'name'),
                    'description' => Slug::tr($category, 'description'),
                ] : null,
                'facets' => $facets,
            ],
        ]);
    }

    public function product(string $slug): JsonResponse
    {
        $product = Product::visible()->where('slug', $slug)
            ->with(['images', 'activeVariants.color', 'activeVariants.size', 'category'])
            ->withAvg('approvedReviews', 'rating')->withCount('approvedReviews')
            ->firstOrFail();

        $related = Product::visible()
            ->whereKeyNot($product->id)
            ->when($product->category_id, fn ($q) => $q->where('category_id', $product->category_id))
            ->tap(fn ($q) => self::cardQuery($q))
            ->orderByDesc('is_featured')->latest('published_at')->limit(4)->get();

        return response()->json([
            'data' => new ProductResource($product),
            'related' => ProductCardResource::collection($related),
        ]);
    }

    /** Colours and sizes that actually exist (in stock) in the current scope, plus the price range. */
    private function facets(Builder $scope): array
    {
        $ids = $scope->pluck('id');
        $variants = ProductVariant::whereIn('product_id', $ids)->where('is_active', true)->where('stock', '>', 0);

        $colorIds = (clone $variants)->whereNotNull('color_id')->distinct()->pluck('color_id');
        $sizeIds = (clone $variants)->whereNotNull('size_id')->distinct()->pluck('size_id');
        $prices = Product::whereIn('id', $ids)->selectRaw('MIN(price) as min, MAX(price) as max')->first();

        return [
            'colors' => Color::whereIn('id', $colorIds)->orderBy('sort_order')->get()
                ->map(fn ($c) => ['id' => $c->id, 'name' => Slug::tr($c, 'name'), 'hex' => $c->hex])->values(),
            'sizes' => Size::whereIn('id', $sizeIds)->orderBy('sort_order')->get(['id', 'name']),
            'price' => ['min' => (float) ($prices->min ?? 0), 'max' => (float) ($prices->max ?? 0)],
        ];
    }
}
