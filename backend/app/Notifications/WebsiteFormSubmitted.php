<?php

namespace App\Notifications;

use App\Models\WebsiteFormSubmission;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class WebsiteFormSubmitted extends Notification
{
    use Queueable;

    public function __construct(private string $siteName, private WebsiteFormSubmission $submission, private bool $mail = true) {}

    public function via($notifiable): array
    {
        $ch = $notifiable instanceof \Illuminate\Notifications\AnonymousNotifiable ? [] : ['database'];
        if ($this->mail) { $ch[] = 'mail'; }
        return $ch;
    }

    public function toMail($notifiable): MailMessage
    {
        $m = (new MailMessage)->subject('Nuovo messaggio dal sito '.$this->siteName);
        foreach ($this->submission->data as $k => $v) {
            $m->line(ucfirst((string) $k).': '.$v);
        }
        return $m->action('Apri i messaggi', rtrim(config('app.frontend_url'), '/').'/area/sito/messaggi');
    }

    public function toArray($notifiable): array
    {
        return ['type' => 'website_form', 'title' => 'Nuovo messaggio dal sito '.$this->siteName, 'submission_id' => $this->submission->id, 'website_id' => $this->submission->website_id];
    }
}
