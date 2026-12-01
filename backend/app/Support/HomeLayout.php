<?php

namespace App\Support;

use App\Models\Setting;
use Illuminate\Validation\ValidationException;

/**
 * The home page: a fixed set of sections the admin can reorder, switch on/off
 * and edit (texts in both languages, images, links). Stored as JSON in settings.
 */
final class HomeLayout
{
    public const KEY = 'home_layout';

    public const TYPES = ['hero', 'featured', 'categories', 'new_arrivals', 'values', 'banner'];

    /** Placeholder content until the admin edits it. */
    public static function defaults(): array
    {
        return [
            [
                'type' => 'hero', 'enabled' => true, 'image' => null,
                'eyebrow_ar' => 'مجموعة الموسم', 'eyebrow_en' => "The season's edit",
                'title_ar' => 'قطع تتلبس كتير، وتتحكى أكتر', 'title_en' => "Pieces you'll wear often, and talk about more",
                'text_ar' => 'نُدرة بتختار كل قطعة بإيدها: خامات حلوة، قصّات هادية، وكميات قليلة.',
                'text_en' => 'Nodra hand-picks every piece: good fabrics, quiet cuts, small runs.',
                'cta_label_ar' => 'تسوّقي الجديد', 'cta_label_en' => 'Shop new in', 'cta_link' => '/shop',
                'cta2_label_ar' => 'شوفي اللوكات', 'cta2_label_en' => 'See the looks', 'cta2_link' => '/looks',
            ],
            [
                'type' => 'featured', 'enabled' => true, 'limit' => 8,
                'title_ar' => 'مختارات نُدرة', 'title_en' => 'The Nodra edit',
                'subtitle_ar' => 'قطع اخترناها لك الموسم ده.', 'subtitle_en' => 'Pieces we picked for you this season.',
            ],
            [
                'type' => 'categories', 'enabled' => true,
                'title_ar' => 'تسوّقي حسب القسم', 'title_en' => 'Shop by category',
            ],
            [
                'type' => 'new_arrivals', 'enabled' => true, 'limit' => 8,
                'title_ar' => 'وصل حديثًا', 'title_en' => 'New in',
                'subtitle_ar' => '', 'subtitle_en' => '',
            ],
            [
                'type' => 'banner', 'enabled' => false, 'image' => null,
                'title_ar' => 'عنوان البانر', 'title_en' => 'Banner title',
                'text_ar' => '', 'text_en' => '',
                'cta_label_ar' => 'اكتشفي', 'cta_label_en' => 'Discover', 'cta_link' => '/shop',
            ],
            [
                'type' => 'values', 'enabled' => true,
                'items' => [
                    ['title_ar' => 'توصيل لكل المحافظات', 'title_en' => 'Delivery to every governorate',
                        'text_ar' => 'سعر الشحن بيتحسب حسب محافظتك قبل ما تأكدي الطلب.', 'text_en' => 'Shipping is priced by your governorate before you confirm.'],
                    ['title_ar' => 'ادفعي زي ما تحبي', 'title_en' => 'Pay your way',
                        'text_ar' => 'كاش عند الاستلام، أو كارت ومحافظ إلكترونية.', 'text_en' => 'Cash on delivery, or card and mobile wallets.'],
                    ['title_ar' => 'كميات قليلة', 'title_en' => 'Small runs',
                        'text_ar' => 'كل مقاس ليه مخزونه، وبنقولك بصراحة لما القطعة تقرب تخلص.', 'text_en' => "Every size has its own stock, and we tell you honestly when it's nearly gone."],
                ],
            ],
        ];
    }

    /** Saved layout, completed with any section type added in a later version. */
    public static function get(): array
    {
        $saved = json_decode((string) Setting::get(self::KEY, ''), true);
        if (! is_array($saved)) {
            return self::defaults();
        }
        $byType = collect(self::defaults())->keyBy('type');
        $out = [];
        foreach ($saved as $s) {
            if (isset($s['type']) && $byType->has($s['type'])) {
                $out[] = array_merge($byType[$s['type']], $s);
                $byType->forget($s['type']);
            }
        }

        return array_merge($out, $byType->values()->all());
    }

    /** Validate and keep only known keys (no HTML is ever rendered from these). */
    public static function clean(array $sections): array
    {
        $types = collect($sections)->pluck('type');
        if ($types->diff(self::TYPES)->isNotEmpty() || $types->duplicates()->isNotEmpty() || $types->count() !== count(self::TYPES)) {
            throw ValidationException::withMessages(['sections' => __('messages.home_bad_sections')]);
        }
        $defaults = collect(self::defaults())->keyBy('type');

        return collect($sections)->map(function ($s) use ($defaults) {
            $base = $defaults[$s['type']];
            $clean = ['type' => $s['type'], 'enabled' => (bool) ($s['enabled'] ?? false)];
            foreach ($base as $key => $default) {
                if (in_array($key, ['type', 'enabled'], true)) {
                    continue;
                }
                $value = $s[$key] ?? $default;
                $clean[$key] = match (true) {
                    $key === 'image' => self::imagePath($value),
                    $key === 'limit' => max(4, min(16, (int) $value)),
                    str_ends_with($key, '_link') => self::link($value),
                    $key === 'items' => self::items($value, $default),
                    default => mb_substr(trim((string) $value), 0, 300),
                };
            }

            return $clean;
        })->values()->all();
    }

    private static function imagePath(mixed $v): ?string
    {
        return is_string($v) && preg_match('#^content/[A-Za-z0-9._-]+$#', $v) ? $v : null;
    }

    /** Only links inside the store ("/shop/…") — never javascript: or other sites. */
    private static function link(mixed $v): string
    {
        $v = trim((string) $v);

        return preg_match('#^/[A-Za-z0-9/_\-?=&.]*$#', $v) && ! str_starts_with($v, '//') ? $v : '/shop';
    }

    private static function items(mixed $v, array $default): array
    {
        $items = is_array($v) ? array_slice(array_values($v), 0, 3) : $default;

        return array_map(fn ($i) => [
            'title_ar' => mb_substr(trim((string) ($i['title_ar'] ?? '')), 0, 120),
            'title_en' => mb_substr(trim((string) ($i['title_en'] ?? '')), 0, 120),
            'text_ar' => mb_substr(trim((string) ($i['text_ar'] ?? '')), 0, 300),
            'text_en' => mb_substr(trim((string) ($i['text_en'] ?? '')), 0, 300),
        ], $items);
    }

    public static function imageUrl(?string $path): ?string
    {
        return $path ? '/uploads/'.$path : null;
    }
}
