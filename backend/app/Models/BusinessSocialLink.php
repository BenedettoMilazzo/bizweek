<?php

namespace App\Models;

use App\Models\Concerns\BelongsToBusiness;
use Illuminate\Database\Eloquent\Model;

class BusinessSocialLink extends Model
{
    use BelongsToBusiness;
    protected $table = 'business_social_links';

    protected $guarded = ['id'];

    protected $casts = [
    
    ];
}
