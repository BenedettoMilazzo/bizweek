<?php

namespace App\Services\Business;

use App\Models\Business;
use App\Services\Audit\AuditLogger;
use App\Services\Settings\IntegrationsService;

/** Suggerimenti testuali con OpenAI (Impostazioni > OpenAI). Il testo NON viene salvato: lo applica l'utente. */
class BusinessAiService
{
    public const TARGETS = [
        'short_description' => ['Scrivi una descrizione breve (massimo 280 caratteri, una frase o due) per la scheda.', 120],
        'description' => ['Scrivi una descrizione completa (3 paragrafi brevi, massimo 1500 caratteri) per la scheda.', 600],
        'seo_title' => ['Scrivi un titolo SEO (massimo 60 caratteri) con nome, attivita\' e citta\'.', 40],
        'seo_description' => ['Scrivi una meta description SEO (massimo 155 caratteri) invitante e concreta.', 80],
    ];

    public function __construct(private IntegrationsService $ai, private BusinessService $businesses, private AuditLogger $audit) {}

    public function suggest(Business $b, string $target, ?string $notes): array
    {
        $p = $this->businesses->profile($b);
        $facts = array_filter([
            'Nome' => $p['name'] ?? $b->name,
            'Categorie' => collect($p['categories'] ?? [])->pluck('name')->implode(', '),
            'Citta\'' => \App\Models\BusinessLocation::withoutGlobalScopes()->where('business_id', $b->id)->with('municipality')->orderByDesc('is_primary')->first()?->municipality?->name,
            'Descrizione attuale' => $b->short_description,
            'Note del titolare' => $notes,
        ]);
        [$instruction, $tokens] = self::TARGETS[$target];
        $prompt = $instruction."\nUsa solo i fatti forniti, non inventare prezzi, premi o servizi.\n\n".collect($facts)->map(fn ($v, $k) => "$k: $v")->implode("\n");
        $text = $this->ai->openai('Sei un copywriter italiano per attivita\' locali. Rispondi solo con il testo richiesto, senza virgolette.', $prompt, $tokens);
        $max = ['short_description' => 300, 'description' => 5000, 'seo_title' => 70, 'seo_description' => 170][$target];
        $this->audit->log('business.ai_suggestion', $b, [], ['target' => $target]);
        return ['target' => $target, 'text' => mb_substr(trim($text, " \"\n"), 0, $max)];
    }
}
