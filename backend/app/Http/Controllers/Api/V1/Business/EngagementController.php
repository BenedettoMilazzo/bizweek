<?php

namespace App\Http\Controllers\Api\V1\Business;

use App\Http\Controllers\Controller;
use App\Services\Engagement\BookingService;
use App\Services\Engagement\CouponService;
use App\Services\Engagement\FollowService;
use App\Services\Engagement\InsightsService;
use App\Services\Engagement\MessageService;
use App\Services\Engagement\OrderService;
use App\Support\ApiResponse;
use App\Support\Tenancy\TenantContext;
use Illuminate\Http\Request;

/**
 * Area attivita' (livello "user"): messaggi ricevuti, ordini ricevuti, prenotazioni, coupon/promozioni,
 * aggiornamenti per i follower e analytics. Sempre e solo sull'attivita' corrente (X-Business-Id, membership verificata).
 */
class EngagementController extends Controller
{
    public function __construct(
        private TenantContext $ctx,
        private MessageService $messages,
        private OrderService $orders,
        private BookingService $bookings,
        private CouponService $coupons,
        private FollowService $follows,
        private InsightsService $insights,
    ) {}

    // ---- riepilogo + analytics
    public function summary() { return ApiResponse::ok($this->insights->businessSummary($this->ctx->business())); }

    public function analytics(Request $r)
    {
        $days = (int) ($r->validate(['days' => 'nullable|integer|in:7,30,90,180,365'])['days'] ?? 30);
        return ApiResponse::ok($this->insights->businessAnalytics($this->ctx->business(), $days));
    }

    // ---- messaggi ricevuti
    public function messages(Request $r)
    {
        $p = $r->validate(['status' => 'nullable|in:new,read,archived,spam', 'q' => 'nullable|string|max:100', 'per_page' => 'nullable|integer|min:1|max:100']);
        return ApiResponse::paginated($this->messages->businessList($this->ctx->business(), $p));
    }

    public function message(int $messageId) { return ApiResponse::ok($this->messages->businessThread($this->ctx->business(), $messageId)); }

    public function updateMessage(Request $r, int $messageId)
    {
        $data = $r->validate(['status' => 'required|in:new,read,archived,spam']);
        return ApiResponse::ok($this->messages->setStatus($this->ctx->business(), $messageId, $data['status']));
    }

    public function replyMessage(Request $r, int $messageId)
    {
        $data = $r->validate(['body' => 'required|string|min:2|max:4000']);
        return ApiResponse::created($this->messages->reply($this->ctx->business(), $messageId, $r->user(), $data['body'], 'business'));
    }

    // ---- ordini ricevuti
    public function orders(Request $r)
    {
        $p = $r->validate(['status' => 'nullable|in:pending,confirmed,ready,completed,cancelled,rejected', 'q' => 'nullable|string|max:100', 'per_page' => 'nullable|integer|min:1|max:100']);
        return ApiResponse::paginated($this->orders->businessList($this->ctx->business(), $p));
    }

    public function order(int $orderId) { return ApiResponse::ok($this->orders->businessShow($this->ctx->business(), $orderId)); }

    public function updateOrderStatus(Request $r, int $orderId)
    {
        $data = $r->validate(['status' => 'required|in:confirmed,ready,completed,cancelled,rejected', 'note' => 'nullable|string|max:1000']);
        return ApiResponse::ok($this->orders->updateStatus($this->ctx->business(), $orderId, $data['status'], $data['note'] ?? null, $r->user()));
    }

    // ---- prenotazioni
    public function bookings(Request $r)
    {
        $p = $r->validate(['from' => 'nullable|date', 'to' => 'nullable|date', 'status' => 'nullable|in:pending,confirmed,cancelled,completed,no_show']);
        return ApiResponse::ok($this->bookings->list($this->ctx->business(), $p));
    }

    public function storeBooking(Request $r)
    {
        return ApiResponse::created($this->bookings->create($this->ctx->business(), $r->validate(BookingService::rules()), $r->user()));
    }

    public function updateBooking(Request $r, int $bookingId)
    {
        return ApiResponse::ok($this->bookings->update($this->ctx->business(), $bookingId, $r->validate(BookingService::rules(true))));
    }

    public function destroyBooking(int $bookingId)
    {
        $this->bookings->delete($this->ctx->business(), $bookingId);
        return ApiResponse::ok(['deleted' => true]);
    }

    public function bookingSettings()
    {
        return ApiResponse::ok($this->bookings->availabilityConfig($this->ctx->business()));
    }

    public function updateBookingSettings(Request $r)
    {
        $data = $r->validate(BookingService::availabilityRules());
        return ApiResponse::ok($this->bookings->updateAvailability($this->ctx->business(), $data));
    }

    // ---- coupon / promozioni
    public function coupons(Request $r) { return ApiResponse::ok($this->coupons->list($this->ctx->business(), $r->only('state'))); }

    public function storeCoupon(Request $r)
    {
        return ApiResponse::created($this->coupons->create($this->ctx->business(), $r->validate($this->couponRules()), $r->user()));
    }

    public function updateCoupon(Request $r, int $couponId)
    {
        return ApiResponse::ok($this->coupons->update($this->ctx->business(), $couponId, $r->validate($this->couponRules(true))));
    }

    public function destroyCoupon(int $couponId)
    {
        $this->coupons->delete($this->ctx->business(), $couponId);
        return ApiResponse::ok(['deleted' => true]);
    }

    private function couponRules(bool $partial = false): array
    {
        $req = $partial ? 'sometimes|' : 'required|';
        return [
            'code' => $req.'string|min:3|max:40|regex:/^[A-Za-z0-9_-]+$/',
            'title' => $req.'string|max:150',
            'description' => 'nullable|string|max:2000',
            'discount_type' => $req.'in:percent,fixed,free',
            'discount_value' => 'nullable|integer|min:0|max:10000000',
            'min_order_cents' => 'nullable|integer|min:0|max:10000000',
            'starts_at' => 'nullable|date',
            'ends_at' => 'nullable|date|after_or_equal:starts_at',
            'max_redemptions' => 'nullable|integer|min:1|max:1000000',
            'is_active' => 'sometimes|boolean',
            'notify_followers' => 'sometimes|boolean',
        ];
    }

    // ---- follower e aggiornamenti
    public function followers(Request $r)
    {
        $p = $r->validate(['q' => 'nullable|string|max:100', 'per_page' => 'nullable|integer|min:1|max:100', 'page' => 'nullable|integer|min:1']);
        $b = $this->ctx->business();
        return ApiResponse::paginated($this->follows->listFollowers($b, $p), null, [
            'followers_count' => $this->follows->followersCount($b),
        ]);
    }

    public function updates()
    {
        $b = $this->ctx->business();
        return ApiResponse::ok(['followers_count' => $this->follows->followersCount($b), 'items' => $this->follows->updatesForBusiness($b)]);
    }

    public function storeUpdate(Request $r)
    {
        $data = $r->validate(['title' => 'required|string|max:150', 'body' => 'nullable|string|max:4000', 'link_url' => 'nullable|url|max:500']);
        return ApiResponse::created($this->follows->publish($this->ctx->business(), $r->user(), $data + ['type' => 'news']));
    }

    public function destroyUpdate(int $updateId)
    {
        $this->follows->deleteUpdate($this->ctx->business(), $updateId);
        return ApiResponse::ok(['deleted' => true]);
    }
}
