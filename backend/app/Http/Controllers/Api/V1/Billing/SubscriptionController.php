<?php

namespace App\Http\Controllers\Api\V1\Billing;

use App\Http\Controllers\Controller;
use App\Models\Invoice;
use App\Models\Payment;
use App\Services\Billing\BillingWebhookService;
use App\Services\Billing\EntitlementService;
use App\Services\Billing\Gateways\PaymentGateway;
use App\Services\Billing\InvoiceService;
use App\Services\Billing\SubscriptionService;
use App\Support\ApiResponse;
use App\Support\Tenancy\TenantContext;
use Illuminate\Http\Request;

class SubscriptionController extends Controller
{
    public function __construct(
        private TenantContext $ctx,
        private SubscriptionService $subs,
        private EntitlementService $entitlements,
        private InvoiceService $invoices,
        private PaymentGateway $gateway,
    ) {}

    public function plans()
    {
        return ApiResponse::ok($this->subs->plans(), 200, ['payments_enabled' => $this->gateway->isConfigured()]);
    }

    public function current()
    {
        $b = $this->ctx->business();
        return ApiResponse::ok($this->entitlements->summary($b) + [
            'payments_enabled' => $this->gateway->isConfigured() || count($this->subs->paymentMethods()) > 0,
            'payment_methods' => $this->subs->paymentMethods(),
            'trial_available' => ! $this->subs->hadTrial($b),
        ]);
    }

    public function features()
    {
        return ApiResponse::ok($this->entitlements->features($this->ctx->business()));
    }

    public function checkout(Request $r)
    {
        $data = $r->validate([
            'plan_code' => 'required|string|max:32',
            'interval' => 'required|in:month,year',
            'payment_method' => 'nullable|string|in:stripe,paypal,nexi,bank,cash',
            'promotion_code' => 'nullable|string|max:40',
            'success_url' => 'nullable|url|max:500',
            'cancel_url' => 'nullable|url|max:500',
        ]);
        foreach (['success_url', 'cancel_url'] as $k) {
            // solo URL del frontend (evita open redirect)
            if (! empty($data[$k]) && ! str_starts_with($data[$k], rtrim(config('app.frontend_url'), '/'))) { unset($data[$k]); }
        }
        return ApiResponse::ok($this->subs->checkout($this->ctx->business(), $data));
    }

    public function confirm(Request $r)
    {
        $data = $r->validate(['session_id' => 'required|string|max:255']);
        return ApiResponse::ok($this->subs->confirmCheckout($this->ctx->business(), $data['session_id']));
    }

    public function changePlan(Request $r)
    {
        $data = $r->validate(['plan_code' => 'required|string|max:32', 'interval' => 'sometimes|in:month,year', 'apply' => 'sometimes|in:now,period_end']);
        return ApiResponse::ok($this->subs->changePlan($this->ctx->business(), $data));
    }

    public function cancel()
    {
        return ApiResponse::ok($this->subs->cancel($this->ctx->business()));
    }

    public function resume()
    {
        return ApiResponse::ok($this->subs->resume($this->ctx->business()));
    }

    public function portal(Request $r)
    {
        $url = $r->input('return_url');
        if ($url && ! str_starts_with($url, rtrim(config('app.frontend_url'), '/'))) { $url = null; }
        return ApiResponse::ok(['url' => $this->subs->portal($this->ctx->business(), $url)]);
    }

    public function payments(Request $r)
    {
        return ApiResponse::paginated(Payment::where('business_id', $this->ctx->business()->id)->orderByDesc('id')->paginate(min(100, (int) $r->query('per_page', 20))));
    }

    public function invoices(Request $r)
    {
        return ApiResponse::paginated(Invoice::with('items')->where('business_id', $this->ctx->business()->id)->orderByDesc('id')->paginate(min(100, (int) $r->query('per_page', 20))));
    }

    public function invoicePdf(int $invoiceId)
    {
        $inv = Invoice::where('business_id', $this->ctx->business()->id)->findOrFail($invoiceId);
        return response($this->invoices->pdf($inv), 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="fattura-'.str_replace('/', '-', $inv->number).'.pdf"',
        ]);
    }

    /** Webhook del gateway: firma verificata, elaborazione idempotente. */
    public function webhook(Request $r, string $gateway, BillingWebhookService $hooks)
    {
        if ($gateway !== $this->gateway->name()) {
            return ApiResponse::error('NOT_FOUND', 'Gateway sconosciuto', 404);
        }
        $event = $this->gateway->parseWebhook($r);
        $result = $hooks->handle($gateway, $event);
        return ApiResponse::ok(['received' => true, 'result' => $result], $result === 'failed' ? 500 : 200);
    }
}
