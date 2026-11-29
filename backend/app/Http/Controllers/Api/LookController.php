<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\Catalog\ProductResource;
use App\Models\Look;
use App\Models\Product;
use App\Support\Slug;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Storage;

/** The Looks (runway) page: every active look with its photo, pins and full product data for picking sizes. */
class LookController extends Controller
{
    public function index(): JsonResponse
    {
        $looks = Look::active()->whereNotNull('image_path')->orderBy('sort_order')->orderBy('id')->with('items')->get();

        $productIds = $looks->flatMap(fn ($l) => $l->items->pluck('product_id'))->unique();
        $products = Product::visible()->whereIn('id', $productIds)
            ->with(['images', 'activeVariants.color', 'activeVariants.size', 'category'])
            ->withAvg('approvedReviews', 'rating')->withCount('approvedReviews')
            ->get()->keyBy('id');

        $data = $looks->map(function (Look $look) use ($products) {
            $items = $look->items->filter(fn ($i) => $products->has($i->product_id))->values();

            return [
                'id' => $look->id,
                'name' => Slug::tr($look, 'name'),
                'description' => Slug::tr($look, 'description'),
                'image' => $look->imageUrl(),
                // width / height of the photo, so the page can lay out the runway without downloading every photo first
                'image_ar' => $this->aspect($look->image_path),
                'bundle_discount' => $look->bundle_discount,
                'items' => $items->map(fn ($i, $n) => [
                    'n' => $n + 1,
                    'color_id' => $i->color_id,
                    'pin' => ['x' => $i->pin_x, 'y' => $i->pin_y],
                    'product' => new ProductResource($products[$i->product_id]),
                ])->values(),
            ];
        })->filter(fn ($l) => count($l['items']) > 0)->values();

        return response()->json(['data' => $data]);
    }

    /** Photo aspect from the file header only (no image library needed); cached per file, since a path never changes content. */
    private function aspect(?string $path): ?float
    {
        if (! $path) {
            return null;
        }

        return Cache::rememberForever('look-ar:'.$path, function () use ($path) {
            $file = Storage::disk('uploads')->path($path);
            $size = is_file($file) ? @getimagesize($file) : false;

            return $size && $size[1] > 0 ? round($size[0] / $size[1], 4) : null;
        });
    }
}
