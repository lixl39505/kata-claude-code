CREATE TABLE `audit_logs` (
	`id` text PRIMARY KEY,
	`action` text NOT NULL,
	`actor_id` text NOT NULL,
	`target_type` text,
	`target_id` text,
	`details` text,
	`created_at` text NOT NULL,
	CONSTRAINT `fk_audit_logs_actor_id_users_id_fk` FOREIGN KEY (`actor_id`) REFERENCES `users`(`id`)
);
--> statement-breakpoint
CREATE TABLE `comments` (
	`id` text PRIMARY KEY,
	`issue_number` integer NOT NULL,
	`author_id` text NOT NULL,
	`content` text NOT NULL,
	`created_at` text NOT NULL,
	CONSTRAINT `fk_comments_issue_number_issues_number_fk` FOREIGN KEY (`issue_number`) REFERENCES `issues`(`number`) ON DELETE CASCADE,
	CONSTRAINT `fk_comments_author_id_users_id_fk` FOREIGN KEY (`author_id`) REFERENCES `users`(`id`)
);
--> statement-breakpoint
CREATE INDEX `audit_logs_created_at_idx` ON `audit_logs` (`created_at`);--> statement-breakpoint
CREATE INDEX `comments_issue_number_idx` ON `comments` (`issue_number`);