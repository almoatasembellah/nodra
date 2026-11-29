<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\Catalog\CategoryResource;
use App\Models\Category;
use App\Support\Slug;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class CategoryController extends Controller
{
    /** Flat list in tree order (parents, each followed by its children). */
    public function index(): JsonResponse
    {
        $all = Category::withCount('products')->ordered()->get();
        $sorted = $all->whereNull('parent_id')->flatMap(fn ($root) => collect([$root])->merge($all->where('parent_id', $root->id)));
        // orphans (parent deleted elsewhere) at the end, so nothing disappears
        $sorted = $sorted->merge($all->diff($sorted));

        return response()->json(['data' => CategoryResource::collection($sorted->values())]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request);
        $data['slug'] = Slug::unique(Category::class, $data['slug'] ?: $data['name_en'], $data['name_ar']);
        $data['sort_order'] = (int) Category::where('parent_id', $data['parent_id'] ?? null)->max('sort_order') + 1;

        $category = Category::create($data);

        return response()->json(['data' => new CategoryResource($category->loadCount('products'))], 201);
    }

    public function update(Request $request, Category $category): JsonResponse
    {
        $data = $this->validated($request, $category);
        $data['slug'] = Slug::unique(Category::class, $data['slug'] ?: $data['name_en'], $data['name_ar'], $category->id);
        $category->update($data);

        return response()->json(['data' => new CategoryResource($category->fresh()->loadCount('products'))]);
    }

    public function destroy(Category $category): JsonResponse
    {
        if ($category->products()->exists()) {
            throw ValidationException::withMessages(['category' => __('messages.category_has_products')]);
        }
        if ($category->children()->exists()) {
            throw ValidationException::withMessages(['category' => __('messages.category_has_children')]);
        }
        $category->delete();

        return response()->json(['message' => __('messages.deleted')]);
    }

    /** Save a new order: ids in the wanted order (within one parent). */
    public function reorder(Request $request): JsonResponse
    {
        $data = $request->validate(['ids' => ['required', 'array', 'max:500'], 'ids.*' => ['integer', 'exists:categories,id']]);
        DB::transaction(function () use ($data) {
            foreach (array_values($data['ids']) as $i => $id) {
                Category::whereKey($id)->update(['sort_order' => $i + 1]);
            }
        });

        return $this->index();
    }

    private function validated(Request $request, ?Category $category = null): array
    {
        $data = $request->validate([
            'name_ar' => ['required', 'string', 'max:120'],
            'name_en' => ['required', 'string', 'max:120'],
            'slug' => ['nullable', 'string', 'max:140', 'regex:'.Slug::PATTERN, Rule::unique('categories', 'slug')->ignore($category?->id)],
            'description_ar' => ['nullable', 'string', 'max:2000'],
            'description_en' => ['nullable', 'string', 'max:2000'],
            'parent_id' => ['nullable', 'integer', Rule::exists('categories', 'id')->whereNull('parent_id')],
            'image_path' => ['nullable', 'string', 'max:255', 'regex:#^content/[A-Za-z0-9._-]+$#'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        // Two levels only (category → sub-category), and never its own parent
        if ($category && ! empty($data['parent_id'])) {
            if ((int) $data['parent_id'] === $category->id || $category->children()->exists()) {
                throw ValidationException::withMessages(['parent_id' => __('messages.category_bad_parent')]);
            }
        }
        $data['slug'] = $data['slug'] ?? null;
        $data['parent_id'] = $data['parent_id'] ?? null;
        $data['image_path'] = $data['image_path'] ?? null;

        return $data;
    }
}
