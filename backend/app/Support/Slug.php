<?php

namespace App\Support;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

final class Slug
{
    public const PATTERN = '/^[a-z0-9]+(?:-[a-z0-9]+)*$/';

    /**
     * Unique URL slug for $modelClass from the given text (English name preferred;
     * Arabic is transliterated). Adds -2, -3… on clashes.
     *
     * @param  class-string<Model>  $modelClass
     */
    public static function unique(string $modelClass, ?string $preferred, ?string $fallback = null, ?int $ignoreId = null): string
    {
        $base = Str::slug((string) $preferred);
        if ($base === '' && $fallback) {
            $base = Str::slug($fallback, '-', 'ar');
        }
        $base = Str::limit($base !== '' ? $base : Str::lower(Str::random(6)), 120, '');
        $base = trim($base, '-');

        $slug = $base;
        $n = 2;
        while ($modelClass::where('slug', $slug)->when($ignoreId, fn ($q) => $q->whereKeyNot($ignoreId))->exists()) {
            $slug = "{$base}-{$n}";
            $n++;
        }

        return $slug;
    }

    /** The value in the current language, falling back to Arabic then English. */
    public static function tr(Model $m, string $field): ?string
    {
        $lang = app()->getLocale() === 'en' ? 'en' : 'ar';

        return $m->{"{$field}_{$lang}"} ?: ($m->{"{$field}_ar"} ?: $m->{"{$field}_en"});
    }
}
