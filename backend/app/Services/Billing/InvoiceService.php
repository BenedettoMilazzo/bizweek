<?php

namespace App\Services\Billing;

use App\Models\Business;
use App\Models\Invoice;
use App\Models\InvoiceItem;
use App\Models\Subscription;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/**
 * Fatture: numerazione progressiva per anno (AAAA/000001, lock sulla sequenza), dati fiscali
 * congelati alla data di emissione (billing_snapshot), PDF generato con dompdf.
 * Nota: l'invio allo SDI (fatturazione elettronica) non e' implementato: sdi_status = not_sent.
 */
class InvoiceService
{
    public const TAX_RATE = 22.00;

    public function snapshot(Business $b): array
    {
        $loc = \App\Models\BusinessLocation::withoutGlobalScopes()->with('municipality.province')->where('business_id', $b->id)->where('is_primary', 1)->first();
        return [
            'name' => $b->legal_name ?: $b->name, 'vat_number' => $b->vat_number, 'tax_code' => $b->tax_code,
            'sdi_code' => $b->sdi_code, 'pec' => $b->pec_email,
            'address' => $loc ? trim($loc->address_line.' '.$loc->street_number) : null, 'postal_code' => $loc?->postal_code,
            'city' => $loc?->municipality?->name, 'province' => $loc?->municipality?->province?->abbreviation, 'country' => 'IT',
        ];
    }

    /**
     * @param int $totalCents importo lordo pagato (IVA inclusa)
     */
    public function issue(Business $b, ?Subscription $sub, string $description, int $totalCents, ?string $gatewayInvoiceId, ?\DateTimeInterface $from = null, ?\DateTimeInterface $to = null, string $status = 'paid'): Invoice
    {
        if ($gatewayInvoiceId && ($existing = Invoice::withoutGlobalScopes()->where('gateway_invoice_id', $gatewayInvoiceId)->first())) {
            return $existing;
        }
        return DB::transaction(function () use ($b, $sub, $description, $totalCents, $gatewayInvoiceId, $from, $to, $status) {
            $year = (int) now()->format('Y');
            $seq = (int) Invoice::withoutGlobalScopes()->where('fiscal_year', $year)->lockForUpdate()->max('sequence') + 1;
            $cfg = app(\App\Services\Settings\SettingsService::class); // aliquota e prefisso da Impostazioni > Pagamenti
            $rate = (float) $cfg->get('billing.vat_rate', self::TAX_RATE);
            $prefix = (string) $cfg->get('billing.invoice_prefix');
            $subtotal = (int) round($totalCents / (1 + $rate / 100));
            $inv = Invoice::create([
                'business_id' => $b->id, 'subscription_id' => $sub?->id, 'number' => ($prefix !== '' ? $prefix.'-' : '').sprintf('%d/%06d', $year, $seq), 'fiscal_year' => $year, 'sequence' => $seq,
                'issue_date' => now()->toDateString(), 'due_date' => now()->toDateString(), 'status' => $status, 'currency' => 'EUR',
                'subtotal_cents' => $subtotal, 'tax_rate' => $rate, 'tax_cents' => $totalCents - $subtotal, 'total_cents' => $totalCents,
                'billing_snapshot' => $this->snapshot($b), 'sdi_status' => 'not_sent', 'gateway_invoice_id' => $gatewayInvoiceId,
            ]);
            InvoiceItem::create(['invoice_id' => $inv->id, 'description' => $description, 'quantity' => 1, 'unit_price_cents' => $subtotal, 'total_cents' => $subtotal,
                'period_start' => $from?->format('Y-m-d'), 'period_end' => $to?->format('Y-m-d')]);
            return $inv;
        });
    }

    public function pdf(Invoice $inv): string
    {
        if ($inv->pdf_path && Storage::disk('local')->exists($inv->pdf_path)) {
            return Storage::disk('local')->get($inv->pdf_path);
        }
        $html = view('pdf.invoice', ['inv' => $inv->load('items'), 'issuer' => config('insegna.issuer')])->render();
        $dompdf = new \Dompdf\Dompdf(['isRemoteEnabled' => false, 'defaultFont' => 'DejaVu Sans']);
        $dompdf->loadHtml($html);
        $dompdf->setPaper('A4');
        $dompdf->render();
        $out = $dompdf->output();
        $path = 'invoices/'.$inv->fiscal_year.'/'.str_replace('/', '-', $inv->number).'.pdf';
        Storage::disk('local')->put($path, $out);
        $inv->update(['pdf_path' => $path]);
        return $out;
    }
}
