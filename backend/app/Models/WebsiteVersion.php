<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class WebsiteVersion extends Model
{

    protected $table = 'website_versions';

    protected $guarded = ['id'];

    protected $casts = [
        'snapshot' => 'array',
        'published_at' => 'datetime'
    ];
    const UPDATED_AT = null;
}
