<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Services\Settings\IntegrationsService;
use App\Services\Settings\SettingsService;
use App\Support\ApiResponse;
use Illuminate\Http\Request;

class NewsletterController extends Controller
{
    public function __construct(
        private SettingsService $settings,
        private IntegrationsService $integrations,
    ) {}

    /** Iscrizione pubblica alla newsletter (Mailchimp / GetResponse). */
    public function subscribe(Request $request)
    {
        if (! $this->settings->bool('newsletter.public_enabled')) {
            throw new ApiException('NEWSLETTER_DISABLED', 'La newsletter non e\' attiva', 422);
        }
        $provider = (string) $this->settings->get('newsletter.provider', 'none');
        if ($provider === 'none') {
            throw new ApiException('NEWSLETTER_DISABLED', 'Nessun servizio newsletter configurato', 422);
        }

        $data = $request->validate([
            'email' => 'required|email|max:191',
            'first_name' => 'nullable|string|max:80',
            'consent' => 'accepted',
        ], [
            'consent.accepted' => 'Devi accettare di ricevere la newsletter.',
        ]);

        try {
            $ok = $this->integrations->subscribeEmail(
                $data['email'],
                (string) ($data['first_name'] ?? ''),
            );
        } catch (ApiException $e) {
            throw $e;
        } catch (\Throwable $e) {
            logger()->warning('Newsletter subscribe failed: '.$e->getMessage());
            throw new ApiException('NEWSLETTER_ERROR', 'Iscrizione non riuscita. Riprova tra poco.', 502);
        }

        if (! $ok) {
            throw new ApiException('NEWSLETTER_DISABLED', 'Nessun servizio newsletter configurato', 422);
        }

        $msg = (string) $this->settings->get(
            'newsletter.success_message',
            'Grazie! Controlla la casella email per confermare l\'iscrizione.'
        );

        return ApiResponse::ok(['message' => $msg]);
    }
}
