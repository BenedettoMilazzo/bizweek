<?php

namespace App\Models;

use App\Models\Concerns\BelongsToBusiness;
use Illuminate\Database\Eloquent\Model;

class Payment extends Model
{
    use BelongsToBusiness;
    protected $table = 'payments';

    protected $guarded = ['id'];

    protected $casts = [
        'paid_at' => 'datetime'
    ];
}
