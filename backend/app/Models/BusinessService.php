<?php

namespace App\Models;

use App\Models\Concerns\BelongsToBusiness;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class BusinessService extends Model
{
    use BelongsToBusiness, SoftDeletes;

    protected $table = 'business_services';

    protected $guarded = ['id'];

    protected $casts = [
        'is_active' => 'boolean',
        'seo_noindex' => 'boolean',
        'price_from' => 'float',
        'price_to' => 'float',
    ];

    public function media()
    {
        return $this->belongsTo(BusinessMedia::class, 'media_id');
    }
}
