<?php

namespace App\Models;

use App\Models\Concerns\BelongsToBusiness;
use Illuminate\Database\Eloquent\Model;

/** Un cliente segue una scheda attivita' e ne riceve gli aggiornamenti. */
class BusinessFollow extends Model
{
    use BelongsToBusiness;

    protected $table = 'business_follows';
    protected $guarded = ['id'];
    protected $casts = ['notify' => 'boolean'];

    public function user() { return $this->belongsTo(User::class); }
}
