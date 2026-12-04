<?php

namespace App\Services\Billing;

use App\Models\PlanPrice;
use App\Services\Billing\Gateways\PaymentGateway;
use App\Services\Settings\SettingsService;

/**
 * Catalogo metodi di pagamento per abbonamenti piattaforma
 * (allineato al flusso elenco_menu: Impostazioni → Pagamenti).
 */
class SubscriptionPaymentCatalog
{
    public function __construct(
        private SettingsService $settings,
        private PaymentGateway $gateway,
    ) {}

    /**
     * @return list<array{id:string,label:string,mode:string,description:?string,configured:bool,surcharge?:float|null,currency?:string|null}>
     */
    public function availableMethods(): array
    {
        $currency = strtoupper((string) ($this->settings->get('payments.currency', 'EUR') ?: 'EUR'));
        $methods = [];

        if ($this->settings->bool('payments.stripe_enabled')) {
            $stripeReady = $this->gateway->isConfigured() && $this->gateway->name() === 'stripe';
            $methods[] = [
                'id' => 'stripe',
                'label' => 'Carta (Stripe)',
                'mode' => 'redirect',
                'description' => $this->settings->get('stripe.mode', 'test') === 'live'
                    ? 'Pagamento online sicuro con carta.'
                    : 'Pagamento di prova Stripe (modalità Test: carta 4242…).',
                'configured' => $stripeReady,
            ];
        }

        if ($this->settings->bool('payments.paypal_enabled')) {
            $ready = trim((string) $this->settings->get('paypal.client_id', '')) !== ''
                && trim((string) $this->settings->get('paypal.client_secret', '')) !== '';
            $methods[] = [
                'id' => 'paypal',
                'label' => 'PayPal',
                'mode' => 'redirect',
                'description' => 'Pagamento online con PayPal.',
                'configured' => $ready,
            ];
        }

        if ($this->settings->bool('payments.nexi_enabled')) {
            $ready = trim((string) $this->settings->get('nexi.api_key', '')) !== ''
                && trim((string) $this->settings->get('nexi.merchant_code', '')) !== '';
            $methods[] = [
                'id' => 'nexi',
                'label' => 'Nexi',
                'mode' => 'redirect',
                'description' => 'Pagamento online con Nexi XPay.',
                'configured' => $ready,
            ];
        }

        if ($this->settings->bool('payments.bank_enabled')) {
            $iban = strtoupper(preg_replace('/\s+/', '', (string) $this->settings->get('payments.bank_iban', '')) ?: '');
            $methods[] = [
                'id' => 'bank',
                'label' => 'Bonifico bancario',
                'mode' => 'offline',
                'description' => 'Pagamento tramite bonifico: attivazione dopo verifica accredito.',
                'configured' => $iban !== '',
            ];
        }

        if ($this->settings->bool('payments.cash_enabled')) {
            $methods[] = [
                'id' => 'cash',
                'label' => 'Contante',
                'mode' => 'offline',
                'description' => (string) ($this->settings->get('payments.cash_instructions')
                    ?: 'Pagamento in contanti in sede. Attivazione dopo conferma dello staff.'),
                'configured' => true,
                'currency' => $currency,
            ];
        }

        return $methods;
    }

    public function find(string $id): ?array
    {
        $id = strtolower(trim($id));
        foreach ($this->availableMethods() as $m) {
            if ($m['id'] === $id) {
                return $m;
            }
        }

        return null;
    }

    /**
     * @return array{type:string,title:string,summary:string,details:array<string,string>,notes:?string,amount:float,currency:string}
     */
    public function offlineInstructions(string $method, PlanPrice $price, string $businessName): array
    {
        $amount = round(((int) $price->amount_cents) / 100, 2);
        $currency = strtoupper((string) ($price->currency ?: 'EUR'));

        if ($method === 'bank') {
            $details = array_filter([
                'Intestatario' => (string) $this->settings->get('payments.bank_holder', ''),
                'IBAN' => (string) $this->settings->get('payments.bank_iban', ''),
                'BIC / SWIFT' => (string) $this->settings->get('payments.bank_bic', ''),
                'Banca' => (string) $this->settings->get('payments.bank_bank_name', ''),
                'Importo' => number_format($amount, 2, ',', '.').' '.$currency,
                'Causale' => 'Abbonamento BizWeek — '.$businessName,
            ], fn ($v) => trim((string) $v) !== '');

            return [
                'type' => 'bank',
                'title' => 'Istruzioni bonifico',
                'summary' => 'Effettua il bonifico con i dati sotto. L\'abbonamento verrà attivato dopo la verifica dell\'accredito.',
                'details' => $details,
                'notes' => (string) ($this->settings->get('payments.bank_instructions') ?: null),
                'amount' => $amount,
                'currency' => $currency,
            ];
        }

        return [
            'type' => 'cash',
            'title' => 'Pagamento in contanti',
            'summary' => (string) ($this->settings->get('payments.cash_instructions')
                ?: 'Paga in contanti in sede. L\'abbonamento verrà attivato dopo la conferma dello staff.'),
            'details' => [
                'Importo' => number_format($amount, 2, ',', '.').' '.$currency,
                'Attività' => $businessName,
            ],
            'notes' => null,
            'amount' => $amount,
            'currency' => $currency,
        ];
    }
}
