<?php

namespace App\Models;

use App\Models\Concerns\BelongsToBusiness;
use Illuminate\Database\Eloquent\Model;

class Subscription extends Model
{
    use BelongsToBusiness;
    protected $table = 'subscriptions';

    protected $guarded = ['id'];

    protected $casts = [
        'current_period_start' => 'datetime',
        'current_period_end' => 'datetime',
        'trial_ends_at' => 'datetime',
        'grace_ends_at' => 'datetime',
        'canceled_at' => 'datetime',
        'ended_at' => 'datetime',
        'cancel_at_period_end' => 'boolean'
    ];

    protected $hidden = ['current_flag'];
    public function plan() { return $this->belongsTo(SubscriptionPlan::class, 'plan_id'); }
    public function price() { return $this->belongsTo(PlanPrice::class, 'plan_price_id'); }
    public function user() { return $this->belongsTo(User::class); }
}
