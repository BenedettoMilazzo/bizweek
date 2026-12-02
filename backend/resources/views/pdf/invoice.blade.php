<!doctype html>
<html lang="it"><head><meta charset="utf-8"><style>
body{font-family:'DejaVu Sans',sans-serif;font-size:11px;color:#0E1A33}
h1{font-size:20px;color:#2D46E6;margin:0 0 4px}
table{width:100%;border-collapse:collapse}
.items th{background:#F6F5F1;text-align:left;padding:6px;border-bottom:1px solid #ddd}
.items td{padding:6px;border-bottom:1px solid #eee}
.r{text-align:right}.muted{color:#5B6475}
.tot td{padding:4px 6px}
</style></head><body>
<table><tr>
<td><h1>{{ config('app.name') }}</h1><div class="muted">{{ $issuer['name'] }}<br>{{ $issuer['address'] }}<br>P. IVA {{ $issuer['vat_number'] }}@if(!empty($issuer['tax_code']))<br>C.F. {{ $issuer['tax_code'] }}@endif @if(!empty($issuer['rea']))<br>REA {{ $issuer['rea'] }}@endif @if(!empty($issuer['share_capital']))<br>Cap. soc. {{ $issuer['share_capital'] }}@endif @if(!empty($issuer['pec']))<br>PEC {{ $issuer['pec'] }}@endif</div></td>
<td class="r"><strong>Fattura n. {{ $inv->number }}</strong><br>Data: {{ $inv->issue_date->format('d/m/Y') }}<br>Stato: {{ $inv->status === 'paid' ? 'Pagata' : ucfirst($inv->status) }}</td>
</tr></table>
<hr>
@php($c = $inv->billing_snapshot)
<p><strong>Cliente</strong><br>{{ $c['name'] }}<br>{{ $c['address'] }} {{ $c['postal_code'] }} {{ $c['city'] }} {{ $c['province'] ? '('.$c['province'].')' : '' }}<br>
@if($c['vat_number'])P. IVA {{ $c['vat_number'] }}<br>@endif
@if($c['tax_code'])C.F. {{ $c['tax_code'] }}<br>@endif
@if($c['sdi_code'])Codice SDI {{ $c['sdi_code'] }}@elseif($c['pec'])PEC {{ $c['pec'] }}@endif</p>
<table class="items"><thead><tr><th>Descrizione</th><th>Periodo</th><th class="r">Qta</th><th class="r">Importo</th></tr></thead><tbody>
@foreach($inv->items as $it)
<tr><td>{{ $it->description }}</td><td>{{ $it->period_start ? \Carbon\Carbon::parse($it->period_start)->format('d/m/Y').' - '.\Carbon\Carbon::parse($it->period_end)->format('d/m/Y') : '' }}</td><td class="r">{{ rtrim(rtrim($it->quantity, '0'), '.') }}</td><td class="r">&euro; {{ number_format($it->total_cents / 100, 2, ',', '.') }}</td></tr>
@endforeach
</tbody></table>
<table class="tot" style="width:40%;margin-left:60%;margin-top:10px">
<tr><td>Imponibile</td><td class="r">&euro; {{ number_format($inv->subtotal_cents / 100, 2, ',', '.') }}</td></tr>
<tr><td>IVA {{ rtrim(rtrim($inv->tax_rate, '0'), '.') }}%</td><td class="r">&euro; {{ number_format($inv->tax_cents / 100, 2, ',', '.') }}</td></tr>
<tr><td><strong>Totale</strong></td><td class="r"><strong>&euro; {{ number_format($inv->total_cents / 100, 2, ',', '.') }}</strong></td></tr>
</table>
<p class="muted" style="margin-top:30px">Documento di cortesia. La fattura elettronica ai fini fiscali viene trasmessa tramite Sistema di Interscambio (SDI).</p>
</body></html>
