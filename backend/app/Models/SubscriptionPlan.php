<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class SubscriptionPlan extends Model
{
    use SoftDeletes;

    protected $table = 'subscription_plans';

    protected $guarded = ['id'];

    protected $casts = [
        'is_public' => 'boolean',
        'is_active' => 'boolean',
        'is_default' => 'boolean'
    ];

    public function prices() { return $this->hasMany(PlanPrice::class, 'plan_id'); }
    public function planFeatures() { return $this->hasMany(PlanFeature::class, 'plan_id'); }
}
