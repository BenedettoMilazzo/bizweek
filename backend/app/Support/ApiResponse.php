<?php

namespace App\Support;

use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Http\Resources\Json\ResourceCollection;

/** Envelope standard delle API v1 (vedi openapi.yaml, components.schemas.Envelope). */
class ApiResponse
{
    public static function meta(array $extra = []): array
    {
        return array_merge([
            'request_id' => request()?->attributes->get('request_id'),
            'api_version' => 'v1',
        ], $extra);
    }

    public static function ok(mixed $data = null, int $status = 200, array $meta = [], array $links = []): JsonResponse
    {
        if ($data instanceof JsonResource) {
            $data = $data->resolve(request());
        }
        $body = ['success' => true, 'data' => $data, 'meta' => self::meta($meta)];
        if ($links) {
            $body['links'] = $links;
        }
        return response()->json($body, $status);
    }

    public static function created(mixed $data = null): JsonResponse
    {
        return self::ok($data, 201);
    }

    public static function paginated(LengthAwarePaginator $page, ?callable $map = null, array $meta = []): JsonResponse
    {
        $items = collect($page->items());
        $items = $map ? $items->map($map)->values() : $items;
        return self::ok($items, 200, array_merge([
            'pagination' => [
                'page' => $page->currentPage(),
                'per_page' => $page->perPage(),
                'total' => $page->total(),
                'last_page' => $page->lastPage(),
            ],
        ], $meta), [
            'next' => $page->nextPageUrl(),
            'prev' => $page->previousPageUrl(),
        ]);
    }

    public static function error(string $code, string $message, int $status, array $details = []): JsonResponse
    {
        return response()->json([
            'success' => false,
            'error' => [
                'code' => $code,
                'message' => $message,
                'details' => (object) $details,
                'trace_id' => request()?->attributes->get('request_id'),
            ],
            'meta' => self::meta(),
        ], $status);
    }
}
