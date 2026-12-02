<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PlanFeature extends Model
{

    protected $table = 'plan_features';

    protected $guarded = ['id'];

    protected $casts = [
        'value_bool' => 'boolean'
    ];
    public $timestamps = false;
    public $incrementing = false;
    public function feature() { return $this->belongsTo(Feature::class); }
}
