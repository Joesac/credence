-- cPanel creates databases with a latin1 default on most servers, and the
-- generated CREATE TABLE statements did not pin a charset, so every text
-- column inherited latin1. Convert the whole schema to utf8mb4 so names,
-- notes and push payloads can hold any character.
--
-- ALTER TABLE ... CONVERT TO CHARACTER SET rewrites the referenced char(36)
-- primary keys as well, and MariaDB refuses that while a foreign key still
-- points at them ("Cannot change column 'id': used in a foreign key
-- constraint"). So the fifteen foreign keys are dropped first and re-created
-- afterwards, with identical definitions.
--
-- This file is safe to re-run: CONVERT TO on an already-utf8mb4 table is a
-- no-op, and the DROP/ADD pairs are executed as a unit.

SET FOREIGN_KEY_CHECKS = 0;--> statement-breakpoint

ALTER TABLE `deposits` DROP FOREIGN KEY `deposits_member_id_members_id_fk`;--> statement-breakpoint
ALTER TABLE `deposits` DROP FOREIGN KEY `deposits_received_by_users_id_fk`;--> statement-breakpoint
ALTER TABLE `fund_distributions` DROP FOREIGN KEY `fund_distributions_member_id_members_id_fk`;--> statement-breakpoint
ALTER TABLE `fund_distributions` DROP FOREIGN KEY `fund_distributions_giver_id_users_id_fk`;--> statement-breakpoint
ALTER TABLE `loan_repayments` DROP FOREIGN KEY `loan_repayments_loan_id_loans_id_fk`;--> statement-breakpoint
ALTER TABLE `loan_repayments` DROP FOREIGN KEY `loan_repayments_receiver_id_users_id_fk`;--> statement-breakpoint
ALTER TABLE `loans` DROP FOREIGN KEY `loans_member_id_members_id_fk`;--> statement-breakpoint
ALTER TABLE `loans` DROP FOREIGN KEY `loans_issuer_id_users_id_fk`;--> statement-breakpoint
ALTER TABLE `member_notification_prefs` DROP FOREIGN KEY `member_notification_prefs_member_id_members_id_fk`;--> statement-breakpoint
ALTER TABLE `member_push_subscriptions` DROP FOREIGN KEY `member_push_subscriptions_member_id_members_id_fk`;--> statement-breakpoint
ALTER TABLE `members` DROP FOREIGN KEY `members_creator_id_users_id_fk`;--> statement-breakpoint
ALTER TABLE `notification_events` DROP FOREIGN KEY `notification_events_member_id_members_id_fk`;--> statement-breakpoint
ALTER TABLE `notifications` DROP FOREIGN KEY `notifications_member_id_members_id_fk`;--> statement-breakpoint
ALTER TABLE `withdrawals` DROP FOREIGN KEY `withdrawals_member_id_members_id_fk`;--> statement-breakpoint
ALTER TABLE `withdrawals` DROP FOREIGN KEY `withdrawals_issuer_id_users_id_fk`;--> statement-breakpoint

ALTER TABLE `users` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;--> statement-breakpoint
ALTER TABLE `members` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;--> statement-breakpoint
ALTER TABLE `deposits` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;--> statement-breakpoint
ALTER TABLE `withdrawals` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;--> statement-breakpoint
ALTER TABLE `loans` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;--> statement-breakpoint
ALTER TABLE `loan_repayments` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;--> statement-breakpoint
ALTER TABLE `fund_distributions` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;--> statement-breakpoint
ALTER TABLE `notifications` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;--> statement-breakpoint
ALTER TABLE `member_notification_prefs` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;--> statement-breakpoint
ALTER TABLE `notification_events` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;--> statement-breakpoint
ALTER TABLE `member_push_subscriptions` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;--> statement-breakpoint

-- CONVERT TO resets every column's collation, so pin the two SQLite-BINARY
-- columns again (see 0002): transaction ids are case-sensitive in SQLite,
-- while usernames are COLLATE NOCASE and stay case-insensitive here.
ALTER TABLE `deposits` MODIFY `transaction_id` varchar(100) COLLATE utf8mb4_bin NULL DEFAULT NULL;--> statement-breakpoint
ALTER TABLE `withdrawals` MODIFY `transaction_id` varchar(100) COLLATE utf8mb4_bin NULL DEFAULT NULL;--> statement-breakpoint

SET FOREIGN_KEY_CHECKS = 1;--> statement-breakpoint

ALTER TABLE `members` ADD CONSTRAINT `members_creator_id_users_id_fk` FOREIGN KEY (`creator_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `deposits` ADD CONSTRAINT `deposits_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `deposits` ADD CONSTRAINT `deposits_received_by_users_id_fk` FOREIGN KEY (`received_by`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `fund_distributions` ADD CONSTRAINT `fund_distributions_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `fund_distributions` ADD CONSTRAINT `fund_distributions_giver_id_users_id_fk` FOREIGN KEY (`giver_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `loan_repayments` ADD CONSTRAINT `loan_repayments_loan_id_loans_id_fk` FOREIGN KEY (`loan_id`) REFERENCES `loans`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `loan_repayments` ADD CONSTRAINT `loan_repayments_receiver_id_users_id_fk` FOREIGN KEY (`receiver_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `loans` ADD CONSTRAINT `loans_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `loans` ADD CONSTRAINT `loans_issuer_id_users_id_fk` FOREIGN KEY (`issuer_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `member_notification_prefs` ADD CONSTRAINT `member_notification_prefs_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `member_push_subscriptions` ADD CONSTRAINT `member_push_subscriptions_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `notification_events` ADD CONSTRAINT `notification_events_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `notifications` ADD CONSTRAINT `notifications_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `withdrawals` ADD CONSTRAINT `withdrawals_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `withdrawals` ADD CONSTRAINT `withdrawals_issuer_id_users_id_fk` FOREIGN KEY (`issuer_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint

-- Keep this last: if the MySQL user lacks ALTER on the database object, the
-- failure leaves the tables fully converted and every foreign key restored;
-- only future CREATE TABLE defaults keep the old charset in that case.
ALTER DATABASE `efferve2_credence` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
