<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Risposta in una conversazione: dall'attivita' (business), dalla piattaforma (platform) o dal cliente (customer). */
class BusinessMessageReply extends Model
{
    protected $table = 'business_message_replies';
    protected $guarded = ['id'];
    protected $casts = ['read_at' => 'datetime'];

    public function message() { return $this->belongsTo(BusinessMessage::class, 'message_id'); }
    public function author() { return $this->belongsTo(User::class, 'user_id'); }
}
