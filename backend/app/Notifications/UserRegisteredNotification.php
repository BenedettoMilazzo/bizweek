<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** Benvenuto all'utente appena registrato (oltre alla mail di verifica email). */
class UserRegisteredNotification extends Notification
{
    use Queueable;

    public function __construct(private string $accountType) {}

    public function via($notifiable): array
    {
        return ['mail'];
    }

    public function toMail($notifiable): MailMessage
    {
        $front = rtrim((string) config('app.frontend_url'), '/');
        $isUser = $this->accountType === 'user';
        $roleLabel = $isUser ? 'titolare di attivita\'' : 'cliente';

        $m = (new MailMessage)
            ->subject('Benvenuto su '.config('app.name'))
            ->greeting('Ciao '.trim(($notifiable->first_name ?? '').' '.($notifiable->last_name ?? '')).'!')
            ->line('Il tuo account '.$roleLabel.' e\' stato creato con successo.')
            ->line('Email: '.$notifiable->email);

        if ($isUser) {
            $m->line('Puoi creare o gestire la tua attivita\' dall\'area riservata.')
                ->action('Vai all\'area riservata', $front.'/admin');
        } else {
            $m->line('Da cliente puoi seguire le attivita\', salvare preferiti e gestire il tuo profilo.')
                ->action('Vai all\'area cliente', $front.'/admin/cliente');
        }

        return $m->line('Se non hai creato tu questo account, ignora questa email.');
    }
}
