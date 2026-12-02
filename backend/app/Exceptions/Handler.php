<?php

namespace App\Exceptions;

use App\Support\ApiResponse;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Foundation\Exceptions\Handler as ExceptionHandler;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Throwable;

class Handler extends ExceptionHandler
{
    protected $dontFlash = ['current_password', 'password', 'password_confirmation'];

    protected $dontReport = [ApiException::class];

    public function register(): void
    {
        $this->renderable(function (Throwable $e, $request) {
            if (! $request->is('api/*')) {
                return null;
            }
            return $this->renderApi($e);
        });
    }

    private function renderApi(Throwable $e)
    {
        return match (true) {
            $e instanceof ApiException => ApiResponse::error($e->errorCode, $e->getMessage(), $e->status, $e->details),
            $e instanceof ValidationException => ApiResponse::error('VALIDATION_ERROR', 'Dati non validi', 422, ['fields' => $e->errors()]),
            $e instanceof AuthenticationException => ApiResponse::error('UNAUTHENTICATED', 'Autenticazione richiesta', 401),
            $e instanceof AuthorizationException, $e instanceof \Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException => ApiResponse::error('FORBIDDEN', $e->getMessage() ?: 'Operazione non consentita', 403),
            $e instanceof ModelNotFoundException, $e instanceof NotFoundHttpException => ApiResponse::error('NOT_FOUND', 'Risorsa non trovata', 404),
            $e instanceof ThrottleRequestsException => ApiResponse::error('RATE_LIMITED', 'Troppe richieste, riprova tra poco', 429),
            $e instanceof HttpExceptionInterface => ApiResponse::error('HTTP_'.$e->getStatusCode(), $e->getMessage() ?: 'Errore', $e->getStatusCode()),
            default => ApiResponse::error('SERVER_ERROR', config('app.debug') ? $e->getMessage() : 'Errore interno', 500),
        };
    }
}
