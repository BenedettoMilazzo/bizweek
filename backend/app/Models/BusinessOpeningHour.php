<?php

namespace App\Models;

use App\Models\Concerns\BelongsToBusiness;
use Illuminate\Database\Eloquent\Model;

class BusinessOpeningHour extends Model
{
    use BelongsToBusiness;
    protected $table = 'business_opening_hours';

    protected $guarded = ['id'];

    protected $casts = [
        'is_closed' => 'boolean'
    ];
}
