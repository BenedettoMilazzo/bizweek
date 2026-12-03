-- =====================================================================================
-- BizWeek / Insegna - aggiornamento database esistente: livelli di accesso
-- admin / editor / user / customer + messaggi, ordini, prenotazioni, coupon, follow.
--
-- Equivale alle migrazioni Laravel 2026_12_04_000000_access_levels_engagement e
-- 2026_12_04_120000_admin_only_utenti_impostazioni e 2026_12_04_130000_account_businesses_max (piu' le due precedenti 2026_12_02 e 2026_12_03, se mancano).
-- Compatibile: MySQL 8.x, MariaDB 10.4+ (XAMPP) e 11.x. Testato su MySQL 8.4, MariaDB 10.4.34 e 11.4.4.
--
-- * SOLO modifiche additive: nessuna tabella, colonna, riga o ruolo esistente viene eliminato.
-- * Idempotente: puo' essere eseguito piu' volte senza effetti collaterali.
-- * Fare comunque un BACKUP prima (phpMyAdmin > Esporta, oppure mysqldump).
--
-- Uso:
--   phpMyAdmin: selezionare il database > Importa > questo file (i blocchi DELIMITER sono supportati).
--   CLI:        mysql -u root -p nome_database < upgrade_2026_12_04_permessi.sql
-- In alternativa (consigliato se si ha accesso a PHP):  php artisan migrate
--
-- Mappatura degli account esistenti (vedi README > Ruoli e livelli di accesso):
--   super_admin                         -> riceve anche "admin" (accesso completo; il ruolo legacy resta)
--   admin                               -> resta admin (ora con accesso completo a tutte le voci)
--   ruoli di piattaforma personalizzati -> livello "editor" (voci limitabili dall'admin)
--   nessun ruolo + membro di un'attivita' -> "user"
--   nessun ruolo e nessuna attivita'      -> "customer"
-- =====================================================================================

SET NAMES utf8mb4;
SET @OLD_FOREIGN_KEY_CHECKS = @@FOREIGN_KEY_CHECKS;
SET FOREIGN_KEY_CHECKS = 0;

-- ---------------------------------------------------------------- procedure di servizio (rimosse alla fine)
DROP PROCEDURE IF EXISTS bw_add_column;
DROP PROCEDURE IF EXISTS bw_add_index;
DROP PROCEDURE IF EXISTS bw_add_fk;

DELIMITER $$
CREATE PROCEDURE bw_add_column(IN p_table VARCHAR(64), IN p_column VARCHAR(64), IN p_ddl TEXT)
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = p_table)
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = p_table AND column_name = p_column) THEN
    SET @bw_sql = CONCAT('ALTER TABLE `', p_table, '` ADD COLUMN ', p_ddl);
    PREPARE bw_stmt FROM @bw_sql; EXECUTE bw_stmt; DEALLOCATE PREPARE bw_stmt;
  END IF;
END$$
CREATE PROCEDURE bw_add_index(IN p_table VARCHAR(64), IN p_index VARCHAR(64), IN p_ddl TEXT)
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = p_table AND index_name = p_index) THEN
    SET @bw_sql = CONCAT('ALTER TABLE `', p_table, '` ADD ', p_ddl);
    PREPARE bw_stmt FROM @bw_sql; EXECUTE bw_stmt; DEALLOCATE PREPARE bw_stmt;
  END IF;
END$$
CREATE PROCEDURE bw_add_fk(IN p_table VARCHAR(64), IN p_fk VARCHAR(64), IN p_ddl TEXT)
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_schema = DATABASE() AND table_name = p_table AND constraint_name = p_fk AND constraint_type = 'FOREIGN KEY') THEN
    SET @bw_sql = CONCAT('ALTER TABLE `', p_table, '` ADD CONSTRAINT `', p_fk, '` ', p_ddl);
    PREPARE bw_stmt FROM @bw_sql; EXECUTE bw_stmt; DEALLOCATE PREPARE bw_stmt;
  END IF;
END$$
DELIMITER ;

-- ---------------------------------------------------------------- prerequisiti (migrazioni 2026_12_02 e 2026_12_03)
CALL bw_add_column('categories', 'image_path', '`image_path` VARCHAR(255) NULL AFTER `icon`');
CALL bw_add_column('businesses', 'og_title', '`og_title` VARCHAR(120) NULL AFTER `seo_noindex`');
CALL bw_add_column('businesses', 'og_description', '`og_description` VARCHAR(300) NULL AFTER `og_title`');
CALL bw_add_column('businesses', 'twitter_title', '`twitter_title` VARCHAR(120) NULL AFTER `og_description`');
CALL bw_add_column('businesses', 'twitter_description', '`twitter_description` VARCHAR(300) NULL AFTER `twitter_title`');

CREATE TABLE IF NOT EXISTS `business_messages` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `business_id` BIGINT UNSIGNED NOT NULL,
  `name` VARCHAR(120) NOT NULL,
  `email` VARCHAR(191) NOT NULL,
  `phone` VARCHAR(40) NULL,
  `subject` VARCHAR(150) NULL,
  `body` TEXT NOT NULL,
  `status` ENUM('new','read','archived','spam') NOT NULL DEFAULT 'new',
  `ip` VARCHAR(45) NULL,
  `user_agent` VARCHAR(500) NULL,
  `created_at` TIMESTAMP NULL,
  `updated_at` TIMESTAMP NULL,
  KEY `business_messages_business_id_status_created_at_index` (`business_id`, `status`, `created_at`),
  CONSTRAINT `business_messages_business_id_foreign` FOREIGN KEY (`business_id`) REFERENCES `businesses` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------- limitazioni voci sidebar per gli editor
CREATE TABLE IF NOT EXISTS `role_section_access` (
  `role_id` BIGINT UNSIGNED NOT NULL,
  `section_key` VARCHAR(64) NOT NULL,
  `enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `updated_by` BIGINT UNSIGNED NULL,
  `created_at` TIMESTAMP NULL,
  `updated_at` TIMESTAMP NULL,
  PRIMARY KEY (`role_id`, `section_key`),
  KEY `role_section_access_updated_by_fk` (`updated_by`),
  CONSTRAINT `role_section_access_role_fk` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`) ON DELETE CASCADE,
  CONSTRAINT `role_section_access_updated_by_fk` FOREIGN KEY (`updated_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `user_section_access` (
  `user_id` BIGINT UNSIGNED NOT NULL,
  `section_key` VARCHAR(64) NOT NULL,
  `enabled` TINYINT(1) NOT NULL,
  `updated_by` BIGINT UNSIGNED NULL,
  `created_at` TIMESTAMP NULL,
  `updated_at` TIMESTAMP NULL,
  PRIMARY KEY (`user_id`, `section_key`),
  KEY `user_section_access_updated_by_fk` (`updated_by`),
  CONSTRAINT `user_section_access_user_fk` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `user_section_access_updated_by_fk` FOREIGN KEY (`updated_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------- follow delle schede
CREATE TABLE IF NOT EXISTS `business_follows` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `business_id` BIGINT UNSIGNED NOT NULL,
  `notify` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NULL,
  `updated_at` TIMESTAMP NULL,
  UNIQUE KEY `business_follows_user_business_unique` (`user_id`, `business_id`),
  KEY `business_follows_business_index` (`business_id`, `created_at`),
  CONSTRAINT `business_follows_user_fk` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `business_follows_business_fk` FOREIGN KEY (`business_id`) REFERENCES `businesses` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------- coupon e promozioni dell'attivita'
CREATE TABLE IF NOT EXISTS `business_coupons` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `business_id` BIGINT UNSIGNED NOT NULL,
  `code` VARCHAR(40) NOT NULL,
  `title` VARCHAR(150) NOT NULL,
  `description` TEXT NULL,
  `discount_type` ENUM('percent','fixed','free') NOT NULL DEFAULT 'percent',
  `discount_value` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'percent: 1-100; fixed: centesimi; free: 0 (offerta descrittiva)',
  `min_order_cents` INT UNSIGNED NULL,
  `starts_at` TIMESTAMP NULL,
  `ends_at` TIMESTAMP NULL,
  `max_redemptions` INT UNSIGNED NULL,
  `redemptions_count` INT UNSIGNED NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_by` BIGINT UNSIGNED NULL,
  `created_at` TIMESTAMP NULL,
  `updated_at` TIMESTAMP NULL,
  UNIQUE KEY `business_coupons_code_unique` (`business_id`, `code`),
  KEY `business_coupons_active_index` (`business_id`, `is_active`),
  KEY `business_coupons_created_by_fk` (`created_by`),
  CONSTRAINT `business_coupons_business_fk` FOREIGN KEY (`business_id`) REFERENCES `businesses` (`id`) ON DELETE CASCADE,
  CONSTRAINT `business_coupons_created_by_fk` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------- aggiornamenti ai follower
CREATE TABLE IF NOT EXISTS `business_updates` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `business_id` BIGINT UNSIGNED NOT NULL,
  `user_id` BIGINT UNSIGNED NULL COMMENT 'autore',
  `type` VARCHAR(20) NOT NULL DEFAULT 'news' COMMENT 'news | coupon',
  `title` VARCHAR(150) NOT NULL,
  `body` TEXT NULL,
  `link_url` VARCHAR(500) NULL,
  `coupon_id` BIGINT UNSIGNED NULL,
  `published_at` TIMESTAMP NULL,
  `created_at` TIMESTAMP NULL,
  `updated_at` TIMESTAMP NULL,
  KEY `business_updates_business_index` (`business_id`, `published_at`),
  KEY `business_updates_user_fk` (`user_id`),
  KEY `business_updates_coupon_fk` (`coupon_id`),
  CONSTRAINT `business_updates_business_fk` FOREIGN KEY (`business_id`) REFERENCES `businesses` (`id`) ON DELETE CASCADE,
  CONSTRAINT `business_updates_user_fk` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `business_updates_coupon_fk` FOREIGN KEY (`coupon_id`) REFERENCES `business_coupons` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------- messaggi: mittente registrato + risposte
CALL bw_add_column('business_messages', 'user_id', '`user_id` BIGINT UNSIGNED NULL COMMENT ''cliente registrato che ha scritto'' AFTER `business_id`');
CALL bw_add_index('business_messages', 'business_messages_user_index', 'INDEX `business_messages_user_index` (`user_id`, `created_at`)');
CALL bw_add_fk('business_messages', 'business_messages_user_fk', 'FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL');

CREATE TABLE IF NOT EXISTS `business_message_replies` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `message_id` BIGINT UNSIGNED NOT NULL,
  `user_id` BIGINT UNSIGNED NULL COMMENT 'autore',
  `sender_type` ENUM('business','platform','customer') NOT NULL,
  `body` TEXT NOT NULL,
  `read_at` TIMESTAMP NULL,
  `created_at` TIMESTAMP NULL,
  `updated_at` TIMESTAMP NULL,
  KEY `business_message_replies_message_index` (`message_id`, `created_at`),
  KEY `business_message_replies_user_fk` (`user_id`),
  CONSTRAINT `business_message_replies_message_fk` FOREIGN KEY (`message_id`) REFERENCES `business_messages` (`id`) ON DELETE CASCADE,
  CONSTRAINT `business_message_replies_user_fk` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------- ordini dai cataloghi (nessun pagamento online)
CREATE TABLE IF NOT EXISTS `business_orders` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `number` VARCHAR(24) NOT NULL,
  `business_id` BIGINT UNSIGNED NOT NULL,
  `user_id` BIGINT UNSIGNED NULL COMMENT 'cliente',
  `customer_name` VARCHAR(120) NOT NULL,
  `customer_email` VARCHAR(191) NOT NULL,
  `customer_phone` VARCHAR(40) NULL,
  `status` ENUM('pending','confirmed','ready','completed','cancelled','rejected') NOT NULL DEFAULT 'pending',
  `fulfilment` ENUM('pickup','delivery') NOT NULL DEFAULT 'pickup',
  `delivery_address` VARCHAR(255) NULL,
  `notes` TEXT NULL,
  `business_note` TEXT NULL,
  `subtotal_cents` INT UNSIGNED NOT NULL,
  `discount_cents` INT UNSIGNED NOT NULL DEFAULT 0,
  `total_cents` INT UNSIGNED NOT NULL,
  `currency` CHAR(3) NOT NULL DEFAULT 'EUR',
  `coupon_id` BIGINT UNSIGNED NULL,
  `coupon_code` VARCHAR(40) NULL,
  `status_changed_at` TIMESTAMP NULL,
  `created_at` TIMESTAMP NULL,
  `updated_at` TIMESTAMP NULL,
  UNIQUE KEY `business_orders_number_unique` (`number`),
  KEY `business_orders_business_index` (`business_id`, `status`, `created_at`),
  KEY `business_orders_user_index` (`user_id`, `created_at`),
  KEY `business_orders_coupon_fk` (`coupon_id`),
  CONSTRAINT `business_orders_business_fk` FOREIGN KEY (`business_id`) REFERENCES `businesses` (`id`) ON DELETE CASCADE,
  CONSTRAINT `business_orders_user_fk` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `business_orders_coupon_fk` FOREIGN KEY (`coupon_id`) REFERENCES `business_coupons` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `business_order_items` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `order_id` BIGINT UNSIGNED NOT NULL,
  `product_id` BIGINT UNSIGNED NULL,
  `name` VARCHAR(150) NOT NULL,
  `unit_price_cents` INT UNSIGNED NOT NULL,
  `quantity` SMALLINT UNSIGNED NOT NULL,
  `total_cents` INT UNSIGNED NOT NULL,
  `created_at` TIMESTAMP NULL,
  `updated_at` TIMESTAMP NULL,
  KEY `business_order_items_order_index` (`order_id`),
  KEY `business_order_items_product_fk` (`product_id`),
  CONSTRAINT `business_order_items_order_fk` FOREIGN KEY (`order_id`) REFERENCES `business_orders` (`id`) ON DELETE CASCADE,
  CONSTRAINT `business_order_items_product_fk` FOREIGN KEY (`product_id`) REFERENCES `business_products` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------- prenotazioni
CREATE TABLE IF NOT EXISTS `business_bookings` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `business_id` BIGINT UNSIGNED NOT NULL,
  `user_id` BIGINT UNSIGNED NULL COMMENT 'cliente registrato (se presente)',
  `customer_name` VARCHAR(120) NOT NULL,
  `customer_email` VARCHAR(191) NULL,
  `customer_phone` VARCHAR(40) NULL,
  `service` VARCHAR(191) NULL,
  `starts_at` DATETIME NOT NULL,
  `ends_at` DATETIME NULL,
  `party_size` SMALLINT UNSIGNED NULL,
  `status` ENUM('pending','confirmed','cancelled','completed','no_show') NOT NULL DEFAULT 'pending',
  `notes` TEXT NULL,
  `source` ENUM('manual','portal','admin') NOT NULL DEFAULT 'manual',
  `created_by` BIGINT UNSIGNED NULL,
  `created_at` TIMESTAMP NULL,
  `updated_at` TIMESTAMP NULL,
  KEY `business_bookings_business_index` (`business_id`, `starts_at`),
  KEY `business_bookings_user_index` (`user_id`),
  KEY `business_bookings_created_by_fk` (`created_by`),
  CONSTRAINT `business_bookings_business_fk` FOREIGN KEY (`business_id`) REFERENCES `businesses` (`id`) ON DELETE CASCADE,
  CONSTRAINT `business_bookings_user_fk` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `business_bookings_created_by_fk` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================================================
-- Ruoli e permessi (equivalente di App\Services\Access\RoleCatalog::apply(true))
-- =====================================================================================

-- nuovi permessi dell'area attivita'
INSERT INTO `permissions` (`name`, `scope`, `group_name`, `label`, `created_at`, `updated_at`)
SELECT n.name, 'business', 'engagement', n.label, NOW(), NOW() FROM (
  SELECT 'business.messages.manage' AS name, 'Gestire i messaggi ricevuti' AS label
  UNION ALL SELECT 'business.orders.manage', 'Gestire gli ordini ricevuti'
  UNION ALL SELECT 'business.bookings.manage', 'Gestire le prenotazioni'
  UNION ALL SELECT 'business.coupons.manage', 'Gestire coupon e promozioni'
  UNION ALL SELECT 'business.updates.publish', 'Pubblicare aggiornamenti per i follower'
) n WHERE NOT EXISTS (SELECT 1 FROM `permissions` p WHERE p.name = n.name);

-- l'editor riceve i permessi di default solo se il ruolo viene creato ora
SET @bw_editor_existed = (SELECT COUNT(*) FROM `roles` WHERE `name` = 'editor');

-- ruoli dei 4 livelli: creati se mancano, altrimenti resi "di sistema" (nome e utenti invariati)
INSERT INTO `roles` (`name`, `scope`, `label`, `description`, `is_system`, `created_at`, `updated_at`)
SELECT r.name, 'platform', r.label, r.description, 1, NOW(), NOW() FROM (
  SELECT 'admin' AS name, 'Amministratore' AS label, 'Gestisce ogni voce della sidebar del backoffice' AS description
  UNION ALL SELECT 'editor', 'Editor', 'Backoffice: tutte le voci, salvo quelle limitate dall''admin'
  UNION ALL SELECT 'user', 'Utente (attivita'')', 'Titolare di attivita'': area riservata con i dati della propria attivita'''
  UNION ALL SELECT 'customer', 'Cliente', 'Segue le schede, ordini, messaggi e statistiche personali'
) r WHERE NOT EXISTS (SELECT 1 FROM `roles` x WHERE x.name = r.name);

UPDATE `roles` SET `scope` = 'platform', `is_system` = 1, `updated_at` = NOW(),
  `description` = COALESCE(NULLIF(`description`, ''), CASE `name`
    WHEN 'admin' THEN 'Gestisce ogni voce della sidebar del backoffice'
    WHEN 'editor' THEN 'Backoffice: tutte le voci, salvo quelle limitate dall''admin'
    WHEN 'user' THEN 'Titolare di attivita'': area riservata con i dati della propria attivita'''
    ELSE 'Segue le schede, ordini, messaggi e statistiche personali' END)
WHERE `name` IN ('admin', 'editor', 'user', 'customer');

-- admin e super_admin: tutti i permessi di piattaforma
INSERT INTO `role_permission` (`role_id`, `permission_id`)
SELECT r.id, p.id FROM `roles` r JOIN `permissions` p ON p.scope = 'platform'
WHERE r.name IN ('admin', 'super_admin')
  AND NOT EXISTS (SELECT 1 FROM `role_permission` rp WHERE rp.role_id = r.id AND rp.permission_id = p.id);

-- editor (solo se appena creato): tutti i permessi di piattaforma tranne la gestione ruoli
INSERT INTO `role_permission` (`role_id`, `permission_id`)
SELECT r.id, p.id FROM `roles` r JOIN `permissions` p ON p.scope = 'platform' AND p.name <> 'admin.roles.manage'
WHERE r.name = 'editor' AND @bw_editor_existed = 0
  AND NOT EXISTS (SELECT 1 FROM `role_permission` rp WHERE rp.role_id = r.id AND rp.permission_id = p.id);

-- titolare: tutti i nuovi permessi; collaboratore: messaggi, ordini, prenotazioni
INSERT INTO `role_permission` (`role_id`, `permission_id`)
SELECT r.id, p.id FROM `roles` r JOIN `permissions` p
  ON (r.name = 'business_owner' AND p.name IN ('business.messages.manage', 'business.orders.manage', 'business.bookings.manage', 'business.coupons.manage', 'business.updates.publish'))
  OR (r.name = 'business_editor' AND p.name IN ('business.messages.manage', 'business.orders.manage', 'business.bookings.manage'))
WHERE NOT EXISTS (SELECT 1 FROM `role_permission` rp WHERE rp.role_id = r.id AND rp.permission_id = p.id);

-- ---------------------------------------------------------------- mappatura account esistenti (solo aggiunte)
-- super_admin -> anche admin
INSERT INTO `user_roles` (`user_id`, `role_id`, `created_at`)
SELECT ur.user_id, a.id, NOW() FROM `user_roles` ur
JOIN `roles` s ON s.id = ur.role_id AND s.name = 'super_admin'
JOIN `roles` a ON a.name = 'admin'
WHERE NOT EXISTS (SELECT 1 FROM `user_roles` x WHERE x.user_id = ur.user_id AND x.role_id = a.id);

-- account senza ruolo di piattaforma: "user" se membri di un'attivita', altrimenti "customer"
-- (tabella temporanea: MySQL non permette di leggere user_roles mentre ci si inserisce)
DROP TEMPORARY TABLE IF EXISTS `bw_unmapped`;
CREATE TEMPORARY TABLE `bw_unmapped` (`user_id` BIGINT UNSIGNED PRIMARY KEY, `level` VARCHAR(16) NOT NULL);
INSERT INTO `bw_unmapped` (`user_id`, `level`)
SELECT u.id, CASE WHEN EXISTS (SELECT 1 FROM `business_users` bu WHERE bu.user_id = u.id) THEN 'user' ELSE 'customer' END
FROM `users` u WHERE NOT EXISTS (SELECT 1 FROM `user_roles` ur WHERE ur.user_id = u.id);
INSERT INTO `user_roles` (`user_id`, `role_id`, `created_at`)
SELECT m.user_id, r.id, NOW() FROM `bw_unmapped` m JOIN `roles` r ON r.name = m.level;
DROP TEMPORARY TABLE IF EXISTS `bw_unmapped`;


-- ---------------------------------------------------------------- Utenti e Impostazioni: solo livello admin (non delegabili)
-- Spegnere le voci per i ruoli staff limitabili e per le eccezioni utente (nessuna riga eliminata).
INSERT INTO `role_section_access` (`role_id`, `section_key`, `enabled`, `created_at`, `updated_at`)
SELECT r.id, k.section_key, 0, NOW(), NOW()
FROM `roles` r
JOIN (
  SELECT 'utenti' AS section_key
  UNION ALL SELECT 'impostazioni'
) k
WHERE r.scope = 'platform'
  AND r.name NOT IN ('admin', 'super_admin', 'user', 'customer')
  AND NOT EXISTS (
    SELECT 1 FROM `role_section_access` x
    WHERE x.role_id = r.id AND x.section_key = k.section_key
  );

UPDATE `role_section_access` rsa
JOIN `roles` r ON r.id = rsa.role_id
SET rsa.enabled = 0, rsa.updated_at = NOW()
WHERE rsa.section_key IN ('utenti', 'impostazioni')
  AND r.scope = 'platform'
  AND r.name NOT IN ('admin', 'super_admin', 'user', 'customer');

UPDATE `user_section_access`
SET enabled = 0, updated_at = NOW()
WHERE section_key IN ('utenti', 'impostazioni') AND enabled <> 0;


-- ---------------------------------------------------------------- Limite attivita' per account (default 1 su tutti i piani)
INSERT INTO `features` (`code`, `name`, `type`, `group_name`, `sort_order`, `created_at`, `updated_at`)
SELECT 'account.businesses.max', 'Numero di attivita per account', 'limit', 'account', 18, NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM `features` WHERE `code` = 'account.businesses.max');

INSERT INTO `plan_features` (`plan_id`, `feature_id`, `value_int`)
SELECT p.id, f.id, 1
FROM `subscription_plans` p
JOIN `features` f ON f.code = 'account.businesses.max'
WHERE NOT EXISTS (
  SELECT 1 FROM `plan_features` pf WHERE pf.plan_id = p.id AND pf.feature_id = f.id
);

-- ---------------------------------------------------------------- registro migrazioni Laravel (evita che "php artisan migrate" le riesegua)
SET @bw_batch = (SELECT COALESCE(MAX(`batch`), 0) + 1 FROM `migrations`);
INSERT INTO `migrations` (`migration`, `batch`)
SELECT m.migration, @bw_batch FROM (
  SELECT '2026_12_02_120000_add_image_path_to_categories' AS migration
  UNION ALL SELECT '2026_12_03_000000_add_business_seo_media_catalog_messages'
  UNION ALL SELECT '2026_12_04_000000_access_levels_engagement'
  UNION ALL SELECT '2026_12_04_120000_admin_only_utenti_impostazioni'
  UNION ALL SELECT '2026_12_04_130000_account_businesses_max'
) m WHERE NOT EXISTS (SELECT 1 FROM `migrations` x WHERE x.migration = m.migration);

-- ---------------------------------------------------------------- pulizia
DROP PROCEDURE IF EXISTS bw_add_column;
DROP PROCEDURE IF EXISTS bw_add_index;
DROP PROCEDURE IF EXISTS bw_add_fk;
SET FOREIGN_KEY_CHECKS = @OLD_FOREIGN_KEY_CHECKS;

-- Verifica rapida (facoltativa):
--   SELECT r.name, COUNT(ur.user_id) AS utenti FROM roles r LEFT JOIN user_roles ur ON ur.role_id = r.id GROUP BY r.name;
