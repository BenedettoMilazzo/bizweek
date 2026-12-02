<?php

namespace App\Exceptions;

use RuntimeException;

/** Errore applicativo con codice stabile, restituito nell'envelope {success:false,error:{code,...}}. */
class ApiException extends RuntimeException
{
    public function __construct(
        public readonly string $errorCode,
        string $message,
        public readonly int $status = 400,
        public readonly array $details = [],
    ) {
        parent::__construct($message);
    }

    public static function planLimit(string $feature, int|string|null $limit, string $message = 'Limite del piano raggiunto'): self
    {
        return new self('PLAN_LIMIT_REACHED', $message, 402, ['feature' => $feature, 'limit' => $limit]);
    }

    public static function featureNotIncluded(string $feature): self
    {
        return new self('FEATURE_NOT_INCLUDED', 'Funzionalita\' non inclusa nel piano attuale', 402, ['feature' => $feature]);
    }

    public static function notFound(string $what = 'Risorsa'): self
    {
        return new self('NOT_FOUND', $what.' non trovata', 404);
    }

    public static function conflict(string $code, string $message, array $details = []): self
    {
        return new self($code, $message, 409, $details);
    }
}
