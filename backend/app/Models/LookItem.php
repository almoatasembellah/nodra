<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class LookItem extends Model
{
    protected $fillable = ['look_id', 'product_id', 'color_id', 'pin_x', 'pin_y', 'sort_order'];

    protected function casts(): array
    {
        return ['pin_x' => 'float', 'pin_y' => 'float', 'sort_order' => 'integer', 'color_id' => 'integer', 'product_id' => 'integer'];
    }

    public function look(): BelongsTo
    {
        return $this->belongsTo(Look::class);
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }
}
