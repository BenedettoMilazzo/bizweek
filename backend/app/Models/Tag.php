<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Tag extends Model
{

    protected $table = 'tags';

    protected $guarded = ['id'];

    protected $casts = [
        'is_approved' => 'boolean'
    ];
}
