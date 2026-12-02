<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class StatisticEvent extends Model
{

    protected $table = 'statistic_events';

    protected $guarded = ['id'];

    protected $casts = [
    
    ];
    const UPDATED_AT = null;
}
