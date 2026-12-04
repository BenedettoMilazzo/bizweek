<?php

namespace App\Notifications;

use App\Models\Business;
use App\Models\BusinessOrder;
use App\Services\Settings\SettingsService;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Facades\Storage;

/** Riepilogo grafico ordine catalogo (bonifico / contante): ricevuto o pagamento confermato. */
class OrderReceiptNotification extends Notification
{
    use Queueable;

    public const METHOD_LABELS = [
        'bank_transfer' => 'Bonifico',
        'cash' => 'Contante',
        'stripe' => 'Carta (Stripe)',
        'paypal' => 'PayPal',
        'nexi' => 'Nexi',
        'other' => 'Altro',
    ];

    public const STATUS_LABELS = [
        'pending' => 'In attesa di pagamento',
        'paid' => 'Pagamento confermato',
        'failed' => 'Pagamento non riuscito',
    ];

    public const FULFILMENT_LABELS = [
        'pickup' => 'Ritiro in sede',
        'delivery' => 'Consegna',
    ];

    /**
     * @param  'placed'|'paid'  $kind
     */
    public function __construct(
        private BusinessOrder $order,
        private Business $business,
        private string $kind = 'placed',
    ) {}

    public function via($notifiable): array
    {
        return ['mail'];
    }

    public function toMail($notifiable): MailMessage
    {
        $this->order->loadMissing('items');
        $data = $this->viewData();
        $subject = $this->kind === 'paid'
            ? 'Pagamento confermato — ordine '.$this->order->number
            : 'Riepilogo ordine '.$this->order->number.' — '.$this->business->name;

        return (new MailMessage)
            ->subject($subject)
            ->view('emails.order-receipt', $data + ['subject' => $subject]);
    }

    /** @return array<string, mixed> */
    private function viewData(): array
    {
        $settings = app(SettingsService::class);
        $siteName = (string) ($settings->get('site.name') ?: config('app.name') ?: 'BizWeek');
        $support = (string) ($settings->get('site.support_email') ?: '');
        $front = rtrim((string) config('app.frontend_url'), '/');
        $appUrl = rtrim((string) config('app.url'), '/');

        $method = (string) ($this->order->payment_method ?: 'cash');
        $payStatus = (string) ($this->order->payment_status ?: ($this->kind === 'paid' ? 'paid' : 'pending'));
        $paid = $this->kind === 'paid' || $payStatus === 'paid';

        $items = [];
        foreach ($this->order->items as $it) {
            $items[] = [
                'name' => (string) $it->name,
                'quantity' => (int) $it->quantity,
                'unit_label' => $this->money((int) $it->unit_price_cents),
                'total_label' => $this->money((int) $it->total_cents),
            ];
        }

        $intro = $paid
            ? 'Il pagamento e\' stato confermato. Ecco il riepilogo di quanto acquistato presso '.$this->business->name.'.'
            : 'Abbiamo ricevuto il tuo ordine presso '.$this->business->name.'. Ecco il riepilogo e le istruzioni per completare il pagamento.';

        return [
            'siteName' => $siteName,
            'logoUrl' => $this->logoUrl($settings, $front, $appUrl),
            'supportEmail' => $support,
            'eyebrow' => $paid ? 'Pagamento confermato' : 'Ordine ricevuto',
            'headline' => $paid ? 'Grazie, pagamento ricevuto' : 'Riepilogo del tuo ordine',
            'subheadline' => $this->business->name.' · '.$this->order->number,
            'intro' => $intro,
            'orderNumber' => (string) $this->order->number,
            'businessName' => (string) $this->business->name,
            'orderDate' => optional($this->order->created_at)->timezone(config('app.timezone'))->format('d/m/Y H:i') ?: '',
            'paymentMethodLabel' => self::METHOD_LABELS[$method] ?? $method,
            'paymentStatusLabel' => self::STATUS_LABELS[$payStatus] ?? $payStatus,
            'fulfilmentLabel' => self::FULFILMENT_LABELS[(string) $this->order->fulfilment] ?? (string) $this->order->fulfilment,
            'deliveryAddress' => (string) ($this->order->delivery_address ?: ''),
            'items' => $items,
            'subtotalLabel' => $this->money((int) $this->order->subtotal_cents),
            'discountLabel' => ((int) $this->order->discount_cents) > 0 ? $this->money((int) $this->order->discount_cents) : null,
            'couponCode' => (string) ($this->order->coupon_code ?: ''),
            'totalLabel' => $this->money((int) $this->order->total_cents),
            'paymentInstructions' => $paid ? null : $this->paymentInstructions($method),
            'ctaUrl' => $front.'/admin/cliente/ordini',
            'ctaLabel' => 'Vedi i tuoi ordini',
        ];
    }

    private function money(int $cents): string
    {
        $currency = strtoupper((string) ($this->order->currency ?: 'EUR'));
        $amount = number_format($cents / 100, 2, ',', '.');

        return $currency === 'EUR' ? '€ '.$amount : $amount.' '.$currency;
    }

    private function logoUrl(SettingsService $settings, string $front, string $appUrl): ?string
    {
        $path = $settings->get('brand.logo') ?: $settings->get('brand.logo_admin');
        if (! $path) {
            return null;
        }
        if (is_string($path) && preg_match('#^https?://#i', $path)) {
            return $path;
        }
        $rel = Storage::disk('public')->url((string) $path);
        if (preg_match('#^https?://#i', $rel)) {
            return $rel;
        }
        $base = $front !== '' ? $front : $appUrl;

        return rtrim($base, '/').'/'.ltrim($rel, '/');
    }

    private function paymentInstructions(string $method): ?string
    {
        $pay = (array) (($this->business->settings['payments'] ?? []) ?: []);
        $lines = [];
        if ($method === 'bank_transfer') {
            $lines[] = 'Paga con bonifico bancario usando questi dati:';
            if (! empty($pay['bank_holder'])) {
                $lines[] = 'Intestatario: '.$pay['bank_holder'];
            }
            if (! empty($pay['bank_iban'])) {
                $lines[] = 'IBAN: '.$pay['bank_iban'];
            }
            $lines[] = 'Causale: ordine '.$this->order->number;
            if (! empty($pay['instructions'])) {
                $lines[] = trim((string) $pay['instructions']);
            }
        } elseif ($method === 'cash') {
            $lines[] = 'Pagamento in contanti al ritiro o alla consegna.';
            if (! empty($pay['cash_instructions'])) {
                $lines[] = trim((string) $pay['cash_instructions']);
            } elseif (! empty($pay['instructions'])) {
                $lines[] = trim((string) $pay['instructions']);
            }
        } else {
            return null;
        }

        return implode("\n", array_filter($lines));
    }
}
