<?php

namespace App\Models;

use App\Models\Concerns\BelongsToBusiness;
use Illuminate\Database\Eloquent\Model;

class BusinessStatistic extends Model
{
    use BelongsToBusiness;
    protected $table = 'business_statistics';

    protected $guarded = ['id'];

    protected $casts = [
        'date' => 'date:Y-m-d'
    ];
}
