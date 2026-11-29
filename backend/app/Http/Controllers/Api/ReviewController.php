<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\Product;
use App\Models\Review;
use App\Support\OrderStatus;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ReviewController extends Controller
{
    /** Approved reviews of a product + the star summary + the signed-in shopper's own review. */
    public function index(Request $request, string $slug): JsonResponse
    {
        $product = Product::visible()->where('slug', $slug)->firstOrFail();
        $approved = $product->approvedReviews();

        $dist = (clone $approved)->selectRaw('rating, COUNT(*) as n')->groupBy('rating')->pluck('n', 'rating');
        $page = (clone $approved)->latest()->paginate(10);
        $mine = $request->user() ? $product->reviews()->where('user_id', $request->user()->id)->first() : null;

        return response()->json([
            'data' => collect($page->items())->map(fn (Review $r) => $this->present($r)),
            'meta' => [
                'current_page' => $page->currentPage(),
                'last_page' => $page->lastPage(),
                'count' => (int) $dist->sum(),
                'average' => $dist->sum() ? round($dist->reduce(fn ($c, $n, $r) => $c + $n * $r, 0) / $dist->sum(), 1) : null,
                'distribution' => collect([5, 4, 3, 2, 1])->mapWithKeys(fn ($r) => [$r => (int) ($dist[$r] ?? 0)]),
                'mine' => $mine ? $this->present($mine) + ['status' => $mine->status] : null,
                'can_review' => (bool) $request->user(),
            ],
        ]);
    }

    /** Signed-in customers only; one review per product (editing sends it back to moderation). */
    public function store(Request $request, string $slug): JsonResponse
    {
        $product = Product::visible()->where('slug', $slug)->firstOrFail();
        $user = $request->user();
        $data = $request->validate([
            'rating' => ['required', 'integer', 'min:1', 'max:5'],
            'title' => ['nullable', 'string', 'max:120'],
            'body' => ['nullable', 'string', 'max:2000'],
        ]);

        $verified = Order::where('user_id', $user->id)->where('status', OrderStatus::DELIVERED)
            ->whereHas('items', fn ($q) => $q->where('product_id', $product->id))->exists();

        $review = Review::updateOrCreate(
            ['product_id' => $product->id, 'user_id' => $user->id],
            [
                'name' => mb_substr(trim(explode(' ', trim($user->name))[0] ?: $user->name), 0, 80),
                'rating' => $data['rating'],
                'title' => isset($data['title']) ? strip_tags($data['title']) : null,
                'body' => isset($data['body']) ? strip_tags($data['body']) : null,
                'status' => 'pending',
                'verified_purchase' => $verified,
            ],
        );

        return response()->json(['data' => $this->present($review) + ['status' => $review->status], 'message' => __('messages.review_received')], 201);
    }

    private function present(Review $r): array
    {
        return [
            'id' => $r->id,
            'name' => $r->name,
            'rating' => $r->rating,
            'title' => $r->title,
            'body' => $r->body,
            'verified' => $r->verified_purchase,
            'date' => $r->created_at?->toIso8601String(),
        ];
    }
}
