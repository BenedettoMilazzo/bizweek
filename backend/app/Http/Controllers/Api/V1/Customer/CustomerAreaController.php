<?php

namespace App\Http\Controllers\Api\V1\Customer;

use App\Http\Controllers\Controller;
use App\Services\Engagement\FollowService;
use App\Services\Engagement\InsightsService;
use App\Services\Engagement\MessageService;
use App\Services\Engagement\OrderService;
use App\Support\ApiResponse;
use Illuminate\Http\Request;

/** Area riservata del cliente (livello "customer"): ogni dato e' filtrato sull'utente autenticato. */
class CustomerAreaController extends Controller
{
    public function __construct(
        private FollowService $follows,
        private InsightsService $insights,
        private MessageService $messages,
        private OrderService $orders,
    ) {}

    public function dashboard(Request $r) { return ApiResponse::ok($this->insights->customerDashboard($r->user(), $this->follows)); }

    public function statistics(Request $r) { return ApiResponse::ok($this->insights->customerStatistics($r->user())); }

    public function analytics(Request $r)
    {
        $months = (int) ($r->validate(['months' => 'nullable|integer|in:3,6,12,24'])['months'] ?? 12);
        return ApiResponse::ok($this->insights->customerAnalytics($r->user(), $months));
    }

    // ---- schede seguite e aggiornamenti
    public function follows(Request $r) { return ApiResponse::ok($this->follows->listForCustomer($r->user())); }

    public function follow(Request $r)
    {
        $data = $r->validate(['business_id' => 'required_without:slug|nullable|integer', 'slug' => 'required_without:business_id|nullable|string|max:191']);
        $b = $this->follows->findPublished($data['business_id'] ?? null, $data['slug'] ?? null);
        return ApiResponse::created($this->follows->follow($r->user(), $b));
    }

    public function followStatus(Request $r)
    {
        $data = $r->validate(['slug' => 'required|string|max:191']);
        return ApiResponse::ok($this->follows->status($r->user(), $this->follows->findPublished(null, $data['slug'])));
    }

    public function updateFollow(Request $r, int $businessId)
    {
        $this->follows->setNotify($r->user(), $businessId, (bool) $r->validate(['notify' => 'required|boolean'])['notify']);
        return ApiResponse::ok(['business_id' => $businessId, 'notify' => (bool) $r->input('notify')]);
    }

    public function unfollow(Request $r, int $businessId)
    {
        $this->follows->unfollow($r->user(), $businessId);
        return ApiResponse::ok(['business_id' => $businessId, 'following' => false]);
    }

    public function updates(Request $r) { return ApiResponse::paginated($this->follows->feed($r->user(), $r->only('per_page'))); }

    public function coupons(Request $r) { return ApiResponse::ok($this->insights->customerCoupons($r->user())); }

    // ---- messaggi
    public function messages(Request $r)
    {
        return ApiResponse::paginated($this->messages->customerList($r->user(), $r->validate(['unread' => 'nullable|boolean', 'per_page' => 'nullable|integer|min:1|max:100'])));
    }

    public function message(Request $r, int $messageId) { return ApiResponse::ok($this->messages->customerThread($r->user(), $messageId)); }

    public function replyMessage(Request $r, int $messageId)
    {
        $data = $r->validate(['body' => 'required|string|min:2|max:4000']);
        return ApiResponse::created($this->messages->customerReply($r->user(), $messageId, $data['body']));
    }

    // ---- ordini
    public function orders(Request $r)
    {
        return ApiResponse::paginated($this->orders->customerList($r->user(), $r->validate(['status' => 'nullable|in:pending,confirmed,ready,completed,cancelled,rejected', 'per_page' => 'nullable|integer|min:1|max:100'])));
    }

    public function order(Request $r, int $orderId) { return ApiResponse::ok($this->orders->customerShow($r->user(), $orderId)); }

    public function placeOrder(Request $r)
    {
        $data = $r->validate([
            'business_id' => 'required_without:slug|nullable|integer',
            'slug' => 'required_without:business_id|nullable|string|max:191',
            'items' => 'required|array|min:1|max:50',
            'items.*.product_id' => 'required|integer',
            'items.*.quantity' => 'required|integer|min:1|max:99',
            'fulfilment' => 'nullable|in:pickup,delivery',
            'delivery_address' => 'nullable|required_if:fulfilment,delivery|string|max:255',
            'payment_method' => 'nullable|in:bank_transfer,cash,stripe,paypal,nexi,other,bank,bonifico,contante,contanti',
            'phone' => 'nullable|string|max:40',
            'notes' => 'nullable|string|max:1000',
            'coupon_code' => 'nullable|string|max:40',
        ]);
        $b = $this->follows->findPublished($data['business_id'] ?? null, $data['slug'] ?? null);
        return ApiResponse::created($this->orders->place($r->user(), $b, $data));
    }

    public function cancelOrder(Request $r, int $orderId) { return ApiResponse::ok($this->orders->customerCancel($r->user(), $orderId)); }
}
