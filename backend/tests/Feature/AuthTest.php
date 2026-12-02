<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class AuthTest extends TestCase
{
    public function test_register_returns_envelope_token_and_sends_verification(): void
    {
        Notification::fake();
        $res = $this->postJson('/api/v1/auth/register', [
            'first_name' => 'Mario', 'last_name' => 'Rossi', 'email' => 'qa-register@insegna.test',
            'password' => 'Segreta12345', 'password_confirmation' => 'Segreta12345', 'terms_accepted' => true,
        ]);
        $res->assertCreated()->assertJsonPath('success', true)->assertJsonStructure(['data' => ['user' => ['id', 'email', 'businesses'], 'token'], 'meta' => ['request_id', 'api_version']]);
        $this->assertNotNull(User::where('email', 'qa-register@insegna.test')->first()->terms_accepted_at);
        Notification::assertSentTo(User::where('email', 'qa-register@insegna.test')->first(), VerifyEmail::class);
    }

    public function test_validation_errors_use_standard_error_envelope(): void
    {
        $this->postJson('/api/v1/auth/register', ['email' => 'not-an-email'])
            ->assertStatus(422)->assertJsonPath('success', false)->assertJsonPath('error.code', 'VALIDATION_ERROR')
            ->assertJsonStructure(['error' => ['details' => ['fields' => ['email', 'password', 'first_name']], 'trace_id']]);
    }

    public function test_login_logout_and_me(): void
    {
        $u = $this->makeUser(['email' => 'qa-login@insegna.test', 'password' => 'Password123']);
        $this->postJson('/api/v1/auth/login', ['email' => 'qa-login@insegna.test', 'password' => 'wrong'])->assertStatus(401)->assertJsonPath('error.code', 'INVALID_CREDENTIALS');
        $token = $this->postJson('/api/v1/auth/login', ['email' => 'QA-LOGIN@insegna.test', 'password' => 'Password123'])->assertOk()->json('data.token');
        $this->withToken($token)->getJson('/api/v1/auth/me')->assertOk()->assertJsonPath('data.email', 'qa-login@insegna.test');
        $this->withToken($token)->getJson('/api/v1/auth/sessions')->assertOk()->assertJsonCount(1, 'data');
        $this->withToken($token)->postJson('/api/v1/auth/logout')->assertOk();
        $this->assertSame(0, $u->tokens()->count());
    }

    public function test_suspended_user_cannot_login(): void
    {
        $this->makeUser(['email' => 'qa-susp@insegna.test', 'status' => 'suspended']);
        $this->postJson('/api/v1/auth/login', ['email' => 'qa-susp@insegna.test', 'password' => 'Password123'])->assertStatus(403);
    }

    public function test_password_reset_flow(): void
    {
        Notification::fake();
        $u = $this->makeUser(['email' => 'qa-reset@insegna.test']);
        $this->postJson('/api/v1/auth/forgot-password', ['email' => 'qa-reset@insegna.test'])->assertOk();
        $token = null;
        Notification::assertSentTo($u, ResetPassword::class, function ($n) use (&$token) { $token = $n->token; return true; });
        $this->postJson('/api/v1/auth/reset-password', ['token' => 'bad', 'email' => 'qa-reset@insegna.test', 'password' => 'NuovaPass123', 'password_confirmation' => 'NuovaPass123'])->assertStatus(422);
        $this->postJson('/api/v1/auth/reset-password', ['token' => $token, 'email' => 'qa-reset@insegna.test', 'password' => 'NuovaPass123', 'password_confirmation' => 'NuovaPass123'])->assertOk();
        $this->postJson('/api/v1/auth/login', ['email' => 'qa-reset@insegna.test', 'password' => 'NuovaPass123'])->assertOk();
    }

    public function test_email_verification_with_signed_url(): void
    {
        $u = $this->makeUser(['email_verified_at' => null]);
        $url = \Illuminate\Support\Facades\URL::temporarySignedRoute('verification.verify', now()->addHour(), ['id' => $u->id, 'hash' => sha1($u->email)]);
        $this->getJson(str_replace(config('app.url'), '', $url).'x')->assertStatus(403);
        $this->getJson($url)->assertOk()->assertJsonPath('data.verified', true);
        $this->assertNotNull($u->fresh()->email_verified_at);
    }

    public function test_account_update_password_change_and_delete(): void
    {
        $u = $this->makeUser();
        $this->asUser($u)->putJson('/api/v1/account', ['first_name' => 'Nuovo'])->assertOk()->assertJsonPath('data.first_name', 'Nuovo');
        $this->putJson('/api/v1/account/password', ['current_password' => 'x', 'password' => 'Altra12345A', 'password_confirmation' => 'Altra12345A'])->assertStatus(422);
        $this->putJson('/api/v1/account/password', ['current_password' => 'Password123', 'password' => 'Altra12345A', 'password_confirmation' => 'Altra12345A'])->assertOk();
        $this->deleteJson('/api/v1/account', ['password' => 'Altra12345A'])->assertOk();
        $this->assertSoftDeleted('users', ['id' => $u->id]);
    }

    public function test_protected_endpoint_requires_token(): void
    {
        $this->getJson('/api/v1/auth/me')->assertStatus(401)->assertJsonPath('error.code', 'UNAUTHENTICATED');
    }
}
