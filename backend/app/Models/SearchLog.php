<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class SearchLog extends Model
{

    protected $table = 'search_logs';

    protected $guarded = ['id'];

    protected $casts = [
        'filters' => 'array'
    ];
    const UPDATED_AT = null;
}
