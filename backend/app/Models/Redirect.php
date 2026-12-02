<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Redirect extends Model
{

    protected $table = 'redirects';

    protected $guarded = ['id'];

    protected $casts = [
        'is_automatic' => 'boolean'
    ];
    protected $hidden = ['scope_key', 'from_hash'];
}
