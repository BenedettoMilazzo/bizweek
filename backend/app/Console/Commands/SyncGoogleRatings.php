<?php

namespace App\Console\Commands;

use App\Services\Integrations\GooglePlacesService;
use Illuminate\Console\Command;

class SyncGoogleRatings extends Command
{
    protected $signature = 'businesses:sync-google-ratings {--limit=200 : Max businesses to sync} {--sleep=120 : Delay ms between API calls}';

    protected $description = 'Sync Google Places rating and review count onto businesses with google_place_id';

    public function handle(GooglePlacesService $places): int
    {
        if (! $places->apiKey()) {
            $this->error('Missing setting google.places_api_key');
            return self::FAILURE;
        }
        $stats = $places->syncAll((int) $this->option('limit'), (int) $this->option('sleep'));
        $this->info(sprintf('Synced: %d · skipped: %d · failed: %d', $stats['synced'], $stats['skipped'], $stats['failed']));
        return self::SUCCESS;
    }
}
