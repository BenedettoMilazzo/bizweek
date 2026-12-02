<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Notification;

/** Notifica in-app generica (canale database). */
class SimpleNotification extends Notification
{
    use Queueable;

    public function __construct(private string $type, private string $title, private array $data = []) {}

    public function via($notifiable): array { return ['database']; }

    public function toArray($notifiable): array { return ['type' => $this->type, 'title' => $this->title] + $this->data; }
}
