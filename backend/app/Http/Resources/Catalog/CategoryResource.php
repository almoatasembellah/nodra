<?php

namespace App\Http\Resources\Catalog;

use App\Support\Slug;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\Category */
class CategoryResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $admin = $request->is('api/v1/admin/*');

        return [
            'id' => $this->id,
            'parent_id' => $this->parent_id,
            'slug' => $this->slug,
            'name' => Slug::tr($this->resource, 'name'),
            'description' => Slug::tr($this->resource, 'description'),
            'image' => $this->imageUrl(),
            'children' => CategoryResource::collection($this->whenLoaded('children')),
            $this->mergeWhen($admin, fn () => [
                'name_ar' => $this->name_ar,
                'name_en' => $this->name_en,
                'description_ar' => $this->description_ar,
                'description_en' => $this->description_en,
                'image_path' => $this->image_path,
                'sort_order' => $this->sort_order,
                'is_active' => $this->is_active,
                'products_count' => $this->products_count ?? null,
            ]),
        ];
    }
}
