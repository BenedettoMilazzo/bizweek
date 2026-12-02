<?php

namespace App\Providers;

use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        // lo schema (incluse personal_access_tokens) arriva da database/schema/insegna_schema.sql
        \Laravel\Sanctum\Sanctum::ignoreMigrations();
        $this->app->scoped(\App\Support\Tenancy\TenantContext::class);
        $this->app->scoped(\App\Services\Billing\EntitlementService::class);
        $this->app->scoped(\App\Services\Settings\SettingsService::class);
        $this->app->bind(\App\Services\Billing\Gateways\PaymentGateway::class, fn () => match (config('insegna.payment_gateway')) {
            default => new \App\Services\Billing\Gateways\StripeGateway(),
        });
        $this->app->bind(\App\Services\Domains\DnsResolver::class, fn () => config('insegna.dns_resolver') === 'fake'
            ? new \App\Services\Domains\FakeDnsResolver()
            : new \App\Services\Domains\SystemDnsResolver());
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // impostazioni del backoffice (email, Stripe, emittente, upload, sessioni...) sopra i valori di .env
        $this->app->make(\App\Services\Settings\SettingsService::class)->applyToConfig();
        $front = rtrim((string) config('app.frontend_url'), '/');
        \Illuminate\Auth\Notifications\ResetPassword::createUrlUsing(fn ($user, string $token) => $front.'/reimposta-password?token='.$token.'&email='.urlencode($user->email));
        \Illuminate\Auth\Notifications\VerifyEmail::createUrlUsing(function ($user) use ($front) {
            $api = \Illuminate\Support\Facades\URL::temporarySignedRoute('verification.verify', now()->addHours(24), ['id' => $user->getKey(), 'hash' => sha1($user->getEmailForVerification())]);
            return $front.'/verifica-email?url='.urlencode($api);
        });
        //
    }
}
