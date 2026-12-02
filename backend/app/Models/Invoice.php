<?php

namespace App\Models;

use App\Models\Concerns\BelongsToBusiness;
use Illuminate\Database\Eloquent\Model;

class Invoice extends Model
{
    use BelongsToBusiness;
    protected $table = 'invoices';

    protected $guarded = ['id'];

    protected $casts = [
        'billing_snapshot' => 'array',
        'issue_date' => 'date:Y-m-d',
        'due_date' => 'date:Y-m-d'
    ];
    public function items() { return $this->hasMany(InvoiceItem::class); }
}
