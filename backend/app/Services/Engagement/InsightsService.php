<?php

namespace App\Services\Engagement;

use App\Models\Business;
use App\Models\BusinessBooking;
use App\Models\BusinessCoupon;
use App\Models\BusinessFollow;
use App\Models\BusinessMessage;
use App\Models\BusinessMessageReply;
use App\Models\BusinessOrder;
use App\Models\BusinessOrderItem;
use App\Models\BusinessReview;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Dati reali per dashboard, statistiche e analytics:
 *  - dell'attivita' (livello user), sempre filtrati per business_id;
 *  - del cliente (livello customer), sempre filtrati per user_id.
 * Raggruppamenti per giorno/mese con DATE() e DATE_FORMAT(): compatibili con MySQL 8 e MariaDB.
 */
class InsightsService
{
    public function __construct(private MessageService $messages) {}

    // ================= ATTIVITA'

    /** Riepilogo per la dashboard dell'attivita'. */
    public function businessSummary(Business $b): array
    {
        $orders = BusinessOrder::withoutGlobalScopes()->where('business_id', $b->id);
        return [
            'messages_new' => BusinessMessage::withoutGlobalScopes()->where('business_id', $b->id)->where('status', 'new')->count(),
            'orders_pending' => (clone $orders)->where('status', 'pending')->count(),
            'orders_open' => (clone $orders)->whereIn('status', ['pending', 'confirmed', 'ready'])->count(),
            'revenue_30d_cents' => (int) (clone $orders)->whereNotIn('status', BusinessOrder::VOID)->where('created_at', '>=', now()->subDays(30))->sum('total_cents'),
            'bookings_upcoming' => BusinessBooking::withoutGlobalScopes()->where('business_id', $b->id)->whereIn('status', ['pending', 'confirmed'])
                ->whereBetween('starts_at', [now(), now()->addDays(7)])->count(),
            'bookings_pending' => BusinessBooking::withoutGlobalScopes()->where('business_id', $b->id)->where('status', 'pending')->where('starts_at', '>=', now())->count(),
            'followers' => BusinessFollow::withoutGlobalScopes()->where('business_id', $b->id)->count(),
            'coupons_active' => BusinessCoupon::withoutGlobalScopes()->where('business_id', $b->id)->available()->count(),
        ];
    }

    /** Analytics dell'attivita' sul periodo (giorni). */
    public function businessAnalytics(Business $b, int $days): array
    {
        $days = max(7, min(365, $days));
        $from = now()->subDays($days - 1)->startOfDay();
        $prevFrom = (clone $from)->subDays($days);
        $orders = fn () => BusinessOrder::withoutGlobalScopes()->where('business_id', $b->id);
        $valid = fn () => $orders()->whereNotIn('status', BusinessOrder::VOID);

        $cur = $valid()->where('created_at', '>=', $from);
        $ordersCount = (clone $cur)->count();
        $revenue = (int) (clone $cur)->sum('total_cents');
        $prevRevenue = (int) $valid()->whereBetween('created_at', [$prevFrom, $from])->sum('total_cents');
        $prevOrders = $valid()->whereBetween('created_at', [$prevFrom, $from])->count();

        $byStatus = $orders()->where('created_at', '>=', $from)->select('status', DB::raw('COUNT(*) AS n'))->groupBy('status')->pluck('n', 'status');
        $ordersDaily = $valid()->where('created_at', '>=', $from)
            ->select(DB::raw('DATE(created_at) AS d'), DB::raw('COUNT(*) AS n'), DB::raw('SUM(total_cents) AS cents'))->groupBy('d')->get()->keyBy('d');
        $topProducts = BusinessOrderItem::query()->join('business_orders as o', 'o.id', '=', 'business_order_items.order_id')
            ->where('o.business_id', $b->id)->whereNotIn('o.status', BusinessOrder::VOID)->where('o.created_at', '>=', $from)
            ->select('business_order_items.name', DB::raw('SUM(business_order_items.quantity) AS qty'), DB::raw('SUM(business_order_items.total_cents) AS cents'))
            ->groupBy('business_order_items.name')->orderByDesc('qty')->limit(5)->get();

        $msgs = BusinessMessage::withoutGlobalScopes()->where('business_id', $b->id)->where('created_at', '>=', $from);
        $msgTotal = (clone $msgs)->count();
        $msgIds = (clone $msgs)->pluck('id');
        $firstReplies = BusinessMessageReply::whereIn('message_id', $msgIds)->whereIn('sender_type', ['business', 'platform'])
            ->select('message_id', DB::raw('MIN(created_at) AS first_at'))->groupBy('message_id')->get()->keyBy('message_id');
        $created = (clone $msgs)->pluck('created_at', 'id');
        $hours = $firstReplies->map(fn ($r) => Carbon::parse($created[$r->message_id])->diffInMinutes(Carbon::parse($r->first_at)) / 60)->values();
        $msgDaily = (clone $msgs)->select(DB::raw('DATE(created_at) AS d'), DB::raw('COUNT(*) AS n'))->groupBy('d')->pluck('n', 'd');

        $bookings = BusinessBooking::withoutGlobalScopes()->where('business_id', $b->id)->where('starts_at', '>=', $from);
        $bkStatus = (clone $bookings)->select('status', DB::raw('COUNT(*) AS n'))->groupBy('status')->pluck('n', 'status');
        $bkDaily = (clone $bookings)->where('starts_at', '<=', now()->endOfDay())->select(DB::raw('DATE(starts_at) AS d'), DB::raw('COUNT(*) AS n'))->groupBy('d')->pluck('n', 'd');

        $followersTotal = BusinessFollow::withoutGlobalScopes()->where('business_id', $b->id)->count();
        $followersNew = BusinessFollow::withoutGlobalScopes()->where('business_id', $b->id)->where('created_at', '>=', $from)->count();
        $fDaily = BusinessFollow::withoutGlobalScopes()->where('business_id', $b->id)->where('created_at', '>=', $from)
            ->select(DB::raw('DATE(created_at) AS d'), DB::raw('COUNT(*) AS n'))->groupBy('d')->pluck('n', 'd');

        $coupons = BusinessCoupon::withoutGlobalScopes()->where('business_id', $b->id)->orderByDesc('redemptions_count')->limit(5)->get(['id', 'code', 'title', 'redemptions_count', 'is_active']);
        $views = (int) DB::table('business_statistics')->where('business_id', $b->id)->where('date', '>=', $from->toDateString())->sum('listing_views');

        $labels = [];
        $series = ['orders' => [], 'revenue_cents' => [], 'messages' => [], 'bookings' => [], 'followers' => []];
        for ($d = $from->copy(); $d <= now(); $d->addDay()) {
            $k = $d->toDateString();
            $labels[] = $k;
            $series['orders'][] = (int) ($ordersDaily[$k]->n ?? 0);
            $series['revenue_cents'][] = (int) ($ordersDaily[$k]->cents ?? 0);
            $series['messages'][] = (int) ($msgDaily[$k] ?? 0);
            $series['bookings'][] = (int) ($bkDaily[$k] ?? 0);
            $series['followers'][] = (int) ($fDaily[$k] ?? 0);
        }

        return [
            'period' => ['days' => $days, 'from' => $from->toDateString(), 'to' => now()->toDateString()],
            'orders' => [
                'count' => $ordersCount, 'previous_count' => $prevOrders,
                'revenue_cents' => $revenue, 'previous_revenue_cents' => $prevRevenue,
                'average_cents' => $ordersCount ? (int) round($revenue / $ordersCount) : 0,
                'by_status' => $byStatus, 'top_products' => $topProducts,
                'conversion_rate' => $views ? round($ordersCount / $views * 100, 2) : null, 'listing_views' => $views,
            ],
            'messages' => [
                'count' => $msgTotal, 'replied' => $firstReplies->count(),
                'reply_rate' => $msgTotal ? round($firstReplies->count() / $msgTotal * 100, 1) : null,
                'avg_first_reply_hours' => $hours->count() ? round($hours->avg(), 1) : null,
            ],
            'bookings' => ['by_status' => $bkStatus, 'count' => (int) $bkStatus->sum()],
            'followers' => ['total' => $followersTotal, 'new' => $followersNew],
            'coupons' => ['top' => $coupons, 'redemptions' => (int) BusinessCoupon::withoutGlobalScopes()->where('business_id', $b->id)->sum('redemptions_count')],
            'series' => ['labels' => $labels] + $series,
        ];
    }

    // ================= CLIENTE

    public function customerDashboard(User $u, FollowService $follows): array
    {
        $orders = BusinessOrder::withoutGlobalScopes()->where('user_id', $u->id);
        return [
            'user' => ['first_name' => $u->first_name, 'last_name' => $u->last_name, 'email' => $u->email, 'member_since' => $u->created_at],
            'counts' => [
                'follows' => BusinessFollow::withoutGlobalScopes()->where('user_id', $u->id)->count(),
                'orders_open' => (clone $orders)->whereIn('status', ['pending', 'confirmed', 'ready'])->count(),
                'orders_total' => (clone $orders)->count(),
                'messages_unread' => $this->messages->unreadForCustomer($u),
                'coupons_available' => $this->customerCouponsQuery($u)->count(),
                'notifications_unread' => $u->unreadNotifications()->count(),
            ],
            'recent_orders' => (clone $orders)->with('business:id,name,slug')->orderByDesc('id')->limit(5)
                ->get(['id', 'number', 'business_id', 'status', 'total_cents', 'created_at']),
            'updates' => collect($follows->feed($u, ['per_page' => 5])->items())->values(),
            'notifications' => $u->notifications()->latest()->limit(6)->get(['id', 'data', 'read_at', 'created_at']),
        ];
    }

    public function customerStatistics(User $u): array
    {
        $orders = BusinessOrder::withoutGlobalScopes()->where('user_id', $u->id);
        $valid = (clone $orders)->whereNotIn('status', BusinessOrder::VOID);
        $count = (clone $valid)->count();
        $spent = (int) (clone $valid)->sum('total_cents');
        $msgIds = BusinessMessage::withoutGlobalScopes()->where('user_id', $u->id)->pluck('id');
        return [
            'follows' => BusinessFollow::withoutGlobalScopes()->where('user_id', $u->id)->count(),
            'orders' => [
                'total' => (clone $orders)->count(), 'valid' => $count,
                'by_status' => (clone $orders)->select('status', DB::raw('COUNT(*) AS n'))->groupBy('status')->pluck('n', 'status'),
                'spent_cents' => $spent, 'average_cents' => $count ? (int) round($spent / $count) : 0,
                'saved_cents' => (int) (clone $valid)->sum('discount_cents'),
                'with_coupon' => (clone $valid)->whereNotNull('coupon_id')->count(),
                'businesses' => (clone $valid)->distinct()->count('business_id'),
            ],
            'messages' => [
                'sent' => $msgIds->count(),
                'replies_received' => BusinessMessageReply::whereIn('message_id', $msgIds)->where('sender_type', '!=', 'customer')->count(),
                'unread' => $this->messages->unreadForCustomer($u),
            ],
            'reviews' => [
                'written' => BusinessReview::withoutGlobalScope('tenant')->where('user_id', $u->id)->count(),
                'published' => BusinessReview::withoutGlobalScope('tenant')->where('user_id', $u->id)->where('status', 'approved')->count(),
            ],
            'coupons_available' => $this->customerCouponsQuery($u)->count(),
        ];
    }

    public function customerAnalytics(User $u, int $months): array
    {
        $months = max(3, min(24, $months));
        $from = now()->startOfMonth()->subMonths($months - 1);
        $valid = fn () => BusinessOrder::withoutGlobalScopes()->where('business_orders.user_id', $u->id)->whereNotIn('business_orders.status', BusinessOrder::VOID)->where('business_orders.created_at', '>=', $from);
        $monthly = $valid()->select(DB::raw("DATE_FORMAT(created_at, '%Y-%m') AS m"), DB::raw('COUNT(*) AS n'), DB::raw('SUM(total_cents) AS cents'))->groupBy('m')->get()->keyBy('m');
        $msgMonthly = BusinessMessage::withoutGlobalScopes()->where('user_id', $u->id)->where('created_at', '>=', $from)
            ->select(DB::raw("DATE_FORMAT(created_at, '%Y-%m') AS m"), DB::raw('COUNT(*) AS n'))->groupBy('m')->pluck('n', 'm');
        $follMonthly = BusinessFollow::withoutGlobalScopes()->where('user_id', $u->id)->where('created_at', '>=', $from)
            ->select(DB::raw("DATE_FORMAT(created_at, '%Y-%m') AS m"), DB::raw('COUNT(*) AS n'))->groupBy('m')->pluck('n', 'm');

        $byBusiness = $valid()->join('businesses as b', 'b.id', '=', 'business_orders.business_id')
            ->select('b.name', 'b.slug', DB::raw('COUNT(*) AS orders'), DB::raw('SUM(business_orders.total_cents) AS cents'))
            ->groupBy('b.id', 'b.name', 'b.slug')->orderByDesc('cents')->limit(5)->get();
        $byCategory = $valid()->join('business_categories as bc', fn ($j) => $j->on('bc.business_id', '=', 'business_orders.business_id')->where('bc.is_primary', 1))
            ->join('categories as c', 'c.id', '=', 'bc.category_id')
            ->select('c.name', DB::raw('COUNT(*) AS orders'), DB::raw('SUM(business_orders.total_cents) AS cents'))
            ->groupBy('c.id', 'c.name')->orderByDesc('cents')->limit(5)->get();
        $topProducts = BusinessOrderItem::query()->join('business_orders as o', 'o.id', '=', 'business_order_items.order_id')
            ->where('o.user_id', $u->id)->whereNotIn('o.status', BusinessOrder::VOID)->where('o.created_at', '>=', $from)
            ->select('business_order_items.name', DB::raw('SUM(business_order_items.quantity) AS qty'), DB::raw('SUM(business_order_items.total_cents) AS cents'))
            ->groupBy('business_order_items.name')->orderByDesc('qty')->limit(5)->get();

        $labels = [];
        $series = ['orders' => [], 'spent_cents' => [], 'messages' => [], 'follows' => []];
        for ($m = $from->copy(); $m <= now(); $m->addMonth()) {
            $k = $m->format('Y-m');
            $labels[] = $k;
            $series['orders'][] = (int) ($monthly[$k]->n ?? 0);
            $series['spent_cents'][] = (int) ($monthly[$k]->cents ?? 0);
            $series['messages'][] = (int) ($msgMonthly[$k] ?? 0);
            $series['follows'][] = (int) ($follMonthly[$k] ?? 0);
        }
        return [
            'period' => ['months' => $months, 'from' => $from->toDateString()],
            'series' => ['labels' => $labels] + $series,
            'by_business' => $byBusiness, 'by_category' => $byCategory, 'top_products' => $topProducts,
        ];
    }

    /** Coupon disponibili delle schede seguite. */
    public function customerCouponsQuery(User $u)
    {
        return BusinessCoupon::withoutGlobalScopes()->available()
            ->whereIn('business_id', BusinessFollow::withoutGlobalScopes()->where('user_id', $u->id)->select('business_id'))
            ->whereIn('business_id', Business::query()->where('status', 'published')->select('id'));
    }

    public function customerCoupons(User $u): array
    {
        return $this->customerCouponsQuery($u)->with('business:id,name,slug')->orderBy('ends_at')->get()
            ->map(fn ($c) => [
                'id' => $c->id, 'code' => $c->code, 'title' => $c->title, 'description' => $c->description,
                'discount_type' => $c->discount_type, 'discount_value' => $c->discount_value, 'min_order_cents' => $c->min_order_cents,
                'starts_at' => $c->starts_at, 'ends_at' => $c->ends_at,
                'remaining' => $c->max_redemptions !== null ? max(0, $c->max_redemptions - $c->redemptions_count) : null,
                'business' => ['id' => $c->business->id, 'name' => $c->business->name, 'slug' => $c->business->slug],
            ])->values()->all();
    }
}
