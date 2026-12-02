<?php

namespace App\Services\Builder;

use App\Models\Website;
use Illuminate\Support\Facades\Crypt;

/** Token di anteprima firmati e cifrati (scadenza PREVIEW_TOKEN_TTL): permettono di vedere la bozza senza login. */
class PreviewService
{
    public function issue(Website $site, ?int $userId): array
    {
        $exp = now()->addSeconds(config('insegna.preview_token_ttl'));
        $token = rtrim(strtr(Crypt::encryptString(json_encode(['w' => $site->id, 'u' => $userId, 'e' => $exp->timestamp])), '+/', '-_'), '=');
        return ['token' => $token, 'expires_at' => $exp->toIso8601String(), 'url' => url('/preview/'.$token)];
    }

    public function website(string $token): ?Website
    {
        try {
            $raw = strtr($token, '-_', '+/');
            $raw .= str_repeat('=', (4 - strlen($raw) % 4) % 4);
            $data = json_decode(Crypt::decryptString($raw), true);
        } catch (\Throwable) {
            return null;
        }
        if (! is_array($data) || ($data['e'] ?? 0) < time()) {
            return null;
        }
        return Website::withoutGlobalScopes()->find($data['w']);
    }
}
