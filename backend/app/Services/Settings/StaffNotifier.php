<?php

namespace App\Services\Settings;

use App\Notifications\StaffAlert;
use Illuminate\Support\Facades\Notification;

/** Avvisi allo staff (email, Telegram, WhatsApp) secondo Impostazioni > Notifiche admin. Mai bloccante. */
class StaffNotifier
{
    public const EVENTS = ['business_pending', 'review_pending', 'report_created', 'subscription_started', 'payment_failed', 'user_registered'];

    public function __construct(private SettingsService $settings, private IntegrationsService $integrations) {}

    /** @return string[] canali effettivamente usati */
    public function notify(string $event, string $title, string $body, ?string $adminPath = null): array
    {
        if (! in_array($event, self::EVENTS, true) || ! $this->settings->bool('notify.'.$event)) {
            return [];
        }
        $url = $adminPath ? rtrim((string) config('app.frontend_url'), '/').$adminPath : null;
        $sent = [];
        $emails = array_values(array_filter((array) $this->settings->get('notify.emails')));
        $try = function (string $channel, callable $fn) use (&$sent) {
            try { $fn(); $sent[] = $channel; } catch (\Throwable $e) { logger()->warning("Notifica staff via $channel non inviata: ".$e->getMessage()); }
        };
        if ($this->settings->bool('notify.via_email') && $emails) {
            $try('email', fn () => Notification::route('mail', $emails)->notify(new StaffAlert($title, $body, $url)));
        }
        if ($this->settings->bool('notify.via_telegram')) {
            $try('telegram', fn () => $this->integrations->telegram($title."\n".$body.($url ? "\n".$url : '')));
        }
        if ($this->settings->bool('notify.via_whatsapp')) {
            $try('whatsapp', fn () => $this->integrations->whatsapp($title."\n".$body.($url ? "\n".$url : '')));
        }
        return $sent;
    }
}
