import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { adminGuard, authGuard, businessGuard, customerGuard, sectionGuard } from './core/guards';

const pub = () => import('./pages/public/catalog.component');
const auth = () => import('./pages/public/auth-pages.component');
const errors = () => import('./pages/errors/error-pages.component');

const routes: Routes = [
  // ---------- editor del sito (a tutto schermo)
  { path: 'builder/:siteId/:pageId', canActivate: [businessGuard], loadComponent: () => import('./pages/builder/builder.component').then(m => m.BuilderComponent), title: 'Editor sito | BizWeek' },

  // Errori area (fuori dallo shell: evita conflitti di render con la sidebar)
  { path: 'area/errore/:code', canActivate: [authGuard], loadComponent: () => errors().then(m => m.ErrorPageComponent), data: { variant: 'area' }, title: 'Errore | Area' },

  // ---------- area aziendale
  {
    path: 'area', loadComponent: () => import('./layout/area-shell.component').then(m => m.AreaShellComponent), canActivate: [authGuard],
    children: [
      { path: 'sicurezza', loadComponent: () => import('./pages/area/security.component').then(m => m.AreaSecurityComponent), title: 'Sicurezza account | BizWeek' },
      { path: 'nuova-attivita', loadComponent: () => import('./pages/area/new-business.component').then(m => m.NewBusinessComponent), title: 'Nuova attivita\' | BizWeek' },
      { path: 'cliente', canActivate: [customerGuard], children: [
        { path: '', pathMatch: 'full', loadComponent: () => import('./pages/area/customer-area.component').then(m => m.CustomerAreaComponent), data: { section: 'dashboard' }, title: 'Dashboard cliente | BizWeek' },
        { path: 'schede-seguite', loadComponent: () => import('./pages/area/customer-area.component').then(m => m.CustomerAreaComponent), data: { section: 'followed' }, title: 'Schede attività seguite | BizWeek' },
        { path: 'ordini', loadComponent: () => import('./pages/area/customer-area.component').then(m => m.CustomerAreaComponent), data: { section: 'orders' }, title: 'Ordini | BizWeek' },
        { path: 'messaggi', loadComponent: () => import('./pages/area/customer-area.component').then(m => m.CustomerAreaComponent), data: { section: 'messages' }, title: 'Messaggi | BizWeek' },
        { path: 'coupon', loadComponent: () => import('./pages/area/customer-area.component').then(m => m.CustomerAreaComponent), data: { section: 'coupons' }, title: 'Coupon | BizWeek' },
      ] },
      { path: 'statistiche-utente', loadComponent: () => import('./pages/area/owner-area.component').then(m => m.OwnerAreaComponent), data: { section: 'stats' }, title: 'Statistiche utente | BizWeek' },
      { path: 'analytics-utente', loadComponent: () => import('./pages/area/owner-area.component').then(m => m.OwnerAreaComponent), data: { section: 'analytics' }, title: 'Analytics utente | BizWeek' },
      { path: '', children: [
        { path: '', pathMatch: 'full', loadComponent: () => import('./pages/area/dashboard.component').then(m => m.AreaDashboardComponent), title: 'Dashboard | BizWeek' },
        { path: '', canActivate: [businessGuard], children: [
          { path: 'scheda', loadComponent: () => import('./pages/area/profile.component').then(m => m.AreaProfileComponent), title: 'Scheda | BizWeek' },
          { path: 'contatti-orari', loadComponent: () => import('./pages/area/contacts.component').then(m => m.AreaContactsComponent), title: 'Contatti e orari | BizWeek' },
          { path: 'sedi', loadComponent: () => import('./pages/area/locations.component').then(m => m.AreaLocationsComponent), title: 'Sedi | BizWeek' },
          { path: 'catalogo', loadComponent: () => import('./pages/area/catalog.component').then(m => m.AreaCatalogComponent), title: 'Servizi e prodotti | BizWeek' },
          { path: 'media', loadComponent: () => import('./pages/area/media.component').then(m => m.AreaMediaComponent), title: 'Foto e video | BizWeek' },
          { path: 'recensioni', loadComponent: () => import('./pages/area/reviews.component').then(m => m.AreaReviewsComponent), title: 'Recensioni | BizWeek' },
          { path: 'statistiche', loadComponent: () => import('./pages/area/stats.component').then(m => m.StatsComponent), title: 'Statistiche | BizWeek' },
          { path: 'team', loadComponent: () => import('./pages/area/team.component').then(m => m.AreaTeamComponent), title: 'Team | BizWeek' },
          { path: 'abbonamento', loadComponent: () => import('./pages/area/subscription.component').then(m => m.AreaSubscriptionComponent), title: 'Abbonamento | BizWeek' },
          { path: 'sito', loadComponent: () => import('./pages/site/site.component').then(m => m.SiteComponent), title: 'Sito web | BizWeek' },
          { path: 'sito/:tab', loadComponent: () => import('./pages/site/site.component').then(m => m.SiteComponent), title: 'Sito web | BizWeek' },
        ] },
      ] },
      { path: '**', redirectTo: '/area/errore/404' },
    ],
  },

  // Login console (alias accettazione specifica): stesso form pubblico
  { path: 'admin/login', redirectTo: '/accedi', pathMatch: 'full' },

  // ---------- amministrazione (allineata a bizweek)
  {
    path: 'admin', loadComponent: () => import('./layout/admin-shell.component').then(m => m.AdminShellComponent), canActivate: [adminGuard],
    children: [
      { path: 'errore/:code', loadComponent: () => errors().then(m => m.ErrorPageComponent), data: { variant: 'panel' }, title: 'Errore | Admin' },
      { path: '', canActivate: [sectionGuard], data: { perm: 'admin.dashboard.view' }, loadComponent: () => import('./pages/admin/admin-main.component').then(m => m.AdminDashboardComponent), title: 'Admin | BizWeek' },
      { path: 'attivita', canActivate: [sectionGuard], data: { perm: 'admin.businesses.manage' }, loadComponent: () => import('./pages/admin/admin-main.component').then(m => m.AdminBusinessesComponent), title: 'Attivita\' | Admin' },
      { path: 'moderazione', pathMatch: 'full', redirectTo: 'moderazione/recensioni' },
      { path: 'moderazione/segnalazioni', pathMatch: 'full', redirectTo: 'moderazione/ticket' },
      { path: 'moderazione/recensioni', canActivate: [sectionGuard], loadComponent: () => import('./pages/admin/admin-main.component').then(m => m.AdminModerationComponent), data: { mode: 'reviews', perm: 'admin.moderation.manage' }, title: 'Recensioni | Admin' },
      { path: 'moderazione/ticket', canActivate: [sectionGuard], loadComponent: () => import('./pages/admin/admin-main.component').then(m => m.AdminModerationComponent), data: { mode: 'reports', perm: 'admin.moderation.manage' }, title: 'Ticket | Admin' },
      { path: 'siti', canActivate: [sectionGuard], data: { perm: 'admin.content.manage' }, loadComponent: () => import('./pages/admin/admin-main.component').then(m => m.AdminWebsitesComponent), title: 'Siti | Admin' },
      { path: 'categorie', canActivate: [sectionGuard], loadComponent: () => import('./pages/admin/admin-data.component').then(m => m.AdminArchiveComponent), data: { resource: 'categories', perm: 'admin.catalog.manage' }, title: 'Categorie | Admin' },
      { path: 'archivi/tags', pathMatch: 'full', redirectTo: 'categorie' },
      { path: 'archivi/:resource', canActivate: [sectionGuard], data: { perm: ['admin.content.manage', 'admin.billing.manage', 'admin.catalog.manage'] }, loadComponent: () => import('./pages/admin/admin-data.component').then(m => m.AdminArchiveComponent), title: 'Archivi | Admin' },
      { path: 'piani', canActivate: [sectionGuard], data: { perm: ['admin.plans.manage', 'admin.billing.manage'] }, loadComponent: () => import('./pages/admin/admin-plans.component').then(m => m.AdminPlansComponent), title: 'Piani | Admin' },
      { path: 'abbonamenti', canActivate: [sectionGuard], loadComponent: () => import('./pages/admin/admin-data.component').then(m => m.AdminBillingComponent), data: { mode: 'sub', perm: 'admin.billing.manage' }, title: 'Abbonamenti | Admin' },
      { path: 'pagamenti', pathMatch: 'full', redirectTo: 'abbonamenti' },
      { path: 'statistiche', canActivate: [sectionGuard], data: { perm: 'admin.dashboard.view' }, loadComponent: () => import('./pages/admin/admin-insights.component').then(m => m.AdminStatsComponent), title: 'Statistiche | Admin' },
      { path: 'analytics', canActivate: [sectionGuard], data: { perm: ['admin.dashboard.view', 'admin.audit.view'] }, loadComponent: () => import('./pages/admin/admin-insights.component').then(m => m.AdminAnalyticsComponent), title: 'Analytics | Admin' },
      { path: 'fatture', pathMatch: 'full', redirectTo: 'abbonamenti' },
      { path: 'utenti', canActivate: [sectionGuard], data: { perm: 'admin.users.manage' }, loadComponent: () => import('./pages/admin/admin-data.component').then(m => m.AdminUsersComponent), title: 'Utenti | Admin' },
      { path: 'edit-home', canActivate: [sectionGuard], data: { perm: 'admin.settings.manage' }, loadComponent: () => import('./pages/admin/admin-edit-home.component').then(m => m.AdminEditHomeComponent), title: 'Edit home | Admin' },
      { path: 'impostazioni', canActivate: [sectionGuard], data: { perm: ['admin.settings.manage', 'admin.roles.manage'] }, loadComponent: () => import('./pages/admin/admin-settings.component').then(m => m.AdminSettingsComponent), title: 'Impostazioni | Admin' },
      { path: 'audit', canActivate: [sectionGuard], data: { perm: 'admin.audit.view' }, loadComponent: () => import('./pages/admin/admin-data.component').then(m => m.AdminAuditComponent), title: 'Registro | Admin' },
      { path: '**', loadComponent: () => errors().then(m => m.ErrorPageComponent), data: { code: 404, variant: 'panel' }, title: 'Pagina non trovata | Admin' },
    ],
  },

  // ---------- portale pubblico
  {
    path: '', loadComponent: () => import('./layout/public-shell.component').then(m => m.PublicShellComponent),
    children: [
      { path: '', pathMatch: 'full', loadComponent: () => import('./pages/public/home.component').then(m => m.HomeComponent), title: 'Home | BizWeek' },
      { path: 'cerca', loadComponent: () => import('./pages/public/search.component').then(m => m.SearchComponent), title: 'Cerca attivita\' | BizWeek' },
      { path: 'categorie', loadComponent: () => pub().then(m => m.CategoriesComponent), title: 'Categorie | BizWeek' },
      { path: 'categorie/:slug', loadComponent: () => pub().then(m => m.CategoryComponent), title: 'Categoria | BizWeek' },
      { path: 'attivita', pathMatch: 'full', loadComponent: () => import('./pages/public/listings.component').then(m => m.ListingsComponent), title: "Attivita' | BizWeek" },
      { path: 'attivita/:category/:slug', loadComponent: () => import('./pages/public/business.component').then(m => m.BusinessComponent), title: 'Attivita\' | BizWeek' },
      { path: 'attivita/:slug', loadComponent: () => import('./pages/public/business.component').then(m => m.BusinessComponent), title: 'Attivita\' | BizWeek' },
      { path: 'prezzi', loadComponent: () => import('./pages/public/pricing.component').then(m => m.PricingComponent), title: 'Piani e prezzi | BizWeek' },
      { path: 'contatti', loadComponent: () => import('./pages/public/contact.component').then(m => m.ContactPageComponent), title: 'Contatti | BizWeek' },
      { path: 'faq', loadComponent: () => pub().then(m => m.CmsComponent), data: { slug: 'faq' }, title: 'FAQ | BizWeek' },
      { path: 'chi-siamo', loadComponent: () => pub().then(m => m.CmsComponent), data: { slug: 'chi-siamo' }, title: 'Chi siamo | BizWeek' },
      { path: 'privacy', loadComponent: () => pub().then(m => m.CmsComponent), data: { slug: 'privacy-policy' }, title: 'Privacy policy | BizWeek' },
      { path: 'cookie', loadComponent: () => pub().then(m => m.CmsComponent), data: { slug: 'cookie-policy' }, title: 'Cookie policy | BizWeek' },
      { path: 'termini', loadComponent: () => pub().then(m => m.CmsComponent), data: { slug: 'termini-e-condizioni' }, title: 'Termini e condizioni | BizWeek' },
      { path: 'privacy-policy', redirectTo: 'privacy', pathMatch: 'full' },
      { path: 'cookie-policy', redirectTo: 'cookie', pathMatch: 'full' },
      { path: 'terms-and-conditions', redirectTo: 'termini', pathMatch: 'full' },
      { path: 'pagine/:slug', loadComponent: () => pub().then(m => m.CmsComponent), title: 'Pagina | BizWeek' },
      { path: 'accedi', loadComponent: () => auth().then(m => m.LoginComponent), title: 'Accedi | BizWeek' },
      { path: 'registrati', loadComponent: () => auth().then(m => m.RegisterComponent), title: 'Registrati | BizWeek' },
      { path: 'password-dimenticata', loadComponent: () => auth().then(m => m.ForgotComponent), title: 'Recupera password | BizWeek' },
      { path: 'reimposta-password', loadComponent: () => auth().then(m => m.ResetComponent), title: 'Nuova password | BizWeek' },
      { path: 'verifica-email', loadComponent: () => auth().then(m => m.VerifyEmailComponent), title: 'Verifica email | BizWeek' },
      { path: 'inviti/:token', canActivate: [authGuard], loadComponent: () => import('./pages/area/new-business.component').then(m => m.InviteComponent) },
      // Pagine errore dedicate (prima del catch-all :category/:place)
      { path: 'errore/:code', loadComponent: () => errors().then(m => m.ErrorPageComponent), data: { variant: 'public' }, title: 'Errore | BizWeek' },
      { path: ':category/:place', loadComponent: () => pub().then(m => m.LandingComponent), title: 'Attivita\' locali | BizWeek' },
      { path: '**', loadComponent: () => errors().then(m => m.ErrorPageComponent), data: { code: 404, variant: 'public' }, title: 'Pagina non trovata | BizWeek' },
    ],
  },
];

@NgModule({
  imports: [RouterModule.forRoot(routes, { initialNavigation: 'enabledBlocking', scrollPositionRestoration: 'enabled', anchorScrolling: 'enabled' })],
  exports: [RouterModule],
})
export class AppRoutingModule {}
