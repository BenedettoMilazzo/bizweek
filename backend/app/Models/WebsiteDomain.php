<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class WebsiteDomain extends Model
{
    use SoftDeletes;

    protected $table = 'website_domains';

    protected $guarded = ['id'];

    protected $casts = [
        'is_primary' => 'boolean',
        'redirect_www' => 'boolean',
        'verified_at' => 'datetime',
        'last_checked_at' => 'datetime'
    ];

    protected $hidden = ['active_hostname'];
    public function website() { return $this->belongsTo(Website::class); }
}
