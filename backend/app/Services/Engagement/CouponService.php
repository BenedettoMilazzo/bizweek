<?php

namespace App\Services\Engagement;

use App\Exceptions\ApiException;
use App\Models\Business;
use App\Models\BusinessCoupon;
use App\Models\User;
use App\Services\Audit\AuditLogger;
use Illuminate\Support\Str;

/** Coupon / promozioni dell'attivita' (gestiti dall'utente "user", visibili ai clienti che seguono la scheda). */
class CouponService
{
    public function __construct(private FollowService $follows, private AuditLogger $audit) {}

    public function list(Business $b, array $p = [])
    {
        $q = BusinessCoupon::withoutGlobalScopes()->where('business_id', $b->id)->orderByDesc('id');
        if (($p['state'] ?? '') === 'active') {
            $q->available();
        }
        return $q->get()->map(fn ($c) => $c->toArray() + ['orders_count' => \App\Models\BusinessOrder::withoutGlobalScopes()->where('coupon_id', $c->id)->whereNotIn('status', \App\Models\BusinessOrder::VOID)->count()]);
    }

    public function create(Business $b, array $data, User $by): BusinessCoupon
    {
        $data['code'] = Str::upper(trim($data['code']));
        $this->assertUniqueCode($b, $data['code']);
        $this->assertValue($data);
        $notify = (bool) ($data['notify_followers'] ?? true);
        unset($data['notify_followers']);
        $c = BusinessCoupon::withoutGlobalScopes()->create($data + ['business_id' => $b->id, 'created_by' => $by->id]);
        $this->audit->log('business.coupon.created', $c, [], ['code' => $c->code], $b->id);
        if ($notify && $c->is_available) {
            $this->follows->publish($b, $by, ['type' => 'coupon', 'title' => 'Nuova promozione: '.$c->title, 'body' => trim(($c->description ?? '')."\nCodice: ".$c->code), 'coupon_id' => $c->id]);
        }
        return $c->fresh();
    }

    public function update(Business $b, int $id, array $data): BusinessCoupon
    {
        $c = $this->find($b, $id);
        if (isset($data['code'])) {
            $data['code'] = Str::upper(trim($data['code']));
            if ($data['code'] !== $c->code) {
                if ($c->redemptions_count > 0) {
                    throw ApiException::conflict('COUPON_USED', 'Il codice e\' gia\' stato usato in ordini: non si puo\' cambiare');
                }
                $this->assertUniqueCode($b, $data['code']);
            }
        }
        unset($data['notify_followers']);
        $this->assertValue(array_merge($c->only(['discount_type', 'discount_value']), $data));
        $c->update($data);
        return $c->fresh();
    }

    public function delete(Business $b, int $id): void
    {
        $c = $this->find($b, $id);
        if ($c->redemptions_count > 0) {
            throw ApiException::conflict('COUPON_USED', 'Il coupon e\' stato usato in ordini: disattivalo invece di eliminarlo');
        }
        $c->delete();
    }

    /** Coupon valido per un ordine (null se codice vuoto). */
    public function resolveForOrder(Business $b, ?string $code, int $subtotalCents): ?BusinessCoupon
    {
        if (! $code) {
            return null;
        }
        $c = BusinessCoupon::withoutGlobalScopes()->where('business_id', $b->id)->where('code', Str::upper(trim($code)))->lockForUpdate()->first();
        if (! $c || ! $c->is_available) {
            throw new ApiException('VALIDATION_ERROR', 'Coupon non valido o scaduto', 422, ['fields' => ['coupon_code' => ['Coupon non valido o scaduto']]]);
        }
        if ($c->min_order_cents && $subtotalCents < $c->min_order_cents) {
            throw new ApiException('VALIDATION_ERROR', 'Importo minimo per il coupon non raggiunto', 422, ['fields' => ['coupon_code' => ['Ordine minimo '.number_format($c->min_order_cents / 100, 2, ',', '.').' EUR']]]);
        }
        return $c;
    }

    private function find(Business $b, int $id): BusinessCoupon
    {
        $c = BusinessCoupon::withoutGlobalScopes()->where('business_id', $b->id)->find($id);
        if (! $c) {
            throw ApiException::notFound('Coupon');
        }
        return $c;
    }

    private function assertUniqueCode(Business $b, string $code): void
    {
        if (BusinessCoupon::withoutGlobalScopes()->where('business_id', $b->id)->where('code', $code)->exists()) {
            throw new ApiException('VALIDATION_ERROR', 'Codice gia\' usato', 422, ['fields' => ['code' => ['Esiste gia\' un coupon con questo codice']]]);
        }
    }

    private function assertValue(array $d): void
    {
        $type = $d['discount_type'] ?? 'percent';
        $v = (int) ($d['discount_value'] ?? 0);
        if ($type === 'percent' && ($v < 1 || $v > 100)) {
            throw new ApiException('VALIDATION_ERROR', 'Percentuale non valida', 422, ['fields' => ['discount_value' => ['Inserisci una percentuale tra 1 e 100']]]);
        }
        if ($type === 'fixed' && $v < 1) {
            throw new ApiException('VALIDATION_ERROR', 'Importo non valido', 422, ['fields' => ['discount_value' => ['Inserisci un importo maggiore di zero']]]);
        }
    }
}
