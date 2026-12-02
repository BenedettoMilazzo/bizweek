-- =====================================================================
--  INSEGNA (nome provvisorio) - Business Directory & Website Builder SaaS
--  Schema MySQL 8 - Fase 1 (Analisi e progettazione) - v1.0 - 30/11/2026
--  Target: MySQL 8.0.16+ (testato su MySQL 8.4.8 LTS)
--  Convenzioni Laravel 10: id BIGINT UNSIGNED AUTO_INCREMENT, created_at/updated_at,
--  deleted_at per soft delete, nomi tabelle al plurale snake_case.
--  Sintassi esclusiva MySQL 8 (non portabile 1:1 su MariaDB):
--   * collation utf8mb4_0900_ai_ci
--   * colonne POINT con SRID 4326 + SPATIAL INDEX
--   * CHECK constraint applicati (8.0.16+), REGEXP_LIKE nei CHECK
--   * colonne generate STORED per unique condizionali
--   * default su espressione per colonne JSON (8.0.13+)
-- =====================================================================
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;


-- ---------------------------------------------------------------------
-- 1. UTENTI, AUTENTICAZIONE, RUOLI E PERMESSI
-- ---------------------------------------------------------------------
CREATE TABLE users (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  uuid              CHAR(36) NOT NULL,
  first_name        VARCHAR(100) NOT NULL,
  last_name         VARCHAR(100) NOT NULL,
  email             VARCHAR(191) NOT NULL,
  email_verified_at TIMESTAMP NULL,
  password          VARCHAR(255) NOT NULL,
  phone             VARCHAR(30) NULL,
  avatar_path       VARCHAR(255) NULL,
  locale            VARCHAR(5) NOT NULL DEFAULT 'it',
  status            ENUM('active','suspended','pending') NOT NULL DEFAULT 'active',
  marketing_consent_at TIMESTAMP NULL,
  terms_accepted_at TIMESTAMP NULL,
  last_login_at     TIMESTAMP NULL,
  last_login_ip     VARBINARY(16) NULL,
  remember_token    VARCHAR(100) NULL,
  created_at        TIMESTAMP NULL,
  updated_at        TIMESTAMP NULL,
  deleted_at        TIMESTAMP NULL,
  PRIMARY KEY (id),
  UNIQUE KEY users_uuid_unique (uuid),
  UNIQUE KEY users_email_unique (email),
  KEY users_status_index (status),
  KEY users_deleted_at_index (deleted_at)
) ENGINE=InnoDB;

CREATE TABLE password_reset_tokens (
  email      VARCHAR(191) NOT NULL,
  token      VARCHAR(255) NOT NULL,
  created_at TIMESTAMP NULL,
  PRIMARY KEY (email)
) ENGINE=InnoDB;

CREATE TABLE personal_access_tokens (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tokenable_type VARCHAR(191) NOT NULL,
  tokenable_id   BIGINT UNSIGNED NOT NULL,
  name           VARCHAR(191) NOT NULL,
  token          VARCHAR(64) NOT NULL,
  abilities      TEXT NULL,
  last_used_at   TIMESTAMP NULL,
  expires_at     TIMESTAMP NULL,
  created_at     TIMESTAMP NULL,
  updated_at     TIMESTAMP NULL,
  PRIMARY KEY (id),
  UNIQUE KEY personal_access_tokens_token_unique (token),
  KEY personal_access_tokens_tokenable_index (tokenable_type, tokenable_id)
) ENGINE=InnoDB;

CREATE TABLE sessions (
  id            VARCHAR(191) NOT NULL,
  user_id       BIGINT UNSIGNED NULL,
  ip_address    VARCHAR(45) NULL,
  user_agent    TEXT NULL,
  payload       LONGTEXT NOT NULL,
  last_activity INT NOT NULL,
  PRIMARY KEY (id),
  KEY sessions_user_id_index (user_id),
  KEY sessions_last_activity_index (last_activity)
) ENGINE=InnoDB;

CREATE TABLE roles (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name        VARCHAR(64) NOT NULL COMMENT 'super_admin, admin, business_owner, business_editor',
  scope       ENUM('platform','business') NOT NULL,
  label       VARCHAR(100) NOT NULL,
  description VARCHAR(255) NULL,
  is_system   TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'ruoli di sistema non eliminabili',
  created_at  TIMESTAMP NULL,
  updated_at  TIMESTAMP NULL,
  PRIMARY KEY (id),
  UNIQUE KEY roles_name_unique (name)
) ENGINE=InnoDB;

CREATE TABLE permissions (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name        VARCHAR(100) NOT NULL COMMENT 'es. business.profile.update, admin.plans.manage',
  scope       ENUM('platform','business') NOT NULL,
  group_name  VARCHAR(64) NOT NULL,
  label       VARCHAR(150) NOT NULL,
  created_at  TIMESTAMP NULL,
  updated_at  TIMESTAMP NULL,
  PRIMARY KEY (id),
  UNIQUE KEY permissions_name_unique (name),
  KEY permissions_group_index (group_name)
) ENGINE=InnoDB;

CREATE TABLE role_permission (
  role_id       BIGINT UNSIGNED NOT NULL,
  permission_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (role_id, permission_id),
  KEY role_permission_permission_fk (permission_id),
  CONSTRAINT role_permission_role_fk FOREIGN KEY (role_id) REFERENCES roles (id) ON DELETE CASCADE,
  CONSTRAINT role_permission_permission_fk FOREIGN KEY (permission_id) REFERENCES permissions (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ruoli di piattaforma (Super Admin, Admin)
CREATE TABLE user_roles (
  user_id    BIGINT UNSIGNED NOT NULL,
  role_id    BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP NULL,
  PRIMARY KEY (user_id, role_id),
  KEY user_roles_role_fk (role_id),
  CONSTRAINT user_roles_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT user_roles_role_fk FOREIGN KEY (role_id) REFERENCES roles (id) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 2. GEOGRAFIA (ISTAT)
-- ---------------------------------------------------------------------
CREATE TABLE regions (
  id         SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  istat_code CHAR(2) NOT NULL,
  name       VARCHAR(100) NOT NULL,
  slug       VARCHAR(120) NOT NULL,
  created_at TIMESTAMP NULL,
  updated_at TIMESTAMP NULL,
  PRIMARY KEY (id),
  UNIQUE KEY regions_istat_unique (istat_code),
  UNIQUE KEY regions_slug_unique (slug)
) ENGINE=InnoDB;

CREATE TABLE provinces (
  id         SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  region_id  SMALLINT UNSIGNED NOT NULL,
  istat_code CHAR(3) NOT NULL,
  name       VARCHAR(100) NOT NULL,
  slug       VARCHAR(120) NOT NULL,
  abbreviation CHAR(2) NOT NULL COMMENT 'sigla, es. CT',
  created_at TIMESTAMP NULL,
  updated_at TIMESTAMP NULL,
  PRIMARY KEY (id),
  UNIQUE KEY provinces_istat_unique (istat_code),
  UNIQUE KEY provinces_slug_unique (slug),
  UNIQUE KEY provinces_abbreviation_unique (abbreviation),
  KEY provinces_region_fk (region_id),
  CONSTRAINT provinces_region_fk FOREIGN KEY (region_id) REFERENCES regions (id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE municipalities (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  province_id    SMALLINT UNSIGNED NOT NULL,
  istat_code     CHAR(6) NOT NULL,
  cadastral_code CHAR(4) NULL COMMENT 'codice Belfiore',
  name           VARCHAR(150) NOT NULL,
  slug           VARCHAR(170) NOT NULL,
  latitude       DECIMAL(10,7) NULL,
  longitude      DECIMAL(10,7) NULL,
  population     INT UNSIGNED NULL,
  created_at     TIMESTAMP NULL,
  updated_at     TIMESTAMP NULL,
  PRIMARY KEY (id),
  UNIQUE KEY municipalities_istat_unique (istat_code),
  UNIQUE KEY municipalities_slug_unique (slug),
  KEY municipalities_province_fk (province_id),
  KEY municipalities_name_index (name),
  CONSTRAINT municipalities_province_fk FOREIGN KEY (province_id) REFERENCES provinces (id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE postal_codes (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
  municipality_id INT UNSIGNED NOT NULL,
  code            CHAR(5) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY postal_codes_municipality_code_unique (municipality_id, code),
  KEY postal_codes_code_index (code),
  CONSTRAINT postal_codes_municipality_fk FOREIGN KEY (municipality_id) REFERENCES municipalities (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 3. CLASSIFICATORE: CATEGORIE, TAG, ATTRIBUTI
-- ---------------------------------------------------------------------
CREATE TABLE categories (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  parent_id       BIGINT UNSIGNED NULL,
  name            VARCHAR(150) NOT NULL,
  slug            VARCHAR(170) NOT NULL,
  path            VARCHAR(500) NOT NULL COMMENT 'materialized path es. /3/17/',
  depth           TINYINT UNSIGNED NOT NULL DEFAULT 0,
  icon            VARCHAR(64) NULL COMMENT 'nome icona Lucide',
  description     TEXT NULL,
  seo_title       VARCHAR(70) NULL,
  seo_description VARCHAR(170) NULL,
  sort_order      INT NOT NULL DEFAULT 0,
  is_active       TINYINT(1) NOT NULL DEFAULT 1,
  businesses_count INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'contatore cache ricalcolato da job',
  created_at      TIMESTAMP NULL,
  updated_at      TIMESTAMP NULL,
  deleted_at      TIMESTAMP NULL,
  PRIMARY KEY (id),
  UNIQUE KEY categories_slug_unique (slug),
  KEY categories_parent_sort_index (parent_id, sort_order),
  KEY categories_path_index (path(191)),
  KEY categories_deleted_at_index (deleted_at),
  CONSTRAINT categories_parent_fk FOREIGN KEY (parent_id) REFERENCES categories (id) ON DELETE RESTRICT,
  CONSTRAINT categories_depth_chk CHECK (depth <= 4)
) ENGINE=InnoDB;

CREATE TABLE tags (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name       VARCHAR(100) NOT NULL,
  slug       VARCHAR(120) NOT NULL,
  is_approved TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NULL,
  updated_at TIMESTAMP NULL,
  PRIMARY KEY (id),
  UNIQUE KEY tags_slug_unique (slug)
) ENGINE=InnoDB;

CREATE TABLE attributes (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  code           VARCHAR(64) NOT NULL COMMENT 'es. parking, pet_friendly, wifi',
  label          VARCHAR(150) NOT NULL,
  type           ENUM('boolean','number','text','select','multiselect') NOT NULL,
  options        JSON NULL COMMENT 'valori ammessi per select/multiselect',
  unit           VARCHAR(20) NULL,
  icon           VARCHAR(64) NULL,
  is_filterable  TINYINT(1) NOT NULL DEFAULT 0,
  sort_order     INT NOT NULL DEFAULT 0,
  created_at     TIMESTAMP NULL,
  updated_at     TIMESTAMP NULL,
  PRIMARY KEY (id),
  UNIQUE KEY attributes_code_unique (code)
) ENGINE=InnoDB;

CREATE TABLE category_attributes (
  category_id  BIGINT UNSIGNED NOT NULL,
  attribute_id BIGINT UNSIGNED NOT NULL,
  is_required  TINYINT(1) NOT NULL DEFAULT 0,
  sort_order   INT NOT NULL DEFAULT 0,
  PRIMARY KEY (category_id, attribute_id),
  KEY category_attributes_attribute_fk (attribute_id),
  CONSTRAINT category_attributes_category_fk FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE CASCADE,
  CONSTRAINT category_attributes_attribute_fk FOREIGN KEY (attribute_id) REFERENCES attributes (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 4. ATTIVITA' (FONTE UNICA DI VERITA')
-- ---------------------------------------------------------------------
CREATE TABLE businesses (
  id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  uuid               CHAR(36) NOT NULL,
  name               VARCHAR(191) NOT NULL,
  slug               VARCHAR(191) NOT NULL COMMENT 'nome-attivita-citta, univoco',
  short_description  VARCHAR(300) NULL,
  description        TEXT NULL COMMENT 'rich text sanificato (whitelist)',
  legal_name         VARCHAR(191) NULL,
  vat_number         VARCHAR(20) NULL,
  tax_code           VARCHAR(20) NULL,
  rea_number         VARCHAR(30) NULL,
  sdi_code           CHAR(7) NULL,
  pec_email          VARCHAR(191) NULL,
  founded_year       SMALLINT UNSIGNED NULL,
  logo_media_id      BIGINT UNSIGNED NULL,
  cover_media_id     BIGINT UNSIGNED NULL,
  status             ENUM('draft','pending_review','published','suspended','rejected') NOT NULL DEFAULT 'draft',
  status_reason      VARCHAR(255) NULL,
  is_verified        TINYINT(1) NOT NULL DEFAULT 0,
  verified_at        TIMESTAMP NULL,
  published_at       TIMESTAMP NULL,
  seo_title          VARCHAR(70) NULL,
  seo_description    VARCHAR(170) NULL,
  seo_noindex        TINYINT(1) NOT NULL DEFAULT 0,
  og_title           VARCHAR(120) NULL,
  og_description     VARCHAR(300) NULL,
  twitter_title      VARCHAR(120) NULL,
  twitter_description VARCHAR(300) NULL,
  rating_avg         DECIMAL(3,2) NOT NULL DEFAULT 0.00 COMMENT 'aggregato cache da business_reviews',
  reviews_count      INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'aggregato cache',
  popularity_score   INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'aggregato cache (visite 30gg)',
  settings           JSON NULL COMMENT 'preferenze UI/pubblicazione, mai dati anagrafici',
  created_by         BIGINT UNSIGNED NULL,
  created_at         TIMESTAMP NULL,
  updated_at         TIMESTAMP NULL,
  deleted_at         TIMESTAMP NULL,
  PRIMARY KEY (id),
  UNIQUE KEY businesses_uuid_unique (uuid),
  UNIQUE KEY businesses_slug_unique (slug),
  KEY businesses_status_published_index (status, published_at),
  KEY businesses_rating_index (status, rating_avg),
  KEY businesses_popularity_index (status, popularity_score),
  KEY businesses_vat_index (vat_number),
  KEY businesses_deleted_at_index (deleted_at),
  KEY businesses_created_by_fk (created_by),
  FULLTEXT KEY businesses_fulltext (name, short_description, description),
  CONSTRAINT businesses_created_by_fk FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE business_users (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  business_id BIGINT UNSIGNED NOT NULL,
  user_id     BIGINT UNSIGNED NOT NULL,
  role_id     BIGINT UNSIGNED NOT NULL COMMENT 'business_owner | business_editor',
  extra_permissions JSON NULL COMMENT 'override granulari: {"grant":[...],"deny":[...]}',
  invited_by  BIGINT UNSIGNED NULL,
  accepted_at TIMESTAMP NULL,
  created_at  TIMESTAMP NULL,
  updated_at  TIMESTAMP NULL,
  PRIMARY KEY (id),
  UNIQUE KEY business_users_business_user_unique (business_id, user_id),
  KEY business_users_user_fk (user_id),
  KEY business_users_role_fk (role_id),
  KEY business_users_invited_by_fk (invited_by),
  CONSTRAINT business_users_business_fk FOREIGN KEY (business_id) REFERENCES businesses (id) ON DELETE CASCADE,
  CONSTRAINT business_users_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT business_users_role_fk FOREIGN KEY (role_id) REFERENCES roles (id) ON DELETE RESTRICT,
  CONSTRAINT business_users_invited_by_fk FOREIGN KEY (invited_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE business_invitations (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  business_id BIGINT UNSIGNED NOT NULL,
  email       VARCHAR(191) NOT NULL,
  role_id     BIGINT UNSIGNED NOT NULL,
  token_hash  CHAR(64) NOT NULL,
  invited_by  BIGINT UNSIGNED NULL,
  expires_at  TIMESTAMP NOT NULL,
  accepted_at TIMESTAMP NULL,
  created_at  TIMESTAMP NULL,
  updated_at  TIMESTAMP NULL,
  PRIMARY KEY (id),
  UNIQUE KEY business_invitations_token_unique (token_hash),
  KEY business_invitations_business_email_index (business_id, email),
  KEY business_invitations_role_fk (role_id),
  KEY business_invitations_invited_by_fk (invited_by),
  CONSTRAINT business_invitations_business_fk FOREIGN KEY (business_id) REFERENCES businesses (id) ON DELETE CASCADE,
  CONSTRAINT business_invitations_role_fk FOREIGN KEY (role_id) REFERENCES roles (id) ON DELETE RESTRICT,
  CONSTRAINT business_invitations_invited_by_fk FOREIGN KEY (invited_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE business_locations (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  business_id     BIGINT UNSIGNED NOT NULL,
  name            VARCHAR(150) NOT NULL COMMENT 'es. Sede principale, Punto vendita Etnea',
  is_primary      TINYINT(1) NOT NULL DEFAULT 0,
  address_line    VARCHAR(191) NOT NULL,
  street_number   VARCHAR(20) NULL,
  address_extra   VARCHAR(191) NULL,
  municipality_id INT UNSIGNED NOT NULL,
  postal_code     CHAR(5) NOT NULL,
  latitude        DECIMAL(10,7) NOT NULL,
  longitude       DECIMAL(10,7) NOT NULL,
  geo_point       POINT NOT NULL SRID 4326 COMMENT 'sincronizzato con lat/lng per ricerca per distanza',
  phone           VARCHAR(30) NULL,
  email           VARCHAR(191) NULL,
  sort_order      INT NOT NULL DEFAULT 0,
  created_at      TIMESTAMP NULL,
  updated_at      TIMESTAMP NULL,
  deleted_at      TIMESTAMP NULL,
  primary_flag    TINYINT GENERATED ALWAYS AS (IF(is_primary = 1 AND deleted_at IS NULL, 1, NULL)) STORED,
  PRIMARY KEY (id),
  UNIQUE KEY business_locations_one_primary_unique (business_id, primary_flag),
  KEY business_locations_municipality_fk (municipality_id),
  KEY business_locations_postal_code_index (postal_code),
  KEY business_locations_deleted_at_index (deleted_at),
  SPATIAL KEY business_locations_geo_spatial (geo_point),
  CONSTRAINT business_locations_business_fk FOREIGN KEY (business_id) REFERENCES businesses (id) ON DELETE CASCADE,
  CONSTRAINT business_locations_municipality_fk FOREIGN KEY (municipality_id) REFERENCES municipalities (id) ON DELETE RESTRICT,
  CONSTRAINT business_locations_lat_chk CHECK (latitude BETWEEN -90 AND 90),
  CONSTRAINT business_locations_lng_chk CHECK (longitude BETWEEN -180 AND 180)
) ENGINE=InnoDB;

CREATE TABLE business_categories (
  business_id BIGINT UNSIGNED NOT NULL,
  category_id BIGINT UNSIGNED NOT NULL,
  is_primary  TINYINT(1) NOT NULL DEFAULT 0,
  primary_flag TINYINT GENERATED ALWAYS AS (IF(is_primary = 1, 1, NULL)) STORED,
  created_at  TIMESTAMP NULL,
  PRIMARY KEY (business_id, category_id),
  UNIQUE KEY business_categories_one_primary_unique (business_id, primary_flag),
  KEY business_categories_category_fk (category_id),
  CONSTRAINT business_categories_business_fk FOREIGN KEY (business_id) REFERENCES businesses (id) ON DELETE CASCADE,
  CONSTRAINT business_categories_category_fk FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE business_tags (
  business_id BIGINT UNSIGNED NOT NULL,
  tag_id      BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (business_id, tag_id),
  KEY business_tags_tag_fk (tag_id),
  CONSTRAINT business_tags_business_fk FOREIGN KEY (business_id) REFERENCES businesses (id) ON DELETE CASCADE,
  CONSTRAINT business_tags_tag_fk FOREIGN KEY (tag_id) REFERENCES tags (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE business_attribute_values (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  business_id  BIGINT UNSIGNED NOT NULL,
  attribute_id BIGINT UNSIGNED NOT NULL,
  value_bool   TINYINT(1) NULL,
  value_number DECIMAL(12,2) NULL,
  value_text   VARCHAR(255) NULL,
  value_json   JSON NULL COMMENT 'multiselect',
  created_at   TIMESTAMP NULL,
  updated_at   TIMESTAMP NULL,
  PRIMARY KEY (id),
  UNIQUE KEY business_attribute_values_unique (business_id, attribute_id),
  KEY business_attribute_values_filter_index (attribute_id, value_bool, value_number),
  CONSTRAINT business_attribute_values_business_fk FOREIGN KEY (business_id) REFERENCES businesses (id) ON DELETE CASCADE,
  CONSTRAINT business_attribute_values_attribute_fk FOREIGN KEY (attribute_id) REFERENCES attributes (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE business_contacts (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  business_id BIGINT UNSIGNED NOT NULL,
  location_id BIGINT UNSIGNED NULL COMMENT 'NULL = contatto generale dell attivita',
  type        ENUM('phone','mobile','whatsapp','email','website','fax','pec') NOT NULL,
  value       VARCHAR(191) NOT NULL COMMENT 'telefoni normalizzati E.164',
  label       VARCHAR(100) NULL,
  is_primary  TINYINT(1) NOT NULL DEFAULT 0,
  is_public   TINYINT(1) NOT NULL DEFAULT 1,
  sort_order  INT NOT NULL DEFAULT 0,
  created_at  TIMESTAMP NULL,
  updated_at  TIMESTAMP NULL,
  PRIMARY KEY (id),
  KEY business_contacts_business_type_index (business_id, type, is_primary),
  KEY business_contacts_location_fk (location_id),
  CONSTRAINT business_contacts_business_fk FOREIGN KEY (business_id) REFERENCES businesses (id) ON DELETE CASCADE,
  CONSTRAINT business_contacts_location_fk FOREIGN KEY (location_id) REFERENCES business_locations (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE business_opening_hours (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  business_id BIGINT UNSIGNED NOT NULL,
  location_id BIGINT UNSIGNED NULL,
  weekday     TINYINT UNSIGNED NOT NULL COMMENT '1=lunedi ... 7=domenica (ISO-8601)',
  slot        TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT 'fasce multiple: 1 mattina, 2 pomeriggio',
  opens_at    TIME NULL,
  closes_at   TIME NULL,
  is_closed   TINYINT(1) NOT NULL DEFAULT 0,
  created_at  TIMESTAMP NULL,
  updated_at  TIMESTAMP NULL,
  PRIMARY KEY (id),
  KEY business_opening_hours_lookup_index (business_id, location_id, weekday),
  KEY business_opening_hours_location_fk (location_id),
  CONSTRAINT business_opening_hours_business_fk FOREIGN KEY (business_id) REFERENCES businesses (id) ON DELETE CASCADE,
  CONSTRAINT business_opening_hours_location_fk FOREIGN KEY (location_id) REFERENCES business_locations (id) ON DELETE CASCADE,
  CONSTRAINT business_opening_hours_weekday_chk CHECK (weekday BETWEEN 1 AND 7),
  CONSTRAINT business_opening_hours_times_chk CHECK (is_closed = 1 OR (opens_at IS NOT NULL AND closes_at IS NOT NULL))
) ENGINE=InnoDB;

CREATE TABLE business_special_hours (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  business_id BIGINT UNSIGNED NOT NULL,
  location_id BIGINT UNSIGNED NULL,
  date        DATE NOT NULL,
  opens_at    TIME NULL,
  closes_at   TIME NULL,
  is_closed   TINYINT(1) NOT NULL DEFAULT 1,
  note        VARCHAR(150) NULL COMMENT 'es. Ferragosto, chiusura per ferie',
  created_at  TIMESTAMP NULL,
  updated_at  TIMESTAMP NULL,
  PRIMARY KEY (id),
  KEY business_special_hours_lookup_index (business_id, date),
  KEY business_special_hours_location_fk (location_id),
  CONSTRAINT business_special_hours_business_fk FOREIGN KEY (business_id) REFERENCES businesses (id) ON DELETE CASCADE,
  CONSTRAINT business_special_hours_location_fk FOREIGN KEY (location_id) REFERENCES business_locations (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE business_media (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  uuid           CHAR(36) NOT NULL,
  business_id    BIGINT UNSIGNED NOT NULL,
  location_id    BIGINT UNSIGNED NULL,
  collection     ENUM('logo','cover','gallery','video','service','product','builder','document') NOT NULL,
  kind           ENUM('image','video_file','video_embed','document') NOT NULL,
  disk           VARCHAR(32) NULL,
  path           VARCHAR(255) NULL,
  original_name  VARCHAR(191) NULL,
  mime_type      VARCHAR(100) NULL,
  size_bytes     INT UNSIGNED NULL,
  width          SMALLINT UNSIGNED NULL,
  height         SMALLINT UNSIGNED NULL,
  duration_sec   INT UNSIGNED NULL,
  embed_provider ENUM('youtube','vimeo') NULL,
  embed_id       VARCHAR(64) NULL,
  variants       JSON NULL COMMENT 'conversioni WebP/AVIF: {"thumb":"..","md":"..","lg":".."}',
  alt_text       VARCHAR(191) NULL,
  caption        VARCHAR(255) NULL,
  sort_order     INT NOT NULL DEFAULT 0,
  status         ENUM('processing','ready','failed') NOT NULL DEFAULT 'processing',
  checksum       CHAR(64) NULL,
  uploaded_by    BIGINT UNSIGNED NULL,
  created_at     TIMESTAMP NULL,
  updated_at     TIMESTAMP NULL,
  deleted_at     TIMESTAMP NULL,
  PRIMARY KEY (id),
  UNIQUE KEY business_media_uuid_unique (uuid),
  KEY business_media_collection_index (business_id, collection, sort_order),
  KEY business_media_location_fk (location_id),
  KEY business_media_uploaded_by_fk (uploaded_by),
  KEY business_media_deleted_at_index (deleted_at),
  CONSTRAINT business_media_business_fk FOREIGN KEY (business_id) REFERENCES businesses (id) ON DELETE CASCADE,
  CONSTRAINT business_media_location_fk FOREIGN KEY (location_id) REFERENCES business_locations (id) ON DELETE SET NULL,
  CONSTRAINT business_media_uploaded_by_fk FOREIGN KEY (uploaded_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT business_media_source_chk CHECK ((kind = 'video_embed' AND embed_id IS NOT NULL) OR (kind <> 'video_embed' AND path IS NOT NULL))
) ENGINE=InnoDB;

-- FK circolari logo/cover (aggiunte dopo la creazione di business_media)
ALTER TABLE businesses
  ADD KEY businesses_logo_media_fk (logo_media_id),
  ADD KEY businesses_cover_media_fk (cover_media_id),
  ADD CONSTRAINT businesses_logo_media_fk FOREIGN KEY (logo_media_id) REFERENCES business_media (id) ON DELETE SET NULL,
  ADD CONSTRAINT businesses_cover_media_fk FOREIGN KEY (cover_media_id) REFERENCES business_media (id) ON DELETE SET NULL;

CREATE TABLE business_services (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  business_id   BIGINT UNSIGNED NOT NULL,
  name          VARCHAR(150) NOT NULL,
  slug          VARCHAR(170) NOT NULL,
  description   TEXT NULL,
  price_from    DECIMAL(10,2) NULL,
  price_to      DECIMAL(10,2) NULL,
  price_unit    VARCHAR(30) NULL COMMENT 'es. a persona, all ora',
  duration_min  SMALLINT UNSIGNED NULL,
  media_id      BIGINT UNSIGNED NULL,
  is_active     TINYINT(1) NOT NULL DEFAULT 1,
  sort_order    INT NOT NULL DEFAULT 0,
  created_at    TIMESTAMP NULL,
  updated_at    TIMESTAMP NULL,
  deleted_at    TIMESTAMP NULL,
  PRIMARY KEY (id),
  UNIQUE KEY business_services_slug_unique (business_id, slug),
  KEY business_services_sort_index (business_id, is_active, sort_order),
  KEY business_services_media_fk (media_id),
  FULLTEXT KEY business_services_fulltext (name, description),
  CONSTRAINT business_services_business_fk FOREIGN KEY (business_id) REFERENCES businesses (id) ON DELETE CASCADE,
  CONSTRAINT business_services_media_fk FOREIGN KEY (media_id) REFERENCES business_media (id) ON DELETE SET NULL,
  CONSTRAINT business_services_price_chk CHECK (price_to IS NULL OR price_from IS NULL OR price_to >= price_from)
) ENGINE=InnoDB;

CREATE TABLE business_location_services (
  location_id BIGINT UNSIGNED NOT NULL,
  service_id  BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (location_id, service_id),
  KEY business_location_services_service_fk (service_id),
  CONSTRAINT business_location_services_location_fk FOREIGN KEY (location_id) REFERENCES business_locations (id) ON DELETE CASCADE,
  CONSTRAINT business_location_services_service_fk FOREIGN KEY (service_id) REFERENCES business_services (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE business_products (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  business_id   BIGINT UNSIGNED NOT NULL,
  name          VARCHAR(150) NOT NULL,
  slug          VARCHAR(170) NOT NULL,
  sku           VARCHAR(64) NULL,
  description   TEXT NULL,
  price         DECIMAL(10,2) NULL,
  sale_price    DECIMAL(10,2) NULL,
  currency      CHAR(3) NOT NULL DEFAULT 'EUR',
  availability  ENUM('in_stock','out_of_stock','on_request','preorder') NOT NULL DEFAULT 'in_stock',
  brand         VARCHAR(100) NULL,
  media_id      BIGINT UNSIGNED NULL,
  is_active     TINYINT(1) NOT NULL DEFAULT 1,
  sort_order    INT NOT NULL DEFAULT 0,
  created_at    TIMESTAMP NULL,
  updated_at    TIMESTAMP NULL,
  deleted_at    TIMESTAMP NULL,
  PRIMARY KEY (id),
  UNIQUE KEY business_products_slug_unique (business_id, slug),
  KEY business_products_sort_index (business_id, is_active, sort_order),
  KEY business_products_media_fk (media_id),
  FULLTEXT KEY business_products_fulltext (name, description),
  CONSTRAINT business_products_business_fk FOREIGN KEY (business_id) REFERENCES businesses (id) ON DELETE CASCADE,
  CONSTRAINT business_products_media_fk FOREIGN KEY (media_id) REFERENCES business_media (id) ON DELETE SET NULL,
  CONSTRAINT business_products_price_chk CHECK (sale_price IS NULL OR price IS NULL OR sale_price <= price)
) ENGINE=InnoDB;

CREATE TABLE business_social_links (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  business_id BIGINT UNSIGNED NOT NULL,
  network     ENUM('facebook','instagram','tiktok','linkedin','youtube','x','pinterest','tripadvisor','google_business','threads','telegram') NOT NULL,
  url         VARCHAR(255) NOT NULL,
  sort_order  INT NOT NULL DEFAULT 0,
  created_at  TIMESTAMP NULL,
  updated_at  TIMESTAMP NULL,
  PRIMARY KEY (id),
  UNIQUE KEY business_social_links_network_unique (business_id, network),
  CONSTRAINT business_social_links_business_fk FOREIGN KEY (business_id) REFERENCES businesses (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE business_reviews (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  business_id   BIGINT UNSIGNED NOT NULL,
  user_id       BIGINT UNSIGNED NULL,
  author_name   VARCHAR(100) NOT NULL,
  author_email  VARCHAR(191) NULL,
  rating        TINYINT UNSIGNED NOT NULL,
  title         VARCHAR(150) NULL,
  body          TEXT NOT NULL COMMENT 'testo semplice, nessun HTML',
  status        ENUM('pending','approved','rejected','hidden') NOT NULL DEFAULT 'pending',
  moderation_note VARCHAR(255) NULL,
  reply_body    TEXT NULL,
  replied_at    TIMESTAMP NULL,
  replied_by    BIGINT UNSIGNED NULL,
  email_verified_at TIMESTAMP NULL COMMENT 'doppio opt-in per recensioni di ospiti',
  ip_hash       CHAR(64) NULL,
  published_at  TIMESTAMP NULL,
  created_at    TIMESTAMP NULL,
  updated_at    TIMESTAMP NULL,
  deleted_at    TIMESTAMP NULL,
  PRIMARY KEY (id),
  KEY business_reviews_listing_index (business_id, status, published_at),
  KEY business_reviews_user_fk (user_id),
  KEY business_reviews_replied_by_fk (replied_by),
  KEY business_reviews_deleted_at_index (deleted_at),
  CONSTRAINT business_reviews_business_fk FOREIGN KEY (business_id) REFERENCES businesses (id) ON DELETE CASCADE,
  CONSTRAINT business_reviews_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT business_reviews_replied_by_fk FOREIGN KEY (replied_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT business_reviews_rating_chk CHECK (rating BETWEEN 1 AND 5)
) ENGINE=InnoDB;

CREATE TABLE business_messages (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  business_id BIGINT UNSIGNED NOT NULL,
  name        VARCHAR(120) NOT NULL,
  email       VARCHAR(191) NOT NULL,
  phone       VARCHAR(40) NULL,
  subject     VARCHAR(150) NULL,
  body        TEXT NOT NULL,
  status      ENUM('new','read','archived','spam') NOT NULL DEFAULT 'new',
  ip          VARCHAR(45) NULL,
  user_agent  VARCHAR(500) NULL,
  created_at  TIMESTAMP NULL,
  updated_at  TIMESTAMP NULL,
  PRIMARY KEY (id),
  KEY business_messages_listing_index (business_id, status, created_at),
  CONSTRAINT business_messages_business_fk FOREIGN KEY (business_id) REFERENCES businesses (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- cronologia modifiche della scheda (diff per campo)
CREATE TABLE business_revisions (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  business_id  BIGINT UNSIGNED NOT NULL,
  user_id      BIGINT UNSIGNED NULL,
  section      VARCHAR(50) NOT NULL COMMENT 'profile, contacts, hours, seo, ...',
  changes      JSON NOT NULL COMMENT '{"campo":{"old":..,"new":..}}',
  created_at   TIMESTAMP NULL,
  PRIMARY KEY (id),
  KEY business_revisions_business_index (business_id, created_at),
  KEY business_revisions_user_fk (user_id),
  CONSTRAINT business_revisions_business_fk FOREIGN KEY (business_id) REFERENCES businesses (id) ON DELETE CASCADE,
  CONSTRAINT business_revisions_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 5. STATISTICHE E RICERCHE
-- ---------------------------------------------------------------------
CREATE TABLE statistic_events (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  business_id  BIGINT UNSIGNED NOT NULL,
  website_id   BIGINT UNSIGNED NULL,
  event_type   ENUM('listing_view','website_view','phone_click','whatsapp_click','email_click','website_click','directions_click','share_click','search_impression','form_submit') NOT NULL,
  source       ENUM('portal','website','search','api') NOT NULL,
  session_hash CHAR(64) NULL COMMENT 'hash giornaliero anonimo (GDPR)',
  referrer_host VARCHAR(191) NULL,
  device       ENUM('desktop','tablet','mobile','bot','unknown') NOT NULL DEFAULT 'unknown',
  country      CHAR(2) NULL,
  created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY statistic_events_business_type_index (business_id, event_type, created_at),
  KEY statistic_events_created_index (created_at)
) ENGINE=InnoDB COMMENT='eventi grezzi: aggregati ogni notte in business_statistics, eliminati dopo 90 giorni';

CREATE TABLE business_statistics (
  id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  business_id        BIGINT UNSIGNED NOT NULL,
  date               DATE NOT NULL,
  listing_views      INT UNSIGNED NOT NULL DEFAULT 0,
  website_views      INT UNSIGNED NOT NULL DEFAULT 0,
  unique_visitors    INT UNSIGNED NOT NULL DEFAULT 0,
  phone_clicks       INT UNSIGNED NOT NULL DEFAULT 0,
  whatsapp_clicks    INT UNSIGNED NOT NULL DEFAULT 0,
  email_clicks       INT UNSIGNED NOT NULL DEFAULT 0,
  website_clicks     INT UNSIGNED NOT NULL DEFAULT 0,
  directions_clicks  INT UNSIGNED NOT NULL DEFAULT 0,
  share_clicks       INT UNSIGNED NOT NULL DEFAULT 0,
  search_impressions INT UNSIGNED NOT NULL DEFAULT 0,
  form_submissions   INT UNSIGNED NOT NULL DEFAULT 0,
  created_at         TIMESTAMP NULL,
  updated_at         TIMESTAMP NULL,
  PRIMARY KEY (id),
  UNIQUE KEY business_statistics_day_unique (business_id, date),
  KEY business_statistics_date_index (date),
  CONSTRAINT business_statistics_business_fk FOREIGN KEY (business_id) REFERENCES businesses (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE search_logs (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id         BIGINT UNSIGNED NULL,
  query           VARCHAR(191) NULL,
  normalized_query VARCHAR(191) NULL,
  category_id     BIGINT UNSIGNED NULL,
  municipality_id INT UNSIGNED NULL,
  province_id     SMALLINT UNSIGNED NULL,
  region_id       SMALLINT UNSIGNED NULL,
  latitude        DECIMAL(10,7) NULL,
  longitude       DECIMAL(10,7) NULL,
  filters         JSON NULL,
  sort            VARCHAR(20) NULL,
  results_count   INT UNSIGNED NOT NULL DEFAULT 0,
  clicked_business_id BIGINT UNSIGNED NULL,
  session_hash    CHAR(64) NULL,
  created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY search_logs_query_index (normalized_query, created_at),
  KEY search_logs_category_index (category_id, created_at),
  KEY search_logs_municipality_index (municipality_id, created_at),
  KEY search_logs_zero_results_index (results_count, created_at),
  KEY search_logs_created_index (created_at)
) ENGINE=InnoDB COMMENT='nessuna FK: log ad alto volume, ripulito dallo scheduler';

-- ---------------------------------------------------------------------
-- 6. WEBSITE BUILDER
-- ---------------------------------------------------------------------
CREATE TABLE website_templates (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  code             VARCHAR(64) NOT NULL COMMENT 'restaurant-classic, bnb-sunny, ...',
  name             VARCHAR(150) NOT NULL,
  sector           ENUM('restaurant','bar','hotel_bnb','holiday_home','beauty','hairdresser','professional_office','real_estate','garage','shop','construction','freelancer','personal_services','generic') NOT NULL,
  description      VARCHAR(500) NULL,
  thumbnail_path   VARCHAR(255) NULL,
  schema_version   SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  structure        JSON NOT NULL COMMENT 'pagine + sezioni nel formato builder-schema',
  default_theme    JSON NOT NULL,
  required_feature VARCHAR(64) NOT NULL DEFAULT 'builder.enabled',
  is_active        TINYINT(1) NOT NULL DEFAULT 1,
  sort_order       INT NOT NULL DEFAULT 0,
  created_at       TIMESTAMP NULL,
  updated_at       TIMESTAMP NULL,
  deleted_at       TIMESTAMP NULL,
  PRIMARY KEY (id),
  UNIQUE KEY website_templates_code_unique (code),
  KEY website_templates_sector_index (sector, is_active, sort_order)
) ENGINE=InnoDB;

CREATE TABLE website_themes (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  code        VARCHAR(64) NULL COMMENT 'valorizzato solo per i preset di sistema',
  name        VARCHAR(100) NOT NULL,
  is_preset   TINYINT(1) NOT NULL DEFAULT 0,
  tokens      JSON NOT NULL COMMENT 'colori, font, raggi, spaziature: vedi builder-schema $defs/theme',
  created_at  TIMESTAMP NULL,
  updated_at  TIMESTAMP NULL,
  PRIMARY KEY (id),
  UNIQUE KEY website_themes_code_unique (code)
) ENGINE=InnoDB;

CREATE TABLE websites (
  id                   BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  uuid                 CHAR(36) NOT NULL,
  business_id          BIGINT UNSIGNED NOT NULL COMMENT 'riferimento alla fonte unica dei dati',
  template_id          BIGINT UNSIGNED NULL,
  theme_id             BIGINT UNSIGNED NULL,
  name                 VARCHAR(150) NOT NULL,
  slug                 VARCHAR(63) NOT NULL COMMENT 'etichetta DNS: {slug}.insegna.site',
  status               ENUM('draft','published','unpublished','suspended') NOT NULL DEFAULT 'draft',
  schema_version       SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  settings             JSON NULL COMMENT 'favicon, lingua, header/footer globali, analytics, cookie banner',
  published_version_id BIGINT UNSIGNED NULL,
  published_at         TIMESTAMP NULL,
  draft_updated_at     TIMESTAMP NULL,
  created_at           TIMESTAMP NULL,
  updated_at           TIMESTAMP NULL,
  deleted_at           TIMESTAMP NULL,
  PRIMARY KEY (id),
  UNIQUE KEY websites_uuid_unique (uuid),
  UNIQUE KEY websites_slug_unique (slug),
  KEY websites_business_fk (business_id),
  KEY websites_template_fk (template_id),
  KEY websites_theme_fk (theme_id),
  KEY websites_status_index (status),
  KEY websites_deleted_at_index (deleted_at),
  CONSTRAINT websites_business_fk FOREIGN KEY (business_id) REFERENCES businesses (id) ON DELETE CASCADE,
  CONSTRAINT websites_template_fk FOREIGN KEY (template_id) REFERENCES website_templates (id) ON DELETE SET NULL,
  CONSTRAINT websites_theme_fk FOREIGN KEY (theme_id) REFERENCES website_themes (id) ON DELETE SET NULL,
  CONSTRAINT websites_slug_chk CHECK (REGEXP_LIKE(slug, '^[a-z0-9]([a-z0-9-]{1,61}[a-z0-9])?$', 'c'))
) ENGINE=InnoDB;

CREATE TABLE website_pages (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  website_id       BIGINT UNSIGNED NOT NULL,
  page_type        ENUM('home','about','services','products','gallery','contacts','reviews','faq','custom') NOT NULL DEFAULT 'custom',
  title            VARCHAR(150) NOT NULL,
  slug             VARCHAR(150) NOT NULL COMMENT '"/" per la home',
  seo_title        VARCHAR(70) NULL,
  seo_description  VARCHAR(170) NULL,
  og_image_media_id BIGINT UNSIGNED NULL,
  noindex          TINYINT(1) NOT NULL DEFAULT 0,
  in_menu          TINYINT(1) NOT NULL DEFAULT 1,
  status           ENUM('draft','published','hidden') NOT NULL DEFAULT 'draft',
  sort_order       INT NOT NULL DEFAULT 0,
  draft_content    JSON NOT NULL DEFAULT (JSON_OBJECT('sections', JSON_ARRAY())) COMMENT 'albero componenti della bozza',
  draft_revision   INT UNSIGNED NOT NULL DEFAULT 1 COMMENT 'lock ottimistico per autosave',
  created_at       TIMESTAMP NULL,
  updated_at       TIMESTAMP NULL,
  deleted_at       TIMESTAMP NULL,
  PRIMARY KEY (id),
  UNIQUE KEY website_pages_slug_unique (website_id, slug),
  KEY website_pages_sort_index (website_id, sort_order),
  KEY website_pages_og_media_fk (og_image_media_id),
  CONSTRAINT website_pages_website_fk FOREIGN KEY (website_id) REFERENCES websites (id) ON DELETE CASCADE,
  CONSTRAINT website_pages_og_media_fk FOREIGN KEY (og_image_media_id) REFERENCES business_media (id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- cronologia bozza per pagina (autosave, checkpoint manuali)
CREATE TABLE website_page_versions (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  page_id     BIGINT UNSIGNED NOT NULL,
  revision    INT UNSIGNED NOT NULL,
  content     JSON NOT NULL,
  reason      ENUM('autosave','manual','template','restore','migration') NOT NULL DEFAULT 'autosave',
  created_by  BIGINT UNSIGNED NULL,
  created_at  TIMESTAMP NULL,
  PRIMARY KEY (id),
  UNIQUE KEY website_page_versions_revision_unique (page_id, revision),
  KEY website_page_versions_created_by_fk (created_by),
  CONSTRAINT website_page_versions_page_fk FOREIGN KEY (page_id) REFERENCES website_pages (id) ON DELETE CASCADE,
  CONSTRAINT website_page_versions_created_by_fk FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- snapshot immutabile dell'intero sito a ogni pubblicazione
CREATE TABLE website_versions (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  website_id     BIGINT UNSIGNED NOT NULL,
  version_number INT UNSIGNED NOT NULL,
  schema_version SMALLINT UNSIGNED NOT NULL,
  snapshot       JSON NOT NULL COMMENT 'documento sito completo: theme + settings + pages (nessun dato aziendale)',
  checksum       CHAR(64) NOT NULL,
  note           VARCHAR(255) NULL,
  published_by   BIGINT UNSIGNED NULL,
  published_at   TIMESTAMP NOT NULL,
  restored_from_id BIGINT UNSIGNED NULL,
  created_at     TIMESTAMP NULL,
  PRIMARY KEY (id),
  UNIQUE KEY website_versions_number_unique (website_id, version_number),
  KEY website_versions_published_by_fk (published_by),
  KEY website_versions_restored_from_fk (restored_from_id),
  CONSTRAINT website_versions_website_fk FOREIGN KEY (website_id) REFERENCES websites (id) ON DELETE CASCADE,
  CONSTRAINT website_versions_published_by_fk FOREIGN KEY (published_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT website_versions_restored_from_fk FOREIGN KEY (restored_from_id) REFERENCES website_versions (id) ON DELETE SET NULL
) ENGINE=InnoDB;

ALTER TABLE websites
  ADD KEY websites_published_version_fk (published_version_id),
  ADD CONSTRAINT websites_published_version_fk FOREIGN KEY (published_version_id) REFERENCES website_versions (id) ON DELETE SET NULL;

CREATE TABLE website_domains (
  id                  BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  website_id          BIGINT UNSIGNED NOT NULL,
  hostname            VARCHAR(253) NOT NULL COMMENT 'dominio personalizzato in minuscolo (IDN in punycode)',
  is_primary          TINYINT(1) NOT NULL DEFAULT 0,
  redirect_www        TINYINT(1) NOT NULL DEFAULT 1,
  verification_method ENUM('txt','cname') NOT NULL DEFAULT 'txt',
  verification_token  VARCHAR(64) NOT NULL,
  status              ENUM('pending','verified','active','failed','removed') NOT NULL DEFAULT 'pending',
  failure_reason      VARCHAR(255) NULL,
  check_attempts      SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  last_checked_at     TIMESTAMP NULL,
  verified_at         TIMESTAMP NULL,
  ssl_status          ENUM('none','pending','issued','failed','expiring') NOT NULL DEFAULT 'none',
  ssl_issued_at       TIMESTAMP NULL,
  ssl_expires_at      TIMESTAMP NULL,
  created_at          TIMESTAMP NULL,
  updated_at          TIMESTAMP NULL,
  deleted_at          TIMESTAMP NULL,
  active_hostname     VARCHAR(253) GENERATED ALWAYS AS (IF(deleted_at IS NULL, hostname, NULL)) STORED,
  PRIMARY KEY (id),
  UNIQUE KEY website_domains_active_hostname_unique (active_hostname),
  KEY website_domains_website_fk (website_id),
  KEY website_domains_status_index (status, last_checked_at),
  CONSTRAINT website_domains_website_fk FOREIGN KEY (website_id) REFERENCES websites (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE website_form_submissions (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  website_id   BIGINT UNSIGNED NOT NULL,
  page_id      BIGINT UNSIGNED NULL,
  component_id VARCHAR(40) NOT NULL COMMENT 'id del nodo contact-form nel JSON',
  data         JSON NOT NULL,
  sender_email VARCHAR(191) NULL,
  status       ENUM('new','read','archived','spam') NOT NULL DEFAULT 'new',
  spam_score   DECIMAL(4,3) NULL,
  ip_hash      CHAR(64) NULL,
  created_at   TIMESTAMP NULL,
  updated_at   TIMESTAMP NULL,
  PRIMARY KEY (id),
  KEY website_form_submissions_inbox_index (website_id, status, created_at),
  KEY website_form_submissions_page_fk (page_id),
  CONSTRAINT website_form_submissions_website_fk FOREIGN KEY (website_id) REFERENCES websites (id) ON DELETE CASCADE,
  CONSTRAINT website_form_submissions_page_fk FOREIGN KEY (page_id) REFERENCES website_pages (id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE redirects (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  scope       ENUM('portal','website') NOT NULL,
  website_id  BIGINT UNSIGNED NULL,
  from_path   VARCHAR(500) NOT NULL,
  to_path     VARCHAR(500) NOT NULL,
  status_code SMALLINT UNSIGNED NOT NULL DEFAULT 301,
  is_automatic TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'creato in automatico al cambio slug',
  hits        INT UNSIGNED NOT NULL DEFAULT 0,
  last_hit_at TIMESTAMP NULL,
  created_at  TIMESTAMP NULL,
  updated_at  TIMESTAMP NULL,
  scope_key   BIGINT UNSIGNED GENERATED ALWAYS AS (IFNULL(website_id, 0)) VIRTUAL COMMENT 'VIRTUAL: la FK in cascata su website_id non e ammessa con colonne STORED',
  from_hash   CHAR(64) GENERATED ALWAYS AS (SHA2(from_path, 256)) STORED,
  PRIMARY KEY (id),
  UNIQUE KEY redirects_from_unique (scope, scope_key, from_hash),
  KEY redirects_website_fk (website_id),
  CONSTRAINT redirects_website_fk FOREIGN KEY (website_id) REFERENCES websites (id) ON DELETE CASCADE,
  CONSTRAINT redirects_status_chk CHECK (status_code IN (301, 302, 307, 308, 410)),
  CONSTRAINT redirects_scope_chk CHECK ((scope = 'portal' AND website_id IS NULL) OR (scope = 'website' AND website_id IS NOT NULL))
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 7. ABBONAMENTI, FUNZIONALITA', PAGAMENTI, FATTURE
-- ---------------------------------------------------------------------
CREATE TABLE features (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  code        VARCHAR(64) NOT NULL COMMENT 'es. gallery.max_images, builder.enabled',
  name        VARCHAR(150) NOT NULL,
  type        ENUM('boolean','limit','enum') NOT NULL,
  group_name  VARCHAR(64) NOT NULL,
  description VARCHAR(255) NULL,
  options     JSON NULL COMMENT 'valori ammessi per type=enum',
  sort_order  INT NOT NULL DEFAULT 0,
  created_at  TIMESTAMP NULL,
  updated_at  TIMESTAMP NULL,
  PRIMARY KEY (id),
  UNIQUE KEY features_code_unique (code)
) ENGINE=InnoDB;

CREATE TABLE subscription_plans (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  code         VARCHAR(32) NOT NULL COMMENT 'FREE, BUSINESS, PREMIUM, PRO',
  name         VARCHAR(100) NOT NULL,
  description  VARCHAR(500) NULL,
  rank_level   TINYINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'ordine per upgrade/downgrade',
  trial_days   SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  is_public    TINYINT(1) NOT NULL DEFAULT 1,
  is_active    TINYINT(1) NOT NULL DEFAULT 1,
  is_default   TINYINT(1) NOT NULL DEFAULT 0,
  highlight_label VARCHAR(50) NULL COMMENT 'es. Il piu scelto',
  sort_order   INT NOT NULL DEFAULT 0,
  created_at   TIMESTAMP NULL,
  updated_at   TIMESTAMP NULL,
  deleted_at   TIMESTAMP NULL,
  PRIMARY KEY (id),
  UNIQUE KEY subscription_plans_code_unique (code)
) ENGINE=InnoDB;

CREATE TABLE plan_prices (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  plan_id          BIGINT UNSIGNED NOT NULL,
  billing_interval ENUM('month','year') NOT NULL,
  amount_cents     INT UNSIGNED NOT NULL COMMENT 'IVA esclusa',
  currency         CHAR(3) NOT NULL DEFAULT 'EUR',
  gateway          VARCHAR(32) NOT NULL DEFAULT 'stripe',
  gateway_price_id VARCHAR(191) NULL,
  is_active        TINYINT(1) NOT NULL DEFAULT 1,
  created_at       TIMESTAMP NULL,
  updated_at       TIMESTAMP NULL,
  active_flag      TINYINT GENERATED ALWAYS AS (IF(is_active = 1, 1, NULL)) STORED,
  PRIMARY KEY (id),
  UNIQUE KEY plan_prices_one_active_unique (plan_id, billing_interval, currency, gateway, active_flag),
  KEY plan_prices_gateway_price_index (gateway_price_id),
  CONSTRAINT plan_prices_plan_fk FOREIGN KEY (plan_id) REFERENCES subscription_plans (id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE plan_features (
  plan_id      BIGINT UNSIGNED NOT NULL,
  feature_id   BIGINT UNSIGNED NOT NULL,
  value_bool   TINYINT(1) NULL,
  value_int    INT NULL COMMENT '-1 = illimitato',
  value_string VARCHAR(64) NULL,
  PRIMARY KEY (plan_id, feature_id),
  KEY plan_features_feature_fk (feature_id),
  CONSTRAINT plan_features_plan_fk FOREIGN KEY (plan_id) REFERENCES subscription_plans (id) ON DELETE CASCADE,
  CONSTRAINT plan_features_feature_fk FOREIGN KEY (feature_id) REFERENCES features (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE promotions (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  code             VARCHAR(40) NOT NULL,
  description      VARCHAR(255) NULL,
  discount_type    ENUM('percent','fixed','trial_days') NOT NULL,
  discount_value   INT UNSIGNED NOT NULL,
  plan_id          BIGINT UNSIGNED NULL,
  starts_at        TIMESTAMP NULL,
  ends_at          TIMESTAMP NULL,
  max_redemptions  INT UNSIGNED NULL,
  redemptions_count INT UNSIGNED NOT NULL DEFAULT 0,
  gateway_coupon_id VARCHAR(191) NULL,
  is_active        TINYINT(1) NOT NULL DEFAULT 1,
  created_at       TIMESTAMP NULL,
  updated_at       TIMESTAMP NULL,
  PRIMARY KEY (id),
  UNIQUE KEY promotions_code_unique (code),
  KEY promotions_plan_fk (plan_id),
  CONSTRAINT promotions_plan_fk FOREIGN KEY (plan_id) REFERENCES subscription_plans (id) ON DELETE SET NULL,
  CONSTRAINT promotions_percent_chk CHECK (discount_type <> 'percent' OR discount_value <= 100)
) ENGINE=InnoDB;

CREATE TABLE subscriptions (
  id                      BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  business_id             BIGINT UNSIGNED NOT NULL,
  plan_id                 BIGINT UNSIGNED NOT NULL,
  plan_price_id           BIGINT UNSIGNED NULL COMMENT 'NULL per il piano FREE',
  promotion_id            BIGINT UNSIGNED NULL,
  status                  ENUM('incomplete','trialing','active','past_due','canceled','expired') NOT NULL,
  gateway                 VARCHAR(32) NULL,
  gateway_customer_id     VARCHAR(191) NULL,
  gateway_subscription_id VARCHAR(191) NULL,
  current_period_start    TIMESTAMP NULL,
  current_period_end      TIMESTAMP NULL,
  trial_ends_at           TIMESTAMP NULL,
  grace_ends_at           TIMESTAMP NULL COMMENT 'periodo di tolleranza dopo past_due',
  cancel_at_period_end    TINYINT(1) NOT NULL DEFAULT 0,
  canceled_at             TIMESTAMP NULL,
  ended_at                TIMESTAMP NULL,
  created_at              TIMESTAMP NULL,
  updated_at              TIMESTAMP NULL,
  current_flag            TINYINT GENERATED ALWAYS AS (IF(status IN ('incomplete','trialing','active','past_due'), 1, NULL)) STORED,
  PRIMARY KEY (id),
  UNIQUE KEY subscriptions_one_current_unique (business_id, current_flag),
  UNIQUE KEY subscriptions_gateway_unique (gateway, gateway_subscription_id),
  KEY subscriptions_plan_fk (plan_id),
  KEY subscriptions_plan_price_fk (plan_price_id),
  KEY subscriptions_promotion_fk (promotion_id),
  KEY subscriptions_renewal_index (status, current_period_end),
  CONSTRAINT subscriptions_business_fk FOREIGN KEY (business_id) REFERENCES businesses (id) ON DELETE CASCADE,
  CONSTRAINT subscriptions_plan_fk FOREIGN KEY (plan_id) REFERENCES subscription_plans (id) ON DELETE RESTRICT,
  CONSTRAINT subscriptions_plan_price_fk FOREIGN KEY (plan_price_id) REFERENCES plan_prices (id) ON DELETE SET NULL,
  CONSTRAINT subscriptions_promotion_fk FOREIGN KEY (promotion_id) REFERENCES promotions (id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- override concessi dall'admin a una singola attivita' (es. +50 foto per 3 mesi)
CREATE TABLE business_feature_overrides (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  business_id  BIGINT UNSIGNED NOT NULL,
  feature_id   BIGINT UNSIGNED NOT NULL,
  value_bool   TINYINT(1) NULL,
  value_int    INT NULL,
  value_string VARCHAR(64) NULL,
  reason       VARCHAR(255) NULL,
  expires_at   TIMESTAMP NULL,
  granted_by   BIGINT UNSIGNED NULL,
  created_at   TIMESTAMP NULL,
  updated_at   TIMESTAMP NULL,
  PRIMARY KEY (id),
  UNIQUE KEY business_feature_overrides_unique (business_id, feature_id),
  KEY business_feature_overrides_feature_fk (feature_id),
  KEY business_feature_overrides_granted_by_fk (granted_by),
  CONSTRAINT business_feature_overrides_business_fk FOREIGN KEY (business_id) REFERENCES businesses (id) ON DELETE CASCADE,
  CONSTRAINT business_feature_overrides_feature_fk FOREIGN KEY (feature_id) REFERENCES features (id) ON DELETE CASCADE,
  CONSTRAINT business_feature_overrides_granted_by_fk FOREIGN KEY (granted_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE invoices (
  id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  business_id        BIGINT UNSIGNED NOT NULL,
  subscription_id    BIGINT UNSIGNED NULL,
  number             VARCHAR(30) NOT NULL COMMENT 'es. 2026/000123',
  fiscal_year        SMALLINT UNSIGNED NOT NULL,
  sequence           INT UNSIGNED NOT NULL,
  issue_date         DATE NOT NULL,
  due_date           DATE NULL,
  status             ENUM('draft','issued','paid','void','credited') NOT NULL DEFAULT 'draft',
  currency           CHAR(3) NOT NULL DEFAULT 'EUR',
  subtotal_cents     INT NOT NULL,
  tax_rate           DECIMAL(5,2) NOT NULL DEFAULT 22.00,
  tax_cents          INT NOT NULL,
  total_cents        INT NOT NULL,
  billing_snapshot   JSON NOT NULL COMMENT 'dati fiscali congelati alla data di emissione (obbligo legale, non duplicazione)',
  pdf_path           VARCHAR(255) NULL,
  sdi_status         ENUM('not_sent','sent','delivered','rejected','not_required') NOT NULL DEFAULT 'not_sent',
  sdi_identifier     VARCHAR(64) NULL,
  gateway_invoice_id VARCHAR(191) NULL,
  created_at         TIMESTAMP NULL,
  updated_at         TIMESTAMP NULL,
  PRIMARY KEY (id),
  UNIQUE KEY invoices_number_unique (number),
  UNIQUE KEY invoices_sequence_unique (fiscal_year, sequence),
  KEY invoices_business_index (business_id, issue_date),
  KEY invoices_subscription_fk (subscription_id),
  CONSTRAINT invoices_business_fk FOREIGN KEY (business_id) REFERENCES businesses (id) ON DELETE RESTRICT,
  CONSTRAINT invoices_subscription_fk FOREIGN KEY (subscription_id) REFERENCES subscriptions (id) ON DELETE SET NULL,
  CONSTRAINT invoices_total_chk CHECK (total_cents = subtotal_cents + tax_cents)
) ENGINE=InnoDB;

CREATE TABLE invoice_items (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  invoice_id       BIGINT UNSIGNED NOT NULL,
  description      VARCHAR(255) NOT NULL,
  quantity         DECIMAL(10,2) NOT NULL DEFAULT 1,
  unit_price_cents INT NOT NULL,
  total_cents      INT NOT NULL,
  period_start     DATE NULL,
  period_end       DATE NULL,
  PRIMARY KEY (id),
  KEY invoice_items_invoice_fk (invoice_id),
  CONSTRAINT invoice_items_invoice_fk FOREIGN KEY (invoice_id) REFERENCES invoices (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE payments (
  id                    BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  business_id           BIGINT UNSIGNED NOT NULL,
  subscription_id       BIGINT UNSIGNED NULL,
  invoice_id            BIGINT UNSIGNED NULL,
  gateway               VARCHAR(32) NOT NULL,
  gateway_payment_id    VARCHAR(191) NOT NULL,
  amount_cents          INT NOT NULL,
  refunded_cents        INT NOT NULL DEFAULT 0,
  currency              CHAR(3) NOT NULL DEFAULT 'EUR',
  status                ENUM('pending','succeeded','failed','refunded','partially_refunded','disputed') NOT NULL,
  method                VARCHAR(32) NULL COMMENT 'card, sepa_debit, paypal...',
  failure_reason        VARCHAR(255) NULL,
  paid_at               TIMESTAMP NULL,
  created_at            TIMESTAMP NULL,
  updated_at            TIMESTAMP NULL,
  PRIMARY KEY (id),
  UNIQUE KEY payments_gateway_unique (gateway, gateway_payment_id),
  KEY payments_business_index (business_id, created_at),
  KEY payments_subscription_fk (subscription_id),
  KEY payments_invoice_fk (invoice_id),
  KEY payments_status_index (status, created_at),
  CONSTRAINT payments_business_fk FOREIGN KEY (business_id) REFERENCES businesses (id) ON DELETE RESTRICT,
  CONSTRAINT payments_subscription_fk FOREIGN KEY (subscription_id) REFERENCES subscriptions (id) ON DELETE SET NULL,
  CONSTRAINT payments_invoice_fk FOREIGN KEY (invoice_id) REFERENCES invoices (id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE payment_webhook_events (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  gateway      VARCHAR(32) NOT NULL,
  event_id     VARCHAR(191) NOT NULL,
  type         VARCHAR(100) NOT NULL,
  payload      JSON NOT NULL,
  status       ENUM('received','processed','failed','ignored') NOT NULL DEFAULT 'received',
  attempts     SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  error        TEXT NULL,
  processed_at TIMESTAMP NULL,
  created_at   TIMESTAMP NULL,
  updated_at   TIMESTAMP NULL,
  PRIMARY KEY (id),
  UNIQUE KEY payment_webhook_events_idempotency_unique (gateway, event_id),
  KEY payment_webhook_events_status_index (status, created_at)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 8. CONTENUTI DEL PORTALE E MODERAZIONE
-- ---------------------------------------------------------------------
CREATE TABLE cms_pages (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug            VARCHAR(150) NOT NULL,
  title           VARCHAR(191) NOT NULL,
  content         JSON NOT NULL COMMENT 'rich text strutturato, stesso formato del builder (no HTML)',
  seo_title       VARCHAR(70) NULL,
  seo_description VARCHAR(170) NULL,
  status          ENUM('draft','published') NOT NULL DEFAULT 'draft',
  published_at    TIMESTAMP NULL,
  updated_by      BIGINT UNSIGNED NULL,
  created_at      TIMESTAMP NULL,
  updated_at      TIMESTAMP NULL,
  deleted_at      TIMESTAMP NULL,
  PRIMARY KEY (id),
  UNIQUE KEY cms_pages_slug_unique (slug),
  KEY cms_pages_updated_by_fk (updated_by),
  CONSTRAINT cms_pages_updated_by_fk FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE banners (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  title       VARCHAR(150) NOT NULL,
  placement   ENUM('home_hero','home_middle','search_sidebar','category_top','business_sidebar') NOT NULL,
  image_path  VARCHAR(255) NOT NULL,
  link_url    VARCHAR(500) NULL,
  category_id BIGINT UNSIGNED NULL,
  province_id SMALLINT UNSIGNED NULL,
  starts_at   TIMESTAMP NULL,
  ends_at     TIMESTAMP NULL,
  is_active   TINYINT(1) NOT NULL DEFAULT 1,
  sort_order  INT NOT NULL DEFAULT 0,
  impressions INT UNSIGNED NOT NULL DEFAULT 0,
  clicks      INT UNSIGNED NOT NULL DEFAULT 0,
  created_at  TIMESTAMP NULL,
  updated_at  TIMESTAMP NULL,
  PRIMARY KEY (id),
  KEY banners_placement_index (placement, is_active, starts_at, ends_at),
  KEY banners_category_fk (category_id),
  KEY banners_province_fk (province_id),
  CONSTRAINT banners_category_fk FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE SET NULL,
  CONSTRAINT banners_province_fk FOREIGN KEY (province_id) REFERENCES provinces (id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE featured_placements (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  business_id BIGINT UNSIGNED NOT NULL,
  placement   ENUM('home_featured','home_recommended','category_top','location_top','search_boost') NOT NULL,
  category_id BIGINT UNSIGNED NULL,
  province_id SMALLINT UNSIGNED NULL,
  source      ENUM('admin','plan','purchase') NOT NULL DEFAULT 'admin',
  starts_at   TIMESTAMP NOT NULL,
  ends_at     TIMESTAMP NULL,
  sort_order  INT NOT NULL DEFAULT 0,
  created_by  BIGINT UNSIGNED NULL,
  created_at  TIMESTAMP NULL,
  updated_at  TIMESTAMP NULL,
  PRIMARY KEY (id),
  KEY featured_placements_active_index (placement, starts_at, ends_at, sort_order),
  KEY featured_placements_business_fk (business_id),
  KEY featured_placements_category_fk (category_id),
  KEY featured_placements_province_fk (province_id),
  KEY featured_placements_created_by_fk (created_by),
  CONSTRAINT featured_placements_business_fk FOREIGN KEY (business_id) REFERENCES businesses (id) ON DELETE CASCADE,
  CONSTRAINT featured_placements_category_fk FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE CASCADE,
  CONSTRAINT featured_placements_province_fk FOREIGN KEY (province_id) REFERENCES provinces (id) ON DELETE CASCADE,
  CONSTRAINT featured_placements_created_by_fk FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- segnalazioni (recensioni, attivita', siti) - polimorfica
CREATE TABLE reports (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  reportable_type VARCHAR(64) NOT NULL COMMENT 'business, review, website',
  reportable_id   BIGINT UNSIGNED NOT NULL,
  reporter_user_id BIGINT UNSIGNED NULL,
  reporter_email  VARCHAR(191) NULL,
  reason          ENUM('spam','offensive','fake','wrong_info','copyright','closed','other') NOT NULL,
  message         TEXT NULL,
  status          ENUM('open','in_review','resolved','dismissed') NOT NULL DEFAULT 'open',
  resolved_by     BIGINT UNSIGNED NULL,
  resolved_at     TIMESTAMP NULL,
  resolution_note VARCHAR(255) NULL,
  created_at      TIMESTAMP NULL,
  updated_at      TIMESTAMP NULL,
  PRIMARY KEY (id),
  KEY reports_reportable_index (reportable_type, reportable_id),
  KEY reports_status_index (status, created_at),
  KEY reports_reporter_fk (reporter_user_id),
  KEY reports_resolved_by_fk (resolved_by),
  CONSTRAINT reports_reporter_fk FOREIGN KEY (reporter_user_id) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT reports_resolved_by_fk FOREIGN KEY (resolved_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 9. NOTIFICHE, AUDIT, IMPOSTAZIONI, CODE
-- ---------------------------------------------------------------------
CREATE TABLE notifications (
  id              CHAR(36) NOT NULL,
  type            VARCHAR(191) NOT NULL,
  notifiable_type VARCHAR(191) NOT NULL,
  notifiable_id   BIGINT UNSIGNED NOT NULL,
  data            JSON NOT NULL,
  read_at         TIMESTAMP NULL,
  created_at      TIMESTAMP NULL,
  updated_at      TIMESTAMP NULL,
  PRIMARY KEY (id),
  KEY notifications_notifiable_index (notifiable_type, notifiable_id, read_at)
) ENGINE=InnoDB;

CREATE TABLE audit_logs (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id        BIGINT UNSIGNED NULL,
  business_id    BIGINT UNSIGNED NULL,
  action         VARCHAR(100) NOT NULL COMMENT 'es. business.suspended, plan.updated, login.failed',
  auditable_type VARCHAR(100) NULL,
  auditable_id   BIGINT UNSIGNED NULL,
  old_values     JSON NULL,
  new_values     JSON NULL,
  ip_address     VARBINARY(16) NULL,
  user_agent     VARCHAR(255) NULL,
  request_id     CHAR(36) NULL,
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY audit_logs_user_index (user_id, created_at),
  KEY audit_logs_business_index (business_id, created_at),
  KEY audit_logs_auditable_index (auditable_type, auditable_id),
  KEY audit_logs_action_index (action, created_at)
) ENGINE=InnoDB COMMENT='append-only: nessuna FK per conservare lo storico anche dopo le cancellazioni';

CREATE TABLE settings (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  group_name VARCHAR(64) NOT NULL,
  `key`      VARCHAR(100) NOT NULL,
  value      JSON NULL,
  is_secret  TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'valore cifrato con APP_KEY',
  updated_by BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NULL,
  updated_at TIMESTAMP NULL,
  PRIMARY KEY (id),
  UNIQUE KEY settings_group_key_unique (group_name, `key`),
  KEY settings_updated_by_fk (updated_by),
  CONSTRAINT settings_updated_by_fk FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE jobs (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  queue        VARCHAR(191) NOT NULL,
  payload      LONGTEXT NOT NULL,
  attempts     TINYINT UNSIGNED NOT NULL,
  reserved_at  INT UNSIGNED NULL,
  available_at INT UNSIGNED NOT NULL,
  created_at   INT UNSIGNED NOT NULL,
  PRIMARY KEY (id),
  KEY jobs_queue_index (queue)
) ENGINE=InnoDB;

CREATE TABLE failed_jobs (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  uuid       VARCHAR(191) NOT NULL,
  connection TEXT NOT NULL,
  queue      TEXT NOT NULL,
  payload    LONGTEXT NOT NULL,
  exception  LONGTEXT NOT NULL,
  failed_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY failed_jobs_uuid_unique (uuid)
) ENGINE=InnoDB;

SET FOREIGN_KEY_CHECKS = 1;

