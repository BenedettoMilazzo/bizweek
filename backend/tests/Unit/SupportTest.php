<?php

namespace Tests\Unit;

use App\Services\Billing\FeatureGate;
use App\Services\Business\MediaService;
use App\Services\Business\StatsService;
use App\Support\SqlFile;
use Tests\TestCase;

class SupportTest extends TestCase
{
    public function test_sql_splitter_respects_quotes_and_comments(): void
    {
        $s = SqlFile::statements("-- commento; con punto e virgola\nINSERT INTO t VALUES ('a;b');\nSELECT \"x;y\";");
        $this->assertCount(2, $s);
        $this->assertSame("INSERT INTO t VALUES ('a;b')", $s[0]);
    }

    public function test_video_url_parser(): void
    {
        $m = app(MediaService::class);
        $this->assertSame(['youtube', 'dQw4w9WgXcQ'], $m->parseVideoUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1'));
        $this->assertSame(['vimeo', '76979871'], $m->parseVideoUrl('https://vimeo.com/76979871'));
        $this->expectException(\App\Exceptions\ApiException::class);
        $m->parseVideoUrl('https://example.com/video');
    }

    public function test_device_detection(): void
    {
        $s = app(StatsService::class);
        $this->assertSame('bot', $s->device('Mozilla/5.0 (compatible; Googlebot/2.1)'));
        $this->assertSame('mobile', $s->device('Mozilla/5.0 (Linux; Android 14) Mobile'));
        $this->assertSame('tablet', $s->device('Mozilla/5.0 (iPad; CPU OS 17_0)'));
        $this->assertSame('desktop', $s->device('Mozilla/5.0 (Windows NT 10.0)'));
    }

    public function test_plan_matrix_from_database_and_overrides(): void
    {
        $b = $this->makeBusiness();
        $gate = app(FeatureGate::class);
        $this->assertSame(1, $gate->limit($b, 'listing.locations.max'));
        $this->assertFalse($gate->enabled($b, 'builder.enabled'));
        $this->setPlan($b, 'PRO');
        $this->assertSame(-1, $gate->limit($b, 'listing.locations.max'));
        $this->assertTrue($gate->enabled($b, 'branding.remove'));
        // override per singola attivita'
        \App\Models\BusinessFeatureOverride::create(['business_id' => $b->id, 'feature_id' => \App\Models\Feature::where('code', 'gallery.max_images')->value('id'), 'value_int' => 999, 'reason' => 'TEST QA']);
        app(\App\Services\Billing\EntitlementService::class)->forget();
        $this->assertSame(999, $gate->limit($b, 'gallery.max_images'));
    }

    public function test_past_due_grace_period_then_free(): void
    {
        $b = $this->makeBusiness(null, 'PREMIUM');
        $sub = \App\Models\Subscription::withoutGlobalScopes()->where('business_id', $b->id)->latest('id')->first();
        $sub->update(['status' => 'past_due', 'grace_ends_at' => now()->addDays(3)]);
        $ent = app(\App\Services\Billing\EntitlementService::class);
        $ent->forget();
        $this->assertSame('PREMIUM', $ent->effectivePlan($b)->code);
        $sub->update(['grace_ends_at' => now()->subMinute()]);
        $ent->forget();
        $this->assertSame('FREE', $ent->effectivePlan($b)->code);
    }
}
