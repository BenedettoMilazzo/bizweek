<?php
require __DIR__ . '/vendor/autoload.php';
$app = require __DIR__ . '/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

$cols = Schema::getColumnListing('business_media');
echo 'cols=' . implode(',', $cols) . PHP_EOL;

$rows = DB::table('business_media')->whereNull('deleted_at')->where('collection', 'logo')->get();
$fixed = 0;
$ok = 0;
$missing = 0;

foreach ($rows as $m) {
    $abs = storage_path('app/public/' . $m->path);
    if (is_file($abs) && filesize($abs) > 100) {
        $ok++;
        continue;
    }
    $missing++;
    $cover = DB::table('business_media')
        ->where('business_id', $m->business_id)
        ->where('collection', 'cover')
        ->whereNull('deleted_at')
        ->orderByDesc('id')
        ->get()
        ->first(function ($c) {
            return is_file(storage_path('app/public/' . $c->path));
        });
    if (!$cover) {
        echo "no usable cover for logo media={$m->id} business={$m->business_id}\n";
        continue;
    }
    $cabs = storage_path('app/public/' . $cover->path);
    $ext = pathinfo($cabs, PATHINFO_EXTENSION) ?: 'jpg';
    $newRel = preg_replace('/\.[^.]+$/', '.' . $ext, $m->path);
    $newAbs = storage_path('app/public/' . $newRel);
    $dir = dirname($newAbs);
    if (!is_dir($dir)) {
        mkdir($dir, 0775, true);
    }
    copy($cabs, $newAbs);
    $payload = [
        'path' => $newRel,
        'updated_at' => now(),
    ];
    if (in_array('size_bytes', $cols, true)) {
        $payload['size_bytes'] = filesize($newAbs);
    }
    if (in_array('mime_type', $cols, true)) {
        $payload['mime_type'] = $cover->mime_type ?? 'image/jpeg';
    }
    if (in_array('width', $cols, true)) {
        $payload['width'] = $cover->width;
    }
    if (in_array('height', $cols, true)) {
        $payload['height'] = $cover->height;
    }
    DB::table('business_media')->where('id', $m->id)->update($payload);
    $fixed++;
    echo "fixed logo business={$m->business_id} -> {$newRel}\n";
}

echo "ok={$ok} missing={$missing} fixed={$fixed}\n";
