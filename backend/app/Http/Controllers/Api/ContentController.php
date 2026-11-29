<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\Catalog\ProductCardResource;
use App\Models\Category;
use App\Models\Page;
use App\Models\Product;
use App\Support\HomeLayout;
use App\Support\Slug;
use Illuminate\Http\JsonResponse;

class ContentController extends Controller
{
    /** The home page sections, in the admin's order, with their data, in the shopper's language. */
    public function home(): JsonResponse
    {
        $lang = app()->getLocale() === 'en' ? 'en' : 'ar';
        $pick = fn (array $s, string $k) => ($s["{$k}_{$lang}"] ?? '') ?: ($s["{$k}_ar"] ?? '');

        $sections = collect(HomeLayout::get())->where('enabled', true)->map(function ($s) use ($pick) {
            $out = ['type' => $s['type']];
            foreach (['eyebrow', 'title', 'subtitle', 'text', 'cta_label', 'cta2_label'] as $k) {
                if (array_key_exists("{$k}_ar", $s)) {
                    $out[$k] = $pick($s, $k);
                }
            }
            foreach (['cta_link', 'cta2_link'] as $k) {
                if (isset($s[$k])) {
                    $out[$k] = $s[$k];
                }
            }
            if (array_key_exists('image', $s)) {
                $out['image'] = HomeLayout::imageUrl($s['image']);
            }

            return match ($s['type']) {
                'featured' => $out + ['products' => ProductCardResource::collection(
                    CatalogController::cardQuery(Product::visible()->where('is_featured', true))
                        ->orderBy('sort_order')->latest('published_at')->limit($s['limit'])->get())],
                'new_arrivals' => $out + ['products' => ProductCardResource::collection(
                    CatalogController::cardQuery(Product::visible())->latest('published_at')->latest('id')->limit($s['limit'])->get())],
                'categories' => $out + ['categories' => Category::active()->whereNull('parent_id')->ordered()->get()
                    ->map(fn ($c) => ['slug' => $c->slug, 'name' => Slug::tr($c, 'name'), 'image' => $c->imageUrl()])->values()],
                'values' => $out + ['items' => collect($s['items'])->map(fn ($i) => ['title' => $pick($i, 'title'), 'text' => $pick($i, 'text')])->values()],
                default => $out,
            };
        })->values();

        return response()->json(['data' => $sections]);
    }

    public function page(string $slug): JsonResponse
    {
        $page = Page::where('slug', $slug)->where('is_published', true)->firstOrFail();

        return response()->json(['data' => [
            'slug' => $page->slug,
            'title' => Slug::tr($page, 'title'),
            'body' => Slug::tr($page, 'body'),
            'updated_at' => $page->updated_at?->toIso8601String(),
        ]]);
    }
}
