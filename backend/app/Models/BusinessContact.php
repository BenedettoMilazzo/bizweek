<?php

namespace App\Models;

use App\Models\Concerns\BelongsToBusiness;
use Illuminate\Database\Eloquent\Model;

class BusinessContact extends Model
{
    use BelongsToBusiness;
    protected $table = 'business_contacts';

    protected $guarded = ['id'];

    protected $casts = [
        'is_primary' => 'boolean',
        'is_public' => 'boolean'
    ];
}
