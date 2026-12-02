<?php

namespace App\Models;

use App\Models\Concerns\BelongsToBusiness;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class BusinessLocation extends Model
{
    use BelongsToBusiness, SoftDeletes;

    protected $table = 'business_locations';

    protected $guarded = ['id'];

    protected $casts = [
        'is_primary' => 'boolean',
        'latitude' => 'float',
        'longitude' => 'float'
    ];

    protected $hidden = ['geo_point', 'primary_flag'];
    public function municipality() { return $this->belongsTo(Municipality::class); }
}
