<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Municipality extends Model
{

    protected $table = 'municipalities';

    protected $guarded = ['id'];

    protected $casts = [
        'latitude' => 'float',
        'longitude' => 'float'
    ];

    public function province() { return $this->belongsTo(Province::class); }
}
