CREATE TABLE `deposits` (
	`id` char(36) NOT NULL,
	`transaction_id` varchar(100),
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
	CONSTRAINT `deposits_id` PRIMARY KEY(`id`),
	CONSTRAINT `deposits_transaction_id_unique` UNIQUE(`transaction_id`)
);
--> statement-breakpoint
CREATE TABLE `fund_distributions` (
	`id` char(36) NOT NULL,
	`member_id` char(36) NOT NULL,
	`giver_id` char(36) NOT NULL,
	`amount` decimal(12,2) NOT NULL,
	`date_received` varchar(50) NOT NULL,
	`notes` text,
	`date_created` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`is_synced` boolean NOT NULL DEFAULT true,
	CONSTRAINT `fund_distributions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `loan_repayments` (
	`id` char(36) NOT NULL,
	`loan_id` char(36),
	`receiver_id` char(36) NOT NULL,
	`amount` decimal(12,2) NOT NULL,
	`notes` text,
	`is_cancelled` boolean NOT NULL DEFAULT false,
	`date_created` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`is_synced` boolean NOT NULL DEFAULT true,
	CONSTRAINT `loan_repayments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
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
	CONSTRAINT `loans_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `member_notification_prefs` (
	`member_id` char(36) NOT NULL,
	`push_enabled` boolean NOT NULL DEFAULT true,
	`deposit_alerts` boolean NOT NULL DEFAULT true,
	`withdrawal_alerts` boolean NOT NULL DEFAULT true,
	`loan_alerts` boolean NOT NULL DEFAULT true,
	`reminder_alerts` boolean NOT NULL DEFAULT true,
	`date_updated` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `member_notification_prefs_member_id` PRIMARY KEY(`member_id`)
);
--> statement-breakpoint
CREATE TABLE `member_push_subscriptions` (
	`id` char(36) NOT NULL,
	`member_id` char(36) NOT NULL,
	`subscription_id` varchar(255) NOT NULL,
	`push_token` varchar(500),
	`platform` varchar(20),
	`status` varchar(20) NOT NULL DEFAULT 'active',
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `member_push_subscriptions_id` PRIMARY KEY(`id`),
	CONSTRAINT `member_push_subscriptions_member_sub_unique` UNIQUE(`member_id`,`subscription_id`)
);
--> statement-breakpoint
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
	CONSTRAINT `members_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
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
	CONSTRAINT `notification_events_id` PRIMARY KEY(`id`),
	CONSTRAINT `notification_events_type_entity_unique` UNIQUE(`type`,`entity_id`)
);
--> statement-breakpoint
CREATE TABLE `notifications` (
	`id` char(36) NOT NULL,
	`member_id` char(36) NOT NULL,
	`title` varchar(255) NOT NULL,
	`body` text NOT NULL,
	`type` varchar(50) NOT NULL,
	`related_id` char(36),
	`is_read` boolean NOT NULL DEFAULT false,
	`date_created` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `notifications_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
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
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `users_username_unique` UNIQUE(`username`)
);
--> statement-breakpoint
CREATE TABLE `withdrawals` (
	`id` char(36) NOT NULL,
	`transaction_id` varchar(100),
	`member_id` char(36) NOT NULL,
	`issuer_id` char(36) NOT NULL,
	`amount` decimal(12,2) NOT NULL,
	`notes` text,
	`is_cancelled` boolean NOT NULL DEFAULT false,
	`date_created` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`date_updated` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`is_synced` boolean NOT NULL DEFAULT true,
	CONSTRAINT `withdrawals_id` PRIMARY KEY(`id`),
	CONSTRAINT `withdrawals_transaction_id_unique` UNIQUE(`transaction_id`)
);
--> statement-breakpoint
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
ALTER TABLE `members` ADD CONSTRAINT `members_creator_id_users_id_fk` FOREIGN KEY (`creator_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `notification_events` ADD CONSTRAINT `notification_events_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `notifications` ADD CONSTRAINT `notifications_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `withdrawals` ADD CONSTRAINT `withdrawals_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `withdrawals` ADD CONSTRAINT `withdrawals_issuer_id_users_id_fk` FOREIGN KEY (`issuer_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `notification_events_status_available_idx` ON `notification_events` (`status`,`available_at`);