<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class Business extends Model
{
    use SoftDeletes;

    protected $table = 'businesses';

    protected $guarded = ['id'];

    protected $casts = [
        'settings' => 'array',
        'is_verified' => 'boolean',
        'seo_noindex' => 'boolean',
        'verified_at' => 'datetime',
        'published_at' => 'datetime',
        'rating_avg' => 'float',
        'google_rating' => 'float',
        'google_reviews_count' => 'integer',
        'google_rating_synced_at' => 'datetime',
    ];

    public function members() { return $this->hasMany(BusinessUser::class); }
    public function users() { return $this->belongsToMany(User::class, 'business_users')->withPivot('role_id', 'extra_permissions'); }
    public function locations() { return $this->hasMany(BusinessLocation::class)->orderByDesc('is_primary')->orderBy('sort_order'); }
    public function primaryLocation() { return $this->hasOne(BusinessLocation::class)->where('is_primary', 1); }
    public function categories() { return $this->belongsToMany(Category::class, 'business_categories')->withPivot('is_primary'); }
    public function tags() { return $this->belongsToMany(Tag::class, 'business_tags'); }
    public function contacts() { return $this->hasMany(BusinessContact::class)->orderBy('sort_order'); }
    public function openingHours() { return $this->hasMany(BusinessOpeningHour::class)->orderBy('weekday')->orderBy('slot'); }
    public function specialHours() { return $this->hasMany(BusinessSpecialHour::class)->orderBy('date'); }
    public function media() { return $this->hasMany(BusinessMedia::class)->orderBy('sort_order'); }
    public function services() { return $this->hasMany(BusinessService::class)->orderBy('sort_order'); }
    public function products() { return $this->hasMany(BusinessProduct::class)->orderBy('sort_order'); }
    public function socialLinks() { return $this->hasMany(BusinessSocialLink::class)->orderBy('sort_order'); }
    public function reviews() { return $this->hasMany(BusinessReview::class); }
    public function attributeValues() { return $this->hasMany(BusinessAttributeValue::class); }
    public function logo() { return $this->belongsTo(BusinessMedia::class, 'logo_media_id'); }
    public function cover() { return $this->belongsTo(BusinessMedia::class, 'cover_media_id'); }
    public function subscriptions() { return $this->hasMany(Subscription::class); }
    public function websites() { return $this->hasMany(Website::class); }
    public function primaryCategory() { return $this->categories()->wherePivot('is_primary', 1); }
}
