<?php
/**
 * Import bizweek.it sitemap ads: profile + contacts + location + cover.
 * Gallery later via bw_rehydrate_media.php. Resume-safe checkpoint.
 *
 *   php bw_import_sitemap.php
 *   php bw_import_sitemap.php --limit=50
 *   php bw_import_sitemap.php --skip-media
 */
declare(strict_types=1);

require __DIR__ . '/vendor/autoload.php';
$app = require __DIR__ . '/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

use App\Models\Business;
use App\Models\Category;
use App\Models\Municipality;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

$opts = getopt('', ['limit::', 'dry-run', 'skip-media', 'from::']);
$limit = isset($opts['limit']) ? (int) $opts['limit'] : 0;
$dryRun = array_key_exists('dry-run', $opts);
$skipMedia = array_key_exists('skip-media', $opts);
$fromId = isset($opts['from']) ? (string) $opts['from'] : '';

$urlsFile = getenv('TEMP') . DIRECTORY_SEPARATOR . 'bizweek_sitemap_ads.txt';
$checkpointFile = getenv('TEMP') . DIRECTORY_SEPARATOR . 'bizweek_import_checkpoint.json';
$logFile = getenv('TEMP') . DIRECTORY_SEPARATOR . 'bizweek_import_log.txt';

function logLine(string $msg): void
{
    global $logFile;
    $line = '[' . date('H:i:s') . '] ' . $msg;
    echo $line . PHP_EOL;
    file_put_contents($logFile, $line . PHP_EOL, FILE_APPEND);
}

function httpGet(string $url, int $timeout = 40): string
{
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_TIMEOUT => $timeout,
        CURLOPT_CONNECTTIMEOUT => 15,
        CURLOPT_USERAGENT => 'Mozilla/5.0 (compatible; BizWeekImportBot/1.0)',
        CURLOPT_SSL_VERIFYPEER => false,
        CURLOPT_HTTPHEADER => ['Accept-Language: it-IT,it;q=0.9'],
    ]);
    $body = curl_exec($ch);
    $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    if ($body === false || $code >= 400) {
        throw new RuntimeException("GET HTTP $code");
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
        CURLOPT_USERAGENT => 'Mozilla/5.0 (compatible; BizWeekImportBot/1.0)',
        CURLOPT_SSL_VERIFYPEER => false,
    ]);
    $bin = curl_exec($ch);
    $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    if ($bin === false || $code >= 400 || strlen($bin) < 200) {
        throw new RuntimeException("download HTTP $code");
    }
    return $bin;
}

function meta(string $html, string $prop): ?string
{
    if (preg_match('/property="' . preg_quote($prop, '/') . '"\s+content="([^"]*)"/i', $html, $m)) {
        return html_entity_decode(trim($m[1]), ENT_QUOTES, 'UTF-8');
    }
    if (preg_match('/name="' . preg_quote($prop, '/') . '"\s+content="([^"]*)"/i', $html, $m)) {
        return html_entity_decode(trim($m[1]), ENT_QUOTES, 'UTF-8');
    }
    return null;
}

function stripHtmlText(string $html): string
{
    $html = preg_replace('/<script\b[^>]*>.*?<\/script>/is', ' ', $html) ?? $html;
    $html = preg_replace('/<style\b[^>]*>.*?<\/style>/is', ' ', $html) ?? $html;
    $text = html_entity_decode(strip_tags($html), ENT_QUOTES, 'UTF-8');
    $text = preg_replace('/[ \t]+/', ' ', $text) ?? $text;
    $text = preg_replace("/\n{3,}/", "\n\n", $text) ?? $text;
    return trim($text);
}

function parseAd(string $html, string $url, string $uniqueId): array
{
    $name = meta($html, 'og:title') ?: '';
    if (!$name && preg_match('/name="title"\s+value="([^"]+)"/i', $html, $m)) {
        $name = html_entity_decode($m[1], ENT_QUOTES, 'UTF-8');
    }
    $name = trim(preg_replace('/\s+/', ' ', $name) ?? $name);
    $desc = meta($html, 'og:description') ?: (meta($html, 'description') ?: '');
    $image = meta($html, 'og:image');
    $fullDesc = $desc;
    if (preg_match('/listing__details__about.*?<\/h4>\s*<p>(.*?)<\/p>/is', $html, $m)) {
        $t = stripHtmlText($m[1]);
        if (mb_strlen($t) > 40) $fullDesc = $t;
    }
    $map = null;
    if (preg_match('/name="map_data"\s+value=\'([^\']+)\'/i', $html, $m)) {
        $map = json_decode(html_entity_decode($m[1], ENT_QUOTES, 'UTF-8'), true);
    }
    $lat = $lng = null; $shortCity = $categoryName = $postId = null;
    if ($map && !empty($map['posts'][0])) {
        $p = $map['posts'][0];
        $lat = isset($p['latitude']) ? (float) $p['latitude'] : null;
        $lng = isset($p['longitude']) ? (float) $p['longitude'] : null;
        $shortCity = $p['post_short_address'] ?? null;
        $postId = $p['post_id'] ?? null;
        if (!empty($p['parent_category'])) $categoryName = stripHtmlText($p['parent_category']);
    }
    if (!$categoryName && preg_match('/name="category_title"\s+value=\'([^\']+)\'/i', $html, $m)) {
        $categoryName = stripHtmlText(html_entity_decode($m[1], ENT_QUOTES, 'UTF-8'));
    }
    $address = $phone = $email = $website = null;
    if (preg_match('/listing__sidebar__contact__text.*?<\/h4>\s*<ul>(.*?)<\/ul>/is', $html, $block)) {
        $ul = $block[1];
        if (preg_match('/icon_pin_alt.*?<\/span>\s*([^<]+)/i', $ul, $m)) $address = trim(html_entity_decode($m[1], ENT_QUOTES, 'UTF-8'));
        if (preg_match('/icon_phone.*?<\/span>\s*([^<]+)/i', $ul, $m)) $phone = trim(html_entity_decode($m[1], ENT_QUOTES, 'UTF-8'));
        if (preg_match('/icon_mail_alt.*?<\/span>\s*([^<]+)/i', $ul, $m)) $email = trim(html_entity_decode($m[1], ENT_QUOTES, 'UTF-8'));
        if (preg_match('/icon_globe.*?<\/span>\s*([^<]+)/i', $ul, $m)) $website = trim(html_entity_decode($m[1], ENT_QUOTES, 'UTF-8'));
    }
    if (!$email && preg_match('/name="to_email"\s+value="([^"]+)"/i', $html, $m)) $email = trim($m[1]);
    $facebook = $instagram = null;
    if (preg_match('/listing__sidebar__contact__social(.*?)(?:<\/div>\s*){2}/is', $html, $soc)) {
        if (preg_match('/href="(https?:\/\/[^"]*facebook\.com[^"]*)"/i', $soc[1], $m)) $facebook = html_entity_decode($m[1], ENT_QUOTES, 'UTF-8');
        if (preg_match('/href="(https?:\/\/[^"]*instagram\.com[^"]*)"/i', $soc[1], $m)) $instagram = html_entity_decode($m[1], ENT_QUOTES, 'UTF-8');
    }
    $short = $desc;
    if (mb_strlen($short) > 280) $short = mb_substr($short, 0, 277) . '...';
    return [
        'unique_id' => $uniqueId, 'name' => $name ?: ('Attivita ' . $uniqueId),
        'description' => $fullDesc, 'short_description' => $short, 'image_url' => $image,
        'detail_url' => $url, 'latitude' => $lat, 'longitude' => $lng, 'address' => $address,
        'city_label' => $shortCity, 'category' => $categoryName, 'phone' => $phone,
        'email' => $email, 'website' => $website, 'facebook' => $facebook,
        'instagram' => $instagram, 'post_id' => $postId,
    ];
}

function normalizePhone(?string $phone): ?string
{
    if (!$phone) return null;
    $p = preg_replace('/[^\d+]/', '', $phone) ?? '';
    if ($p === '') return null;
    if (str_starts_with($p, '00')) $p = '+' . substr($p, 2);
    if (!str_starts_with($p, '+') && str_starts_with($p, '39')) $p = '+' . $p;
    if (!str_starts_with($p, '+') && preg_match('/^0\d{6,}$/', $p)) $p = '+39' . substr($p, 1);
    if (!str_starts_with($p, '+') && preg_match('/^\d{8,}$/', $p)) $p = '+39' . $p;
    return mb_substr($p, 0, 30);
}

function parseAddressParts(?string $address, ?string $cityLabel): array
{
    $line = $address ?: ($cityLabel ?: '');
    $postal = $city = $province = null;
    $street = $line;
    if (preg_match('/\b(\d{5})\b/', $line, $m)) $postal = $m[1];
    if (preg_match('/,\s*([^,]+?)\s*-\s*([A-Z]{2})\s*,/u', $line, $m)) {
        $city = trim($m[1]); $province = strtoupper($m[2]);
        $pos = strpos($line, $m[0]);
        if ($pos !== false) $street = trim(rtrim(substr($line, 0, $pos), ','));
    } elseif ($cityLabel && preg_match('/^(.+?)\s*-\s*([A-Z]{2})$/u', trim($cityLabel), $m)) {
        $city = trim($m[1]); $province = strtoupper($m[2]);
    } elseif ($cityLabel) {
        $city = trim($cityLabel);
    }
    if (!$street) $street = $city ?: 'Indirizzo non disponibile';
    return ['address_line' => mb_substr($street, 0, 191), 'city' => $city, 'province' => $province, 'postal_code' => $postal ?: '00000'];
}

function resolveMunicipality(?string $city, ?string $provinceAbbr): array
{
    static $cache = []; static $fallback = null;
    $key = strtolower(($city ?: '') . '|' . ($provinceAbbr ?: ''));
    if (isset($cache[$key])) return $cache[$key];
    $q = Municipality::query()->join('provinces', 'provinces.id', '=', 'municipalities.province_id');
    if ($city) {
        $q->where(function ($w) use ($city) {
            $w->where('municipalities.name', $city)
                ->orWhere('municipalities.name', 'like', $city . '%')
                ->orWhere('municipalities.slug', Str::slug($city, '-', 'it'));
        });
    }
    if ($provinceAbbr) $q->where('provinces.abbreviation', strtoupper($provinceAbbr));
    $m = $q->orderByRaw('municipalities.population IS NULL, municipalities.population DESC')
        ->first(['municipalities.id', 'municipalities.name', 'municipalities.latitude', 'municipalities.longitude']);
    if (!$m && $city) {
        $m = Municipality::query()->where('name', 'like', $city . '%')
            ->orderByRaw('population IS NULL, population DESC')
            ->first(['id', 'name', 'latitude', 'longitude']);
    }
    if (!$m) {
        if (!$fallback) {
            $fallback = Municipality::where('slug', 'catania')->first(['id', 'name', 'latitude', 'longitude'])
                ?: Municipality::orderByDesc('population')->first(['id', 'name', 'latitude', 'longitude']);
        }
        $m = $fallback;
    }
    return $cache[$key] = [
        'id' => (int) $m->id, 'name' => (string) $m->name,
        'lat' => $m->latitude !== null ? (float) $m->latitude : null,
        'lng' => $m->longitude !== null ? (float) $m->longitude : null,
    ];
}

function mapCategory(?string $legacy): int
{
    static $cats = null;
    if ($cats === null) $cats = Category::all(['id', 'name', 'slug']);
    $legacy = mb_strtolower(trim((string) $legacy));
    $map = [
        'ristorazione' => 'ristorazione', 'servizio' => 'servizi-alla-persona', 'servizi' => 'servizi-alla-persona',
        'turismo' => 'ospitalita', 'ospitalita' => 'ospitalita', 'shopping' => 'negozi', 'negozi' => 'negozi',
        'bellezza' => 'bellezza-e-benessere', 'sport' => 'palestre', 'salute' => 'salute', 'motori' => 'auto-e-moto',
        'auto' => 'auto-e-moto', 'noleggio' => 'autonoleggi', 'artigiani' => 'casa-ed-edilizia',
        'animali' => 'veterinari', 'professionisti' => 'professionisti', 'immobiliare' => 'immobiliare',
        'eventi' => 'eventi-e-tempo-libero',
    ];
    if ($legacy !== '') {
        foreach ($cats as $c) {
            if (mb_strtolower($c->name) === $legacy || $c->slug === Str::slug($legacy, '-', 'it')) return (int) $c->id;
        }
        foreach ($map as $needle => $slug) {
            if (str_contains($legacy, $needle)) {
                $c = $cats->firstWhere('slug', $slug);
                if ($c) return (int) $c->id;
            }
        }
        foreach ($cats as $c) {
            if (str_contains($legacy, mb_strtolower($c->name)) || str_contains(mb_strtolower($c->name), $legacy)) return (int) $c->id;
        }
    }
    $fallback = $cats->firstWhere('slug', 'servizi-alla-persona') ?: $cats->first();
    return (int) $fallback->id;
}

function uniqueSlug(string $source): string
{
    $base = Str::limit(Str::slug($source, '-', 'it'), 180, '') ?: 'attivita';
    $slug = $base; $i = 2;
    while (Business::withTrashed()->where('slug', $slug)->exists()) $slug = $base . '-' . $i++;
    return $slug;
}

function upsertCover(int $businessId, string $uuid, string $bin, string $url, string $alt): int
{
    $ext = 'jpg';
    if (preg_match('/\.(jpe?g|png|webp|gif)$/i', parse_url($url, PHP_URL_PATH) ?? '', $m)) {
        $ext = strtolower($m[1]) === 'jpeg' ? 'jpg' : strtolower($m[1]);
    } elseif (str_starts_with($bin, "\x89PN")) $ext = 'png';
    $mime = match ($ext) { 'png' => 'image/png', 'webp' => 'image/webp', 'gif' => 'image/gif', default => 'image/jpeg' };
    $mediaUuid = (string) Str::uuid();
    $rel = "businesses/{$uuid}/cover/{$mediaUuid}.{$ext}";
    $dir = storage_path("app/public/businesses/{$uuid}/cover");
    if (!is_dir($dir)) mkdir($dir, 0775, true);
    file_put_contents(storage_path('app/public/' . $rel), $bin);
    $w = $h = null; $info = @getimagesizefromstring($bin);
    if ($info) { $w = $info[0] ?? null; $h = $info[1] ?? null; }
    $existing = DB::table('business_media')->where('business_id', $businessId)->where('collection', 'cover')->whereNull('deleted_at')->first();
    $now = now();
    if ($existing) {
        DB::table('business_media')->where('id', $existing->id)->update([
            'path' => $rel, 'disk' => 'public', 'kind' => 'image',
            'original_name' => basename(parse_url($url, PHP_URL_PATH) ?: "cover.{$ext}"),
            'mime_type' => $mime, 'size_bytes' => strlen($bin), 'width' => $w, 'height' => $h,
            'alt_text' => $alt, 'status' => 'ready', 'checksum' => hash('sha256', $bin),
            'updated_at' => $now, 'deleted_at' => null,
        ]);
        return (int) $existing->id;
    }
    return (int) DB::table('business_media')->insertGetId([
        'uuid' => $mediaUuid, 'business_id' => $businessId, 'location_id' => null,
        'collection' => 'cover', 'kind' => 'image', 'disk' => 'public', 'path' => $rel,
        'original_name' => basename(parse_url($url, PHP_URL_PATH) ?: "cover.{$ext}"),
        'mime_type' => $mime, 'size_bytes' => strlen($bin), 'width' => $w, 'height' => $h,
        'alt_text' => $alt, 'caption' => null, 'sort_order' => 0, 'status' => 'ready',
        'checksum' => hash('sha256', $bin), 'uploaded_by' => null, 'created_at' => $now, 'updated_at' => $now,
    ]);
}

function refreshCategoryCounts(): void
{
    DB::statement("UPDATE categories c SET businesses_count = (
        SELECT COUNT(*) FROM business_categories bc
        INNER JOIN businesses b ON b.id = bc.business_id AND b.deleted_at IS NULL AND b.status = 'published'
        WHERE bc.category_id = c.id
    )");
}

// ---------- load URLs ----------
if (!is_file($urlsFile)) {
    logLine('Fetching sitemap...');
    $xml = httpGet('https://www.bizweek.it/sitemap.xml', 90);
    preg_match_all('#<loc>(https://www\.bizweek\.it/[^<]*ads/[^<]+)</loc>#i', $xml, $mm);
    $urls = array_values(array_unique($mm[1]));
    file_put_contents($urlsFile, implode(PHP_EOL, $urls) . PHP_EOL);
} else {
    $urls = array_values(array_filter(array_map(function ($u) {
        return trim(preg_replace('/^\xEF\xBB\xBF/', '', $u) ?? $u);
    }, file($urlsFile))));
}

$existingIds = [];
foreach (Business::withTrashed()->get(['settings']) as $b) {
    $id = $b->settings['bizweek_id'] ?? null;
    if ($id) $existingIds[$id] = true;
}

$checkpoint = is_file($checkpointFile)
    ? (json_decode(file_get_contents($checkpointFile), true) ?: ['done' => [], 'stats' => []])
    : ['done' => [], 'stats' => ['created' => 0, 'skipped' => 0, 'failed' => 0, 'covers' => 0]];

logLine('URLs=' . count($urls) . ' already_in_db=' . count($existingIds) . ' checkpoint_done=' . count($checkpoint['done']));
$stats = $checkpoint['stats'] + ['created' => 0, 'skipped' => 0, 'failed' => 0, 'covers' => 0];
$processed = 0; $started = $fromId === '';

foreach ($urls as $url) {
    if (!preg_match('#/ads/([a-f0-9]+)/#i', $url, $m)) continue;
    $uid = strtolower($m[1]);
    if (!$started) {
        if ($uid === strtolower($fromId)) $started = true; else continue;
    }
    if (isset($existingIds[$uid]) || (isset($checkpoint['done'][$uid]) && (str_starts_with((string) $checkpoint['done'][$uid], 'ok') || str_contains((string) $checkpoint['done'][$uid], 'HTTP 404')))) {
        $stats['skipped']++;
        continue;
    }
    // retry previous failures; skip only permanent 404 already recorded this run if we want — allow retry
    if ($limit > 0 && ($stats['created'] ?? 0) >= $limit) break;
    $processed++;
    logLine("[try $processed created " . ($stats['created'] ?? 0) . ($limit ? "/$limit" : '') . "] $uid ...");
    try {
        $html = httpGet($url);
        $data = parseAd($html, $url, $uid);
        if ($dryRun) {
            logLine("  DRY {$data['name']} cat={$data['category']} city={$data['city_label']}");
            $checkpoint['done'][$uid] = 'dry';
            continue;
        }
        $parts = parseAddressParts($data['address'], $data['city_label']);
        $muni = resolveMunicipality($parts['city'], $parts['province']);
        $lat = $data['latitude'] ?? $muni['lat'] ?? 37.5079;
        $lng = $data['longitude'] ?? $muni['lng'] ?? 15.0830;
        $catId = mapCategory($data['category']);
        $slug = uniqueSlug($data['name'] . ' ' . $muni['name']);
        $uuid = (string) Str::uuid();
        $now = now();

        DB::transaction(function () use ($data, $parts, $muni, $lat, $lng, $catId, $slug, $uuid, $now, $uid, $url, $skipMedia, &$stats) {
            $bizId = (int) DB::table('businesses')->insertGetId([
                'uuid' => $uuid,
                'name' => mb_substr($data['name'], 0, 191),
                'slug' => $slug,
                'short_description' => $data['short_description'] ? mb_substr($data['short_description'], 0, 500) : null,
                'description' => $data['description'] ?: null,
                'status' => 'published',
                'is_verified' => 0,
                'published_at' => $now,
                'seo_title' => mb_substr($data['name'], 0, 191),
                'seo_description' => $data['short_description'] ? mb_substr($data['short_description'], 0, 320) : null,
                'seo_noindex' => 0,
                'rating_avg' => 0,
                'reviews_count' => 0,
                'popularity_score' => 0,
                'settings' => json_encode([
                    'bizweek_id' => $uid,
                    'bizweek_url' => $url,
                    'bizweek_post_id' => $data['post_id'],
                    'imported_from' => 'bizweek.it',
                    'imported_at' => $now->toIso8601String(),
                    'legacy_category' => $data['category'],
                ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                'created_by' => null,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
            $phone = normalizePhone($data['phone']);
            $postal = preg_match('/^\d{5}$/', $parts['postal_code']) ? $parts['postal_code'] : '00000';
            DB::table('business_locations')->insert([
                'business_id' => $bizId, 'name' => 'Sede principale', 'is_primary' => 1,
                'address_line' => $parts['address_line'], 'street_number' => null, 'address_extra' => null,
                'municipality_id' => $muni['id'], 'postal_code' => $postal,
                'latitude' => $lat, 'longitude' => $lng,
                'geo_point' => DB::raw(sprintf("ST_GeomFromText('POINT(%F %F)', 4326)", $lat, $lng)),
                'phone' => $phone, 'email' => $data['email'] ?: null, 'sort_order' => 0,
                'created_at' => $now, 'updated_at' => $now,
            ]);
            DB::table('business_categories')->insert([
                'business_id' => $bizId, 'category_id' => $catId, 'is_primary' => 1, 'created_at' => $now,
            ]);
            $sort = 0;
            if ($phone) {
                DB::table('business_contacts')->insert([
                    'business_id' => $bizId, 'location_id' => null, 'type' => 'phone', 'value' => $phone,
                    'label' => null, 'is_primary' => 1, 'is_public' => 1, 'sort_order' => $sort++,
                    'created_at' => $now, 'updated_at' => $now,
                ]);
            }
            if (!empty($data['email']) && filter_var($data['email'], FILTER_VALIDATE_EMAIL)) {
                DB::table('business_contacts')->insert([
                    'business_id' => $bizId, 'location_id' => null, 'type' => 'email',
                    'value' => mb_substr($data['email'], 0, 191), 'label' => null, 'is_primary' => 1,
                    'is_public' => 1, 'sort_order' => $sort++, 'created_at' => $now, 'updated_at' => $now,
                ]);
            }
            if (!empty($data['website'])) {
                $web = $data['website'];
                if (!preg_match('#^https?://#i', $web)) $web = 'https://' . ltrim($web, '/');
                DB::table('business_contacts')->insert([
                    'business_id' => $bizId, 'location_id' => null, 'type' => 'website',
                    'value' => mb_substr($web, 0, 191), 'label' => null, 'is_primary' => 1,
                    'is_public' => 1, 'sort_order' => $sort++, 'created_at' => $now, 'updated_at' => $now,
                ]);
            }
            if (!empty($data['facebook'])) {
                DB::table('business_social_links')->insert([
                    'business_id' => $bizId, 'network' => 'facebook',
                    'url' => mb_substr($data['facebook'], 0, 255), 'sort_order' => 0,
                    'created_at' => $now, 'updated_at' => $now,
                ]);
            }
            if (!empty($data['instagram'])) {
                DB::table('business_social_links')->insert([
                    'business_id' => $bizId, 'network' => 'instagram',
                    'url' => mb_substr($data['instagram'], 0, 255), 'sort_order' => 1,
                    'created_at' => $now, 'updated_at' => $now,
                ]);
            }
            if (!$skipMedia && !empty($data['image_url'])) {
                try {
                    $bin = downloadBinary($data['image_url']);
                    $coverId = upsertCover($bizId, $uuid, $bin, $data['image_url'], $data['name']);
                    $logoUuid = (string) Str::uuid();
                    $ext = 'jpg';
                    if (preg_match('/\.(jpe?g|png|webp|gif)$/i', parse_url($data['image_url'], PHP_URL_PATH) ?? '', $em)) {
                        $ext = strtolower($em[1]) === 'jpeg' ? 'jpg' : strtolower($em[1]);
                    }
                    $rel = "businesses/{$uuid}/logo/{$logoUuid}.{$ext}";
                    $dir = storage_path("app/public/businesses/{$uuid}/logo");
                    if (!is_dir($dir)) mkdir($dir, 0775, true);
                    file_put_contents(storage_path('app/public/' . $rel), $bin);
                    $logoId = (int) DB::table('business_media')->insertGetId([
                        'uuid' => $logoUuid, 'business_id' => $bizId, 'location_id' => null,
                        'collection' => 'logo', 'kind' => 'image', 'disk' => 'public', 'path' => $rel,
                        'original_name' => basename(parse_url($data['image_url'], PHP_URL_PATH) ?: "logo.{$ext}"),
                        'mime_type' => $ext === 'png' ? 'image/png' : 'image/jpeg',
                        'size_bytes' => strlen($bin), 'width' => null, 'height' => null,
                        'alt_text' => 'Logo ' . $data['name'], 'caption' => null, 'sort_order' => 0,
                        'status' => 'ready', 'checksum' => hash('sha256', $bin), 'uploaded_by' => null,
                        'created_at' => $now, 'updated_at' => $now,
                    ]);
                    DB::table('businesses')->where('id', $bizId)->update([
                        'cover_media_id' => $coverId, 'logo_media_id' => $logoId, 'updated_at' => $now,
                    ]);
                    $stats['covers']++;
                } catch (Throwable $e) {
                    logLine('  cover fail: ' . $e->getMessage());
                }
            }
            $stats['created']++;
            logLine("  OK #{$bizId} {$data['name']} @ {$muni['name']}");
        });
        $existingIds[$uid] = true;
        $checkpoint['done'][$uid] = 'ok';
    } catch (Throwable $e) {
        $stats['failed']++;
        $checkpoint['done'][$uid] = 'fail:' . $e->getMessage();
        logLine('  FAIL ' . $e->getMessage());
    }
    $checkpoint['stats'] = $stats;
    if ($processed % 5 === 0) {
        file_put_contents($checkpointFile, json_encode($checkpoint, JSON_UNESCAPED_UNICODE));
    }
    usleep(120000);
}

$checkpoint['stats'] = $stats;
file_put_contents($checkpointFile, json_encode($checkpoint, JSON_UNESCAPED_UNICODE));
if (!$dryRun && ($stats['created'] ?? 0) > 0) {
    try { refreshCategoryCounts(); } catch (Throwable $e) { logLine('count refresh: ' . $e->getMessage()); }
}
logLine("=== DONE created={$stats['created']} skipped={$stats['skipped']} failed={$stats['failed']} covers={$stats['covers']} total=" . Business::count() . " published=" . Business::where('status','published')->count() . " ===");
