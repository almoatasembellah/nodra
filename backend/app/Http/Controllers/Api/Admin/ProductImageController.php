<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\ProductImage;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * Product photos. The admin app resizes photos in the browser before upload
 * (max 1800px, WebP/JPEG), so the server only validates and stores them:
 * no GD/Imagick needed.
 */
class ProductImageController extends Controller
{
    private const MAX_IMAGES = 20;

    public function store(Request $request, Product $product): JsonResponse
    {
        $request->validate([
            'images' => ['required', 'array', 'min:1', 'max:10'],
            'images.*' => ['file', 'mimes:jpg,jpeg,png,webp', 'max:6144'], // KB
            'color_id' => ['nullable', 'integer', 'exists:colors,id'],
        ]);

        if ($product->images()->count() + count($request->file('images')) > self::MAX_IMAGES) {
            return response()->json(['message' => __('messages.too_many_images', ['max' => self::MAX_IMAGES]), 'code' => 'TOO_MANY_IMAGES'], 422);
        }

        $order = (int) $product->images()->max('sort_order');
        $created = [];

        foreach ($request->file('images') as $file) {
            $size = @getimagesize($file->getRealPath()) ?: [null, null];
            $ext = strtolower($file->guessExtension() ?: $file->getClientOriginalExtension() ?: 'jpg');
            $path = $file->storeAs("products/{$product->id}", Str::uuid().'.'.$ext, 'uploads');

            $created[] = $product->images()->create([
                'path' => $path,
                'width' => $size[0],
                'height' => $size[1],
                'color_id' => $request->input('color_id'),
                'sort_order' => ++$order,
            ]);
        }

        return response()->json(['data' => $this->present($product)], 201);
    }

    public function update(Request $request, Product $product, ProductImage $image): JsonResponse
    {
        abort_unless($image->product_id === $product->id, 404);
        $data = $request->validate([
            'color_id' => ['nullable', 'integer', 'exists:colors,id'],
            'alt_ar' => ['nullable', 'string', 'max:200'],
            'alt_en' => ['nullable', 'string', 'max:200'],
        ]);
        $image->update($data);

        return response()->json(['data' => $this->present($product)]);
    }

    public function reorder(Request $request, Product $product): JsonResponse
    {
        $data = $request->validate(['ids' => ['required', 'array'], 'ids.*' => ['integer']]);
        DB::transaction(function () use ($data, $product) {
            foreach (array_values($data['ids']) as $i => $id) {
                $product->images()->whereKey($id)->update(['sort_order' => $i + 1]);
            }
        });

        return response()->json(['data' => $this->present($product)]);
    }

    public function destroy(Product $product, ProductImage $image): JsonResponse
    {
        abort_unless($image->product_id === $product->id, 404);
        Storage::disk('uploads')->delete($image->path);
        $image->delete();

        return response()->json(['data' => $this->present($product)]);
    }

    private function present(Product $product): array
    {
        return $product->images()->get()->map(fn ($i) => [
            'id' => $i->id,
            'url' => $i->url(),
            'width' => $i->width,
            'height' => $i->height,
            'color_id' => $i->color_id,
            'alt_ar' => $i->alt_ar,
            'alt_en' => $i->alt_en,
            'sort_order' => $i->sort_order,
        ])->all();
    }
}
