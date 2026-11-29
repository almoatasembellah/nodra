<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Page extends Model
{
    protected $fillable = ['slug', 'title_ar', 'title_en', 'body_ar', 'body_en', 'meta_description_ar', 'meta_description_en', 'is_published'];

    protected $attributes = ['is_published' => true];

    protected function casts(): array
    {
        return ['is_published' => 'boolean'];
    }
}
