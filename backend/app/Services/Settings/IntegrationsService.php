<?php

namespace App\Services\Settings;

use App\Exceptions\ApiException;
use App\Models\User;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;

/**
 * Client delle integrazioni configurate dal backoffice (Telegram, WhatsApp Business, Mailchimp, GetResponse,
 * OpenAI, Stripe, reCAPTCHA). Le credenziali arrivano sempre da SettingsService; nessuna chiave nel codice.
 */
class IntegrationsService
{
    public function __construct(private SettingsService $settings) {}

    private function need(?string $value, string $what): string
    {
        if (! $value) {
            throw new ApiException('INTEGRATION_NOT_CONFIGURED', $what.' non configurato', 422);
        }
        return $value;
    }

    private function check(Response $r, string $service): Response
    {
        if ($r->failed()) {
            $msg = $r->json('error.message') ?? $r->json('description') ?? $r->json('detail') ?? $r->json('message') ?? ('HTTP '.$r->status());
            throw new ApiException('INTEGRATION_ERROR', $service.': '.(is_string($msg) ? $msg : 'errore'), 502);
        }
        return $r;
    }

    // ---------- Telegram ----------
    public function telegram(string $text): void
    {
        $token = $this->need($this->settings->storedValue('telegram.bot_token'), 'Token del bot Telegram');
        $chat = $this->need($this->settings->get('telegram.chat_id'), 'Chat ID Telegram');
        $this->check(Http::timeout(8)->asJson()->post("https://api.telegram.org/bot{$token}/sendMessage", ['chat_id' => $chat, 'text' => $text, 'disable_web_page_preview' => true]), 'Telegram');
    }

    // ---------- WhatsApp Business (Cloud API) ----------
    public function whatsapp(string $text, ?string $to = null): void
    {
        $id = $this->need($this->settings->get('whatsapp.api_phone_number_id'), 'Phone number ID WhatsApp');
        $token = $this->need($this->settings->storedValue('whatsapp.api_token'), 'Token WhatsApp Business');
        $to = ltrim($this->need($to ?? $this->settings->get('whatsapp.admin_recipient'), 'Numero WhatsApp dello staff'), '+');
        $this->check(Http::timeout(8)->withToken($token)->asJson()->post("https://graph.facebook.com/v20.0/{$id}/messages", [
            'messaging_product' => 'whatsapp', 'to' => $to, 'type' => 'text', 'text' => ['preview_url' => false, 'body' => $text],
        ]), 'WhatsApp');
    }

    // ---------- Newsletter ----------
    private function mailchimpBase(): array
    {
        $key = $this->need($this->settings->storedValue('mailchimp.api_key'), 'API key Mailchimp');
        $list = $this->need($this->settings->get('mailchimp.list_id'), 'ID audience Mailchimp');
        $dc = substr(strrchr($key, '-') ?: '-us1', 1);
        return [$key, $list, "https://{$dc}.api.mailchimp.com/3.0"];
    }

    private function getresponseBase(): array
    {
        $key = $this->need($this->settings->storedValue('getresponse.api_key'), 'API key GetResponse');
        $list = $this->need($this->settings->get('getresponse.campaign_id'), 'ID lista GetResponse');
        return [$key, $list, 'https://api.getresponse.com/v3'];
    }

    /** Iscrive l'utente (che ha dato il consenso marketing) alla lista configurata. Restituisce false se nessun servizio e' attivo. */
    public function subscribe(User $user): bool
    {
        return $this->subscribeEmail(
            (string) $user->email,
            trim((string) ($user->first_name ?? '')),
            trim((string) ($user->last_name ?? '')),
        );
    }

    /** Iscrive un'email alla newsletter configurata (Mailchimp / GetResponse). */
    public function subscribeEmail(string $email, string $firstName = '', string $lastName = ''): bool
    {
        $email = strtolower(trim($email));
        if (! filter_var($email, FILTER_VALIDATE_EMAIL)) {
            throw new ApiException('VALIDATION_ERROR', 'Email non valida', 422);
        }
        switch ($this->settings->get('newsletter.provider')) {
            case 'mailchimp':
                [$key, $list, $base] = $this->mailchimpBase();
                $payload = [
                    'email_address' => $email,
                    'status_if_new' => 'pending', // doppio opt-in gestito da Mailchimp
                ];
                $merge = [];
                if ($firstName !== '') { $merge['FNAME'] = $firstName; }
                if ($lastName !== '') { $merge['LNAME'] = $lastName; }
                if ($merge) { $payload['merge_fields'] = $merge; }
                $this->check(Http::timeout(8)->withBasicAuth('insegna', $key)->asJson()->put(
                    "$base/lists/$list/members/".md5($email),
                    $payload,
                ), 'Mailchimp');
                return true;
            case 'getresponse':
                [$key, $list, $base] = $this->getresponseBase();
                $name = trim($firstName.' '.$lastName);
                $body = ['email' => $email, 'campaign' => ['campaignId' => $list]];
                if ($name !== '') { $body['name'] = $name; }
                $this->check(Http::timeout(8)->withHeaders(['X-Auth-Token' => 'api-key '.$key])->asJson()->post("$base/contacts", $body), 'GetResponse');
                return true;
            default:
                return false;
        }
    }

    // ---------- OpenAI ----------
    public function openai(string $system, string $prompt, ?int $maxTokens = null): string
    {
        if (! $this->settings->bool('openai.enabled')) {
            throw new ApiException('INTEGRATION_DISABLED', 'Le funzioni AI non sono attive', 422);
        }
        $key = $this->need($this->settings->storedValue('openai.api_key'), 'API key OpenAI');
        $r = $this->check(Http::timeout(30)->withToken($key)->asJson()->post('https://api.openai.com/v1/chat/completions', [
            'model' => $this->settings->get('openai.model'), 'max_tokens' => $maxTokens ?? $this->settings->int('openai.max_tokens'), 'temperature' => 0.7,
            'messages' => [['role' => 'system', 'content' => $system], ['role' => 'user', 'content' => $prompt]],
        ]), 'OpenAI');
        return trim((string) $r->json('choices.0.message.content'));
    }

    // ---------- reCAPTCHA v3 ----------
    public function recaptchaActive(): bool
    {
        return $this->settings->bool('recaptcha.enabled') && $this->settings->get('recaptcha.site_key') && $this->settings->storedValue('recaptcha.secret_key');
    }

    public function verifyRecaptcha(?string $token, string $action, ?string $ip): bool
    {
        if (! $token) { return false; }
        $r = Http::timeout(6)->asForm()->post('https://www.google.com/recaptcha/api/siteverify', [
            'secret' => $this->settings->storedValue('recaptcha.secret_key'), 'response' => $token, 'remoteip' => $ip,
        ]);
        return $r->ok() && $r->json('success') === true && (float) $r->json('score', 0) >= (float) $this->settings->get('recaptcha.min_score')
            && (! $r->json('action') || $r->json('action') === $action);
    }

    // ---------- prove di connessione dal pannello ----------
    public function test(string $channel, User $admin): string
    {
        $name = config('app.name');
        switch ($channel) {
            case 'mail':
                try {
                    Mail::raw("Email di prova inviata dal backoffice di {$name}. La configurazione funziona.", fn ($m) => $m->to($admin->email)->subject("[{$name}] Email di prova"));
                } catch (\Throwable $e) {
                    throw new ApiException(
                        'INTEGRATION_FAILED',
                        'Invio email di prova non riuscito: '.$e->getMessage(),
                        422
                    );
                }
                return 'Email di prova inviata a '.$admin->email.' (metodo: '.config('mail.default').')';
            case 'telegram':
                $this->telegram("Messaggio di prova dal backoffice di {$name}.");
                return 'Messaggio inviato alla chat Telegram configurata';
            case 'whatsapp':
                $this->whatsapp("Messaggio di prova dal backoffice di {$name}.");
                return 'Messaggio WhatsApp inviato al numero dello staff';
            case 'newsletter':
                $p = $this->settings->get('newsletter.provider');
                if ($p === 'mailchimp') {
                    [$key, $list, $base] = $this->mailchimpBase();
                    $n = $this->check(Http::timeout(8)->withBasicAuth('insegna', $key)->get("$base/lists/$list"), 'Mailchimp')->json('name');
                    return 'Connessione a Mailchimp riuscita: audience "'.$n.'"';
                }
                if ($p === 'getresponse') {
                    [$key, $list, $base] = $this->getresponseBase();
                    $n = $this->check(Http::timeout(8)->withHeaders(['X-Auth-Token' => 'api-key '.$key])->get("$base/campaigns/$list"), 'GetResponse')->json('name');
                    return 'Connessione a GetResponse riuscita: lista "'.$n.'"';
                }
                throw new ApiException('INTEGRATION_NOT_CONFIGURED', 'Nessun servizio newsletter selezionato', 422);
            case 'openai':
                $out = $this->openai('Rispondi solo con la parola OK.', 'Test di connessione', 5);
                return 'OpenAI ha risposto: '.mb_substr($out, 0, 40);
            case 'stripe':
                $key = $this->need((string) config('services.stripe.secret'), 'Chiave segreta Stripe');
                $live = $this->check(Http::timeout(10)->withToken($key)->get('https://api.stripe.com/v1/balance'), 'Stripe')->json('livemode');
                return 'Connessione a Stripe riuscita (ambiente '.($live ? 'produzione' : 'test').')';
        }
        throw ApiException::notFound('Integrazione');
    }
}
