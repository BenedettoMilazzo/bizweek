<?php

namespace App\Models;

use App\Models\Concerns\BelongsToBusiness;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class Website extends Model
{
    use BelongsToBusiness, SoftDeletes;

    protected $table = 'websites';

    protected $guarded = ['id'];

    protected $casts = [
        'settings' => 'array',
        'published_at' => 'datetime',
        'draft_updated_at' => 'datetime'
    ];

    public function pages() { return $this->hasMany(WebsitePage::class)->orderBy('sort_order'); }
    public function theme() { return $this->belongsTo(WebsiteTheme::class); }
    public function template() { return $this->belongsTo(WebsiteTemplate::class); }
    public function versions() { return $this->hasMany(WebsiteVersion::class)->orderByDesc('version_number'); }
    public function publishedVersion() { return $this->belongsTo(WebsiteVersion::class, 'published_version_id'); }
    public function domains() { return $this->hasMany(WebsiteDomain::class); }
}
