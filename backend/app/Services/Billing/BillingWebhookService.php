<?php

namespace App\Services\Billing;

use App\Models\Business;
use App\Models\BusinessUser;
use App\Models\Payment;
use App\Models\PaymentWebhookEvent;
use App\Models\PlanPrice;
use App\Models\Promotion;
use App\Models\Role;
use App\Models\Subscription;
use App\Notifications\BillingNotification;
use App\Services\Audit\AuditLogger;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Elaborazione idempotente dei webhook del gateway: ogni evento e' registrato in payment_webhook_events
 * (UNIQUE gateway+event_id); un evento gia' elaborato non produce effetti una seconda volta.
 * Lo stato locale degli abbonamenti deriva esclusivamente da questi eventi firmati.
 */
class BillingWebhookService
{
    public function __construct(private InvoiceService $invoices, private EntitlementService $entitlements, private AuditLogger $audit) {}

    /** @return string esito: processed | duplicate | ignored | failed */
    public function handle(string $gateway, array $event): string
    {
        $row = PaymentWebhookEvent::firstOrCreate(
            ['gateway' => $gateway, 'event_id' => $event['id']],
            ['type' => $event['type'], 'payload' => $event['object'], 'status' => 'received']
        );
        if (! $row->wasRecentlyCreated && in_array($row->status, ['processed', 'ignored'], true)) {
            return 'duplicate';
        }
        $row->increment('attempts');
        try {
            $handled = DB::transaction(fn () => $this->dispatch($gateway, $event['type'], $event['object']));
            $row->update(['status' => $handled ? 'processed' : 'ignored', 'processed_at' => now(), 'error' => null]);
            $this->entitlements->forget();
            return $handled ? 'processed' : 'ignored';
        } catch (\Throwable $e) {
            $row->update(['status' => 'failed', 'error' => mb_substr($e->getMessage(), 0, 2000)]);
            report($e);
            return 'failed';
        }
    }

    private function dispatch(string $gateway, string $type, array $o): bool
    {
        return match ($type) {
            'checkout.session.completed' => $this->checkoutCompleted($gateway, $o),
            'customer.subscription.created', 'customer.subscription.updated' => $this->subscriptionUpdated($gateway, $o),
            'customer.subscription.deleted' => $this->subscriptionDeleted($gateway, $o),
            'invoice.paid' => $this->invoicePaid($gateway, $o),
            'invoice.payment_failed' => $this->invoiceFailed($gateway, $o),
            'charge.refunded' => $this->chargeRefunded($gateway, $o),
            default => false,
        };
    }

    private function ts(?int $t): ?Carbon
    {
        return $t ? Carbon::createFromTimestamp($t) : null;
    }

    private function local(string $gateway, ?string $subId): ?Subscription
    {
        return $subId ? Subscription::withoutGlobalScopes()->where('gateway', $gateway)->where('gateway_subscription_id', $subId)->first() : null;
    }

    /** Chiude l'eventuale abbonamento corrente (demo/omaggio/precedente) prima di attivarne uno nuovo. */
    private function closeCurrent(int $businessId, ?int $exceptId = null): void
    {
        Subscription::withoutGlobalScopes()->where('business_id', $businessId)->whereIn('status', ['incomplete', 'trialing', 'active', 'past_due'])
            ->when($exceptId, fn ($q) => $q->where('id', '!=', $exceptId))->update(['status' => 'canceled', 'ended_at' => now()]);
    }

    private function checkoutCompleted(string $gateway, array $o): bool
    {
        $bid = (int) ($o['metadata']['business_id'] ?? $o['client_reference_id'] ?? 0);
        $price = PlanPrice::find((int) ($o['metadata']['plan_price_id'] ?? 0));
        if (! $bid || ! $price || ! Business::withoutGlobalScopes()->whereKey($bid)->exists() || empty($o['subscription'])) {
            return false;
        }
        $sub = $this->local($gateway, $o['subscription']);
        if (! $sub) {
            $this->closeCurrent($bid);
            $sub = Subscription::create([
                'business_id' => $bid,
                'user_id' => $this->resolveUserId($bid, $o['metadata'] ?? []),
                'plan_id' => $price->plan_id,
                'plan_price_id' => $price->id,
                'promotion_id' => ($o['metadata']['promotion_id'] ?? '') !== '' ? (int) $o['metadata']['promotion_id'] : null,
                'status' => 'active',
                'gateway' => $gateway,
                'gateway_customer_id' => $o['customer'] ?? null,
                'gateway_subscription_id' => $o['subscription'],
                'current_period_start' => now(),
            ]);
            if ($sub->promotion_id) { Promotion::whereKey($sub->promotion_id)->increment('redemptions_count'); }
            $this->audit->log('subscription.activated', $sub, [], ['plan_price_id' => $price->id], $bid);
            app(SubscriptionNotifier::class)->onSubscriptionReady($sub->fresh(['plan', 'price', 'business', 'user']));
        }
        return true;
    }

    /** Utente da metadata webhook o titolare dell'attivita'. */
    private function resolveUserId(int $businessId, array $metadata = []): ?int
    {
        $fromMeta = (int) ($metadata['user_id'] ?? 0);
        if ($fromMeta > 0) {
            return $fromMeta;
        }
        $ownerRoleId = (int) Role::where('name', 'business_owner')->value('id');
        if (! $ownerRoleId) {
            return null;
        }
        $ownerId = (int) BusinessUser::where('business_id', $businessId)->where('role_id', $ownerRoleId)->value('user_id');

        return $ownerId ?: null;
    }

    private const STATUS = ['active' => 'active', 'trialing' => 'trialing', 'past_due' => 'past_due', 'unpaid' => 'past_due', 'canceled' => 'canceled',
        'incomplete' => 'incomplete', 'incomplete_expired' => 'expired', 'paused' => 'past_due'];

    private function subscriptionUpdated(string $gateway, array $o): bool
    {
        $sub = $this->local($gateway, $o['id'] ?? null);
        $bid = (int) ($o['metadata']['business_id'] ?? 0);
        $priceId = $o['items']['data'][0]['price']['id'] ?? null;
        $price = ($o['metadata']['plan_price_id'] ?? null) ? PlanPrice::find((int) $o['metadata']['plan_price_id']) : null;
        if ($priceId && (! $price || $price->gateway_price_id !== $priceId)) {
            $price = PlanPrice::where('gateway', $gateway)->where('gateway_price_id', $priceId)->first() ?? $price;
        }
        if (! $sub) {
            if (! $bid || ! $price) { return false; }
            $this->closeCurrent($bid);
            $sub = new Subscription([
                'business_id' => $bid,
                'user_id' => $this->resolveUserId($bid, $o['metadata'] ?? []),
                'gateway' => $gateway,
                'gateway_subscription_id' => $o['id'],
            ]);
        } elseif (! $sub->user_id && $bid) {
            $sub->user_id = $this->resolveUserId($bid, $o['metadata'] ?? []);
        }
        $status = self::STATUS[$o['status'] ?? 'active'] ?? 'active';
        $item = $o['items']['data'][0] ?? [];
        $sub->fill(array_filter([
            'plan_id' => $price?->plan_id, 'plan_price_id' => $price?->id,
            'gateway_customer_id' => $o['customer'] ?? null,
            'current_period_start' => $this->ts($o['current_period_start'] ?? $item['current_period_start'] ?? null),
            'current_period_end' => $this->ts($o['current_period_end'] ?? $item['current_period_end'] ?? null),
            'trial_ends_at' => $this->ts($o['trial_end'] ?? null),
        ], fn ($v) => $v !== null) + [
            'status' => $status,
            'cancel_at_period_end' => (bool) ($o['cancel_at_period_end'] ?? false),
            'canceled_at' => $this->ts($o['canceled_at'] ?? null),
        ]);
        if ($status === 'past_due' && ! $sub->grace_ends_at) { $sub->grace_ends_at = now()->addDays(config('insegna.grace_days')); }
        if ($status === 'active') { $sub->grace_ends_at = null; }
        if (in_array($status, ['canceled', 'expired'], true)) { $sub->ended_at ??= now(); }
        $sub->save();
        return true;
    }

    private function subscriptionDeleted(string $gateway, array $o): bool
    {
        $sub = $this->local($gateway, $o['id'] ?? null);
        if (! $sub) { return false; }
        $sub->update(['status' => 'canceled', 'ended_at' => $this->ts($o['ended_at'] ?? null) ?? now(), 'cancel_at_period_end' => false]);
        $this->notifyOwners($sub->business_id, new BillingNotification('subscription_ended', 'Il tuo abbonamento e\' terminato: l\'attivita\' e\' tornata al piano Free', $sub->id));
        return true;
    }

    private function invoicePaid(string $gateway, array $o): bool
    {
        $sub = $this->local($gateway, $o['subscription'] ?? null);
        if (! $sub) { return false; }
        $b = Business::withoutGlobalScopes()->findOrFail($sub->business_id);
        $line = $o['lines']['data'][0] ?? [];
        $from = $this->ts($line['period']['start'] ?? null);
        $to = $this->ts($line['period']['end'] ?? null);
        $amount = (int) ($o['amount_paid'] ?? 0);
        $sub->update(array_filter(['status' => 'active', 'grace_ends_at' => null, 'current_period_start' => $from, 'current_period_end' => $to], fn ($v) => $v !== null) + ['grace_ends_at' => null]);
        if ($amount <= 0) { return true; } // fattura a zero (es. prova): nessun pagamento/fattura locale
        $inv = $this->invoices->issue($b, $sub, 'Abbonamento '.$sub->plan->name.' ('.($sub->price?->billing_interval === 'year' ? 'annuale' : 'mensile').')', $amount, $o['id'], $from, $to);
        $pid = $o['payment_intent'] ?? $o['charge'] ?? $o['id'];
        Payment::firstOrCreate(['gateway' => $gateway, 'gateway_payment_id' => $pid], [
            'business_id' => $b->id, 'subscription_id' => $sub->id, 'invoice_id' => $inv->id, 'amount_cents' => $amount,
            'currency' => strtoupper($o['currency'] ?? 'eur'), 'status' => 'succeeded', 'method' => 'card', 'paid_at' => $this->ts($o['status_transitions']['paid_at'] ?? null) ?? now(),
        ]);
        return true;
    }

    private function invoiceFailed(string $gateway, array $o): bool
    {
        $sub = $this->local($gateway, $o['subscription'] ?? null);
        if (! $sub) { return false; }
        $sub->update(['status' => 'past_due', 'grace_ends_at' => $sub->grace_ends_at ?? now()->addDays(config('insegna.grace_days'))]);
        $pid = $o['payment_intent'] ?? $o['id'];
        Payment::updateOrCreate(['gateway' => $gateway, 'gateway_payment_id' => $pid], [
            'business_id' => $sub->business_id, 'subscription_id' => $sub->id, 'amount_cents' => (int) ($o['amount_due'] ?? 0),
            'currency' => strtoupper($o['currency'] ?? 'eur'), 'status' => 'failed', 'failure_reason' => mb_substr((string) ($o['last_finalization_error']['message'] ?? 'Pagamento rifiutato'), 0, 255),
        ]);
        app(\App\Services\Settings\StaffNotifier::class)->notify('payment_failed', 'Pagamento non riuscito', 'Attivita\' #'.$sub->business_id.', abbonamento #'.$sub->id, '/admin/abbonamenti');
        $this->notifyOwners($sub->business_id, new BillingNotification('payment_failed', 'Pagamento non riuscito: aggiorna il metodo di pagamento entro il '.$sub->grace_ends_at->format('d/m/Y'), $sub->id));
        return true;
    }

    private function chargeRefunded(string $gateway, array $o): bool
    {
        $p = Payment::where('gateway', $gateway)->whereIn('gateway_payment_id', array_filter([$o['payment_intent'] ?? null, $o['id'] ?? null]))->first();
        if (! $p) { return false; }
        $ref = (int) ($o['amount_refunded'] ?? 0);
        $p->update(['refunded_cents' => $ref, 'status' => $ref >= $p->amount_cents ? 'refunded' : 'partially_refunded']);
        return true;
    }

    private function notifyOwners(int $businessId, BillingNotification $n): void
    {
        $b = Business::withoutGlobalScopes()->find($businessId);
        $owners = $b?->users()->wherePivotIn('role_id', \App\Models\Role::where('name', 'business_owner')->pluck('id'))->get() ?? collect();
        foreach ($owners as $u) { $u->notify($n); }
    }
}
