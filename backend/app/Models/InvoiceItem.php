<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class InvoiceItem extends Model
{

    protected $table = 'invoice_items';

    protected $guarded = ['id'];

    protected $casts = [
    
    ];
    public $timestamps = false;
}
