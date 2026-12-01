<?php

namespace App\Http\Controllers;

use App\Models\Category;
use App\Models\Page;
use App\Models\Product;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Str;

/**
 * Serves the built React app (public/spa/index.html) for every non-API URL,
 * with the page's <title>, description, canonical, hreflang, Open Graph and
 * (for products) JSON-LD injected server-side, so crawlers and link previews
 * see real content.
 */
class SpaController extends Controller
{
    public function __invoke(Request $request): Response
    {
        $shell = public_path('spa/index.html');

        if (! is_file($shell)) {
            return response(
                'Frontend not built yet. Run "npm run build" in /frontend, or use the Vite dev server (http://localhost:5173).',
                503,
            )->header('Content-Type', 'text/plain; charset=UTF-8');
        }

        $locale = $request->query('lang') === 'en' ? 'en' : 'ar';
        app()->setLocale($locale);
        $base = rtrim(config('app.url'), '/');
        $url = $base.'/'.ltrim($request->path() === '/' ? '' : $request->path(), '/');

        $meta = $this->pageMeta($request->path(), $locale, $base);
        $status = $meta['status'] ?? 200;

        $tags = [
            '<title>'.e($meta['title']).'</title>',
            '<meta name="description" content="'.e($meta['description']).'">',
            '<link rel="canonical" href="'.e($url).'">',
            '<link rel="alternate" hreflang="ar" href="'.e($url).'">',
            '<link rel="alternate" hreflang="en" href="'.e($url.'?lang=en').'">',
            '<meta property="og:type" content="'.($meta['og_type'] ?? 'website').'">',
            '<meta property="og:site_name" content="'.($locale === 'ar' ? 'نُدرة' : 'Nodra').'">',
            '<meta property="og:title" content="'.e($meta['title']).'">',
            '<meta property="og:description" content="'.e($meta['description']).'">',
            '<meta property="og:url" content="'.e($url).'">',
            '<meta property="og:locale" content="'.($locale === 'ar' ? 'ar_EG' : 'en_US').'">',
            '<meta name="twitter:card" content="summary_large_image">',
        ];
        if (! empty($meta['image'])) {
            $tags[] = '<meta property="og:image" content="'.e($meta['image']).'">';
        } else {
            // Share card for WhatsApp, Facebook, X…: a branded 1200×630 image (public/og-image.jpg)
            $card = $base.'/og-image.jpg?v='.(@filemtime(public_path('og-image.jpg')) ?: 1);
            $alt = $locale === 'ar' ? 'نُدرة — لوكات كاملة من راسك لرجلك' : 'Nodra — complete looks, head to toe';
            array_push($tags,
                '<meta property="og:image" content="'.e($card).'">',
                '<meta property="og:image:secure_url" content="'.e($card).'">',
                '<meta property="og:image:type" content="image/jpeg">',
                '<meta property="og:image:width" content="1200">',
                '<meta property="og:image:height" content="630">',
                '<meta property="og:image:alt" content="'.e($alt).'">',
                '<meta name="twitter:image" content="'.e($card).'">',
            );
        }
        if ($status === 404) {
            $tags[] = '<meta name="robots" content="noindex">';
        }
        if (! empty($meta['jsonld'])) {
            // JSON_HEX_TAG keeps "</script>" inside product text from closing the tag
            $tags[] = '<script type="application/ld+json">'.json_encode($meta['jsonld'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG).'</script>';
        }

        $html = file_get_contents($shell);
        // The shell carries a placeholder block between these markers (see frontend/index.html)
        $html = preg_replace('/<!--seo-->.*?<!--\/seo-->/s', implode("\n    ", $tags), $html, 1);
        $html = preg_replace('/<html([^>]*)lang="[^"]*"([^>]*)dir="[^"]*"/', '<html$1lang="'.$locale.'"$2dir="'.($locale === 'ar' ? 'rtl' : 'ltr').'"', $html, 1);

        return response($html, $status)->header('Content-Type', 'text/html; charset=UTF-8');
    }

    /** Title/description per route; products and categories come from the database. */
    private function pageMeta(string $path, string $locale, string $base): array
    {
        $default = config("nodra.seo.$locale");
        $brand = $locale === 'ar' ? 'نُدرة' : 'Nodra';
        $tr = fn ($m, $f) => $m->{"{$f}_{$locale}"} ?: ($m->{"{$f}_ar"} ?: $m->{"{$f}_en"});
        $clip = fn (?string $s) => Str::limit(trim(preg_replace('/\s+/u', ' ', strip_tags((string) $s))), 160);

        if (preg_match('#^product/([a-z0-9-]+)$#', $path, $m)) {
            $p = Product::visible()->where('slug', $m[1])->with(['images', 'activeVariants', 'category'])
                ->withAvg('approvedReviews', 'rating')->withCount('approvedReviews')->first();
            if (! $p) {
                return $default + ['status' => 404];
            }
            $image = $p->images->first() ? $base.$p->images->first()->url() : null;
            $inStock = $p->totalStock() > 0;

            return [
                'title' => $tr($p, 'name').' | '.$brand,
                'description' => $clip($tr($p, 'description')) ?: $default['description'],
                'image' => $image,
                'og_type' => 'product',
                'jsonld' => array_filter([
                    '@context' => 'https://schema.org',
                    '@type' => 'Product',
                    'name' => $tr($p, 'name'),
                    'description' => $clip($tr($p, 'description')) ?: null,
                    'image' => $p->images->map(fn ($i) => $base.$i->url())->values()->all() ?: null,
                    'sku' => (string) $p->id,
                    'brand' => ['@type' => 'Brand', 'name' => 'Nodra'],
                    'category' => $p->category ? $tr($p->category, 'name') : null,
                    'aggregateRating' => $p->approved_reviews_count > 0 ? [
                        '@type' => 'AggregateRating',
                        'ratingValue' => round((float) $p->approved_reviews_avg_rating, 1),
                        'reviewCount' => (int) $p->approved_reviews_count,
                    ] : null,
                    'offers' => [
                        '@type' => 'Offer',
                        'url' => $base.'/product/'.$p->slug,
                        'priceCurrency' => 'EGP',
                        'price' => number_format((float) $p->price, 2, '.', ''),
                        'availability' => $inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
                        'itemCondition' => 'https://schema.org/NewCondition',
                    ],
                ]),
            ];
        }

        if (preg_match('#^shop/([a-z0-9-]+)$#', $path, $m)) {
            $c = Category::active()->where('slug', $m[1])->first();
            if (! $c) {
                return $default + ['status' => 404];
            }

            return [
                'title' => $tr($c, 'name').' | '.$brand,
                'description' => $clip($tr($c, 'description')) ?: $default['description'],
            ];
        }

        if (preg_match('#^page/([a-z0-9-]+)$#', $path, $m)) {
            $pg = Page::where('slug', $m[1])->where('is_published', true)->first();
            if (! $pg) {
                return $default + ['status' => 404];
            }

            return [
                'title' => $tr($pg, 'title').' | '.$brand,
                'description' => $tr($pg, 'meta_description') ?: ($clip(preg_replace('/[#*\-]+/', ' ', (string) $tr($pg, 'body'))) ?: $default['description']),
            ];
        }

        if ($path === 'looks') {
            return ['title' => ($locale === 'ar' ? 'اللوكات' : 'Looks').' | '.$brand,
                'description' => $locale === 'ar' ? 'لوكات كاملة من نُدرة: شوفي اللوك، دوسي على أي قطعة، واختاري مقاسك.' : 'Complete Nodra looks: explore a look, tap any piece and pick your size.'];
        }

        if ($path === 'shop') {
            return ['title' => ($locale === 'ar' ? 'تسوّقي' : 'Shop').' | '.$brand, 'description' => $default['description']];
        }

        return $default;
    }

    public function robots(): Response
    {
        $base = rtrim(config('app.url'), '/');
        $body = implode("\n", [
            'User-agent: *',
            'Disallow: /admin',
            'Disallow: /account',
            'Disallow: /checkout',
            'Disallow: /cart',
            'Disallow: /order/',
            'Disallow: /api/',
            '',
            "Sitemap: {$base}/sitemap.xml",
            '',
        ]);

        return response($body)->header('Content-Type', 'text/plain; charset=UTF-8');
    }

    public function sitemap(): Response
    {
        $base = rtrim(config('app.url'), '/');
        $entries = collect([['/', null], ['/shop', null], ['/looks', null]]);

        Category::active()->ordered()->get(['slug', 'updated_at'])
            ->each(fn ($c) => $entries->push(['/shop/'.$c->slug, $c->updated_at]));
        Product::visible()->orderByDesc('updated_at')->get(['slug', 'updated_at'])
            ->each(fn ($p) => $entries->push(['/product/'.$p->slug, $p->updated_at]));
        Page::where('is_published', true)->get(['slug', 'updated_at'])
            ->each(fn ($p) => $entries->push(['/page/'.$p->slug, $p->updated_at]));

        $urls = $entries->map(fn ($e) => '  <url><loc>'.e($base.$e[0]).'</loc>'
            .($e[1] ? '<lastmod>'.$e[1]->toDateString().'</lastmod>' : '')
            .'<xhtml:link rel="alternate" hreflang="ar" href="'.e($base.$e[0]).'"/>'
            .'<xhtml:link rel="alternate" hreflang="en" href="'.e($base.$e[0].'?lang=en').'"/></url>')->implode("\n");

        $xml = '<?xml version="1.0" encoding="UTF-8"?>'."\n"
            .'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">'."\n"
            .$urls."\n</urlset>\n";

        return response($xml)->header('Content-Type', 'application/xml; charset=UTF-8');
    }
}
