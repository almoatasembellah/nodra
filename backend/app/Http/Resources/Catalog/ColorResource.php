<?php

namespace App\Http\Resources\Catalog;

use App\Support\Slug;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin \App\Models\Color */
class ColorResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => Slug::tr($this->resource, 'name'),
            'name_ar' => $this->name_ar,
            'name_en' => $this->name_en,
            'hex' => $this->hex,
            'sort_order' => $this->sort_order,
        ];
    }
}
