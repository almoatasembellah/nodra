<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\Catalog\ColorResource;
use App\Http\Resources\Catalog\SizeResource;
use App\Models\Color;
use App\Models\ProductVariant;
use App\Models\Size;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** Shared colour palette and size list used by every product's variants. */
class OptionController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json([
            'colors' => ColorResource::collection(Color::orderBy('sort_order')->orderBy('id')->get()),
            'sizes' => SizeResource::collection(Size::orderBy('sort_order')->orderBy('id')->get()),
        ]);
    }

    public function storeColor(Request $request): JsonResponse
    {
        $data = $this->colorRules($request);
        $data['sort_order'] = (int) Color::max('sort_order') + 1;

        return response()->json(['data' => new ColorResource(Color::create($data))], 201);
    }

    public function updateColor(Request $request, Color $color): JsonResponse
    {
        $color->update($this->colorRules($request));

        return response()->json(['data' => new ColorResource($color)]);
    }

    public function destroyColor(Color $color): JsonResponse
    {
        if (ProductVariant::where('color_id', $color->id)->exists()) {
            throw ValidationException::withMessages(['color' => __('messages.option_in_use')]);
        }
        $color->delete();

        return response()->json(['message' => __('messages.deleted')]);
    }

    public function storeSize(Request $request): JsonResponse
    {
        $data = $request->validate(['name' => ['required', 'string', 'max:30', Rule::unique('sizes', 'name')]]);
        $data['name'] = trim($data['name']);
        $data['sort_order'] = (int) Size::max('sort_order') + 1;

        return response()->json(['data' => new SizeResource(Size::create($data))], 201);
    }

    public function updateSize(Request $request, Size $size): JsonResponse
    {
        $data = $request->validate(['name' => ['required', 'string', 'max:30', Rule::unique('sizes', 'name')->ignore($size->id)]]);
        $size->update(['name' => trim($data['name'])]);

        return response()->json(['data' => new SizeResource($size)]);
    }

    public function destroySize(Size $size): JsonResponse
    {
        if (ProductVariant::where('size_id', $size->id)->exists()) {
            throw ValidationException::withMessages(['size' => __('messages.option_in_use')]);
        }
        $size->delete();

        return response()->json(['message' => __('messages.deleted')]);
    }

    /** Body: { type: "colors"|"sizes", ids: [...] } in the wanted order. */
    public function reorder(Request $request): JsonResponse
    {
        $data = $request->validate(['type' => ['required', 'in:colors,sizes'], 'ids' => ['required', 'array', 'max:500'], 'ids.*' => ['integer']]);
        $model = $data['type'] === 'colors' ? Color::class : Size::class;
        DB::transaction(function () use ($data, $model) {
            foreach (array_values($data['ids']) as $i => $id) {
                $model::whereKey($id)->update(['sort_order' => $i + 1]);
            }
        });

        return $this->index();
    }

    private function colorRules(Request $request): array
    {
        $data = $request->validate([
            'name_ar' => ['required', 'string', 'max:60'],
            'name_en' => ['required', 'string', 'max:60'],
            'hex' => ['required', 'regex:/^#[0-9A-Fa-f]{6}$/'],
        ]);
        $data['hex'] = strtoupper($data['hex']);

        return $data;
    }
}
