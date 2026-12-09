-- ============================================================
-- Credence cloud database - full schema reset
-- ============================================================
-- Mirrors db/schema.ts (which mirrors the desktop SQLite tables).
-- Run this against a database that was created as:
--     CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
--
-- Differences from the desktop SQLite schema, by design:
--   * users.username   utf8mb4_unicode_ci  matches SQLite  COLLATE NOCASE
--   * deposits/withdrawals.transaction_id  utf8mb4_bin
--                                          matches SQLite default (BINARY)
--   * members.must_change_password         cloud-only, default 0
--   * member_notification_prefs / member_push_subscriptions /
--     notification_events / notifications  cloud-only (mobile app + cron)
--   * dc_* tables below                    Drizzle's migration ledger
--
-- The script is re-runnable: it drops all tables first.
-- ============================================================

SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS `notification_events`;
DROP TABLE IF EXISTS `member_push_subscriptions`;
DROP TABLE IF EXISTS `member_notification_prefs`;
DROP TABLE IF EXISTS `notifications`;
DROP TABLE IF EXISTS `fund_distributions`;
DROP TABLE IF EXISTS `loan_repayments`;
DROP TABLE IF EXISTS `loans`;
DROP TABLE IF EXISTS `withdrawals`;
DROP TABLE IF EXISTS `deposits`;
DROP TABLE IF EXISTS `members`;
DROP TABLE IF EXISTS `users`;
DROP TABLE IF EXISTS `__drizzle_migrations`;

-- ------------------------------------------------------------
-- Desktop-synced tables
-- ------------------------------------------------------------

CREATE TABLE `users` (
  `id` char(36) NOT NULL,
  `fullname` varchar(255) NOT NULL,
  `username` varchar(100) NOT NULL,
  `password` varchar(255) NOT NULL,
  `is_disabled` boolean NOT NULL DEFAULT false,
  `role` varchar(50) NOT NULL DEFAULT 'Regular',
  `last_login` datetime,
  `date_created` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `date_updated` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `is_synced` boolean NOT NULL DEFAULT true,
  CONSTRAINT `users_id` PRIMARY KEY (`id`),
  CONSTRAINT `users_username_unique` UNIQUE (`username`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `members` (
  `id` char(36) NOT NULL,
  `fullname` varchar(255) NOT NULL,
  `account_number` varchar(100) NOT NULL,
  `telephoneNumber` varchar(50) NOT NULL,
  `location` varchar(255) NOT NULL,
  `password` varchar(255),
  `creator_id` char(36) NOT NULL,
  `date_created` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `date_updated` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `is_deleted` boolean NOT NULL DEFAULT false,
  `is_disabled` boolean NOT NULL DEFAULT false,
  `must_change_password` boolean NOT NULL DEFAULT false,
  `is_synced` boolean NOT NULL DEFAULT true,
  CONSTRAINT `members_id` PRIMARY KEY (`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `deposits` (
  `id` char(36) NOT NULL,
  `transaction_id` varchar(100) COLLATE utf8mb4_bin,
  `member_id` char(36) NOT NULL,
  `received_by` char(36) NOT NULL,
  `payment_method` varchar(50) NOT NULL,
  `amount` decimal(12,2) NOT NULL,
  `refreshment_token` int NOT NULL DEFAULT 0,
  `notes` text,
  `is_cancelled` boolean NOT NULL DEFAULT false,
  `date_created` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `date_updated` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `is_synced` boolean NOT NULL DEFAULT true,
  CONSTRAINT `deposits_id` PRIMARY KEY (`id`),
  CONSTRAINT `deposits_transaction_id_unique` UNIQUE (`transaction_id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `withdrawals` (
  `id` char(36) NOT NULL,
  `transaction_id` varchar(100) COLLATE utf8mb4_bin,
  `member_id` char(36) NOT NULL,
  `issuer_id` char(36) NOT NULL,
  `amount` decimal(12,2) NOT NULL,
  `notes` text,
  `is_cancelled` boolean NOT NULL DEFAULT false,
  `date_created` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `date_updated` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `is_synced` boolean NOT NULL DEFAULT true,
  CONSTRAINT `withdrawals_id` PRIMARY KEY (`id`),
  CONSTRAINT `withdrawals_transaction_id_unique` UNIQUE (`transaction_id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `loans` (
  `id` char(36) NOT NULL,
  `member_id` char(36) NOT NULL,
  `issuer_id` char(36) NOT NULL,
  `amount` decimal(12,2) NOT NULL,
  `interest_rate` decimal(6,2) NOT NULL,
  `repayment_frequency` varchar(50) NOT NULL,
  `due_date` varchar(50) NOT NULL,
  `notes` text,
  `is_cancelled` boolean NOT NULL DEFAULT false,
  `date_created` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `date_updated` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `is_synced` boolean NOT NULL DEFAULT true,
  CONSTRAINT `loans_id` PRIMARY KEY (`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `loan_repayments` (
  `id` char(36) NOT NULL,
  `loan_id` char(36),
  `receiver_id` char(36) NOT NULL,
  `amount` decimal(12,2) NOT NULL,
  `notes` text,
  `is_cancelled` boolean NOT NULL DEFAULT false,
  `date_created` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `is_synced` boolean NOT NULL DEFAULT true,
  CONSTRAINT `loan_repayments_id` PRIMARY KEY (`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `fund_distributions` (
  `id` char(36) NOT NULL,
  `member_id` char(36) NOT NULL,
  `giver_id` char(36) NOT NULL,
  `amount` decimal(12,2) NOT NULL,
  `date_received` varchar(50) NOT NULL,
  `notes` text,
  `is_cancelled` boolean NOT NULL DEFAULT false,
  `date_created` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `date_updated` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `is_synced` boolean NOT NULL DEFAULT true,
  CONSTRAINT `fund_distributions_id` PRIMARY KEY (`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Cloud-only tables (mobile app + notification cron)
-- ------------------------------------------------------------

CREATE TABLE `notifications` (
  `id` char(36) NOT NULL,
  `member_id` char(36) NOT NULL,
  `title` varchar(255) NOT NULL,
  `body` text NOT NULL,
  `type` varchar(50) NOT NULL,
  `related_id` char(36),
  `is_read` boolean NOT NULL DEFAULT false,
  `date_created` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `notifications_id` PRIMARY KEY (`id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `member_notification_prefs` (
  `member_id` char(36) NOT NULL,
  `push_enabled` boolean NOT NULL DEFAULT true,
  `deposit_alerts` boolean NOT NULL DEFAULT true,
  `withdrawal_alerts` boolean NOT NULL DEFAULT true,
  `loan_alerts` boolean NOT NULL DEFAULT true,
  `reminder_alerts` boolean NOT NULL DEFAULT true,
  `date_updated` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `member_notification_prefs_member_id` PRIMARY KEY (`member_id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `member_push_subscriptions` (
  `id` char(36) NOT NULL,
  `member_id` char(36) NOT NULL,
  `subscription_id` varchar(255) NOT NULL,
  `push_token` varchar(500),
  `platform` varchar(20),
  `status` varchar(20) NOT NULL DEFAULT 'active',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `member_push_subscriptions_id` PRIMARY KEY (`id`),
  CONSTRAINT `member_push_subscriptions_member_sub_unique` UNIQUE (`member_id`, `subscription_id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `notification_events` (
  `id` char(36) NOT NULL,
  `type` varchar(50) NOT NULL,
  `member_id` char(36) NOT NULL,
  `entity_id` char(36) NOT NULL,
  `payload` json NOT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'PENDING',
  `attempt_count` int NOT NULL DEFAULT 0,
  `available_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `claimed_at` datetime,
  `processed_at` datetime,
  `last_error` text,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `notification_events_id` PRIMARY KEY (`id`),
  CONSTRAINT `notification_events_type_entity_unique` UNIQUE (`type`, `entity_id`)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Foreign keys (same names and actions as the original migration)
-- ------------------------------------------------------------

ALTER TABLE `members` ADD CONSTRAINT `members_creator_id_users_id_fk` FOREIGN KEY (`creator_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;
ALTER TABLE `deposits` ADD CONSTRAINT `deposits_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE cascade ON UPDATE no action;
ALTER TABLE `deposits` ADD CONSTRAINT `deposits_received_by_users_id_fk` FOREIGN KEY (`received_by`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;
ALTER TABLE `withdrawals` ADD CONSTRAINT `withdrawals_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE cascade ON UPDATE no action;
ALTER TABLE `withdrawals` ADD CONSTRAINT `withdrawals_issuer_id_users_id_fk` FOREIGN KEY (`issuer_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;
ALTER TABLE `loans` ADD CONSTRAINT `loans_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE cascade ON UPDATE no action;
ALTER TABLE `loans` ADD CONSTRAINT `loans_issuer_id_users_id_fk` FOREIGN KEY (`issuer_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;
ALTER TABLE `loan_repayments` ADD CONSTRAINT `loan_repayments_loan_id_loans_id_fk` FOREIGN KEY (`loan_id`) REFERENCES `loans`(`id`) ON DELETE cascade ON UPDATE no action;
ALTER TABLE `loan_repayments` ADD CONSTRAINT `loan_repayments_receiver_id_users_id_fk` FOREIGN KEY (`receiver_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;
ALTER TABLE `fund_distributions` ADD CONSTRAINT `fund_distributions_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE cascade ON UPDATE no action;
ALTER TABLE `fund_distributions` ADD CONSTRAINT `fund_distributions_giver_id_users_id_fk` FOREIGN KEY (`giver_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;
ALTER TABLE `notifications` ADD CONSTRAINT `notifications_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE cascade ON UPDATE no action;
ALTER TABLE `member_notification_prefs` ADD CONSTRAINT `member_notification_prefs_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE cascade ON UPDATE no action;
ALTER TABLE `member_push_subscriptions` ADD CONSTRAINT `member_push_subscriptions_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE cascade ON UPDATE no action;
ALTER TABLE `notification_events` ADD CONSTRAINT `notification_events_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE cascade ON UPDATE no action;

CREATE INDEX `notification_events_status_available_idx` ON `notification_events` (`status`, `available_at`);

SET FOREIGN_KEY_CHECKS = 1;

-- ------------------------------------------------------------
-- Drizzle migration ledger
-- ------------------------------------------------------------
-- The schema above is what migrations 0000-0003 produce on a utf8mb4
-- database, so mark them applied; otherwise `db:migrate` would replay
-- them and fail on already-existing objects.

CREATE TABLE `__drizzle_migrations` (
  `id` serial PRIMARY KEY,
  `hash` text NOT NULL,
  `created_at` bigint
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `__drizzle_migrations` (`hash`, `created_at`)
VALUES ('cc7d706d9a746ccb9da17ecd3fbf13a159397618969d8b664a0c2ffa3f205d79', 1796740642036);

-- ------------------------------------------------------------
-- Make utf8mb4 the database default too, so any future table created
-- without an explicit charset still gets it.
--
-- This is the only statement that can be refused (it needs ALTER on the
-- database object). It runs last on purpose: if phpMyAdmin reports
-- "#1044 Access denied" here, everything above already succeeded and you
-- can ignore it - every table in this script pins its own charset.
-- ------------------------------------------------------------

ALTER DATABASE `efferve2_credence` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
