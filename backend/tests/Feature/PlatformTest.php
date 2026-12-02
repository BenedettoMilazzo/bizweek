<?php

namespace Tests\Feature;

use Tests\TestCase;

class PlatformTest extends TestCase
{
    public function test_health_reports_checks(): void
    {
        $this->getJson('/api/v1/health')->assertOk()->assertJsonPath('data.status', 'ok')->assertJsonPath('data.checks.database.ok', true)
            ->assertHeader('X-Content-Type-Options', 'nosniff')->assertHeader('X-Request-Id');
    }

    public function test_sitemap_and_robots(): void
    {
        $b = $this->publish($this->makeBusiness());
        $xml = $this->get('/api/v1/public/sitemap.xml')->assertOk()->assertHeader('Content-Type', 'application/xml; charset=utf-8')->getContent();
        $this->assertStringContainsString('/attivita/'.$b->slug, $xml);
        $this->assertStringContainsString('/ristoranti/catania', $xml);
        $this->get('/api/v1/public/robots.txt')->assertOk()->assertSee('Sitemap:');
    }

    public function test_cors_allows_frontend_and_sites_only(): void
    {
        $this->call('OPTIONS', '/api/v1/public/home', [], [], [], ['HTTP_ORIGIN' => config('app.frontend_url'), 'HTTP_ACCESS_CONTROL_REQUEST_METHOD' => 'GET'])
            ->assertHeader('Access-Control-Allow-Origin', config('app.frontend_url'));
        $r = $this->call('OPTIONS', '/api/v1/public/home', [], [], [], ['HTTP_ORIGIN' => 'https://evil.example', 'HTTP_ACCESS_CONTROL_REQUEST_METHOD' => 'GET']);
        $this->assertFalse($r->headers->has('Access-Control-Allow-Origin'));
    }

    public function test_rate_limit_on_auth(): void
    {
        for ($i = 0; $i < 10; $i++) { $this->postJson('/api/v1/auth/login', ['email' => 'nessuno@insegna.test', 'password' => 'sbagliata']); }
        $this->postJson('/api/v1/auth/login', ['email' => 'nessuno@insegna.test', 'password' => 'sbagliata'])->assertStatus(429)->assertJsonPath('error.code', 'RATE_LIMITED');
    }
}
