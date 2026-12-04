<?php

namespace App\Services\Business;

use App\Exceptions\ApiException;
use App\Models\Business;
use App\Models\BusinessMedia;
use App\Services\Billing\FeatureGate;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class MediaService
{
    public function __construct(private FeatureGate $gate) {}

    public function list(Business $b, ?string $collection = null)
    {
        return BusinessMedia::where('business_id', $b->id)->when($collection, fn ($q) => $q->where('collection', $collection))->orderBy('collection')->orderBy('sort_order')->get();
    }

    private function imageCount(Business $b): int
    {
        return BusinessMedia::withoutGlobalScopes()->where('business_id', $b->id)->whereNull('deleted_at')->where('kind', 'image')->whereIn('collection', ['gallery', 'builder', 'service', 'product'])->count();
    }

    private function videoCount(Business $b): int
    {
        return BusinessMedia::withoutGlobalScopes()->where('business_id', $b->id)->whereNull('deleted_at')->whereIn('kind', ['video_embed', 'video_file'])->count();
    }

    public function upload(Business $b, UploadedFile $file, string $collection, ?string $alt, ?int $userId, bool $bypassLimit = false): BusinessMedia
    {
        if (! $bypassLimit && ! in_array($collection, ['logo', 'cover'], true)) {
            $this->gate->ensureWithinLimit($b, 'gallery.max_images', $this->imageCount($b));
        }
        $info = @getimagesize($file->getRealPath());
        if (! $info || ! in_array($info[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP], true)) {
            throw new ApiException('VALIDATION_ERROR', 'Formato immagine non supportato', 422, ['fields' => ['file' => ['Sono ammessi JPG, PNG e WEBP']]]);
        }
        $uuid = (string) Str::uuid();
        $ext = image_type_to_extension($info[2], false);
        $ext = $ext === 'jpeg' ? 'jpg' : $ext;
        $path = $file->storeAs('businesses/'.$b->uuid.'/'.$collection, $uuid.'.'.$ext, 'public');
        $media = BusinessMedia::create([
            'uuid' => $uuid,
            'business_id' => $b->id,
            'collection' => $collection,
            'kind' => 'image',
            'disk' => 'public',
            'path' => $path,
            'original_name' => Str::limit($file->getClientOriginalName(), 180, ''),
            'mime_type' => $info['mime'],
            'size_bytes' => $file->getSize(),
            'width' => $info[0],
            'height' => $info[1],
            'alt_text' => $alt,
            'status' => 'ready',
            'checksum' => hash_file('sha256', $file->getRealPath()),
            'uploaded_by' => $userId,
            'sort_order' => (BusinessMedia::where('business_id', $b->id)->where('collection', $collection)->max('sort_order') ?? -1) + 1,
        ]);
        if (in_array($collection, ['logo', 'cover'], true)) {
            $b->update([$collection.'_media_id' => $media->id]);
        } else {
            $b->touch();
        }
        return $media;
    }

    public function embed(Business $b, string $url, ?string $caption): BusinessMedia
    {
        $this->gate->ensureWithinLimit($b, 'media.videos.max', $this->videoCount($b));
        [$provider, $id] = $this->parseVideoUrl($url);
        $media = BusinessMedia::create([
            'uuid' => (string) Str::uuid(), 'business_id' => $b->id, 'collection' => 'video', 'kind' => 'video_embed',
            'embed_provider' => $provider, 'embed_id' => $id, 'caption' => $caption, 'status' => 'ready',
            'sort_order' => (BusinessMedia::where('business_id', $b->id)->where('collection', 'video')->max('sort_order') ?? -1) + 1,
        ]);
        $b->touch();
        return $media;
    }

    public function parseVideoUrl(string $url): array
    {
        if (preg_match('~(?:youtube\.com/(?:watch\?v=|embed/|shorts/)|youtu\.be/)([A-Za-z0-9_-]{11})~', $url, $m)) {
            return ['youtube', $m[1]];
        }
        if (preg_match('~vimeo\.com/(?:video/)?(\d{6,12})~', $url, $m)) {
            return ['vimeo', $m[1]];
        }
        throw new ApiException('VALIDATION_ERROR', 'URL video non riconosciuto (YouTube o Vimeo)', 422, ['fields' => ['url' => ['URL non valido']]]);
    }

    public function update(Business $b, int $id, array $data): BusinessMedia
    {
        $m = BusinessMedia::where('business_id', $b->id)->findOrFail($id);
        $m->update(array_intersect_key($data, array_flip(['alt_text', 'caption', 'location_id'])));
        $b->touch();
        return $m;
    }

    public function delete(Business $b, int $id): void
    {
        $m = BusinessMedia::where('business_id', $b->id)->findOrFail($id);
        DB::transaction(function () use ($b, $m) {
            if ($b->logo_media_id === $m->id) { $b->logo_media_id = null; }
            if ($b->cover_media_id === $m->id) { $b->cover_media_id = null; }
            $b->save();
            $m->delete(); // soft delete: il file resta finche' il job di pulizia non lo rimuove
            $b->touch();
        });
    }

    public function reorder(Business $b, array $ids): void
    {
        DB::transaction(function () use ($b, $ids) {
            foreach (array_values($ids) as $i => $id) {
                BusinessMedia::where('business_id', $b->id)->whereKey($id)->update(['sort_order' => $i]);
            }
            $b->touch();
        });
    }

    public function usage(Business $b): array
    {
        return [
            'images' => ['used' => $this->imageCount($b), 'limit' => $this->gate->limit($b, 'gallery.max_images')],
            'videos' => ['used' => $this->videoCount($b), 'limit' => $this->gate->limit($b, 'media.videos.max')],
        ];
    }
}
