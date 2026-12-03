<?php

namespace App\Services\Engagement;

use App\Exceptions\ApiException;
use App\Models\Business;
use App\Models\BusinessCoupon;
use App\Models\BusinessOrder;
use App\Models\BusinessOrderItem;
use App\Models\BusinessProduct;
use App\Models\User;
use App\Services\Audit\AuditLogger;
use Illuminate\Support\Facades\DB;

/**
 * Ordini dai cataloghi delle attivita'. Nessun pagamento online: l'ordine e' una richiesta che l'attivita'
 * conferma, prepara e chiude (pagamento al ritiro/consegna, fuori piattaforma).
 */
class OrderService
{
    /** transizioni consentite all'attivita' */
    public const TRANSITIONS = [
        'pending' => ['confirmed', 'rejected', 'cancelled'],
        'confirmed' => ['ready', 'completed', 'cancelled'],
        'ready' => ['completed', 'cancelled'],
        'completed' => [],
        'cancelled' => [],
        'rejected' => [],
    ];

    public const LABELS = ['pending' => 'In attesa', 'confirmed' => 'Confermato', 'ready' => 'Pronto', 'completed' => 'Completato', 'cancelled' => 'Annullato', 'rejected' => 'Rifiutato'];

    public function __construct(private CouponService $coupons, private Notifier $notify, private AuditLogger $audit) {}

    /** Il cliente invia un ordine al catalogo di un'attivita' pubblicata. */
    public function place(User $customer, Business $b, array $data): BusinessOrder
    {
        $lines = collect($data['items'])->groupBy('product_id')->map(fn ($g) => (int) $g->sum('quantity'));
        $products = BusinessProduct::withoutGlobalScopes()->where('business_id', $b->id)->whereIn('id', $lines->keys())
            ->where('is_active', 1)->whereNull('deleted_at')->get()->keyBy('id');
        $errors = [];
        foreach ($lines as $pid => $qty) {
            $p = $products[$pid] ?? null;
            if (! $p) {
                $errors[] = 'Prodotto non disponibile nel catalogo di questa attivita\'';
            } elseif ($p->availability === 'out_of_stock') {
                $errors[] = $p->name.': esaurito';
            } elseif (($p->sale_price ?? $p->price) === null) {
                $errors[] = $p->name.': prezzo su richiesta, contatta l\'attivita\'';
            } elseif ($qty < 1 || $qty > 99) {
                $errors[] = $p->name.': quantita\' non valida';
            }
        }
        if ($errors) {
            throw new ApiException('VALIDATION_ERROR', $errors[0], 422, ['fields' => ['items' => $errors]]);
        }

        $order = DB::transaction(function () use ($customer, $b, $data, $lines, $products) {
            $items = [];
            $subtotal = 0;
            foreach ($lines as $pid => $qty) {
                $p = $products[$pid];
                $unit = (int) round(((float) ($p->sale_price ?? $p->price)) * 100);
                $items[] = ['product_id' => $p->id, 'name' => $p->name, 'unit_price_cents' => $unit, 'quantity' => $qty, 'total_cents' => $unit * $qty];
                $subtotal += $unit * $qty;
            }
            $coupon = $this->coupons->resolveForOrder($b, $data['coupon_code'] ?? null, $subtotal);
            $discount = $coupon ? $coupon->discountFor($subtotal) : 0;
            $order = BusinessOrder::withoutGlobalScopes()->create([
                'number' => 'TMP-'.bin2hex(random_bytes(6)),
                'business_id' => $b->id, 'user_id' => $customer->id,
                'customer_name' => $customer->full_name ?: $customer->email, 'customer_email' => $customer->email,
                'customer_phone' => $data['phone'] ?? $customer->phone,
                'status' => 'pending', 'fulfilment' => $data['fulfilment'] ?? 'pickup',
                'delivery_address' => ($data['fulfilment'] ?? 'pickup') === 'delivery' ? ($data['delivery_address'] ?? null) : null,
                'notes' => $data['notes'] ?? null,
                'subtotal_cents' => $subtotal, 'discount_cents' => $discount, 'total_cents' => max(0, $subtotal - $discount),
                'coupon_id' => $coupon?->id, 'coupon_code' => $coupon?->code, 'status_changed_at' => now(),
            ]);
            $order->update(['number' => 'ORD-'.str_pad((string) $order->id, 6, '0', STR_PAD_LEFT)]);
            foreach ($items as $it) {
                BusinessOrderItem::create($it + ['order_id' => $order->id]);
            }
            if ($coupon) {
                BusinessCoupon::withoutGlobalScopes()->where('id', $coupon->id)->increment('redemptions_count');
            }
            return $order;
        });
        $this->notify->businessMembers($b, 'business.orders.manage', 'order_received', 'Nuovo ordine '.$order->number, ['path' => '/area/ordini', 'order_id' => $order->id]);
        return $order->fresh('items');
    }

    // ---------------- attivita' ("Ordini ricevuti")
    public function businessList(Business $b, array $p)
    {
        $q = BusinessOrder::withoutGlobalScopes()->where('business_id', $b->id)->withCount('items')->orderByDesc('id');
        if (! empty($p['status'])) {
            $q->where('status', $p['status']);
        }
        if (! empty($p['q'])) {
            $like = '%'.addcslashes((string) $p['q'], '%_\\').'%';
            $q->where(fn ($w) => $w->where('number', 'like', $like)->orWhere('customer_name', 'like', $like)->orWhere('customer_email', 'like', $like));
        }
        return $q->paginate(min(100, (int) ($p['per_page'] ?? 20)));
    }

    public function businessShow(Business $b, int $id): BusinessOrder
    {
        return $this->findForBusiness($b, $id)->load('items');
    }

    public function updateStatus(Business $b, int $id, string $status, ?string $note, User $by): BusinessOrder
    {
        $o = $this->findForBusiness($b, $id);
        if (! in_array($status, self::TRANSITIONS[$o->status] ?? [], true)) {
            throw ApiException::conflict('INVALID_TRANSITION', 'Non puoi passare da "'.self::LABELS[$o->status].'" a "'.(self::LABELS[$status] ?? $status).'"');
        }
        DB::transaction(function () use ($o, $status, $note) {
            $o->update(['status' => $status, 'status_changed_at' => now()] + ($note !== null ? ['business_note' => $note] : []));
            if (in_array($status, BusinessOrder::VOID, true)) {
                $this->releaseCoupon($o);
            }
        });
        $this->audit->log('business.order.status', $o, [], ['status' => $status], $b->id);
        if ($o->user_id) {
            $this->notify->user(User::find($o->user_id), 'order_status', 'Ordine '.$o->number.': '.self::LABELS[$status], ['path' => '/area/cliente/ordini', 'order_id' => $o->id]);
        }
        return $o->fresh('items');
    }

    private function findForBusiness(Business $b, int $id): BusinessOrder
    {
        $o = BusinessOrder::withoutGlobalScopes()->where('business_id', $b->id)->find($id);
        if (! $o) {
            throw ApiException::notFound('Ordine');
        }
        return $o;
    }

    // ---------------- cliente ("Ordini")
    public function customerList(User $u, array $p)
    {
        $q = BusinessOrder::withoutGlobalScopes()->where('user_id', $u->id)->with('business:id,name,slug')->withCount('items')->orderByDesc('id');
        if (! empty($p['status'])) {
            $q->where('status', $p['status']);
        }
        return $q->paginate(min(100, (int) ($p['per_page'] ?? 20)));
    }

    public function customerShow(User $u, int $id): BusinessOrder
    {
        return $this->findForCustomer($u, $id)->load(['items', 'business:id,name,slug']);
    }

    public function customerCancel(User $u, int $id): BusinessOrder
    {
        $o = $this->findForCustomer($u, $id);
        if ($o->status !== 'pending') {
            throw ApiException::conflict('ORDER_LOCKED', 'L\'ordine e\' gia\' stato preso in carico: contatta l\'attivita\' per annullarlo');
        }
        DB::transaction(function () use ($o) {
            $o->update(['status' => 'cancelled', 'status_changed_at' => now()]);
            $this->releaseCoupon($o);
        });
        $b = Business::find($o->business_id);
        if ($b) {
            $this->notify->businessMembers($b, 'business.orders.manage', 'order_cancelled', 'Ordine '.$o->number.' annullato dal cliente', ['path' => '/area/ordini', 'order_id' => $o->id]);
        }
        return $o->fresh(['items', 'business:id,name,slug']);
    }

    private function findForCustomer(User $u, int $id): BusinessOrder
    {
        $o = BusinessOrder::withoutGlobalScopes()->where('user_id', $u->id)->find($id);
        if (! $o) {
            throw ApiException::notFound('Ordine');
        }
        return $o;
    }

    private function releaseCoupon(BusinessOrder $o): void
    {
        if ($o->coupon_id) {
            BusinessCoupon::withoutGlobalScopes()->where('id', $o->coupon_id)->where('redemptions_count', '>', 0)->decrement('redemptions_count');
        }
    }
}
