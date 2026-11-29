<?php

namespace App\Http\Resources\Catalog;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** Raw product for the admin editor (both languages, every variant, exact stock). @mixin \App\Models\Product */
class AdminProductResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'category_id' => $this->category_id,
            'category' => $this->whenLoaded('category', fn () => $this->category ? ['id' => $this->category->id, 'name_ar' => $this->category->name_ar, 'name_en' => $this->category->name_en] : null),
            'name_ar' => $this->name_ar,
            'name_en' => $this->name_en,
            'slug' => $this->slug,
            'description_ar' => $this->description_ar,
            'description_en' => $this->description_en,
            'price' => (float) $this->price,
            'compare_at_price' => $this->compare_at_price !== null ? (float) $this->compare_at_price : null,
            'status' => $this->status,
            'is_featured' => $this->is_featured,
            'is_limited' => $this->is_limited,
            'sort_order' => $this->sort_order,
            'total_stock' => $this->totalStock(),
            'rarity' => $this->rarity(),
            'images' => $this->whenLoaded('images', fn () => $this->images->map(fn ($i) => [
                'id' => $i->id,
                'url' => $i->url(),
                'width' => $i->width,
                'height' => $i->height,
                'color_id' => $i->color_id,
                'alt_ar' => $i->alt_ar,
                'alt_en' => $i->alt_en,
                'sort_order' => $i->sort_order,
            ])->values()),
            'variants' => $this->whenLoaded('variants', fn () => $this->variants->map(fn ($v) => [
                'id' => $v->id,
                'color_id' => $v->color_id,
                'size_id' => $v->size_id,
                'sku' => $v->sku,
                'stock' => $v->stock,
                'price_override' => $v->price_override !== null ? (float) $v->price_override : null,
                'is_active' => $v->is_active,
            ])->values()),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
