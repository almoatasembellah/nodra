<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Product extends Model
{
    public const STATUSES = ['draft', 'active', 'archived'];

    protected $fillable = [
        'category_id', 'name_ar', 'name_en', 'slug', 'description_ar', 'description_en',
        'price', 'compare_at_price', 'status', 'is_featured', 'is_limited', 'sort_order', 'published_at',
    ];

    protected $attributes = ['status' => 'draft', 'is_featured' => false, 'is_limited' => false, 'sort_order' => 0];

    protected function casts(): array
    {
        return [
            'price' => 'decimal:2',
            'compare_at_price' => 'decimal:2',
            'is_featured' => 'boolean',
            'is_limited' => 'boolean',
            'sort_order' => 'integer',
            'category_id' => 'integer',
            'published_at' => 'datetime',
        ];
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    public function variants(): HasMany
    {
        return $this->hasMany(ProductVariant::class);
    }

    public function activeVariants(): HasMany
    {
        return $this->hasMany(ProductVariant::class)->where('is_active', true);
    }

    public function images(): HasMany
    {
        return $this->hasMany(ProductImage::class)->orderBy('sort_order')->orderBy('id');
    }

    public function reviews(): HasMany
    {
        return $this->hasMany(Review::class);
    }

    public function approvedReviews(): HasMany
    {
        return $this->hasMany(Review::class)->where('status', 'approved');
    }

    /** Visible in the store: status active, and its category (if any) is active too. */
    public function scopeVisible(Builder $q): Builder
    {
        return $q->where('status', 'active')
            ->where(fn ($w) => $w->whereNull('category_id')->orWhereHas('category', fn ($c) => $c->where('is_active', true)));
    }

    /** Sum of stock across active variants (uses the eager-loaded relation when present). */
    public function totalStock(): int
    {
        $variants = $this->relationLoaded('activeVariants') ? $this->activeVariants : $this->activeVariants()->get();

        return (int) $variants->sum('stock');
    }

    /**
     * Rarity badge data for the store:
     *  sold out → no badge (the card says "Sold out")
     *  is_limited → "قطعة نادرة"
     *  stock at or below the threshold → "باقي X قطع"
     */
    public function rarity(): array
    {
        $stock = $this->totalStock();
        $threshold = (int) config('nodra.low_stock_threshold', 5);

        return [
            'sold_out' => $stock <= 0,
            'limited' => $stock > 0 && $this->is_limited,
            'left' => $stock > 0 && $stock <= $threshold ? $stock : null,
        ];
    }
}
