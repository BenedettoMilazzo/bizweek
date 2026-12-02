<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class BusinessInvitationNotification extends Notification
{
    use Queueable;

    public function __construct(private string $businessName, private string $token) {}

    public function via($notifiable): array
    {
        return ['mail'];
    }

    public function toMail($notifiable): MailMessage
    {
        return (new MailMessage)
            ->subject('Invito a gestire '.$this->businessName.' su Insegna')
            ->line('Sei stato invitato a collaborare alla gestione di "'.$this->businessName.'".')
            ->action('Accetta l\'invito', rtrim(config('app.frontend_url'), '/').'/inviti/'.$this->token)
            ->line('L\'invito scade tra 7 giorni.');
    }
}
