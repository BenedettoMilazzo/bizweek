<?php

namespace App\Models;

use App\Models\Concerns\BelongsToBusiness;
use Illuminate\Database\Eloquent\Model;

/** Ordine di un cliente dal catalogo di un'attivita' (bonifico/contante o altri metodi dell'attivita'). */
class BusinessOrder extends Model
{
    use BelongsToBusiness;

    public const STATUSES = ['pending', 'confirmed', 'ready', 'completed', 'cancelled', 'rejected'];
    /** stati che non contano nel fatturato/speso */
    public const VOID = ['cancelled', 'rejected'];
    public const OFFLINE_PAYMENTS = ['bank_transfer', 'cash'];

    protected $table = 'business_orders';
    protected $guarded = ['id'];
    protected $casts = [
        'status_changed_at' => 'datetime',
        'paid_at' => 'datetime',
        'subtotal_cents' => 'integer',
        'discount_cents' => 'integer',
        'total_cents' => 'integer',
    ];

    public function items() { return $this->hasMany(BusinessOrderItem::class, 'order_id'); }
    public function customer() { return $this->belongsTo(User::class, 'user_id'); }
    public function coupon() { return $this->belongsTo(BusinessCoupon::class, 'coupon_id'); }

    public function isOfflinePayment(): bool
    {
        return in_array((string) $this->payment_method, self::OFFLINE_PAYMENTS, true);
    }
}
