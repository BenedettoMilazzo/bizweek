<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** Avviso email allo staff della piattaforma (destinatari da Impostazioni > Notifiche admin). */
class StaffAlert extends Notification
{
    use Queueable;

    public function __construct(public string $title, public string $body, public ?string $url = null) {}

    public function via($notifiable): array { return ['mail']; }

    public function toMail($notifiable): MailMessage
    {
        $m = (new MailMessage)->subject('['.config('app.name').'] '.$this->title)->line($this->body);
        return $this->url ? $m->action('Apri nel backoffice', $this->url) : $m;
    }
}
