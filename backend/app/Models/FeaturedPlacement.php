<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class FeaturedPlacement extends Model
{

    protected $table = 'featured_placements';

    protected $guarded = ['id'];

    protected $casts = [
        'starts_at' => 'datetime',
        'ends_at' => 'datetime'
    ];
    public function business() { return $this->belongsTo(Business::class); }
}
