<?php

namespace App\Models;

use App\Models\Concerns\BelongsToBusiness;
use Illuminate\Database\Eloquent\Model;

/** Prenotazione (tavolo, appuntamento, servizio) gestita dall'attivita'. */
class BusinessBooking extends Model
{
    use BelongsToBusiness;

    public const STATUSES = ['pending', 'confirmed', 'cancelled', 'completed', 'no_show'];

    protected $table = 'business_bookings';
    protected $guarded = ['id'];
    protected $casts = ['starts_at' => 'datetime', 'ends_at' => 'datetime', 'party_size' => 'integer'];
}
