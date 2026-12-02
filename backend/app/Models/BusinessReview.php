<?php

namespace App\Models;

use App\Models\Concerns\BelongsToBusiness;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class BusinessReview extends Model
{
    use BelongsToBusiness, SoftDeletes;

    protected $table = 'business_reviews';

    protected $guarded = ['id'];

    protected $casts = [
        'published_at' => 'datetime',
        'replied_at' => 'datetime',
        'email_verified_at' => 'datetime'
    ];

    protected $hidden = ['author_email', 'ip_hash'];
}
