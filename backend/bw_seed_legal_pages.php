<?php
/**
 * Enrich CMS legal/about pages with content driven by company.* / site.* settings.
 * Pages remain editable from Admin > Pagine CMS; GDPR settings already point to these slugs.
 */
declare(strict_types=1);

require __DIR__ . '/vendor/autoload.php';
$app = require __DIR__ . '/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

use App\Models\CmsPage;
use App\Models\Setting;
use Illuminate\Support\Facades\DB;

function s(string $key, string $default = ''): string
{
    $v = Setting::where('key', $key)->value('value');
    if ($v === null || $v === '') return $default;
    // settings may store JSON-encoded strings
    if (is_string($v) && strlen($v) >= 2 && ($v[0] === '"' || $v[0] === '{')) {
        $decoded = json_decode($v, true);
        if (is_string($decoded)) return $decoded;
        if ($decoded === null && json_last_error() === JSON_ERROR_NONE) return '';
    }
    return (string) $v;
}

function h2(string $text): array
{
    return ['type' => 'heading', 'attrs' => ['level' => 2], 'content' => [['type' => 'text', 'text' => $text]]];
}

function p(string $text): array
{
    return ['type' => 'paragraph', 'content' => [['type' => 'text', 'text' => $text]]];
}

function doc(array $blocks): array
{
    return ['type' => 'doc', 'content' => $blocks];
}

$site = s('site.name', 'BizWeek');
$legal = s('company.legal_name', $site);
$vat = s('company.vat_number', '');
$rea = s('company.rea', '');
$address = trim(implode(', ', array_filter([
    s('company.address'),
    s('company.postal_code'),
    s('company.city'),
    s('company.province') ? '(' . strtoupper(s('company.province')) . ')' : '',
])));
$email = s('site.support_email', 'bizweek.italia@gmail.com');
$phone = s('site.support_phone', '');
$pec = s('company.pec', '');
$privacyEmail = s('gdpr.privacy_email', $email);

$companyLine = trim(implode(' — ', array_filter([
    $legal,
    $vat ? ('P.IVA ' . $vat) : null,
    $rea ? ('REA ' . $rea) : null,
    $address ?: null,
])));

$contactLine = trim(implode(' · ', array_filter([
    $email ? ('Email: ' . $email) : null,
    $phone ? ('Tel: ' . $phone) : null,
    $pec ? ('PEC: ' . $pec) : null,
])));

$pages = [
    'chi-siamo' => [
        'title' => 'Chi siamo',
        'seo_title' => 'Chi siamo | ' . $site,
        'seo_description' => $site . ' e l\'elenco multimediale delle attivita\' locali italiane: schede complete, contatti, mappe e strumenti per i titolari.',
        'content' => doc([
            h2('La piattaforma'),
            p($site . ' e l\'elenco online delle attivita\' di tutta Italia, progettato per aiutare imprese e professionisti a farsi trovare da clienti vicini e lontani. Nato a Catania, offre una vetrina digitale con descrizione, contatti, indirizzo, foto, orari e link ai social.'),
            h2('Cosa offriamo'),
            p('Una scheda pubblica chiara e aggiornabile, statistiche di visita, mappa con indicazioni stradali, condivisione sui social, messaggi dai visitatori e, nei piani previsti, un sito web integrato gestibile dal pannello titolare.'),
            h2('Perche\' scegliere ' . $site),
            p('Oggi avere una vetrina sul web e\' essenziale. ' . $site . ' riunisce ristorazione, estetica, turismo, professionisti, artigiani e molti altri settori in un unico elenco, con strumenti semplici per i titolari e una ricerca affidabile per i visitatori.'),
            h2('Chi gestisce il servizio'),
            p($companyLine ?: ($site . ' e gestito dalla societa\' indicata nelle impostazioni del pannello.')),
            p($contactLine ?: ('Per informazioni scrivi a ' . $email . '.')),
            h2('Come contattarci'),
            p('Puoi usare la pagina Contatti del portale, scrivere a ' . $email . ($phone ? (' o chiamare ' . $phone) : '') . '. I dati societari e i riferimenti legali sono modificabili dal pannello di amministrazione (Impostazioni > Azienda).'),
        ]),
    ],
    'privacy-policy' => [
        'title' => 'Privacy policy',
        'seo_title' => 'Privacy policy | ' . $site,
        'seo_description' => 'Informativa sul trattamento dei dati personali ai sensi del Regolamento UE 2016/679 (GDPR) per ' . $site . '.',
        'content' => doc([
            h2('Titolare del trattamento'),
            p('Il titolare del trattamento e\' ' . ($legal ?: $site) . ($vat ? (', P.IVA ' . $vat) : '') . ($address ? (', con sede in ' . $address) : '') . '.'),
            p('Per esercitare i diritti privacy o porre domande sul trattamento puoi scrivere a ' . ($privacyEmail ?: $email) . ($pec ? (' oppure via PEC a ' . $pec) : '') . '.'),
            h2('Dati raccolti'),
            p('Trattiamo dati di navigazione (log tecnici, indirizzo IP in forma aggregata/pseudonimizzata, cookie), dati forniti in registrazione (nome, email, telefono, password hashata), dati delle attivita\' pubblicate (anagrafica, contatti, contenuti della scheda, media) e messaggi o richieste inviate tramite i form del portale.'),
            h2('Finalita\' e basi giuridiche'),
            p('I dati sono trattati per erogare il servizio e gestire l\'account (esecuzione del contratto), adempiere obblighi di legge, garantire sicurezza e prevenzione abusi (interesse legittimo) e, solo con consenso, per comunicazioni di marketing o cookie statistici/di profilazione.'),
            h2('Conservazione'),
            p('I dati dell\'account e delle schede sono conservati finche\' il rapporto e\' attivo e per i termini di legge successivi. I log tecnici sono conservati per il tempo necessario alla sicurezza. I messaggi dei form seguono le politiche di retention indicate nelle impostazioni.'),
            h2('Destinatari e trasferimenti'),
            p('I dati possono essere trattati da fornitori tecnici (hosting, email, pagamenti, analytics se abilitati) nominati responsabili del trattamento. Eventuali trasferimenti extra-UE avvengono con garanzie adeguate (es. clausole contrattuali standard).'),
            h2('Diritti dell\'interessato'),
            p('Hai diritto di accesso, rettifica, cancellazione, limitazione, portabilita\' e opposizione, oltre al diritto di revocare il consenso e di proporre reclamo al Garante per la protezione dei dati personali. Le richieste si inviano ai contatti del titolare indicati sopra.'),
            h2('Aggiornamenti'),
            p('Questa informativa puo\' essere aggiornata dal pannello di amministrazione (Pagine CMS e Impostazioni azienda/GDPR). La versione pubblicata sul sito e\' quella vigente.'),
        ]),
    ],
    'cookie-policy' => [
        'title' => 'Cookie policy',
        'seo_title' => 'Cookie policy | ' . $site,
        'seo_description' => 'Informativa sull\'uso dei cookie e strumenti di tracciamento su ' . $site . '.',
        'content' => doc([
            h2('Cosa sono i cookie'),
            p('I cookie sono piccoli file di testo memorizzati sul tuo dispositivo quando visiti un sito. Servono al funzionamento tecnico, a ricordare preferenze e, solo con consenso, a misurare l\'audience o personalizzare contenuti.'),
            h2('Tipologie utilizzate'),
            p('Cookie tecnici/necessari: autenticazione, sicurezza, preferenze essenziali e banner consenso. Cookie statistici: analisi aggregate del traffico, attivati solo con consenso. Cookie di marketing: profilazione o remarketing, solo con consenso esplicito.'),
            h2('Gestione del consenso'),
            p('Al primo accesso puoi accettare, rifiutare o personalizzare le categorie non necessarie tramite il banner. Puoi modificare la scelta in qualsiasi momento dalle impostazioni cookie del sito o dal browser. Senza consenso non carichiamo script di tracciamento non essenziali.'),
            h2('Titolare'),
            p('Il titolare e\' ' . ($legal ?: $site) . ($address ? (', ' . $address) : '') . '. Contatti: ' . $email . ($phone ? (', ' . $phone) : '') . '.'),
            h2('Maggiori informazioni'),
            p('Per i dettagli sul trattamento dei dati personali consulta la Privacy policy. I riferimenti societari e i link alle pagine legali si configurano dal pannello (Impostazioni > GDPR / Azienda).'),
        ]),
    ],
    'termini-e-condizioni' => [
        'title' => 'Termini e condizioni',
        'seo_title' => 'Termini e condizioni | ' . $site,
        'seo_description' => 'Condizioni di utilizzo del portale ' . $site . ' per visitatori e titolari di attivita\'.',
        'content' => doc([
            h2('Oggetto del servizio'),
            p($site . ' e una piattaforma digitale che pubblica schede di attivita\' locali, consente ricerche, messaggi e, nei piani previsti, strumenti di gestione e sito web. L\'uso del portale implica l\'accettazione di questi termini.'),
            h2('Account e responsabilita\''),
            p('Il titolare dell\'account e responsabile della veridicita\' dei dati inseriti, del rispetto della legge e dei diritti di terzi (marchi, immagini, recensioni). E\' vietato pubblicare contenuti illeciti, offensivi o fuorvianti. ' . $site . ' puo\' moderare, sospendere o rimuovere contenuti e account in caso di violazioni.'),
            h2('Piani e pagamenti'),
            p('Alcune funzionalita\' richiedono un abbonamento. Prezzi, durata e limiti sono indicati nella pagina Prezzi e nel pannello. I pagamenti sono gestiti tramite i provider configurati; fatturazione e dati fiscali seguono le impostazioni azienda del pannello.'),
            h2('Proprieta\' intellettuale'),
            p('Marchi, layout e software di ' . $site . ' restano di proprieta\' del gestore. I contenuti delle schede restano del rispettivo titolare, che concede a ' . $site . ' licenza non esclusiva per pubblicarli sul portale e nei canali correlati.'),
            h2('Limitazione di responsabilita\''),
            p('Il servizio e fornito secondo disponibilita\'. Non garantiamo risultati commerciali specifici dalle pubblicazioni. Nella misura consentita dalla legge, la responsabilita\' per danni indiretti e esclusa.'),
            h2('Legge applicabile'),
            p('Si applica la legge italiana. Foro competente: quello della sede del titolare del servizio, salvo norme inderogabili a tutela del consumatore.'),
            h2('Gestore del servizio'),
            p($companyLine ?: ($legal ?: $site)),
            p($contactLine ?: ('Contatti: ' . $email)),
            h2('Modifiche'),
            p('I termini possono essere aggiornati dal pannello di amministrazione. La versione pubblicata su questa pagina e quella vigente. L\'uso continuato del servizio dopo la pubblicazione vale come accettazione delle modifiche, ove consentito.'),
        ]),
    ],
];

$now = now();
foreach ($pages as $slug => $data) {
    $page = CmsPage::firstOrNew(['slug' => $slug]);
    $page->title = $data['title'];
    $page->status = 'published';
    $page->published_at = $page->published_at ?: $now;
    $page->content = $data['content'];
    $page->seo_title = $data['seo_title'];
    $page->seo_description = $data['seo_description'];
    if (!$page->canonical_path) {
        $page->canonical_path = in_array($slug, ['chi-siamo'], true) ? '/' . $slug : '/pagine/' . $slug;
    }
    $page->save();
    echo "upserted {$slug} content_len=" . strlen(json_encode($data['content'])) . PHP_EOL;
}

// Ensure GDPR settings point to these pages
$gdpr = [
    'gdpr.privacy_page' => 'privacy-policy',
    'gdpr.cookie_page' => 'cookie-policy',
    'gdpr.terms_page' => 'termini-e-condizioni',
];
foreach ($gdpr as $key => $val) {
    $row = Setting::where('key', $key)->first();
    if ($row) {
        // value may be JSON string
        $encoded = json_encode($val);
        if ($row->value !== $val && $row->value !== $encoded) {
            $row->value = $encoded;
            $row->save();
            echo "updated setting {$key}={$val}\n";
        } else {
            echo "ok setting {$key}\n";
        }
    } else {
        Setting::create([
            'key' => $key,
            'value' => json_encode($val),
            'created_at' => $now,
            'updated_at' => $now,
        ]);
        echo "created setting {$key}={$val}\n";
    }
}

echo "company={$companyLine}\n";
echo "DONE\n";
