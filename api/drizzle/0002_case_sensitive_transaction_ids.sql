-- The desktop stores transaction_id in SQLite with the default BINARY
-- collation (case-sensitive, byte comparison). MariaDB's default
-- utf8mb4_unicode_ci is case-insensitive, so 'DEP-1' and 'dep-1' would collide
-- on the UNIQUE index and silently merge two distinct local rows.
-- Pin these two columns to utf8mb4_bin to match SQLite.
--
-- Do NOT convert the whole database to utf8mb4_bin: `users.username` is
-- declared COLLATE NOCASE in SQLite, so it must stay case-insensitive.
ALTER TABLE `deposits` MODIFY `transaction_id` varchar(100) COLLATE utf8mb4_bin NULL DEFAULT NULL;--> statement-breakpoint
ALTER TABLE `withdrawals` MODIFY `transaction_id` varchar(100) COLLATE utf8mb4_bin NULL DEFAULT NULL;
