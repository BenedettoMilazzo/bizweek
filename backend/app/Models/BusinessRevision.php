<?php

namespace App\Models;

use App\Models\Concerns\BelongsToBusiness;
use Illuminate\Database\Eloquent\Model;

class BusinessRevision extends Model
{
    use BelongsToBusiness;
    protected $table = 'business_revisions';

    protected $guarded = ['id'];

    protected $casts = [
        'changes' => 'array'
    ];
    const UPDATED_AT = null;
}
