<?php

namespace App\Models;

use App\Models\Concerns\BelongsToBusiness;
use Illuminate\Database\Eloquent\Model;

/** Coupon / promozione di un'attivita' (diverso da "promotions", che sono gli sconti sui piani della piattaforma). */
class BusinessCoupon extends Model
{
    use BelongsToBusiness;

    protected $table = 'business_coupons';
    protected $guarded = ['id'];
    protected $casts = ['starts_at' => 'datetime', 'ends_at' => 'datetime', 'is_active' => 'boolean', 'discount_value' => 'integer', 'min_order_cents' => 'integer', 'max_redemptions' => 'integer', 'redemptions_count' => 'integer'];
    protected $appends = ['is_available'];

    protected $attributes = ['is_active' => true, 'redemptions_count' => 0];

    /** Attivo, nel periodo di validita' e non esaurito. */
    public function getIsAvailableAttribute(): bool
    {
        $now = now();
        return $this->is_active
            && (! $this->starts_at || $this->starts_at <= $now)
            && (! $this->ends_at || $this->ends_at >= $now)
            && ($this->max_redemptions === null || $this->redemptions_count < $this->max_redemptions);
    }

    /** Sconto in centesimi su un subtotale. */
    public function discountFor(int $subtotalCents): int
    {
        return match ($this->discount_type) {
            'percent' => (int) floor($subtotalCents * min(100, $this->discount_value) / 100),
            'fixed' => min($subtotalCents, $this->discount_value),
            default => 0,
        };
    }

    public function scopeAvailable($q)
    {
        $now = now();
        return $q->where('is_active', 1)
            ->where(fn ($w) => $w->whereNull('starts_at')->orWhere('starts_at', '<=', $now))
            ->where(fn ($w) => $w->whereNull('ends_at')->orWhere('ends_at', '>=', $now))
            ->where(fn ($w) => $w->whereNull('max_redemptions')->orWhereColumn('redemptions_count', '<', 'max_redemptions'));
    }
}
