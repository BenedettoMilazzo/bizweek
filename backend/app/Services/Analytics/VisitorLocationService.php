<?php

namespace App\Services\Analytics;

use Illuminate\Http\Request;

class VisitorLocationService
{
    public function fromRequest(Request $request, ?array $client = null): array
    {
        $lat = isset($client['latitude']) && is_numeric($client['latitude']) ? (float) $client['latitude'] : null;
        $lng = isset($client['longitude']) && is_numeric($client['longitude']) ? (float) $client['longitude'] : null;
        if ($lat === null || $lng === null || $lat < -90 || $lat > 90 || $lng < -180 || $lng > 180) { $lat = $lng = null; }
        $country = strtoupper(trim((string) ($request->header('CF-IPCountry') ?: $request->header('X-Geo-Country') ?: $request->header('CloudFront-Viewer-Country') ?: $request->header('X-Appengine-Country') ?: $request->header('X-Country-Code') ?: $request->header('X-Country'))));
        $country = preg_match('/^[A-Z]{2}$/', $country) ? $country : null;
        return [
            'country' => $country,
            'city' => $this->header($request, ['CF-IPCity', 'X-Geo-City', 'X-Appengine-City']),
            'region' => $this->header($request, ['CF-Region', 'X-Geo-Region', 'X-Appengine-Region']),
            'latitude' => $lat,
            'longitude' => $lng,
        ];
    }

    private function header(Request $request, array $names): ?string
    {
        foreach ($names as $name) { $value = trim((string) $request->header($name)); if ($value !== '') { return mb_substr($value, 0, 120); } }
        return null;
    }
}
