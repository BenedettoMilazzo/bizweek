<?php
/**
 * Re-download cover + gallery images from www.bizweek.it for imported businesses.
 * Fixes missing storage files and empty galleries.
 */
declare(strict_types=1);

require __DIR__ . '/vendor/autoload.php';
$app = require __DIR__ . '/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

$jsonFile = getenv('TEMP') . DIRECTORY_SEPARATOR . 'bizweek-import-data.json';
$fallback = [];
if (is_file($jsonFile)) {
    $raw = json_decode(file_get_contents($jsonFile), true);
    foreach ($raw['businesses'] ?? [] as $b) {
        if (!empty($b['unique_id'])) {
            $fallback[$b['unique_id']] = $b;
        }
    }
}

function httpGet(string $url): string
{
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_TIMEOUT => 45,
        CURLOPT_CONNECTTIMEOUT => 15,
        CURLOPT_USERAGENT => 'Mozilla/5.0 (compatible; BizWeekMediaBot/1.0)',
        CURLOPT_SSL_VERIFYPEER => false,
    ]);
    $body = curl_exec($ch);
    $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    if ($body === false || $code >= 400) {
        throw new RuntimeException("GET failed HTTP $code for $url");
    }
    return $body;
}

function downloadBinary(string $url): string
{
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_TIMEOUT => 60,
        CURLOPT_USERAGENT => 'Mozilla/5.0 (compatible; BizWeekMediaBot/1.0)',
        CURLOPT_SSL_VERIFYPEER => false,
    ]);
    $bin = curl_exec($ch);
    $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $ctype = (string) curl_getinfo($ch, CURLINFO_CONTENT_TYPE);
    curl_close($ch);
    if ($bin === false || $code >= 400 || strlen($bin) < 200) {
        throw new RuntimeException("download failed HTTP $code for $url");
    }
    if (stripos($ctype, 'image/') === false && !preg_match('/\.(jpe?g|png|webp|gif)(\?|$)/i', $url)) {
        // still accept if binary looks like jpeg/png
        $sig = substr($bin, 0, 3);
        if ($sig !== "\xFF\xD8\xFF" && $sig !== "\x89PN") {
            throw new RuntimeException("not an image: $ctype $url");
        }
    }
    return $bin;
}

function extractImageUrls(string $html, string $pageUrl): array
{
    $urls = [];
    if (preg_match('/property="og:image"\s+content="([^"]+)"/i', $html, $m)) {
        $urls[] = html_entity_decode($m[1], ENT_QUOTES, 'UTF-8');
    }
    // Prefer full images inside gallery / details, not related thumbs
    if (preg_match('/listing__details__gallery(.*?)listing__details__amenities/is', $html, $block)
        || preg_match('/listing__details__gallery(.*?)listing__details__/is', $html, $block)) {
        preg_match_all('/(?:src|data-src|href)="(https?:\/\/[^"]*uploads\/(?:images|gallery)\/[^"]+)"/i', $block[1], $mm);
        foreach ($mm[1] as $u) {
            $urls[] = $u;
        }
    }
    preg_match_all('/(?:src|content)="(https?:\/\/[^"]*uploads\/images\/[^"]+)"/i', $html, $mm);
    foreach ($mm[1] as $u) {
        $urls[] = $u;
    }

    $clean = [];
    foreach ($urls as $u) {
        $u = strtok(html_entity_decode(trim($u), ENT_QUOTES, 'UTF-8'), '?');
        if (!$u) continue;
        // skip tiny related thumbs that are clearly other ads in sidebar
        if (stripos($u, '/uploads/thumbs/') !== false) {
            // promote thumbs to images when possible
            $u = str_replace('/uploads/thumbs/', '/uploads/images/', $u);
        }
        if (!preg_match('#^https?://#i', $u)) {
            $u = 'https://www.bizweek.it/' . ltrim($u, '/');
        }
        $clean[$u] = true;
    }
    return array_keys($clean);
}

function extFromUrl(string $url, string $bin): string
{
    if (preg_match('/\.(jpe?g|png|webp|gif)$/i', parse_url($url, PHP_URL_PATH) ?? '', $m)) {
        return strtolower($m[1]) === 'jpeg' ? 'jpg' : strtolower($m[1]);
    }
    if (str_starts_with($bin, "\x89PN")) return 'png';
    if (str_starts_with($bin, 'RIFF')) return 'webp';
    return 'jpg';
}

function mimeForExt(string $ext): string
{
    return match ($ext) {
        'png' => 'image/png',
        'webp' => 'image/webp',
        'gif' => 'image/gif',
        default => 'image/jpeg',
    };
}

function upsertImage(int $businessId, string $uuid, string $collection, string $bin, string $url, string $alt, int $sort = 0): int
{
    $ext = extFromUrl($url, $bin);
    $mediaUuid = (string) Str::uuid();
    $rel = "businesses/{$uuid}/{$collection}/{$mediaUuid}.{$ext}";
    $dir = storage_path('app/public/businesses/' . $uuid . '/' . $collection);
    if (!is_dir($dir)) {
        mkdir($dir, 0775, true);
    }
    $abs = storage_path('app/public/' . $rel);
    file_put_contents($abs, $bin);

    $w = null; $h = null;
    $info = @getimagesizefromstring($bin);
    if ($info) {
        $w = $info[0] ?? null;
        $h = $info[1] ?? null;
    }

    $now = now();
    $existing = DB::table('business_media')
        ->where('business_id', $businessId)
        ->where('collection', $collection)
        ->whereNull('deleted_at')
        ->when($collection === 'cover' || $collection === 'logo', fn ($q) => $q)
        ->orderBy('sort_order')
        ->first();

    // For cover/logo keep single row; for gallery match by sort or create
    if (($collection === 'cover' || $collection === 'logo') && $existing) {
        // remove old file if path differs
        if ($existing->path && $existing->path !== $rel) {
            $old = storage_path('app/public/' . $existing->path);
            if (is_file($old)) @unlink($old);
        }
        DB::table('business_media')->where('id', $existing->id)->update([
            'path' => $rel,
            'disk' => 'public',
            'kind' => 'image',
            'original_name' => basename(parse_url($url, PHP_URL_PATH) ?: "{$collection}.{$ext}"),
            'mime_type' => mimeForExt($ext),
            'size_bytes' => strlen($bin),
            'width' => $w,
            'height' => $h,
            'alt_text' => $alt,
            'sort_order' => $sort,
            'status' => 'ready',
            'checksum' => hash('sha256', $bin),
            'updated_at' => $now,
            'deleted_at' => null,
        ]);
        return (int) $existing->id;
    }

    if ($collection === 'gallery') {
        // try reuse empty/missing gallery slot at this sort
        $slot = DB::table('business_media')
            ->where('business_id', $businessId)
            ->where('collection', 'gallery')
            ->where('sort_order', $sort)
            ->whereNull('deleted_at')
            ->first();
        if ($slot) {
            if ($slot->path && $slot->path !== $rel) {
                $old = storage_path('app/public/' . $slot->path);
                if (is_file($old)) @unlink($old);
            }
            DB::table('business_media')->where('id', $slot->id)->update([
                'path' => $rel,
                'disk' => 'public',
                'kind' => 'image',
                'original_name' => basename(parse_url($url, PHP_URL_PATH) ?: "gallery.{$ext}"),
                'mime_type' => mimeForExt($ext),
                'size_bytes' => strlen($bin),
                'width' => $w,
                'height' => $h,
                'alt_text' => $alt,
                'status' => 'ready',
                'checksum' => hash('sha256', $bin),
                'updated_at' => $now,
            ]);
            return (int) $slot->id;
        }
    }

    return (int) DB::table('business_media')->insertGetId([
        'uuid' => $mediaUuid,
        'business_id' => $businessId,
        'location_id' => null,
        'collection' => $collection,
        'kind' => 'image',
        'disk' => 'public',
        'path' => $rel,
        'original_name' => basename(parse_url($url, PHP_URL_PATH) ?: "{$collection}.{$ext}"),
        'mime_type' => mimeForExt($ext),
        'size_bytes' => strlen($bin),
        'width' => $w,
        'height' => $h,
        'alt_text' => $alt,
        'caption' => null,
        'sort_order' => $sort,
        'status' => 'ready',
        'checksum' => hash('sha256', $bin),
        'uploaded_by' => null,
        'created_at' => $now,
        'updated_at' => $now,
    ]);
}

$businesses = DB::table('businesses')
    ->whereNull('deleted_at')
    ->where('settings', 'like', '%bizweek_id%')
    ->orderBy('id')
    ->get();

echo "Rehydrating media for " . $businesses->count() . " businesses...\n";
$stats = ['ok' => 0, 'fail' => 0, 'covers' => 0, 'gallery' => 0];

foreach ($businesses as $i => $biz) {
    $n = $i + 1;
    $settings = json_decode($biz->settings ?: '{}', true) ?: [];
    $bizweekId = $settings['bizweek_id'] ?? null;
    $url = $settings['bizweek_url'] ?? null;
    if (!$url && $bizweekId) {
        $url = $fallback[$bizweekId]['detail_url'] ?? null;
    }
    echo "[$n/{$businesses->count()}] #{$biz->id} {$biz->name} ... ";
    if (!$url) {
        echo "SKIP no url\n";
        $stats['fail']++;
        continue;
    }

    try {
        $imgs = [];
        // Prefer known image_url from import snapshot (detail pages may 404).
        if (!empty($fallback[$bizweekId]['image_url'])) {
            $imgs[] = $fallback[$bizweekId]['image_url'];
        }
        try {
            $html = httpGet($url);
            foreach (extractImageUrls($html, $url) as $u) {
                $imgs[] = $u;
            }
        } catch (Throwable $e) {
            // page unavailable — keep fallback image_url
        }
        $imgs = array_values(array_unique($imgs));
        if (!$imgs) {
            throw new RuntimeException('no images found');
        }

        // Soft-delete old gallery rows that will be replaced (keep first N we'll overwrite)
        // We'll rewrite gallery completely with scraped images
        DB::table('business_media')
            ->where('business_id', $biz->id)
            ->where('collection', 'gallery')
            ->whereNull('deleted_at')
            ->update(['deleted_at' => now(), 'updated_at' => now()]);

        $coverBin = null;
        $coverUrl = null;
        $galCount = 0;
        foreach ($imgs as $idx => $imgUrl) {
            try {
                $bin = downloadBinary($imgUrl);
            } catch (Throwable $e) {
                // try thumbs path fallback already handled; skip
                continue;
            }
            if ($idx === 0) {
                $coverBin = $bin;
                $coverUrl = $imgUrl;
                $coverId = upsertImage((int) $biz->id, $biz->uuid, 'cover', $bin, $imgUrl, $biz->name, 0);
                DB::table('businesses')->where('id', $biz->id)->update([
                    'cover_media_id' => $coverId,
                    'updated_at' => now(),
                ]);
                $stats['covers']++;
            }
            // Always put into gallery (including cover image as first photo)
            upsertImage((int) $biz->id, $biz->uuid, 'gallery', $bin, $imgUrl, $biz->name . ' - foto ' . ($idx + 1), $idx);
            $galCount++;
            $stats['gallery']++;
            if ($galCount >= 12) break;
        }

        // If business has no logo, set logo = cover for nicer cards
        if (!$biz->logo_media_id && $coverBin && $coverUrl) {
            $logoId = upsertImage((int) $biz->id, $biz->uuid, 'logo', $coverBin, $coverUrl, 'Logo ' . $biz->name, 0);
            DB::table('businesses')->where('id', $biz->id)->update([
                'logo_media_id' => $logoId,
                'updated_at' => now(),
            ]);
        }

        $settings['media_refreshed_at'] = now()->toIso8601String();
        DB::table('businesses')->where('id', $biz->id)->update([
            'settings' => json_encode($settings, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
        ]);

        echo "OK cover + {$galCount} gallery\n";
        $stats['ok']++;
        usleep(200000);
    } catch (Throwable $e) {
        echo "FAIL " . $e->getMessage() . "\n";
        $stats['fail']++;
    }
}

echo "\n=== DONE ok={$stats['ok']} fail={$stats['fail']} covers={$stats['covers']} gallery_imgs={$stats['gallery']} ===\n";

// verify Multiservizi
$b = DB::table('businesses')->where('settings', 'like', '%68e4abab6b64e%')->first();
$cover = DB::table('business_media')->where('id', $b->cover_media_id)->first();
$path = $cover ? storage_path('app/public/' . $cover->path) : null;
echo "Multiservizi cover exists=" . ($path && is_file($path) ? 'yes size=' . filesize($path) : 'no') . "\n";
$gal = DB::table('business_media')->where('business_id', $b->id)->where('collection', 'gallery')->whereNull('deleted_at')->count();
echo "Multiservizi gallery rows=$gal logo_id={$b->logo_media_id}\n";
