<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\Catalog\ProductCardResource;
use App\Models\Product;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** The signed-in shopper's wishlist (guests keep theirs in the browser and sync on sign-in). */
class WishlistController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $ids = $request->user()->wishlist()->pluck('products.id');

        return response()->json([
            'ids' => $ids,
            'data' => ProductCardResource::collection(
                CatalogController::cardQuery(Product::visible()->whereIn('id', $ids))->get()
            ),
        ]);
    }

    public function add(Request $request, Product $product): JsonResponse
    {
        abort_unless(Product::visible()->whereKey($product->id)->exists(), 404);
        $request->user()->wishlist()->syncWithoutDetaching([$product->id]);

        return $this->ids($request);
    }

    public function remove(Request $request, Product $product): JsonResponse
    {
        $request->user()->wishlist()->detach($product->id);

        return $this->ids($request);
    }

    /** Merge the browser's guest wishlist into the account (after sign-in). */
    public function sync(Request $request): JsonResponse
    {
        $data = $request->validate(['product_ids' => ['present', 'array', 'max:200'], 'product_ids.*' => ['integer']]);
        $valid = Product::visible()->whereIn('id', $data['product_ids'])->pluck('id');
        $request->user()->wishlist()->syncWithoutDetaching($valid);

        return $this->ids($request);
    }

    private function ids(Request $request): JsonResponse
    {
        return response()->json(['ids' => $request->user()->wishlist()->pluck('products.id')]);
    }
}
