<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Http\Controllers\Controller;
use App\Services\Auth\AuthService;
use App\Support\ApiResponse;
use Illuminate\Http\Request;
use App\Support\Security\PasswordPolicy;

class AuthController extends Controller
{
    public function __construct(private AuthService $auth) {}

    public function register(Request $request)
    {
        $data = $request->validate([
            'first_name' => 'required|string|max:100',
            'last_name' => 'required|string|max:100',
            'email' => 'required|email:strict|max:191|unique:users,email',
            'password' => ['required', 'confirmed', PasswordPolicy::rule()],
            'phone' => 'nullable|string|max:30',
            'terms_accepted' => 'accepted',
            'marketing_consent' => 'boolean',
            'device_name' => 'nullable|string|max:100',
            'account_type' => 'nullable|in:customer,user',
        ]);
        $res = $this->auth->register($data);
        return ApiResponse::created(['user' => $this->auth->profile($res['user']), 'token' => $res['token']]);
    }

    public function login(Request $request)
    {
        $data = $request->validate(['email' => 'required|email', 'password' => 'required|string', 'device_name' => 'nullable|string|max:100']);
        $res = $this->auth->login($data['email'], $data['password'], $data['device_name'] ?? 'web', $request->ip());
        if (isset($res['two_factor_challenge'])) {
            return ApiResponse::ok(['two_factor_required' => true, 'challenge' => $res['two_factor_challenge']]);
        }
        return ApiResponse::ok(['user' => $this->auth->profile($res['user']), 'token' => $res['token']]);
    }

    /** Secondo passo dell'accesso: codice TOTP o codice di recupero. */
    public function twoFactor(Request $request)
    {
        $data = $request->validate(['challenge' => 'required|string|max:2000', 'code' => 'nullable|required_without:recovery_code|string|max:10', 'recovery_code' => 'nullable|string|max:20', 'device_name' => 'nullable|string|max:100']);
        $res = $this->auth->completeTwoFactor($data['challenge'], $data['code'] ?? null, $data['recovery_code'] ?? null, $data['device_name'] ?? 'web', $request->ip());
        return ApiResponse::ok(['user' => $this->auth->profile($res['user']), 'token' => $res['token']]);
    }

    public function logout(Request $request)
    {
        $request->user()->currentAccessToken()?->delete();
        return ApiResponse::ok(null);
    }

    public function me(Request $request)
    {
        return ApiResponse::ok($this->auth->profile($request->user()));
    }

    public function forgot(Request $request)
    {
        $request->validate(['email' => 'required|email']);
        $this->auth->sendResetLink($request->input('email'));
        return ApiResponse::ok(['message' => 'Se l\'indirizzo e\' registrato riceverai un\'email con le istruzioni']);
    }

    public function reset(Request $request)
    {
        $data = $request->validate([
            'token' => 'required|string',
            'email' => 'required|email',
            'password' => ['required', 'confirmed', PasswordPolicy::rule()],
        ]);
        $this->auth->resetPassword($data);
        return ApiResponse::ok(['message' => 'Password aggiornata']);
    }

    public function resendVerification(Request $request)
    {
        if (! $request->user()->hasVerifiedEmail()) {
            $request->user()->sendEmailVerificationNotification();
        }
        return ApiResponse::ok(['message' => 'Email di verifica inviata']);
    }

    public function verify(Request $request, int $id, string $hash)
    {
        if (! $request->hasValidSignature()) {
            return ApiResponse::error('INVALID_VERIFICATION_LINK', 'Link scaduto o non valido', 403);
        }
        $this->auth->verifyEmail($id, $hash);
        return ApiResponse::ok(['verified' => true]);
    }

    public function sessions(Request $request)
    {
        $current = $request->user()->currentAccessToken()?->id;
        return ApiResponse::ok($request->user()->tokens()->orderByDesc('last_used_at')->get()->map(fn ($t) => [
            'id' => $t->id, 'name' => $t->name, 'last_used_at' => $t->last_used_at, 'created_at' => $t->created_at, 'current' => $t->id === $current,
        ]));
    }

    public function destroySession(Request $request, int $sessionId)
    {
        $request->user()->tokens()->whereKey($sessionId)->firstOrFail()->delete();
        return ApiResponse::ok(null);
    }
}
