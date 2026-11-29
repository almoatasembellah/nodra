<?php

namespace App\Http\Resources\Catalog;

use App\Support\Slug;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Product as shown in grids (shop, category, featured, related).
 * Expects: images, activeVariants.color, category loaded.
 *
 * @mixin \App\Models\Product
 */
class ProductCardResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $colors = $this->activeVariants
            ->filter(fn ($v) => $v->color)
            ->unique('color_id')
            ->sortBy(fn ($v) => $v->color->sort_order)
            ->map(fn ($v) => ['id' => $v->color->id, 'name' => Slug::tr($v->color, 'name'), 'hex' => $v->color->hex])
            ->values();

        return [
            'id' => $this->id,
            'slug' => $this->slug,
            'name' => Slug::tr($this->resource, 'name'),
            'price' => (float) $this->price,
            'compare_at_price' => $this->compare_at_price !== null ? (float) $this->compare_at_price : null,
            'rarity' => $this->rarity(),
            'rating' => [
                'average' => $this->approved_reviews_avg_rating !== null ? round((float) $this->approved_reviews_avg_rating, 1) : null,
                'count' => (int) ($this->approved_reviews_count ?? 0),
            ],
            // first two images: the second shows on hover
            'images' => $this->images->take(2)->map(fn ($i) => [
                'url' => $i->url(),
                'width' => $i->width,
                'height' => $i->height,
            ])->values(),
            'colors' => $colors,
            'category' => $this->category ? ['slug' => $this->category->slug, 'name' => Slug::tr($this->category, 'name')] : null,
        ];
    }
}
