<?php

namespace App\Models;

use App\Models\Concerns\BelongsToBusiness;
use Illuminate\Database\Eloquent\Model;

/** Aggiornamento pubblicato da un'attivita' per i suoi follower (news, nuovo coupon). */
class BusinessUpdate extends Model
{
    use BelongsToBusiness;

    protected $table = 'business_updates';
    protected $guarded = ['id'];
    protected $casts = ['published_at' => 'datetime'];

    public function coupon() { return $this->belongsTo(BusinessCoupon::class, 'coupon_id'); }
    public function author() { return $this->belongsTo(User::class, 'user_id'); }
}
