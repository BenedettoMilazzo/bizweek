<?php

/**
 * Seed categories.image_path from a published business cover in that category.
 * Run: php bw_seed_category_images.php
 */

require __DIR__.'/vendor/autoload.php';
$app = require __DIR__.'/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

use App\Models\Business;
use App\Models\BusinessMedia;
use App\Models\Category;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

$cats = Category::whereNull('image_path')->orWhere('image_path', '')->get();
$updated = 0;
$skipped = 0;

foreach ($cats as $cat) {
    $bizId = DB::table('business_categories as bc')
        ->join('businesses as b', 'b.id', '=', 'bc.business_id')
        ->where('bc.category_id', $cat->id)
        ->where('b.status', 'published')
        ->whereNotNull('b.cover_media_id')
        ->orderByDesc('b.is_verified')
        ->orderByDesc('b.reviews_count')
        ->value('b.id');

    if (! $bizId) {
        // fallback: any child category business
        $childIds = Category::where('path', 'like', $cat->path.'/%')->pluck('id');
        if ($childIds->isNotEmpty()) {
            $bizId = DB::table('business_categories as bc')
                ->join('businesses as b', 'b.id', '=', 'bc.business_id')
                ->whereIn('bc.category_id', $childIds)
                ->where('b.status', 'published')
                ->whereNotNull('b.cover_media_id')
                ->orderByDesc('b.is_verified')
                ->orderByDesc('b.reviews_count')
                ->value('b.id');
        }
    }

    if (! $bizId) {
        $skipped++;
        continue;
    }

    $biz = Business::find($bizId);
    $media = $biz?->cover_media_id ? BusinessMedia::find($biz->cover_media_id) : null;
    if (! $media || ! $media->path) {
        $skipped++;
        continue;
    }

    $disk = Storage::disk($media->disk ?: 'public');
    if (! $disk->exists($media->path)) {
        $skipped++;
        continue;
    }

    $ext = pathinfo($media->path, PATHINFO_EXTENSION) ?: 'jpg';
    $dest = 'categories/'.$cat->id.'/cover.'.$ext;
    if (! $disk->exists($dest)) {
        $disk->put($dest, $disk->get($media->path));
    }
    $cat->image_path = $dest;
    $cat->save();
    $updated++;
    echo "OK #{$cat->id} {$cat->slug} <- biz #{$bizId}\n";
}

Cache::forget('categories:tree');
Cache::forget('public:home');

echo "Done. updated={$updated} skipped={$skipped}\n";
