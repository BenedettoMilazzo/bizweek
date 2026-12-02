<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class AssignRequestId
{
    public function handle(Request $request, Closure $next)
    {
        $id = $request->headers->get('X-Request-Id');
        if (! $id || ! Str::isUuid($id)) {
            $id = (string) Str::uuid();
        }
        $request->attributes->set('request_id', $id);
        Log::withContext(['request_id' => $id]);
        $request->headers->set('Accept', 'application/json');
        $response = $next($request);
        $response->headers->set('X-Request-Id', $id);
        return $response;
    }
}
