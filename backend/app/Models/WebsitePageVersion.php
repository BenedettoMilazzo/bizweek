<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class WebsitePageVersion extends Model
{

    protected $table = 'website_page_versions';

    protected $guarded = ['id'];

    protected $casts = [
        'content' => 'array'
    ];
    const UPDATED_AT = null;
}
