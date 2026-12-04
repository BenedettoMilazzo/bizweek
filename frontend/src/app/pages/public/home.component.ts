import { Component, ElementRef, OnInit, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { COMMON, SHARED } from '../../shared/shared';
import { ApiService } from '../../core/api.service';
import { SiteSettings } from '../../core/site-settings.service';
import { environment } from '../../../environments/environment';
import { SeoService } from '../../core/seo.service';
@Component({
  selector: 'ins-home', standalone: true, imports: [...COMMON, ...SHARED, FormsModule],
  styles: [`
    :host { display: block; }
    .home-page { display: block; }
    .hero-wrap {
      padding: 0;
      background: #FF6A3D;
    }
    .hero {
      background:
        linear-gradient(145deg, rgba(14,26,51,.92) 0%, rgba(30,27,75,.88) 48%, rgba(45,70,230,.78) 100%),
        radial-gradient(ellipse 70% 80% at 85% 20%, rgba(255,106,61,.45), transparent 55%),
        var(--brand-night, #0E1A33);
      color: #fff;
      position: relative;
      overflow: hidden;
      border-radius: 0 0 28px 28px;
      padding: 3rem 0 4.25rem;
      min-height: clamp(340px, 48vw, 480px);
      display: flex; align-items: center;
    }
    .hero::before {
      content: ''; position: absolute; left: -60px; bottom: -80px;
      width: 380px; height: 380px; border-radius: 50%;
      background: radial-gradient(circle, rgba(255,201,60,.28), transparent 68%);
      pointer-events: none;
    }
    .hero::after {
      content: ''; position: absolute; inset: 0;
      background:
        linear-gradient(180deg, transparent 60%, rgba(14,26,51,.35)),
        repeating-linear-gradient(-12deg, transparent, transparent 18px, rgba(255,255,255,.015) 18px, rgba(255,255,255,.015) 19px);
      pointer-events: none;
    }
    .hero-inner { position: relative; z-index: 1; width: 100%; }
    .hero-badge {
      display: inline-flex; align-items: center; gap: .4rem;
      background: rgba(255,255,255,.12); border: 1px solid rgba(255,255,255,.22);
      border-radius: 999px; padding: .4rem .95rem; font-size: .8rem; font-weight: 700;
      margin-bottom: 1.15rem; backdrop-filter: blur(8px);
    }
    .hero h1 {
      font-family: 'Plus Jakarta Sans', Inter, sans-serif;
      font-size: clamp(2.15rem, 5vw, 3.5rem); font-weight: 800;
      line-height: 1.05; letter-spacing: -.03em; margin-bottom: 1.1rem;
      text-shadow: 0 8px 28px rgba(0,0,0,.25);
    }
    .hero h1 .hl {
      background: linear-gradient(90deg, #FFC93C, #FF6A3D);
      -webkit-background-clip: text; background-clip: text; color: transparent;
    }
    .hero .lead { opacity: .82; max-width: 36rem; font-size: 1.05rem; line-height: 1.55; }
    .hero .btn-warning {
      border: 0; box-shadow: 0 8px 20px rgba(255,201,60,.28);
    }
    .hero .hero-actions .btn { min-width: 9.5rem; }
    .searchbox .btn {
      font-size: .9rem; font-weight: 650; padding: .6rem 1.15rem;
      align-self: stretch; white-space: nowrap;
    }
    .cta-band .btn { font-size: .9rem; font-weight: 650; padding: .55rem 1.1rem; }
    .owner-card {
      background: rgba(255,255,255,.1);
      border: 1px solid rgba(255,255,255,.22);
      border-radius: 1.2rem; padding: 1.35rem 1.25rem;
      backdrop-filter: blur(14px);
      box-shadow: 0 16px 40px rgba(0,0,0,.16);
    }
    .owner-card .stat-row {
      display: flex; gap: .75rem; flex-wrap: wrap; margin-top: 1.1rem;
    }
    .owner-card .stat {
      flex: 1; min-width: 5.5rem; background: rgba(255,255,255,.08);
      border-radius: .85rem; padding: .65rem .75rem; text-align: center;
    }
    .owner-card .stat strong { display: block; font-size: 1.15rem; font-weight: 800; }
    .owner-card .stat span { font-size: .72rem; opacity: .7; }
    .search-lift {
      margin-top: -2.35rem;
      margin-bottom: 0;
      padding-bottom: 1.35rem;
      position: relative; z-index: 2;
    }
    .searchbox {
      background: #fff; border-radius: 1.15rem; padding: .75rem .8rem;
      box-shadow: 0 18px 44px rgba(14,26,51,.18);
      border: 1px solid rgba(226,232,240,.9);
    }
    .searchbox input { border: 0; box-shadow: none !important; }
    .searchbox .field {
      display: flex; align-items: center; gap: .5rem;
      padding: .45rem .75rem; flex: 1; min-width: 0;
    }
    .searchbox .field + .field { border-left: 1px solid var(--ins-line, #E2E8F0); }
    .how { position: relative; overflow: hidden; }
    /* Più specifico di .sec-head (align-items:flex-end) altrimenti eyebrow/titolo/lead finiscono a destra. */
    .sec-head.how-head {
      flex-direction: column;
      align-items: flex-start;
      justify-content: flex-start;
      text-align: left;
      margin-bottom: 1.15rem;
    }
    .how-eyebrow {
      display: inline-flex; align-items: center; gap: .35rem;
      font-size: .72rem; font-weight: 800; letter-spacing: .08em; text-transform: uppercase;
      color: #fff;
      background: rgba(255,255,255,.16); border: 1px solid rgba(255,255,255,.28);
      border-radius: 999px; padding: .3rem .75rem; margin-bottom: .75rem;
    }
    .how-lead {
      margin: .55rem 0 0; max-width: 32rem;
      color: rgba(255,255,255,.88); font-size: .95rem; line-height: 1.5;
    }
    .how-track {
      display: grid; gap: 1rem;
      grid-template-columns: 1fr;
      position: relative;
    }
    @media (min-width: 768px) {
      .how-track {
        grid-template-columns: repeat(3, 1fr); gap: 1.1rem;
      }
      .how-track::before {
        content: ''; position: absolute; top: 2.65rem; left: 12%; right: 12%;
        height: 2px; z-index: 0;
        background: linear-gradient(90deg,
          transparent,
          rgba(255,255,255,.45) 15%,
          rgba(255,255,255,.55) 85%,
          transparent);
      }
    }
    .how .step {
      position: relative; z-index: 1;
      border: 1px solid rgba(226,232,240,.95); border-radius: 1.2rem;
      background: #fff; padding: 1.25rem 1.2rem 1.2rem; height: 100%;
      box-shadow: 0 10px 28px rgba(15,23,42,.05);
      transition: transform .22s ease, box-shadow .22s ease, border-color .22s ease;
      display: flex; flex-direction: column; gap: .7rem;
    }
    .how .step:hover {
      transform: translateY(-5px);
      box-shadow: 0 20px 44px rgba(15,23,42,.11);
      border-color: color-mix(in srgb, var(--brand-primary, #2D46E6) 28%, #E2E8F0);
    }
    .how .step-top {
      display: flex; align-items: center; justify-content: space-between; gap: .75rem;
    }
    .how .ico {
      width: 3.15rem; height: 3.15rem; border-radius: 1rem;
      display: grid; place-items: center; flex-shrink: 0;
      box-shadow: 0 10px 22px rgba(45,70,230,.18);
    }
    .how .step-1 .ico {
      background: linear-gradient(145deg, #2D46E6, #6366F1);
      color: #fff;
    }
    .how .step-2 .ico {
      background: linear-gradient(145deg, #4338CA, #7C3AED);
      color: #fff;
      box-shadow: 0 10px 22px rgba(99,102,241,.22);
    }
    .how .step-3 .ico {
      background: linear-gradient(145deg, #FF6A3D, #FFC93C);
      color: #fff;
      box-shadow: 0 10px 22px rgba(255,106,61,.22);
    }
    .how .n {
      width: 2rem; height: 2rem; border-radius: 999px;
      background: #F1F5F9; color: var(--brand-night, #0E1A33);
      border: 1px solid #E2E8F0;
      display: grid; place-items: center; font-weight: 800; font-size: .78rem;
      font-family: 'Plus Jakarta Sans', Inter, sans-serif;
    }
    .how .step:hover .n {
      background: rgba(45,70,230,.1); color: var(--brand-primary, #2D46E6);
      border-color: transparent;
    }
    .how .step-title {
      font-family: 'Plus Jakarta Sans', Inter, sans-serif;
      font-size: 1.15rem; font-weight: 800; letter-spacing: -.02em;
      color: var(--brand-night, #0E1A33); margin: 0;
    }
    .how .step p {
      margin: 0; color: var(--ins-muted, #64748B);
      font-size: .9rem; line-height: 1.55;
    }
    .how .step-chip {
      display: inline-flex; align-items: center; gap: .35rem;
      margin-top: auto; padding-top: .15rem;
      font-size: .72rem; font-weight: 700; color: var(--brand-primary, #2D46E6);
    }
    .how .step-3 .step-chip { color: var(--brand-accent, #FF6A3D); }
    .cat-carousel { position: relative; }
    .cat-track {
      display: flex; gap: .85rem; overflow-x: auto; scroll-snap-type: x mandatory;
      scroll-behavior: smooth; padding: .15rem .1rem .35rem;
      -webkit-overflow-scrolling: touch; scrollbar-width: none;
    }
    .cat-track::-webkit-scrollbar { display: none; }
    .cat-slide {
      flex: 0 0 min(78%, 280px); scroll-snap-align: start; min-width: 0;
    }
    @media (min-width: 576px) { .cat-slide { flex-basis: calc(50% - .5rem); } }
    @media (min-width: 768px) { .cat-slide { flex-basis: calc(33.333% - .7rem); } }
    @media (min-width: 992px) { .cat-slide { flex-basis: calc(25% - .75rem); } }
    .cat-nav {
      display: flex; gap: .45rem; align-items: center;
    }
    .cat-nav button {
      width: 38px; height: 38px; border-radius: 999px; border: 1px solid #E2E8F0;
      background: #fff; color: var(--brand-night, #0E1A33);
      display: grid; place-items: center; cursor: pointer;
      box-shadow: 0 6px 16px rgba(15,23,42,.08);
      transition: background .15s ease, color .15s ease, border-color .15s ease;
    }
    .cat-nav button:hover {
      background: var(--brand-primary, #2D46E6); color: #fff; border-color: transparent;
    }
    .cat-nav button:disabled { opacity: .4; cursor: default; pointer-events: none; }
    .feat-carousel { position: relative; }
    .feat-track {
      display: flex; gap: .95rem; overflow-x: auto; scroll-snap-type: x mandatory;
      scroll-behavior: smooth; padding: .2rem .1rem .45rem;
      -webkit-overflow-scrolling: touch; scrollbar-width: none;
    }
    .feat-track::-webkit-scrollbar { display: none; }
    .feat-slide {
      flex: 0 0 min(82%, 300px); scroll-snap-align: start; min-width: 0;
    }
    @media (min-width: 576px) { .feat-slide { flex-basis: calc(50% - .5rem); } }
    @media (min-width: 768px) { .feat-slide { flex-basis: calc(33.333% - .7rem); } }
    @media (min-width: 992px) { .feat-slide { flex-basis: calc(25% - .75rem); } }
    .sec-band.tone-accent .cat-nav button,
    .sec-band.tone-accent .feat-nav button {
      background: rgba(255,255,255,.95); border-color: transparent; color: #0E1A33;
      box-shadow: 0 8px 20px rgba(14,26,51,.18);
    }
    .sec-band.tone-accent .cat-nav button:hover,
    .sec-band.tone-accent .feat-nav button:hover {
      background: #0E1A33; color: #fff;
    }
    .feat-nav {
      display: flex; gap: .45rem; align-items: center;
    }
    .feat-nav button {
      width: 38px; height: 38px; border-radius: 999px; border: 1px solid #E2E8F0;
      background: #fff; color: var(--brand-night, #0E1A33);
      display: grid; place-items: center; cursor: pointer;
      box-shadow: 0 6px 16px rgba(15,23,42,.08);
      transition: background .15s ease, color .15s ease, border-color .15s ease;
    }
    .feat-nav button:hover {
      background: var(--brand-primary, #2D46E6); color: #fff; border-color: transparent;
    }
    .cat-card {
      display: flex; flex-direction: column; overflow: hidden;
      background: #fff; border: 1px solid #e2e8f0; border-radius: 1.15rem;
      color: inherit; text-decoration: none; height: 100%;
      transition: transform .22s ease, box-shadow .22s ease, border-color .22s ease;
      box-shadow: 0 8px 22px rgba(14,26,51,.05);
    }
    .cat-card:hover {
      transform: translateY(-4px);
      box-shadow: 0 16px 36px rgba(14,26,51,.12);
      border-color: color-mix(in srgb, var(--brand-primary, #2D46E6) 22%, #E2E8F0);
      color: inherit;
    }
    .cat-card .thumb {
      position: relative; aspect-ratio: 16/10; background:
        linear-gradient(135deg, #1E1B4B, #2D46E6);
      overflow: hidden;
    }
    .cat-card .thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .cat-card .thumb .ic-fallback {
      position: absolute; inset: 0; display: grid; place-items: center; color: rgba(255,255,255,.85);
    }
    .cat-card .body {
      display: flex; gap: .75rem; align-items: center;
      padding: .95rem 1.05rem;
    }
    .cat-card .ic {
      width: 40px; height: 40px; border-radius: .75rem; flex-shrink: 0;
      background: rgba(45,70,230,.08); color: var(--ins-blue, #2D46E6);
      display: grid; place-items: center;
    }
    /* Bande consecutive senza margini: padding interno ridotto. */
    .sec-band {
      padding: 1.75rem 0;
      margin: 0;
    }
    @media (min-width: 992px) {
      .sec-band { padding: 2rem 0; }
    }
    .sec-band.how {
      padding-top: 0.35rem;
      padding-bottom: 1.75rem;
    }
    /* Alternanza home: accent → white → night */
    .sec-band.tone-accent { background: #FF6A3D; color: #fff; }
    .sec-band.tone-white { background: #FFFFFF; color: var(--brand-night, #0E1A33); }
    .sec-band.tone-night { background: #0E1A33; color: #fff; }
    .sec-band.tone-accent .sec-title,
    .sec-band.tone-night .sec-title,
    .sec-band.tone-accent .how-lead,
    .sec-band.tone-accent .sec-link,
    .sec-band.tone-night .sec-link { color: #fff; }
    .sec-band.tone-accent .sec-link:hover,
    .sec-band.tone-night .sec-link:hover { color: rgba(255,255,255,.85); }
    .sec-band.tone-accent .sec-title::after,
    .sec-band.tone-night .sec-title::after {
      background: linear-gradient(90deg, #fff, rgba(255,255,255,.35));
    }
    .sec-band.tone-white .sec-title { color: var(--brand-night, #0E1A33); }
    .sec-band.tone-white .sec-link { color: var(--brand-primary, #2D46E6); }
    .sec-band.tone-white .sec-link:hover { color: var(--brand-accent, #FF6A3D); }
    .sec-band.tone-accent .cat-nav button,
    .sec-band.tone-night .cat-nav button {
      background: rgba(255,255,255,.12); border-color: rgba(255,255,255,.28); color: #fff;
    }
    .sec-band.tone-accent .cat-nav button:hover,
    .sec-band.tone-night .cat-nav button:hover {
      background: #fff; color: var(--brand-night, #0E1A33); border-color: #fff;
    }
    .sec-band.tone-accent .text-muted,
    .sec-band.tone-night .text-muted { color: rgba(255,255,255,.7) !important; }
    .cta-band {
      background: transparent; color: inherit; border-radius: 0;
      box-shadow: none;
      padding-top: 1.35rem;
      padding-bottom: 1.35rem;
      border-top: 1px solid rgba(255,255,255,.08);
      border-bottom: 1px solid rgba(255,255,255,.06);
    }
    .sec-head {
      display: flex; align-items: flex-end; justify-content: space-between;
      gap: .85rem; margin-bottom: 1rem;
    }
    .sec-head .sec-title {
      font-family: 'Plus Jakarta Sans', Inter, system-ui, sans-serif;
      font-size: clamp(1.25rem, 2.2vw, 1.6rem);
      font-weight: 800; letter-spacing: -.03em; line-height: 1.2;
      margin: 0;
      position: relative; padding-bottom: .45rem;
    }
    .sec-head .sec-title::after {
      content: ''; position: absolute; left: 0; bottom: 0;
      width: 2.15rem; height: 3px; border-radius: 999px;
      background: linear-gradient(90deg, var(--brand-accent, #FF6A3D), var(--brand-primary, #2D46E6));
    }
    .sec-head .sec-link {
      font-size: .85rem; font-weight: 700;
      text-decoration: none; white-space: nowrap; padding-bottom: .45rem;
    }
    .cta-band .sec-title {
      font-family: 'Plus Jakarta Sans', Inter, system-ui, sans-serif;
      font-size: clamp(1.2rem, 2.2vw, 1.55rem);
      font-weight: 800; letter-spacing: -.03em; margin: 0 0 .25rem;
      color: #fff; padding-bottom: 0;
    }
    .cta-band .sec-title::after { display: none; }
    .cta-band p { font-size: .92rem; }
    .home-status { padding: .85rem 0 0; }
    .home-status:empty { display: none; padding: 0; }
  `],
  template: `
  <div class="home-page">
  <div class="hero-wrap">
    <section class="hero">
      <div class="container hero-inner">
        <div class="row g-3 g-lg-4 align-items-center">
          <div class="col-lg-7">
            <span class="hero-badge">
              <lucide-icon name="sparkles" [size]="15"></lucide-icon>
              {{ data?.stats?.businesses || 0 }} attivita' pronte da scoprire
            </span>
            <h1>Scopri le migliori <span class="hl">attivita' vicino a te</span></h1>
            <p class="lead mb-3">Orari, contatti, recensioni e il sito web di ogni attivita' locale, in un unico posto.</p>
            <div class="d-flex flex-wrap gap-2 hero-actions">
              <a routerLink="/attivita" class="btn btn-warning">Esplora la directory</a>
              <a routerLink="/categorie" class="btn btn-outline-light">Sfoglia categorie</a>
            </div>
          </div>
          <div class="col-lg-5" insReveal="right" [revealDelay]="80">
            <div class="owner-card">
              <div class="fw-bold mb-1 fs-5">Hai un'attivita'?</div>
              <p class="fs-7 opacity-75 mb-3">Crea la scheda gratis, scegli un piano e pubblica il tuo sito con dominio dedicato.</p>
              <div class="d-flex flex-wrap gap-2">
                <a routerLink="/registrati" class="btn btn-accent">Registrati gratis</a>
                <a routerLink="/prezzi" class="btn btn-outline-light btn-sm">Scegli il piano</a>
              </div>
              <div class="stat-row" *ngIf="data?.stats">
                <div class="stat"><strong>{{ data.stats.businesses || 0 }}</strong><span>attivita'</span></div>
                <div class="stat"><strong>{{ data.stats.categories || 0 }}</strong><span>categorie</span></div>
                <div class="stat"><strong>24/7</strong><span>online</span></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <div class="container search-lift">
      <form class="searchbox d-flex flex-column flex-md-row align-items-stretch gap-2 gap-md-0" (ngSubmit)="go()">
        <div class="field flex-grow-1">
          <lucide-icon name="search" class="text-muted" [size]="18"></lucide-icon>
          <input class="form-control" name="q" [(ngModel)]="q" placeholder="Cosa cerchi? pizzeria, dentista, idraulico..." aria-label="Cosa">
        </div>
        <div class="field flex-grow-1">
          <lucide-icon name="map-pin" class="text-muted" [size]="18"></lucide-icon>
          <input class="form-control" name="where" [(ngModel)]="where" placeholder="Dove? es. Catania" aria-label="Dove" list="places" (input)="suggest()">
          <datalist id="places"><option *ngFor="let p of places" [value]="p.slug">{{ p.name }} ({{ p.province }})</option></datalist>
        </div>
        <button class="btn btn-warning" type="submit">Cerca adesso</button>
      </form>
    </div>
  </div>

  <div class="container home-status" *ngIf="(loading && !data) || error">
    <ins-spinner *ngIf="loading && !data"></ins-spinner>
    <div class="alert alert-warning d-flex flex-wrap align-items-center justify-content-between gap-2" *ngIf="error" role="alert">
      <span>{{ error }}</span>
      <button type="button" class="btn btn-sm btn-outline-dark" (click)="loadHome()" [disabled]="loading">Riprova</button>
    </div>
  </div>

  <section class="sec-band how tone-accent" insReveal>
    <div class="container">
      <div class="sec-head how-head">
        <span class="how-eyebrow">
          <lucide-icon name="sparkles" [size]="13"></lucide-icon>
          In 3 passi
        </span>
        <h2 class="sec-title">Come funziona</h2>
        <p class="how-lead">Dalla ricerca al contatto in pochi secondi: trova l'attivita' giusta e scrivile subito.</p>
      </div>
      <div class="how-track">
        <div insReveal="up" [revealDelay]="40">
          <div class="step step-1">
            <div class="step-top">
              <span class="ico" aria-hidden="true"><lucide-icon name="search" [size]="22"></lucide-icon></span>
              <span class="n">01</span>
            </div>
            <h3 class="step-title">Cerca</h3>
            <p>Testo, categoria o zona: trova chi c'e' vicino a te tra migliaia di attivita' locali.</p>
            <span class="step-chip"><lucide-icon name="map-pin" [size]="12"></lucide-icon> Vicino a te</span>
          </div>
        </div>
        <div insReveal="up" [revealDelay]="120">
          <div class="step step-2">
            <div class="step-top">
              <span class="ico" aria-hidden="true"><lucide-icon name="book-open" [size]="22"></lucide-icon></span>
              <span class="n">02</span>
            </div>
            <h3 class="step-title">Consulta</h3>
            <p>Orari, contatti, galleria, servizi e recensioni verificate sulla scheda completa.</p>
            <span class="step-chip"><lucide-icon name="star" [size]="12"></lucide-icon> Info verificate</span>
          </div>
        </div>
        <div insReveal="up" [revealDelay]="200">
          <div class="step step-3">
            <div class="step-top">
              <span class="ico" aria-hidden="true"><lucide-icon name="message-circle" [size]="22"></lucide-icon></span>
              <span class="n">03</span>
            </div>
            <h3 class="step-title">Contatta</h3>
            <p>Telefono, WhatsApp, messaggio o prenotazione direttamente dalla scheda attivita'.</p>
            <span class="step-chip"><lucide-icon name="zap" [size]="12"></lucide-icon> Risposta rapida</span>
          </div>
        </div>
      </div>
    </div>
  </section>

  <section class="sec-band tone-night cta-band" insReveal="scale">
    <div class="container d-lg-flex align-items-center justify-content-between gap-4">
      <div>
        <h2 class="sec-title">Hai un'attivita'? Mettila sulla mappa.</h2>
        <p class="mb-0 opacity-75">Scheda gratuita, poi sito web professionale con il tuo dominio quando vuoi.</p>
      </div>
      <div class="mt-3 mt-lg-0 d-flex flex-wrap gap-2">
        <a routerLink="/registrati" class="btn btn-light">Inizia gratis</a>
        <a routerLink="/prezzi" class="btn btn-outline-light">Vedi i piani</a>
      </div>
    </div>
  </section>

  <section class="sec-band tone-white" *ngIf="data?.categories?.length" insReveal>
    <div class="container">
      <div class="sec-head">
        <h2 class="sec-title">Categorie in primo piano</h2>
        <div class="d-flex align-items-center gap-2">
          <div class="cat-nav">
            <button type="button" (click)="scrollCats(-1)" aria-label="Categorie precedenti"><lucide-icon name="chevron-left" [size]="18"></lucide-icon></button>
            <button type="button" (click)="scrollCats(1)" aria-label="Categorie successive"><lucide-icon name="chevron-right" [size]="18"></lucide-icon></button>
          </div>
          <a routerLink="/categorie" class="sec-link d-none d-sm-inline">Tutte le categorie</a>
        </div>
      </div>
      <div class="cat-carousel">
        <div class="cat-track" #catTrack>
          <div class="cat-slide" *ngFor="let c of data.categories; let i = index" insReveal="up" [revealDelay]="i * 60">
            <a class="cat-card" [routerLink]="['/categorie', c.slug]">
              <div class="thumb">
                <img *ngIf="c.image_url" [src]="c.image_url" [alt]="c.name" loading="lazy">
                <span class="ic-fallback" *ngIf="!c.image_url"><lucide-icon [name]="c.icon || 'store'" [size]="32"></lucide-icon></span>
              </div>
              <div class="body">
                <span class="ic"><lucide-icon [name]="c.icon || 'store'" [size]="18"></lucide-icon></span>
                <span>
                  <span class="fw-semibold d-block">{{ c.name }}</span>
                  <span class="fs-7 text-muted">{{ c.businesses_count }} attivita'</span>
                </span>
              </div>
            </a>
          </div>
        </div>
      </div>
      <div class="text-center mt-1 d-sm-none"><a routerLink="/categorie" class="sec-link">Tutte le categorie</a></div>
    </div>
  </section>

  <section class="sec-band tone-accent" *ngIf="data?.featured?.length" insReveal>
    <div class="container">
      <div class="sec-head">
        <h2 class="sec-title">In evidenza</h2>
        <div class="feat-nav" *ngIf="data.featured.length > 1">
          <button type="button" (click)="scrollFeat(-1)" aria-label="Attivita' precedenti"><lucide-icon name="chevron-left" [size]="18"></lucide-icon></button>
          <button type="button" (click)="scrollFeat(1)" aria-label="Attivita' successive"><lucide-icon name="chevron-right" [size]="18"></lucide-icon></button>
        </div>
      </div>
      <div class="feat-carousel">
        <div class="feat-track" #featTrack>
          <div class="feat-slide" *ngFor="let b of data.featured; let i = index" insReveal="up" [revealDelay]="i * 55">
            <ins-business-card [b]="b"></ins-business-card>
          </div>
        </div>
      </div>
    </div>
  </section>

  <section class="sec-band tone-night" *ngIf="data?.recent?.length" insReveal>
    <div class="container">
      <div class="sec-head"><h2 class="sec-title">Appena arrivate</h2></div>
      <div class="row g-3"><div class="col-sm-6 col-lg-3" *ngFor="let b of data.recent | slice:0:8; let i = index" insReveal="up" [revealDelay]="i * 55"><ins-business-card [b]="b"></ins-business-card></div></div>
    </div>
  </section>

  <section class="sec-band tone-white" *ngIf="data?.top_rated?.length" insReveal>
    <div class="container">
      <div class="sec-head"><h2 class="sec-title">Le piu' apprezzate</h2></div>
      <div class="row g-3"><div class="col-sm-6 col-lg-3" *ngFor="let b of data.top_rated | slice:0:4; let i = index" insReveal="up" [revealDelay]="i * 70"><ins-business-card [b]="b"></ins-business-card></div></div>
    </div>
  </section>
  </div>`,
})
export class HomeComponent implements OnInit {
  @ViewChild('catTrack') catTrack?: ElementRef<HTMLElement>;
  @ViewChild('featTrack') featTrack?: ElementRef<HTMLElement>;
  data: any; error = ''; loading = false; q = ''; where = ''; places: any[] = [];
  constructor(private api: ApiService, private router: Router, private seo: SeoService, private settings: SiteSettings) {}
  scrollCats(dir: number) {
    const el = this.catTrack?.nativeElement;
    if (!el) { return; }
    const slide = el.querySelector('.cat-slide') as HTMLElement | null;
    const step = slide ? slide.offsetWidth + 16 : Math.max(240, el.clientWidth * 0.75);
    el.scrollBy({ left: dir * step, behavior: 'smooth' });
  }
  scrollFeat(dir: number) {
    const el = this.featTrack?.nativeElement;
    if (!el) { return; }
    const slide = el.querySelector('.feat-slide') as HTMLElement | null;
    const step = slide ? slide.offsetWidth + 16 : Math.max(260, el.clientWidth * 0.75);
    el.scrollBy({ left: dir * step, behavior: 'smooth' });
  }
  ngOnInit() {
    const s = this.settings, name = s.get<string>('site.name', 'BizWeek');
    const sameAs = ['facebook', 'instagram', 'linkedin', 'x', 'youtube', 'tiktok'].map(k => s.get<string>('social.' + k)).filter(Boolean);
    const base = (s.get<string>('seo.canonical_base') || environment.siteUrl || '').replace(/\/$/, '');
    const schemaType = s.get<string>('seo.schema_org_type', 'Organization') || 'Organization';
    const org: any = { '@context': 'https://schema.org', '@type': schemaType, name: s.get('company.legal_name', name), url: base || environment.siteUrl };
    if (s.get('brand.logo')) { org.logo = s.get('brand.logo'); }
    if (s.get('site.support_email')) { org.email = s.get('site.support_email'); }
    if (s.get('site.support_phone')) { org.telephone = s.get('site.support_phone'); }
    if (s.get('company.vat_number')) { org.vatID = s.get('company.vat_number'); }
    if (s.get('company.address')) {
      org.address = {
        '@type': 'PostalAddress',
        streetAddress: s.get('company.address'),
        postalCode: s.get('company.postal_code'),
        addressLocality: s.get('company.city'),
        addressRegion: s.get('company.province'),
        addressCountry: 'IT',
      };
    }
    if (sameAs.length) { org.sameAs = sameAs; }
    const extraRaw = s.get<string>('seo.schema_org_extra');
    if (extraRaw) {
      try {
        const extra = JSON.parse(extraRaw);
        if (extra && typeof extra === 'object' && !Array.isArray(extra)) { Object.assign(org, extra); }
      } catch { /* ignore invalid JSON from settings */ }
    }
    this.seo.set({
      title: s.get('seo.home_title', name + ' - Scopri le migliori attivita\' vicino a te'),
      description: s.get('seo.default_description', 'Cerca ristoranti, professionisti, negozi e servizi vicino a te: orari, contatti, recensioni e siti web.'),
      path: '/',
      jsonLd: org,
    });
    this.loadHome();
  }
  loadHome() {
    this.loading = true;
    this.error = '';
    this.api.get('/public/home').subscribe({
      next: d => { this.data = d; this.loading = false; this.error = ''; },
      error: () => { this.loading = false; this.error = 'Impossibile caricare i contenuti. Controlla la connessione e riprova.'; },
    });
  }
  suggest() {
    if (this.where.length < 2) { return; }
    this.api.get<any>('/public/search/suggest', { q: this.where }).subscribe(d => this.places = d.places || []);
  }
  go() { this.router.navigate(['/cerca'], { queryParams: { q: this.q || null, where: this.where || null } }); }
}
