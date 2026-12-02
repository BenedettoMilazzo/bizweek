<?php

namespace App\Services\Audit;

use App\Models\AuditLog;
use Illuminate\Database\Eloquent\Model;

class AuditLogger
{
    public function log(string $action, ?Model $subject = null, array $old = [], array $new = [], ?int $businessId = null): void
    {
        $req = request();
        AuditLog::create([
            'user_id' => $req?->user()?->id,
            'business_id' => $businessId ?? ($subject?->business_id ?? null) ?? app(\App\Support\Tenancy\TenantContext::class)->id(),
            'action' => $action,
            'auditable_type' => $subject ? class_basename($subject) : null,
            'auditable_id' => $subject?->getKey(),
            'old_values' => $old ?: null,
            'new_values' => $new ?: null,
            'ip_address' => $req?->ip() ? @inet_pton($req->ip()) ?: null : null,
            'user_agent' => $req ? substr((string) $req->userAgent(), 0, 255) : null,
            'request_id' => $req?->attributes->get('request_id'),
        ]);
    }
}
