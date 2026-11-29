<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ProductImage extends Model
{
    protected $fillable = ['product_id', 'color_id', 'path', 'width', 'height', 'alt_ar', 'alt_en', 'sort_order'];

    protected function casts(): array
    {
        return ['width' => 'integer', 'height' => 'integer', 'sort_order' => 'integer', 'color_id' => 'integer'];
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    /** Root-relative URL (/uploads/…) so it works on any host: localhost, LAN IP or the live domain. */
    public function url(): string
    {
        return '/uploads/'.ltrim($this->path, '/');
    }
}
