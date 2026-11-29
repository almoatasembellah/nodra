<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Look extends Model
{
    protected $fillable = ['name_ar', 'name_en', 'description_ar', 'description_en', 'image_path', 'bundle_discount', 'sort_order', 'is_active'];

    protected $attributes = ['is_active' => true, 'bundle_discount' => 0, 'sort_order' => 0];

    protected function casts(): array
    {
        return ['is_active' => 'boolean', 'bundle_discount' => 'integer', 'sort_order' => 'integer'];
    }

    public function items(): HasMany
    {
        return $this->hasMany(LookItem::class)->orderBy('sort_order')->orderBy('id');
    }

    public function scopeActive(Builder $q): Builder
    {
        return $q->where('is_active', true);
    }

    public function imageUrl(): ?string
    {
        return $this->image_path ? '/uploads/'.ltrim($this->image_path, '/') : null;
    }
}
