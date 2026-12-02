<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class WebsiteTheme extends Model
{

    protected $table = 'website_themes';

    protected $guarded = ['id'];

    protected $casts = [
        'tokens' => 'array',
        'is_preset' => 'boolean'
    ];
}
