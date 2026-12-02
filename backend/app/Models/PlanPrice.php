<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PlanPrice extends Model
{

    protected $table = 'plan_prices';

    protected $guarded = ['id'];

    protected $casts = [
        'is_active' => 'boolean'
    ];
    protected $hidden = ['active_flag'];
    public function plan() { return $this->belongsTo(SubscriptionPlan::class, 'plan_id'); }
}
