<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class BusinessFeatureOverride extends Model
{

    protected $table = 'business_feature_overrides';

    protected $guarded = ['id'];

    protected $casts = [
        'value_bool' => 'boolean',
        'expires_at' => 'datetime'
    ];
    public function feature() { return $this->belongsTo(Feature::class); }
}
