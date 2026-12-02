<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class WebsiteTemplate extends Model
{
    use SoftDeletes;

    protected $table = 'website_templates';

    protected $guarded = ['id'];

    protected $casts = [
        'structure' => 'array',
        'default_theme' => 'array',
        'is_active' => 'boolean'
    ];
}
