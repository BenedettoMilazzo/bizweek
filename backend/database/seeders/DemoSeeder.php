<?php

namespace Database\Seeders;

use App\Models\Business;
use App\Models\BusinessReview;
use App\Models\BusinessUser;
use App\Models\Category;
use App\Models\Municipality;
use App\Models\Role;
use App\Models\Subscription;
use App\Models\SubscriptionPlan;
use App\Models\User;
use App\Services\Business\BusinessService;
use App\Services\Business\CatalogService;
use App\Services\Business\MediaService;
use Illuminate\Database\Seeder;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;

/**
 * DATI DEMO - solo per sviluppo e presentazione. Ogni attivita' ha "(DEMO)" nel nome e settings.demo = true;
 * gli utenti usano il dominio riservato .test. Non eseguire in produzione (DatabaseSeeder lo impedisce).
 * Password di tutti gli utenti demo: vedi README (sezione "Credenziali demo").
 */
class DemoSeeder extends Seeder
{
    public const PASSWORD = 'Demo!Insegna2026';

    public function run(): void
    {
        if (User::where('email', 'superadmin@insegna.test')->exists()) {
            return;
        }
        $roles = Role::pluck('id', 'name');
        $mk = fn ($email, $first, $last) => User::create(['first_name' => $first, 'last_name' => $last, 'email' => $email, 'password' => self::PASSWORD, 'email_verified_at' => now(), 'terms_accepted_at' => now()]);
        $super = $mk('superadmin@insegna.test', 'Super', 'Admin (DEMO)');
        $super->roles()->attach($roles['super_admin'], ['created_at' => now()]);
        $admin = $mk('admin@insegna.test', 'Anna', 'Moderatrice (DEMO)');
        $admin->roles()->attach($roles['admin'], ['created_at' => now()]);
        $owner = $mk('titolare@insegna.test', 'Marco', 'Titolare (DEMO)');
        $editor = $mk('editor@insegna.test', 'Elena', 'Editor (DEMO)');
        $customers = collect([['cliente@insegna.test', 'Giulia', 'Cliente'], ['cliente2@insegna.test', 'Paolo', 'Recensore'], ['cliente3@insegna.test', 'Sara', 'Visitatrice']])
            ->map(fn ($c) => $mk($c[0], $c[1], $c[2].' (DEMO)'));

        $svc = app(BusinessService::class);
        $catalog = app(CatalogService::class);
        $media = app(MediaService::class);
        $ct = Municipality::where('slug', 'catania')->firstOrFail();
        $cat = fn ($slug) => Category::where('slug', $slug)->value('id');

        $defs = [
            ['Trattoria del Duomo (DEMO)', 'trattorie-e-osterie', 'Via Etnea', '12', 37.5027, 15.0873, 'Cucina siciliana tradizionale a due passi dal Duomo: pasta alla Norma, arancini e pesce del giorno.', 'PREMIUM', '#B4442C',
                [['Pasta alla Norma', 12, 'a porzione'], ['Arancino al ragu\'', 3.5, 'al pezzo'], ['Grigliata di pesce', 22, 'a persona'], ['Menu degustazione', 38, 'a persona']]],
            ['Caffe\' Bellini (DEMO)', 'bar-e-caffetterie', 'Piazza Stesicoro', '5', 37.5079, 15.0857, 'Colazioni con granita e brioche, aperitivi e pasticceria siciliana.', 'BUSINESS', '#6B4226',
                [['Granita e brioche', 4.5, null], ['Cannolo siciliano', 3, null], ['Aperitivo', 9, 'a persona']]],
            ['Studio Legale Rinaldi (DEMO)', 'avvocati', 'Corso Italia', '88', 37.5148, 15.1030, 'Diritto civile, del lavoro e di famiglia. Consulenze anche online.', 'FREE', '#2F3E46',
                [['Prima consulenza', 80, 'a incontro'], ['Redazione contratti', 250, null]]],
            ['Hair Studio Etna (DEMO)', 'parrucchieri', 'Via Umberto I', '140', 37.5107, 15.0921, 'Taglio, colore e trattamenti per capelli con prodotti professionali.', 'BUSINESS', '#9C2C77',
                [['Taglio donna', 25, null], ['Colore', 45, null], ['Piega', 18, null]]],
            ['Officina Meccanica Rapisarda (DEMO)', 'officine', 'Via Palermo', '410', 37.5226, 15.0631, 'Tagliandi, diagnosi elettronica, freni e climatizzatori per auto di ogni marca.', 'FREE', '#1D3557',
                [['Tagliando', 120, null], ['Ricarica clima', 60, null]]],
            ['B&B Ai Benedettini (DEMO)', 'bed-breakfast', 'Via Crociferi', '30', 37.5047, 15.0832, 'Camere nel centro storico barocco, colazione siciliana inclusa.', 'PRO', '#264653',
                [['Camera doppia', 85, 'a notte'], ['Camera tripla', 110, 'a notte']]],
            ['Immobiliare Ionio (DEMO)', 'agenzie-immobiliari', 'Viale Africa', '22', 37.5120, 15.0990, 'Compravendita e affitti a Catania e provincia, valutazioni gratuite.', 'FREE', '#0E7C86',
                [['Valutazione immobile', 0, null]]],
            ['Centro Estetico Zagara (DEMO)', 'centri-estetici', 'Via Gabriele D\'Annunzio', '50', 37.5235, 15.0950, 'Trattamenti viso e corpo, manicure, massaggi rilassanti.', 'BUSINESS', '#C2185B',
                [['Pulizia viso', 50, null], ['Massaggio rilassante', 55, '50 minuti'], ['Manicure', 20, null]]],
        ];

        $plans = SubscriptionPlan::pluck('id', 'code');
        $editorRole = $roles['business_editor'];
        foreach ($defs as $i => [$name, $catSlug, $street, $num, $lat, $lng, $short, $plan, $color, $items]) {
            $b = $svc->register($owner, [
                'name' => $name, 'short_description' => $short, 'category_id' => $cat($catSlug),
                'location' => ['address_line' => $street, 'street_number' => $num, 'municipality_id' => $ct->id, 'postal_code' => '95100' === '' ? null : '951'.str_pad((string) (21 + $i), 2, '0', STR_PAD_LEFT), 'latitude' => $lat, 'longitude' => $lng],
                'contacts' => ['phone' => '+39 095 000 00'.str_pad((string) $i, 2, '0', STR_PAD_LEFT), 'email' => 'info'.($i + 1).'@demo.insegna.test'],
            ], true);
            $b->update(['settings' => ['demo' => true], 'description' => $short."\n\nQuesta e' un'attivita' DEMO creata per mostrare le funzionalita' della piattaforma: i dati non corrispondono a un'attivita' reale.",
                'status' => 'published', 'published_at' => now()->subDays(60 - $i * 5), 'is_verified' => $i % 3 === 0, 'verified_at' => $i % 3 === 0 ? now() : null, 'popularity_score' => 100 - $i * 7,
                'legal_name' => str_replace(' (DEMO)', '', $name).' S.r.l. (DEMO)', 'vat_number' => null]);
            if ($plan !== 'FREE') {
                Subscription::create(['business_id' => $b->id, 'plan_id' => $plans[$plan], 'status' => 'active', 'gateway' => 'demo', 'current_period_start' => now()->subDays(10), 'current_period_end' => now()->addDays(20)]);
            }
            app(\App\Services\Billing\EntitlementService::class)->forget();
            if ($i === 0) {
                BusinessUser::create(['business_id' => $b->id, 'user_id' => $editor->id, 'role_id' => $editorRole, 'invited_by' => $owner->id, 'accepted_at' => now()]);
            }
            $hours = [];
            foreach (range(1, 7) as $d) {
                if ($d === 7 && $i % 2) { $hours[] = ['weekday' => $d, 'is_closed' => true]; continue; }
                $hours[] = ['weekday' => $d, 'slot' => 1, 'opens_at' => '09:00', 'closes_at' => '13:00'];
                $hours[] = ['weekday' => $d, 'slot' => 2, 'opens_at' => '16:00', 'closes_at' => $i === 0 ? '23:30' : '20:00'];
            }
            $svc->replaceOpeningHours($b, $hours);
            if ($plan !== 'FREE') {
                $svc->replaceSocialLinks($b, [['network' => 'instagram', 'url' => 'https://www.instagram.com/'], ['network' => 'facebook', 'url' => 'https://www.facebook.com/']]);
            }
            foreach ($items as [$iname, $price, $unit]) {
                $catalog->create($b, 'services', ['name' => $iname, 'description' => 'Servizio dimostrativo (DEMO).', 'price_from' => $price, 'price_unit' => $unit]);
            }
            DB::table('business_attribute_values')->insert(collect(['wifi', 'card_payments', 'accessible'])->take(1 + $i % 3)->map(fn ($code) => ['business_id' => $b->id, 'attribute_id' => \App\Models\Attribute::where('code', $code)->value('id'), 'value_bool' => 1, 'created_at' => now()])->all());

            $cover = $this->demoImage(str_replace(' (DEMO)', '', $name), $color, 1600, 900);
            $logo = $this->demoImage(mb_substr($name, 0, 1), $color, 400, 400, true);
            $media->upload($b->fresh(), $cover, 'cover', 'Immagine demo di '.$name, $owner->id);
            $media->upload($b->fresh(), $logo, 'logo', 'Logo demo', $owner->id);
            foreach (range(1, $plan === 'FREE' ? 2 : 4) as $g) {
                $media->upload($b->fresh(), $this->demoImage('Foto '.$g.' - DEMO', $this->shade($color, $g * 18), 1200, 800), 'gallery', 'Foto demo '.$g, $owner->id);
            }
            foreach ($customers as $k => $c) {
                if (($i + $k) % 4 === 3) { continue; }
                $r = BusinessReview::create(['business_id' => $b->id, 'user_id' => $c->id, 'author_name' => $c->first_name.' '.mb_substr($c->last_name, 0, 1).'.', 'author_email' => $c->email,
                    'rating' => [5, 4, 5, 3][($i + $k) % 4], 'title' => ['Ottima esperienza', 'Consigliato', 'Molto professionali', 'Nella media'][($i + $k) % 4],
                    'body' => 'Recensione dimostrativa (DEMO) scritta per mostrare la moderazione e le risposte del titolare.', 'status' => $k === 2 && $i < 2 ? 'pending' : 'approved', 'published_at' => now()->subDays(20 - $k * 3)]);
                if ($k === 0 && $plan !== 'FREE') {
                    $r->update(['reply_body' => 'Grazie per la visita! (risposta DEMO)', 'replied_at' => now(), 'replied_by' => $owner->id]);
                }
            }
            $svc->recalcRating($b->id);
            // statistiche giornaliere demo degli ultimi 90 giorni
            $rows = [];
            foreach (range(0, 89) as $d) {
                $views = max(0, (int) (40 - $i * 4 + 15 * sin($d / 5) + ($d % 7 === 5 ? 20 : 0)));
                $rows[] = ['business_id' => $b->id, 'date' => now()->subDays($d)->toDateString(), 'listing_views' => $views, 'unique_visitors' => (int) ($views * 0.7), 'website_views' => $plan === 'PREMIUM' || $plan === 'PRO' ? (int) ($views * 0.6) : 0,
                    'phone_clicks' => (int) ($views / 9), 'whatsapp_clicks' => (int) ($views / 15), 'email_clicks' => (int) ($views / 25), 'website_clicks' => (int) ($views / 20), 'directions_clicks' => (int) ($views / 12), 'search_impressions' => $views * 4, 'created_at' => now()];
            }
            DB::table('business_statistics')->insert($rows);
        }
        $svc->refreshCategoryCounts();
        \App\Models\FeaturedPlacement::create(['business_id' => Business::where('name', 'like', 'B&B%')->value('id'), 'placement' => 'home_featured', 'source' => 'admin', 'starts_at' => now()->subDay(), 'created_by' => $super->id]);
        \App\Models\FeaturedPlacement::create(['business_id' => Business::where('name', 'like', 'Trattoria%')->value('id'), 'placement' => 'home_featured', 'source' => 'plan', 'starts_at' => now()->subDay(), 'created_by' => $super->id]);
        \App\Models\Report::create(['reportable_type' => 'business', 'reportable_id' => Business::where('name', 'like', 'Officina%')->value('id'), 'reporter_user_id' => $customers[0]->id, 'reason' => 'wrong_info', 'message' => 'Segnalazione DEMO: orario del sabato non aggiornato.']);
        \App\Models\CmsPage::firstOrCreate(['slug' => 'chi-siamo'], ['title' => 'Chi siamo', 'status' => 'published', 'published_at' => now(), 'content' => ['type' => 'doc', 'content' => [['type' => 'paragraph', 'content' => [['type' => 'text', 'text' => 'Insegna e\' il portale delle attivita\' locali italiane con sito web integrato.']]]]]]);

        $this->call(DemoWebsiteSeeder::class);
        $this->call(AccessDemoSeeder::class);
    }

    private function shade(string $hex, int $amt): string
    {
        $c = array_map(fn ($x) => max(0, min(255, hexdec($x) + $amt)), str_split(ltrim($hex, '#'), 2));
        return sprintf('#%02x%02x%02x', ...$c);
    }

    /** Immagine segnaposto generata localmente (gradiente + testo "DEMO"): nessuna foto reale. */
    private function demoImage(string $text, string $hex, int $w, int $h, bool $square = false): UploadedFile
    {
        $im = imagecreatetruecolor($w, $h);
        [$r, $g, $b] = array_map('hexdec', str_split(ltrim($hex, '#'), 2));
        for ($y = 0; $y < $h; $y++) {
            $k = $y / $h;
            imageline($im, 0, $y, $w, $y, imagecolorallocate($im, (int) ($r * (1 - $k * 0.45)), (int) ($g * (1 - $k * 0.45)), (int) ($b * (1 - $k * 0.45))));
        }
        $white = imagecolorallocate($im, 255, 255, 255);
        $font = collect(['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'])->first(fn ($f) => is_file($f));
        if ($font) {
            $size = $square ? 160 : min(64, (int) ($w / max(8, mb_strlen($text)) * 1.4));
            $box = imagettfbbox($size, 0, $font, $text);
            imagettftext($im, $size, 0, (int) (($w - ($box[2] - $box[0])) / 2), (int) (($h + ($box[1] - $box[7])) / 2), $white, $font, $text);
            if (! $square) { imagettftext($im, 22, 0, 30, $h - 30, $white, $font, 'IMMAGINE DEMO'); }
        } else {
            imagestring($im, 5, 20, (int) ($h / 2), $text, $white);
        }
        $path = tempnam(sys_get_temp_dir(), 'demo').'.jpg';
        imagejpeg($im, $path, 82);
        imagedestroy($im);
        return new UploadedFile($path, 'demo.jpg', 'image/jpeg', null, true);
    }
}
