/** Stile pannello titolare allineato alle pagine area attivita' (hero scuro + card). */
export const OWNER_PANEL_STYLES = `
  .hero {
    border-radius: 1.2rem; padding: 1.35rem 1.5rem; color: #fff;
    background: linear-gradient(135deg, #0F172A, #312E81); margin-bottom: 1rem;
  }
  .hero .eyebrow {
    text-transform: uppercase; font-size: .72rem; font-weight: 800;
    letter-spacing: .08em; opacity: .75; margin-bottom: .3rem;
  }
  .hero h1 { font-family: 'Plus Jakarta Sans', Inter, sans-serif; font-weight: 800; margin: 0 0 .3rem; font-size: 1.55rem; letter-spacing: -.03em; }
  .hero .sub { margin: 0; opacity: .8; font-size: .92rem; }
  .ecard {
    border: 1px solid #E2E8F0; border-radius: 1rem;
    box-shadow: 0 3px 14px rgba(15, 23, 42, .04); background: #fff;
  }
  .ecard .card-body, .ecard-body { padding: 1.15rem 1.25rem; }
  .ecard h2, .ecard .section-title {
    font-family: 'Plus Jakarta Sans', Inter, sans-serif;
    font-size: .95rem; font-weight: 800; letter-spacing: -.02em;
    margin: 0 0 .85rem; color: var(--brand-night, #0E1A33);
  }
  .muted { color: #64748B; }
  .tabs-bar {
    display: flex; flex-wrap: wrap; gap: .35rem;
    padding: .4rem; margin-bottom: 1rem;
    background: #F1F5F9; border: 1px solid #E2E8F0; border-radius: 1rem;
  }
  .nav-pills-soft { gap: .35rem; flex-wrap: wrap; border: 0; margin: 0; }
  .nav-pills-soft .nav-link {
    border: 0; border-radius: .75rem; font-weight: 700; font-size: .86rem;
    color: #64748B; padding: .55rem .9rem; background: transparent;
  }
  .nav-pills-soft .nav-link.active {
    background: #fff; color: var(--brand-primary, #2D46E6);
    box-shadow: 0 6px 16px rgba(15, 23, 42, .07); border: 1px solid #E2E8F0;
  }
  .stack { display: flex; flex-direction: column; gap: 1rem; }
  .stack > .ecard { margin: 0 !important; }
  .contact-row, .special-row {
    display: grid; gap: .5rem; align-items: center;
    padding: .65rem 0; border-bottom: 1px solid #F1F5F9;
  }
  .contact-row:last-of-type, .special-row:last-of-type { border-bottom: 0; }
  .contact-row {
    grid-template-columns: minmax(110px, 140px) minmax(0, 1fr) auto auto auto;
  }
  .special-row {
    grid-template-columns: minmax(130px, 1fr) auto repeat(2, 110px) minmax(0, 1fr) auto;
  }
  @media (max-width: 991.98px) {
    .contact-row, .special-row { grid-template-columns: 1fr 1fr; }
    .contact-row > :nth-child(2), .special-row > :nth-child(5) { grid-column: 1 / -1; }
  }
  .thumb {
    width: 72px; height: 72px; border-radius: 1rem; object-fit: cover;
    border: 1px solid #E2E8F0; background: #F8FAFC;
  }
  .media-thumb {
    width: 100%; height: 100%; object-fit: cover; display: block;
  }
  .media-frame {
    position: relative; background: #0F172A; overflow: hidden;
  }
  .media-frame iframe { width: 100%; height: 100%; border: 0; }
  .table-owner { font-size: .9rem; }
  .table-owner thead th {
    font-size: .72rem; text-transform: uppercase; letter-spacing: .06em;
    color: #64748B; font-weight: 700; border-bottom-width: 1px;
  }
`;

export const OWNER_HERO = `
  <div class="hero d-flex flex-wrap justify-content-between align-items-end gap-2">
    <div>
      <div class="eyebrow">Area attivita'</div>
      <h1>{{ title }}</h1>
      <p class="sub">{{ subtitle }}</p>
    </div>
    <ng-content select="[heroActions]"></ng-content>
  </div>
`;
