<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class CmsPage extends Model
{
    use SoftDeletes;

    protected $table = 'cms_pages';

    protected $guarded = ['id'];

    protected $casts = [
        'content' => 'array',
        'published_at' => 'datetime'
    ];
}
