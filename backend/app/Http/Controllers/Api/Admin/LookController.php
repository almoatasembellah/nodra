<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\Look;
use App\Models\Product;
use App\Support\Slug;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/** Looks Builder: photo, pieces (with the colour worn) and where each pin sits on the photo. */
class LookController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json(['data' => Look::withCount('items')->orderBy('sort_order')->orderBy('id')->get()->map(fn ($l) => [
            'id' => $l->id, 'name_ar' => $l->name_ar, 'name_en' => $l->name_en, 'image' => $l->imageUrl(),
            'items_count' => $l->items_count, 'is_active' => $l->is_active, 'bundle_discount' => $l->bundle_discount,
        ])]);
    }

    public function show(Look $look): JsonResponse
    {
        return response()->json(['data' => $this->present($look)]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request);
        $look = DB::transaction(function () use ($data) {
            $look = Look::create($this->fields($data) + ['sort_order' => (int) Look::max('sort_order') + 1]);
            $this->syncItems($look, $data['items']);

            return $look;
        });

        return response()->json(['data' => $this->present($look)], 201);
    }

    public function update(Request $request, Look $look): JsonResponse
    {
        $data = $this->validated($request);
        DB::transaction(function () use ($look, $data) {
            $look->update($this->fields($data));
            $this->syncItems($look, $data['items']);
        });

        return response()->json(['data' => $this->present($look->fresh())]);
    }

    public function destroy(Look $look): JsonResponse
    {
        $look->delete();

        return response()->json(['message' => __('messages.deleted')]);
    }

    public function reorder(Request $request): JsonResponse
    {
        $data = $request->validate(['ids' => ['required', 'array'], 'ids.*' => ['integer']]);
        DB::transaction(function () use ($data) {
            foreach (array_values($data['ids']) as $i => $id) {
                Look::whereKey($id)->update(['sort_order' => $i + 1]);
            }
        });

        return $this->index();
    }

    /** Product search for adding pieces: name, price, photo and the colours it comes in. */
    public function products(Request $request): JsonResponse
    {
        $q = $request->validate(['q' => ['nullable', 'string', 'max:100']])['q'] ?? null;
        $products = Product::query()
            ->with(['images' => fn ($i) => $i->limit(1), 'activeVariants.color'])
            ->when($q, function ($query, $term) {
                $like = '%'.str_replace(['%', '_'], ['\%', '\_'], $term).'%';
                $query->where(fn ($w) => $w->where('name_ar', 'like', $like)->orWhere('name_en', 'like', $like)
                    ->orWhereHas('variants', fn ($v) => $v->where('sku', 'like', $like)));
            })
            ->orderByRaw("status = 'active' desc")->latest('id')->limit(20)->get();

        return response()->json(['data' => $products->map(fn ($p) => ['product_id' => $p->id] + $this->productCard($p))->values()]);
    }

    private function productCard(Product $p): array
    {
        return [
            'name_ar' => $p->name_ar, 'name_en' => $p->name_en, 'status' => $p->status,
            'price' => (float) $p->price, 'image' => $p->images->first()?->url(),
            'colors' => $p->activeVariants->pluck('color')->filter()->unique('id')
                ->map(fn ($c) => ['id' => $c->id, 'name' => Slug::tr($c, 'name'), 'hex' => $c->hex])->values(),
        ];
    }

    private function validated(Request $request): array
    {
        $data = $request->validate([
            'name_ar' => ['required', 'string', 'max:120'],
            'name_en' => ['required', 'string', 'max:120'],
            'description_ar' => ['nullable', 'string', 'max:300'],
            'description_en' => ['nullable', 'string', 'max:300'],
            'image_path' => ['nullable', 'string', 'max:255', 'regex:#^content/[A-Za-z0-9._-]+$#'],
            'bundle_discount' => ['required', 'integer', 'min:0', 'max:50'],
            'is_active' => ['required', 'boolean'],
            'items' => ['present', 'array', 'max:8'],
            'items.*.product_id' => ['required', 'integer', 'exists:products,id', 'distinct'],
            'items.*.color_id' => ['nullable', 'integer', 'exists:colors,id'],
            'items.*.pin_x' => ['required', 'numeric', 'min:0', 'max:100'],
            'items.*.pin_y' => ['required', 'numeric', 'min:0', 'max:100'],
        ]);
        if ($data['is_active'] && empty($data['image_path'])) {
            throw ValidationException::withMessages(['image_path' => __('messages.look_needs_image')]);
        }
        if ($data['is_active'] && count($data['items']) < 1) {
            throw ValidationException::withMessages(['items' => __('messages.look_needs_items')]);
        }

        return $data;
    }

    private function fields(array $d): array
    {
        return [
            'name_ar' => $d['name_ar'], 'name_en' => $d['name_en'],
            'description_ar' => $d['description_ar'] ?? null, 'description_en' => $d['description_en'] ?? null,
            'image_path' => $d['image_path'] ?? null, 'bundle_discount' => $d['bundle_discount'], 'is_active' => $d['is_active'],
        ];
    }

    private function syncItems(Look $look, array $items): void
    {
        $look->items()->delete();
        foreach (array_values($items) as $i => $it) {
            $look->items()->create([
                'product_id' => $it['product_id'], 'color_id' => $it['color_id'] ?? null,
                'pin_x' => round((float) $it['pin_x'], 2), 'pin_y' => round((float) $it['pin_y'], 2), 'sort_order' => $i + 1,
            ]);
        }
    }

    private function present(Look $look): array
    {
        $look->load('items.product.images', 'items.product.activeVariants.color');

        return [
            'id' => $look->id, 'name_ar' => $look->name_ar, 'name_en' => $look->name_en,
            'description_ar' => $look->description_ar, 'description_en' => $look->description_en,
            'image_path' => $look->image_path, 'image' => $look->imageUrl(),
            'bundle_discount' => $look->bundle_discount, 'is_active' => $look->is_active,
            'items' => $look->items->map(fn ($i) => [
                'product_id' => $i->product_id, 'color_id' => $i->color_id, 'pin_x' => $i->pin_x, 'pin_y' => $i->pin_y,
                'product' => $i->product ? $this->productCard($i->product) : null,
            ])->values(),
        ];
    }
}
