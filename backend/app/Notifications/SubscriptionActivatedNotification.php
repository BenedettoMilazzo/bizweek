<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** Conferma all'utente che l'abbonamento dell'attivita' e' stato attivato o richiesto. */
class SubscriptionActivatedNotification extends Notification
{
    use Queueable;

    /**
     * @param  string  $status  active|trialing|incomplete
     */
    public function __construct(
        private string $businessName,
        private string $planName,
        private string $status = 'active',
        private ?string $interval = null,
    ) {}

    public function via($notifiable): array
    {
        return ['mail', 'database'];
    }

    public function toMail($notifiable): MailMessage
    {
        $front = rtrim((string) config('app.frontend_url'), '/');
        $pending = $this->status === 'incomplete';
        $subject = $pending
            ? 'Richiesta abbonamento ricevuta - '.$this->businessName
            : 'Abbonamento attivo - '.$this->businessName;

        $m = (new MailMessage)
            ->subject($subject)
            ->greeting('Ciao '.trim(($notifiable->first_name ?? '').' '.($notifiable->last_name ?? '')).'!')
            ->line('Attivita\': '.$this->businessName)
            ->line('Piano: '.$this->planName.($this->interval ? ' ('.$this->interval.')' : ''));

        if ($pending) {
            $m->line('La richiesta e\' in attesa di conferma del pagamento. Ti aggiorneremo non appena sara\' attiva.');
        } else {
            $m->line('Il tuo abbonamento e\' attivo. Puoi gestire piano e fatture dall\'area riservata.');
        }

        return $m->action('Gestisci abbonamento', $front.'/admin/abbonamento');
    }

    public function toArray($notifiable): array
    {
        return [
            'type' => 'subscription_activated',
            'title' => 'Abbonamento '.$this->planName.' — '.$this->businessName,
            'status' => $this->status,
            'business_name' => $this->businessName,
            'plan_name' => $this->planName,
        ];
    }
}
