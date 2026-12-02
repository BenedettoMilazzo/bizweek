<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Attribute extends Model
{

    protected $table = 'attributes';

    protected $guarded = ['id'];

    protected $casts = [
        'options' => 'array',
        'is_filterable' => 'boolean'
    ];
}
