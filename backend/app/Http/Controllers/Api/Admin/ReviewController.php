<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\Review;
use App\Support\Slug;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Review moderation: nothing a customer writes is public until approved here. */
class ReviewController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $f = $request->validate(['status' => ['nullable', Rule::in(Review::STATUSES)], 'page' => ['nullable', 'integer']]);
        $counts = Review::selectRaw('status, COUNT(*) as n')->groupBy('status')->pluck('n', 'status');
        $page = Review::with(['product.images', 'user'])
            ->when($f['status'] ?? null, fn ($q, $s) => $q->where('status', $s))
            ->latest()->paginate(30);

        return response()->json([
            'data' => collect($page->items())->map(fn (Review $r) => $this->present($r)),
            'meta' => [
                'current_page' => $page->currentPage(), 'last_page' => $page->lastPage(),
                'counts' => collect(Review::STATUSES)->mapWithKeys(fn ($s) => [$s => (int) ($counts[$s] ?? 0)]),
            ],
        ]);
    }

    public function update(Request $request, Review $review): JsonResponse
    {
        $data = $request->validate(['status' => ['required', Rule::in(Review::STATUSES)]]);
        $review->update($data);

        return response()->json(['data' => $this->present($review->fresh(['product.images', 'user']))]);
    }

    public function destroy(Review $review): JsonResponse
    {
        $review->delete();

        return response()->json(['message' => __('messages.deleted')]);
    }

    private function present(Review $r): array
    {
        return [
            'id' => $r->id,
            'rating' => $r->rating,
            'title' => $r->title,
            'body' => $r->body,
            'name' => $r->name,
            'email' => $r->user?->email,
            'status' => $r->status,
            'verified' => $r->verified_purchase,
            'date' => $r->created_at?->toIso8601String(),
            'product' => $r->product ? [
                'id' => $r->product->id, 'slug' => $r->product->slug, 'name' => Slug::tr($r->product, 'name'),
                'image' => $r->product->images->first()?->url(),
            ] : null,
        ];
    }
}
