<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class BillingNotification extends Notification
{
    use Queueable;

    public function __construct(private string $type, private string $title, private ?int $subscriptionId = null) {}

    public function via($notifiable): array
    {
        return in_array($this->type, ['payment_failed', 'trial_ending'], true) ? ['database', 'mail'] : ['database'];
    }

    public function toMail($notifiable): MailMessage
    {
        return (new MailMessage)->subject($this->title)->line($this->title)
            ->action('Gestisci abbonamento', rtrim(config('app.frontend_url'), '/').'/admin/abbonamento');
    }

    public function toArray($notifiable): array
    {
        return ['type' => $this->type, 'title' => $this->title, 'subscription_id' => $this->subscriptionId];
    }
}
