<?php

namespace App\Models;

use App\Models\Concerns\BelongsToBusiness;
use Illuminate\Database\Eloquent\Model;

/** Messaggio inviato all'attivita' dalla scheda pubblica (eventualmente da un cliente registrato). */
class BusinessMessage extends Model
{
    use BelongsToBusiness;

    protected $table = 'business_messages';
    protected $guarded = ['id'];
    protected $hidden = ['ip', 'user_agent'];

    public function replies() { return $this->hasMany(BusinessMessageReply::class, 'message_id')->orderBy('created_at')->orderBy('id'); }
    public function customer() { return $this->belongsTo(User::class, 'user_id'); }
}
