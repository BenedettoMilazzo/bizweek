<?php

namespace Database\Seeders;

use App\Models\Business;
use App\Models\Role;
use App\Models\User;
use App\Services\Access\RoleCatalog;
use App\Services\Engagement\BookingService;
use App\Services\Engagement\CouponService;
use App\Services\Engagement\FollowService;
use App\Services\Engagement\MessageService;
use App\Services\Engagement\OrderService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Dati DEMO / TEST QA per i livelli di accesso (solo fuori produzione, chiamato dal DemoSeeder):
 * livelli degli account demo, un editor di backoffice "TEST QA", prodotti, follower, coupon,
 * ordini, messaggi con risposte e prenotazioni creati con i servizi reali dell'applicazione.
 */
class AccessDemoSeeder extends Seeder
{
    public function run(): void
    {
        if (User::where('email', 'qa.editor@insegna.test')->exists() || ! User::where('email', 'titolare@insegna.test')->exists()) {
            return;
        }
        RoleCatalog::apply(true); // livelli agli account demo senza ruolo (titolare/editor attivita' -> user, clienti -> customer)

        $editor = User::create(['first_name' => 'TEST QA', 'last_name' => 'Editor (DEMO)', 'email' => 'qa.editor@insegna.test', 'password' => DemoSeeder::PASSWORD, 'email_verified_at' => now(), 'terms_accepted_at' => now()]);
        $editor->roles()->attach(Role::where('name', 'editor')->value('id'), ['created_at' => now()]);
        // esempio di limitazione: gli editor non vedono Abbonamenti e Impostazioni (modificabile da Backoffice > Accessi editor)
        foreach (['abbonamenti', 'impostazioni'] as $k) {
            DB::table('role_section_access')->updateOrInsert(['role_id' => Role::where('name', 'editor')->value('id'), 'section_key' => $k], ['enabled' => 0, 'created_at' => now(), 'updated_at' => now()]);
        }

        $owner = User::where('email', 'titolare@insegna.test')->first();
        $customer = User::where('email', 'cliente@insegna.test')->first();
        $customer2 = User::where('email', 'cliente2@insegna.test')->first();
        $b = Business::where('name', 'like', 'Trattoria del Duomo%')->first();
        $cafe = Business::where('name', 'like', 'Caffe%Bellini%')->first();
        if (! $b || ! $customer) {
            return;
        }
        foreach ([[$b, [['Arancini da asporto (DEMO)', 3.5], ['Cannoli da asporto (DEMO)', 3], ['Pasta alla Norma da asporto (DEMO)', 11]]], [$cafe, [['Granita al pistacchio (DEMO)', 4], ['Brioche (DEMO)', 1.5]]]] as [$biz, $prods]) {
            if (! $biz) { continue; }
            foreach ($prods as $k => [$name, $price]) {
                \App\Models\BusinessProduct::withoutGlobalScopes()->create(['business_id' => $biz->id, 'name' => $name, 'slug' => \Illuminate\Support\Str::slug($name), 'description' => 'Prodotto dimostrativo (DEMO).', 'price' => $price, 'sort_order' => $k]);
            }
        }

        $follows = app(FollowService::class);
        $follows->follow($customer, $b);
        if ($cafe) { $follows->follow($customer, $cafe); }
        if ($customer2) { $follows->follow($customer2, $b); }
        $follows->publish($b, $owner, ['title' => 'Nuovo menu d\'autunno (DEMO)', 'body' => 'Aggiornamento dimostrativo per i follower.']);
        $coupon = app(CouponService::class)->create($b, ['code' => 'DEMO10', 'title' => 'Sconto 10% asporto (DEMO)', 'description' => 'Coupon dimostrativo.', 'discount_type' => 'percent', 'discount_value' => 10, 'ends_at' => now()->addMonths(2)], $owner);

        $orders = app(OrderService::class);
        $p = \App\Models\BusinessProduct::withoutGlobalScopes()->where('business_id', $b->id)->where('name', 'like', '%(DEMO)')->pluck('id')->values();
        $o1 = $orders->place($customer, $b, ['items' => [['product_id' => $p[0], 'quantity' => 4], ['product_id' => $p[1], 'quantity' => 2]], 'notes' => 'Ordine DEMO', 'coupon_code' => $coupon->code]);
        $orders->updateStatus($b, $o1->id, 'confirmed', null, $owner);
        $orders->updateStatus($b, $o1->id, 'completed', null, $owner);
        $orders->place($customer, $b, ['items' => [['product_id' => $p[2], 'quantity' => 2]], 'notes' => 'Ordine DEMO in attesa']);

        $msgId = DB::table('business_messages')->insertGetId(['business_id' => $b->id, 'user_id' => $customer->id, 'name' => $customer->full_name, 'email' => $customer->email, 'subject' => 'Tavolo per sabato (DEMO)', 'body' => 'Messaggio dimostrativo: avete un tavolo per 4 sabato sera?', 'status' => 'new', 'created_at' => now()->subDay(), 'updated_at' => now()->subDay()]);
        app(MessageService::class)->reply($b, $msgId, $owner, 'Certo, vi aspettiamo alle 20:30! (risposta DEMO)');

        $bookings = app(BookingService::class);
        $bookings->create($b, ['customer_name' => $customer->full_name, 'customer_email' => $customer->email, 'service' => 'Tavolo (DEMO)', 'starts_at' => now()->addDays(2)->setTime(20, 30), 'party_size' => 4, 'status' => 'confirmed'], $owner);
        $bookings->create($b, ['customer_name' => 'Ospite (DEMO)', 'service' => 'Tavolo (DEMO)', 'starts_at' => now()->addDays(3)->setTime(13, 0), 'party_size' => 2, 'status' => 'pending'], $owner);
    }
}
