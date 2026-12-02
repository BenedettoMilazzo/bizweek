<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Notifications\StaffAlert;
use App\Services\Settings\SettingsService;
use App\Support\ApiResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Notification;

/** Form contatti del portale pubblico → email di supporto. */
class ContactController extends Controller
{
    public function __construct(private SettingsService $settings) {}

    public function submit(Request $request)
    {
        $data = $request->validate([
            'name' => 'required|string|max:120',
            'email' => 'required|email|max:191',
            'phone' => 'nullable|string|max:40',
            'subject' => 'nullable|string|max:150',
            'message' => 'required|string|min:10|max:4000',
        ]);

        $to = (string) ($this->settings->get('site.support_email') ?: '');
        if ($to === '') {
            $emails = array_values(array_filter((array) $this->settings->get('notify.emails')));
            $to = (string) ($emails[0] ?? '');
        }
        if ($to === '') {
            throw new ApiException('CONTACT_UNAVAILABLE', 'Contatti non configurati. Riprova piu\' tardi.', 503);
        }

        $subject = $data['subject'] ?: 'Messaggio dal form Contatti';
        $body = "Nome: {$data['name']}\nEmail: {$data['email']}\n"
            .(! empty($data['phone']) ? "Telefono: {$data['phone']}\n" : '')
            ."\n{$data['message']}";

        try {
            Notification::route('mail', $to)->notify(new StaffAlert($subject, $body));
        } catch (\Throwable $e) {
            logger()->warning('Contact form mail failed: '.$e->getMessage());
            throw new ApiException('CONTACT_ERROR', 'Invio non riuscito. Riprova tra poco.', 502);
        }

        return ApiResponse::ok([
            'message' => 'Messaggio inviato. Ti risponderemo al piu\' presto.',
        ]);
    }
}
