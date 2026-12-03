-- ---------------------------------------------------------------------
-- 10. DATI DI CONFIGURAZIONE INIZIALE (ruoli, piani, catalogo funzionalita')
--     Non sono dati fittizi: sono la configurazione di base modificabile dal backoffice.
-- ---------------------------------------------------------------------
INSERT INTO roles (name, scope, label, is_system, created_at) VALUES
 ('super_admin','platform','Super Admin',1,NOW()),
 ('admin','platform','Amministratore',1,NOW()),
 ('business_owner','business','Titolare attivita',1,NOW()),
 ('business_editor','business','Editor attivita',1,NOW());

INSERT INTO subscription_plans (code, name, rank_level, is_default, sort_order, created_at) VALUES
 ('FREE','Free',0,1,1,NOW()), ('BUSINESS','Business',1,0,2,NOW()),
 ('PREMIUM','Premium',2,0,3,NOW()), ('PRO','Pro',3,0,4,NOW());

INSERT INTO features (code, name, type, group_name, sort_order, created_at) VALUES
 ('listing.full_profile','Scheda completa','boolean','listing',1,NOW()),
 ('listing.locations.max','Numero sedi','limit','listing',2,NOW()),
 ('gallery.max_images','Foto in galleria','limit','media',3,NOW()),
 ('media.videos.max','Video','limit','media',4,NOW()),
 ('catalog.items.max','Servizi e prodotti','limit','listing',5,NOW()),
 ('reviews.reply','Risposta alle recensioni','boolean','reviews',6,NOW()),
 ('stats.level','Livello statistiche','enum','stats',7,NOW()),
 ('search.boost','Priorita nei risultati','limit','visibility',8,NOW()),
 ('builder.enabled','Website Builder','boolean','builder',9,NOW()),
 ('builder.templates.premium','Template professionali','boolean','builder',10,NOW()),
 ('builder.pages.max','Pagine del sito','limit','builder',11,NOW()),
 ('builder.versions.max','Versioni conservate','limit','builder',12,NOW()),
 ('domain.custom','Dominio personalizzato','boolean','builder',13,NOW()),
 ('seo.advanced','SEO avanzato','boolean','seo',14,NOW()),
 ('promo.tools','Strumenti promozionali','boolean','visibility',15,NOW()),
 ('team.members.max','Utenti collegati','limit','team',16,NOW()),
 ('branding.remove','Rimozione badge piattaforma','boolean','builder',17,NOW());

-- matrice piano x funzionalita' (valori iniziali proposti, modificabili da backoffice)
INSERT INTO plan_features (plan_id, feature_id, value_bool, value_int, value_string)
SELECT p.id, f.id,
  CASE WHEN f.type = 'boolean' THEN
    CASE f.code
      WHEN 'listing.full_profile'      THEN p.code <> 'FREE'
      WHEN 'reviews.reply'             THEN p.code <> 'FREE'
      WHEN 'builder.enabled'           THEN p.code IN ('PREMIUM','PRO')
      WHEN 'builder.templates.premium' THEN p.code IN ('PREMIUM','PRO')
      WHEN 'domain.custom'             THEN p.code IN ('PREMIUM','PRO')
      WHEN 'seo.advanced'              THEN p.code IN ('PREMIUM','PRO')
      WHEN 'promo.tools'               THEN p.code = 'PRO'
      WHEN 'branding.remove'           THEN p.code = 'PRO'
    END END,
  CASE WHEN f.type = 'limit' THEN
    CASE f.code
      WHEN 'listing.locations.max' THEN ELT(p.rank_level + 1, 1, 2, 5, -1)
      WHEN 'gallery.max_images'    THEN ELT(p.rank_level + 1, 5, 30, 100, 500)
      WHEN 'media.videos.max'      THEN ELT(p.rank_level + 1, 0, 2, 10, -1)
      WHEN 'catalog.items.max'     THEN ELT(p.rank_level + 1, 5, 50, 200, -1)
      WHEN 'search.boost'          THEN ELT(p.rank_level + 1, 0, 1, 2, 3)
      WHEN 'builder.pages.max'     THEN ELT(p.rank_level + 1, 0, 0, 10, 50)
      WHEN 'builder.versions.max'  THEN ELT(p.rank_level + 1, 0, 0, 20, 100)
      WHEN 'team.members.max'      THEN ELT(p.rank_level + 1, 1, 2, 5, 20)
      WHEN 'account.businesses.max' THEN 1
    END END,
  CASE WHEN f.code = 'stats.level' THEN ELT(p.rank_level + 1, 'none', 'basic', 'advanced', 'advanced') END
FROM subscription_plans p CROSS JOIN features f
WHERE NOT EXISTS (SELECT 1 FROM plan_features pf WHERE pf.plan_id = p.id AND pf.feature_id = f.id);
