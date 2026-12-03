<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class BusinessOrderItem extends Model
{
    protected $table = 'business_order_items';
    protected $guarded = ['id'];
    protected $casts = ['unit_price_cents' => 'integer', 'quantity' => 'integer', 'total_cents' => 'integer'];
}
