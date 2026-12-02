<?php

namespace App\Models;

use App\Models\Concerns\BelongsToBusiness;
use Illuminate\Database\Eloquent\Model;

class BusinessSpecialHour extends Model
{
    use BelongsToBusiness;
    protected $table = 'business_special_hours';

    protected $guarded = ['id'];

    protected $casts = [
        'is_closed' => 'boolean',
        'date' => 'date:Y-m-d'
    ];
}
