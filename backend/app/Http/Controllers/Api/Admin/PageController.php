<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\Page;
use App\Support\Slug;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PageController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json(['data' => Page::orderBy('id')->get()->map(fn ($p) => $this->present($p, false))]);
    }

    public function show(Page $page): JsonResponse
    {
        return response()->json(['data' => $this->present($page)]);
    }

    public function store(Request $request): JsonResponse
    {
        return response()->json(['data' => $this->present(Page::create($this->validated($request)))], 201);
    }

    public function update(Request $request, Page $page): JsonResponse
    {
        $page->update($this->validated($request, $page));

        return response()->json(['data' => $this->present($page->fresh())]);
    }

    public function destroy(Page $page): JsonResponse
    {
        $page->delete();

        return response()->json(['message' => __('messages.deleted')]);
    }

    private function validated(Request $request, ?Page $page = null): array
    {
        return $request->validate([
            'slug' => ['required', 'string', 'max:80', 'regex:'.Slug::PATTERN, Rule::unique('pages', 'slug')->ignore($page?->id)],
            'title_ar' => ['required', 'string', 'max:160'],
            'title_en' => ['required', 'string', 'max:160'],
            'body_ar' => ['nullable', 'string', 'max:60000'],
            'body_en' => ['nullable', 'string', 'max:60000'],
            'meta_description_ar' => ['nullable', 'string', 'max:300'],
            'meta_description_en' => ['nullable', 'string', 'max:300'],
            'is_published' => ['required', 'boolean'],
        ]);
    }

    private function present(Page $p, bool $full = true): array
    {
        return array_merge([
            'id' => $p->id, 'slug' => $p->slug, 'title_ar' => $p->title_ar, 'title_en' => $p->title_en,
            'is_published' => $p->is_published, 'updated_at' => $p->updated_at?->toIso8601String(),
        ], $full ? [
            'body_ar' => $p->body_ar, 'body_en' => $p->body_en,
            'meta_description_ar' => $p->meta_description_ar, 'meta_description_en' => $p->meta_description_en,
        ] : []);
    }
}
