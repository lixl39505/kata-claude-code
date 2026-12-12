CREATE TABLE `api_tokens` (
	`id` text PRIMARY KEY,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`token_hash` text NOT NULL,
	`last_used_at` text,
	`revoked_at` text,
	`created_at` text NOT NULL,
	CONSTRAINT `fk_api_tokens_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `blocked_edges` (
	`issue_number` integer NOT NULL,
	`blocker_number` integer NOT NULL,
	CONSTRAINT `blocked_edges_pk` PRIMARY KEY(`issue_number`, `blocker_number`),
	CONSTRAINT `fk_blocked_edges_issue_number_issues_number_fk` FOREIGN KEY (`issue_number`) REFERENCES `issues`(`number`) ON DELETE CASCADE,
	CONSTRAINT `fk_blocked_edges_blocker_number_issues_number_fk` FOREIGN KEY (`blocker_number`) REFERENCES `issues`(`number`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `issue_labels` (
	`issue_number` integer NOT NULL,
	`label` text NOT NULL,
	CONSTRAINT `issue_labels_pk` PRIMARY KEY(`issue_number`, `label`),
	CONSTRAINT `fk_issue_labels_issue_number_issues_number_fk` FOREIGN KEY (`issue_number`) REFERENCES `issues`(`number`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `sub_issues` (
	`child_number` integer PRIMARY KEY,
	`parent_number` integer NOT NULL,
	`position` integer NOT NULL,
	CONSTRAINT `fk_sub_issues_child_number_issues_number_fk` FOREIGN KEY (`child_number`) REFERENCES `issues`(`number`) ON DELETE CASCADE,
	CONSTRAINT `fk_sub_issues_parent_number_issues_number_fk` FOREIGN KEY (`parent_number`) REFERENCES `issues`(`number`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `api_tokens_user_id_idx` ON `api_tokens` (`user_id`);--> statement-breakpoint
CREATE INDEX `blocked_edges_blocker_number_idx` ON `blocked_edges` (`blocker_number`);--> statement-breakpoint
CREATE INDEX `issue_labels_label_idx` ON `issue_labels` (`label`);--> statement-breakpoint
CREATE INDEX `sub_issues_parent_number_idx` ON `sub_issues` (`parent_number`);