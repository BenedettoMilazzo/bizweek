<!DOCTYPE html>
<html lang="it">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{{ $subject ?? 'Riepilogo ordine' }}</title>
</head>
<body style="margin:0;padding:0;background:#F1F5F9;font-family:Inter,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#0F172A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#F1F5F9;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;background:#ffffff;border-radius:18px;overflow:hidden;box-shadow:0 18px 40px rgba(15,23,42,.08);">
          <tr>
            <td style="background:linear-gradient(135deg,#0E1A33 0%,#1E1B4B 55%,#312E81 100%);padding:22px 28px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td align="left" style="vertical-align:middle;">
                    @if(!empty($logoUrl))
                      <img src="{{ $logoUrl }}" alt="{{ $siteName }}" height="36" style="display:block;height:36px;max-width:180px;width:auto;border:0;">
                    @else
                      <div style="font-family:'Plus Jakarta Sans',Inter,sans-serif;font-size:22px;font-weight:800;letter-spacing:-.03em;color:#ffffff;">{{ $siteName }}</div>
                    @endif
                  </td>
                  <td align="right" style="vertical-align:middle;">
                    <div style="font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#A5B4FC;">{{ $eyebrow }}</div>
                  </td>
                </tr>
              </table>
              <div style="margin-top:18px;font-family:'Plus Jakarta Sans',Inter,sans-serif;font-size:22px;font-weight:800;letter-spacing:-.02em;color:#ffffff;line-height:1.25;">{{ $headline }}</div>
              <div style="margin-top:6px;font-size:14px;color:#C7D2FE;line-height:1.45;">{{ $subheadline }}</div>
            </td>
          </tr>

          <tr>
            <td style="padding:24px 28px 8px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:14px;">
                <tr>
                  <td style="padding:14px 16px;">
                    <div style="font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#64748B;margin-bottom:6px;">Ordine</div>
                    <div style="font-size:16px;font-weight:800;color:#0E1A33;">{{ $orderNumber }}</div>
                    <div style="margin-top:8px;font-size:13px;color:#475569;line-height:1.5;">
                      <div><strong>Attivita':</strong> {{ $businessName }}</div>
                      <div><strong>Data:</strong> {{ $orderDate }}</div>
                      <div><strong>Pagamento:</strong> {{ $paymentMethodLabel }} · {{ $paymentStatusLabel }}</div>
                      <div><strong>Consegna:</strong> {{ $fulfilmentLabel }}@if(!empty($deliveryAddress)) · {{ $deliveryAddress }}@endif</div>
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          @if(!empty($intro))
          <tr>
            <td style="padding:8px 28px 4px;font-size:14px;color:#334155;line-height:1.55;">{{ $intro }}</td>
          </tr>
          @endif

          <tr>
            <td style="padding:12px 28px 8px;">
              <div style="font-size:12px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#64748B;margin-bottom:10px;">Articoli acquistati</div>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #E2E8F0;border-radius:14px;overflow:hidden;">
                <tr style="background:#F8FAFC;">
                  <td style="padding:10px 12px;font-size:12px;font-weight:700;color:#64748B;">Articolo</td>
                  <td style="padding:10px 12px;font-size:12px;font-weight:700;color:#64748B;text-align:center;">Q.ta</td>
                  <td style="padding:10px 12px;font-size:12px;font-weight:700;color:#64748B;text-align:right;">Totale</td>
                </tr>
                @foreach($items as $item)
                <tr>
                  <td style="padding:12px;border-top:1px solid #E2E8F0;font-size:14px;color:#0F172A;font-weight:600;">
                    {{ $item['name'] }}
                    <div style="font-size:12px;color:#64748B;font-weight:500;margin-top:2px;">{{ $item['unit_label'] }} cad.</div>
                  </td>
                  <td style="padding:12px;border-top:1px solid #E2E8F0;font-size:14px;color:#334155;text-align:center;">{{ $item['quantity'] }}</td>
                  <td style="padding:12px;border-top:1px solid #E2E8F0;font-size:14px;color:#0F172A;font-weight:700;text-align:right;">{{ $item['total_label'] }}</td>
                </tr>
                @endforeach
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:8px 28px 16px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:280px;margin-left:auto;">
                <tr>
                  <td style="padding:4px 0;font-size:13px;color:#64748B;">Subtotale</td>
                  <td style="padding:4px 0;font-size:13px;color:#0F172A;text-align:right;">{{ $subtotalLabel }}</td>
                </tr>
                @if(!empty($discountLabel))
                <tr>
                  <td style="padding:4px 0;font-size:13px;color:#64748B;">Sconto @if(!empty($couponCode))({{ $couponCode }})@endif</td>
                  <td style="padding:4px 0;font-size:13px;color:#059669;text-align:right;">-{{ $discountLabel }}</td>
                </tr>
                @endif
                <tr>
                  <td style="padding:10px 0 0;font-size:15px;font-weight:800;color:#0E1A33;border-top:1px solid #E2E8F0;">Totale</td>
                  <td style="padding:10px 0 0;font-size:15px;font-weight:800;color:#2D46E6;text-align:right;border-top:1px solid #E2E8F0;">{{ $totalLabel }}</td>
                </tr>
              </table>
            </td>
          </tr>

          @if(!empty($paymentInstructions))
          <tr>
            <td style="padding:0 28px 18px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#EEF2FF;border:1px solid #C7D2FE;border-radius:14px;">
                <tr>
                  <td style="padding:14px 16px;">
                    <div style="font-size:12px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#3730A3;margin-bottom:6px;">Istruzioni di pagamento</div>
                    <div style="font-size:13px;color:#312E81;line-height:1.55;white-space:pre-line;">{{ $paymentInstructions }}</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          @endif

          @if(!empty($ctaUrl) && !empty($ctaLabel))
          <tr>
            <td align="center" style="padding:4px 28px 24px;">
              <a href="{{ $ctaUrl }}" style="display:inline-block;background:linear-gradient(135deg,#6366F1,#4F46E5);color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:12px 22px;border-radius:999px;box-shadow:0 10px 20px rgba(79,70,229,.28);">{{ $ctaLabel }}</a>
            </td>
          </tr>
          @endif

          <tr>
            <td style="background:#F8FAFC;border-top:1px solid #E2E8F0;padding:16px 28px;font-size:12px;color:#64748B;line-height:1.5;">
              Email inviata da <strong style="color:#0E1A33;">{{ $siteName }}</strong>
              @if(!empty($supportEmail)) · <a href="mailto:{{ $supportEmail }}" style="color:#2D46E6;text-decoration:none;">{{ $supportEmail }}</a>@endif
              <div style="margin-top:6px;">Non rispondere a questa email se non e' previsto un contatto diretto con l'attivita'.</div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
