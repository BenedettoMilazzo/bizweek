<?php

namespace App\Models\Concerns;

use App\Support\Tenancy\TenantContext;
use Illuminate\Database\Eloquent\Builder;

/**
 * Global scope multi-tenant: quando una richiesta ha un'attivita' corrente (area gestionale),
 * ogni query sul modello e' filtrata per business_id e ogni nuovo record riceve il business_id corrente.
 * Nelle aree pubbliche/admin il contesto e' vuoto e lo scope non si applica.
 */
trait BelongsToBusiness
{
    public static function bootBelongsToBusiness(): void
    {
        static::addGlobalScope('tenant', function (Builder $q) {
            $ctx = app(TenantContext::class);
            if ($ctx->has()) {
                $q->where($q->getModel()->getTable().'.business_id', $ctx->id());
            }
        });
        static::creating(function ($model) {
            $ctx = app(TenantContext::class);
            if ($ctx->has() && empty($model->business_id)) {
                $model->business_id = $ctx->id();
            }
        });
    }

    public function business()
    {
        return $this->belongsTo(\App\Models\Business::class);
    }
}
