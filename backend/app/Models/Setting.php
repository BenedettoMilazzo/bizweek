<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Setting extends Model
{

    protected $table = 'settings';

    protected $guarded = ['id'];

    protected $casts = [
        'value' => 'array',
        'is_secret' => 'boolean'
    ];
}
