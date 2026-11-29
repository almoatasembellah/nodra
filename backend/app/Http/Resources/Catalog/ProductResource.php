<?php

namespace App\Http\Resources\Catalog;

use App\Support\Slug;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Full product for the product page.
 * Exact stock is only revealed when it's low ("باقي 2"), otherwise just in/out of stock.
 *
 * @mixin \App\Models\Product
 */
class ProductResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $threshold = (int) config('nodra.low_stock_threshold', 5);
        $variants = $this->activeVariants;

        $colors = $variants->pluck('color')->filter()->unique('id')->sortBy('sort_order')->values();
        $sizes = $variants->pluck('size')->filter()->unique('id')->sortBy('sort_order')->values();

        return [
            'id' => $this->id,
            'slug' => $this->slug,
            'name' => Slug::tr($this->resource, 'name'),
            'description' => Slug::tr($this->resource, 'description'),
            'price' => (float) $this->price,
            'compare_at_price' => $this->compare_at_price !== null ? (float) $this->compare_at_price : null,
            'rarity' => $this->rarity(),
            'rating' => [
                'average' => $this->approved_reviews_avg_rating !== null ? round((float) $this->approved_reviews_avg_rating, 1) : null,
                'count' => (int) ($this->approved_reviews_count ?? 0),
            ],
            'category' => $this->category ? ['slug' => $this->category->slug, 'name' => Slug::tr($this->category, 'name')] : null,
            'images' => $this->images->map(fn ($i) => [
                'id' => $i->id,
                'url' => $i->url(),
                'width' => $i->width,
                'height' => $i->height,
                'color_id' => $i->color_id,
                'alt' => Slug::tr($i, 'alt') ?: Slug::tr($this->resource, 'name'),
            ])->values(),
            'colors' => $colors->map(fn ($c) => ['id' => $c->id, 'name' => Slug::tr($c, 'name'), 'hex' => $c->hex])->values(),
            'sizes' => $sizes->map(fn ($s) => ['id' => $s->id, 'name' => $s->name])->values(),
            'variants' => $variants->map(fn ($v) => [
                'id' => $v->id,
                'color_id' => $v->color_id,
                'size_id' => $v->size_id,
                'in_stock' => $v->stock > 0,
                'left' => $v->stock > 0 && $v->stock <= $threshold ? $v->stock : null,
                'price' => (float) ($v->price_override ?? $this->price),
            ])->values(),
        ];
    }
}
