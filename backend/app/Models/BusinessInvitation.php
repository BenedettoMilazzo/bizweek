<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class BusinessInvitation extends Model
{

    protected $table = 'business_invitations';

    protected $guarded = ['id'];

    protected $casts = [
        'expires_at' => 'datetime',
        'accepted_at' => 'datetime'
    ];
}
