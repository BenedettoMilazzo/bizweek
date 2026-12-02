<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class WebsitePage extends Model
{
    use SoftDeletes;

    protected $table = 'website_pages';

    protected $guarded = ['id'];

    protected $casts = [
        'draft_content' => 'array',
        'noindex' => 'boolean',
        'in_menu' => 'boolean'
    ];

    public function website() { return $this->belongsTo(Website::class); }
    public function versions() { return $this->hasMany(WebsitePageVersion::class, 'page_id')->orderByDesc('revision'); }
}
