<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class WebsiteFormSubmission extends Model
{

    protected $table = 'website_form_submissions';

    protected $guarded = ['id'];

    protected $casts = [
        'data' => 'array'
    ];
    protected $hidden = ['ip_hash'];
}
