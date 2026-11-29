<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\Catalog\AdminProductResource;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Support\Slug;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class ProductController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        $f = $request->validate([
            'q' => ['nullable', 'string', 'max:100'],
            'category_id' => ['nullable', 'integer'],
            'status' => ['nullable', Rule::in(Product::STATUSES)],
            'stock' => ['nullable', 'in:out,low'],
        ]);
        $threshold = (int) config('nodra.low_stock_threshold', 5);

        $products = Product::query()
            ->with(['category', 'images' => fn ($q) => $q->limit(1), 'activeVariants'])
            ->when($f['q'] ?? null, function ($q, $term) {
                $like = '%'.str_replace(['%', '_'], ['\%', '\_'], $term).'%';
                $q->where(fn ($w) => $w->where('name_ar', 'like', $like)->orWhere('name_en', 'like', $like)->orWhere('slug', 'like', $like)
                    ->orWhereHas('variants', fn ($v) => $v->where('sku', 'like', $like)));
            })
            ->when($f['category_id'] ?? null, fn ($q, $id) => $q->where('category_id', $id))
            ->when($f['status'] ?? null, fn ($q, $s) => $q->where('status', $s))
            ->when(($f['stock'] ?? null) === 'out', fn ($q) => $q->whereDoesntHave('activeVariants', fn ($v) => $v->where('stock', '>', 0)))
            ->when(($f['stock'] ?? null) === 'low', fn ($q) => $q->whereHas('activeVariants', fn ($v) => $v->where('stock', '>', 0))
                ->whereRaw('(select coalesce(sum(stock),0) from product_variants pv where pv.product_id = products.id and pv.is_active = 1) <= ?', [$threshold]))
            ->orderBy('sort_order')->latest('id')
            ->paginate(30);

        return AdminProductResource::collection($products);
    }

    public function show(Product $product): AdminProductResource
    {
        return new AdminProductResource($product->load(['category', 'images', 'variants', 'activeVariants']));
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request);

        $product = DB::transaction(function () use ($data) {
            $product = Product::create($this->productFields($data) + [
                'slug' => Slug::unique(Product::class, $data['slug'] ?: $data['name_en'], $data['name_ar']),
            ]);
            $this->syncVariants($product, $data['variants']);

            return $product;
        });

        return (new AdminProductResource($product->load(['category', 'images', 'variants', 'activeVariants'])))->response()->setStatusCode(201);
    }

    public function update(Request $request, Product $product): AdminProductResource
    {
        $data = $this->validated($request, $product);

        DB::transaction(function () use ($product, $data) {
            $product->update($this->productFields($data, $product) + [
                'slug' => Slug::unique(Product::class, $data['slug'] ?: $data['name_en'], $data['name_ar'], $product->id),
            ]);
            $this->syncVariants($product, $data['variants']);
        });

        return new AdminProductResource($product->fresh()->load(['category', 'images', 'variants', 'activeVariants']));
    }

    public function destroy(Product $product): JsonResponse
    {
        $paths = $product->images()->pluck('path')->all();
        $product->delete(); // variants + image rows cascade
        Storage::disk('uploads')->delete($paths);

        return response()->json(['message' => __('messages.deleted')]);
    }

    private function validated(Request $request, ?Product $product = null): array
    {
        $data = $request->validate([
            'name_ar' => ['required', 'string', 'max:160'],
            'name_en' => ['required', 'string', 'max:160'],
            'slug' => ['nullable', 'string', 'max:180', 'regex:'.Slug::PATTERN, Rule::unique('products', 'slug')->ignore($product?->id)],
            'category_id' => ['nullable', 'integer', 'exists:categories,id'],
            'description_ar' => ['nullable', 'string', 'max:10000'],
            'description_en' => ['nullable', 'string', 'max:10000'],
            'price' => ['required', 'numeric', 'min:0', 'max:9999999'],
            'compare_at_price' => ['nullable', 'numeric', 'min:0', 'max:9999999', 'gt:price'],
            'status' => ['required', Rule::in(Product::STATUSES)],
            'is_featured' => ['sometimes', 'boolean'],
            'is_limited' => ['sometimes', 'boolean'],
            'sort_order' => ['sometimes', 'integer', 'min:0', 'max:100000'],
            'variants' => ['required', 'array', 'min:1', 'max:300'],
            'variants.*.color_id' => ['nullable', 'integer', 'exists:colors,id'],
            'variants.*.size_id' => ['nullable', 'integer', 'exists:sizes,id'],
            'variants.*.sku' => ['nullable', 'string', 'max:64', 'distinct'],
            'variants.*.stock' => ['required', 'integer', 'min:0', 'max:100000'],
            'variants.*.price_override' => ['nullable', 'numeric', 'min:0', 'max:9999999'],
            'variants.*.is_active' => ['sometimes', 'boolean'],
        ]);

        // Each colour × size combination only once
        $combos = collect($data['variants'])->map(fn ($v) => ($v['color_id'] ?? 'x').'-'.($v['size_id'] ?? 'x'));
        if ($combos->duplicates()->isNotEmpty()) {
            throw ValidationException::withMessages(['variants' => __('messages.variant_duplicate')]);
        }

        // SKUs must not belong to another product
        $skus = collect($data['variants'])->pluck('sku')->filter()->values();
        if ($skus->isNotEmpty()) {
            $taken = ProductVariant::whereIn('sku', $skus)->when($product, fn ($q) => $q->where('product_id', '!=', $product->id))->pluck('sku');
            if ($taken->isNotEmpty()) {
                throw ValidationException::withMessages(['variants' => __('messages.sku_taken', ['sku' => $taken->implode(', ')])]);
            }
        }
        $data['slug'] = $data['slug'] ?? null;

        return $data;
    }

    private function productFields(array $data, ?Product $product = null): array
    {
        $fields = collect($data)->only([
            'name_ar', 'name_en', 'category_id', 'description_ar', 'description_en',
            'price', 'compare_at_price', 'status', 'is_featured', 'is_limited', 'sort_order',
        ])->all();
        $fields['category_id'] = $data['category_id'] ?? null;
        $fields['compare_at_price'] = $data['compare_at_price'] ?? null;

        // First time it goes live → remember when (used for "newest" sorting)
        if ($data['status'] === 'active' && ! $product?->published_at) {
            $fields['published_at'] = now();
        }

        return $fields;
    }

    /** Update matching colour×size rows, add new ones, delete the ones no longer sent. */
    private function syncVariants(Product $product, array $rows): void
    {
        $existing = $product->variants()->get()->keyBy(fn ($v) => ($v->color_id ?? 'x').'-'.($v->size_id ?? 'x'));
        $keep = [];

        foreach ($rows as $row) {
            $key = ($row['color_id'] ?? 'x').'-'.($row['size_id'] ?? 'x');
            $attrs = [
                'color_id' => $row['color_id'] ?? null,
                'size_id' => $row['size_id'] ?? null,
                'sku' => ($row['sku'] ?? null) ?: null,
                'stock' => (int) $row['stock'],
                'price_override' => $row['price_override'] ?? null,
                'is_active' => $row['is_active'] ?? true,
            ];
            $variant = $existing->get($key);
            $variant ? $variant->update($attrs) : $variant = $product->variants()->create($attrs);
            $keep[] = $variant->id;
        }

        // Rows that appear in orders are switched off (orders can still restock them on cancel);
        // rows never ordered are deleted.
        $gone = $product->variants()->whereNotIn('id', $keep);
        $ordered = \App\Models\OrderItem::whereIn('variant_id', (clone $gone)->pluck('id'))->distinct()->pluck('variant_id');
        $product->variants()->whereIn('id', $ordered)->update(['is_active' => false]);
        $product->variants()->whereNotIn('id', $keep)->whereNotIn('id', $ordered)->delete();
    }
}
