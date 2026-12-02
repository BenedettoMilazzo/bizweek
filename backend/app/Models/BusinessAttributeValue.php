<?php

namespace App\Models;

use App\Models\Concerns\BelongsToBusiness;
use Illuminate\Database\Eloquent\Model;

class BusinessAttributeValue extends Model
{
    use BelongsToBusiness;
    protected $table = 'business_attribute_values';

    protected $guarded = ['id'];

    protected $casts = [
        'value_bool' => 'boolean',
        'value_json' => 'array'
    ];

    public function attribute() { return $this->belongsTo(Attribute::class); }
}
