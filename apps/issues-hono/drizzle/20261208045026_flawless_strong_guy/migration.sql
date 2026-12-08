CREATE TABLE `issues` (
	`number` integer PRIMARY KEY AUTOINCREMENT,
	`project_id` text NOT NULL,
	`title` text NOT NULL,
	`body` text NOT NULL,
	`state` text DEFAULT 'OPEN' NOT NULL,
	`close_reason` text,
	`priority` text DEFAULT 'MEDIUM' NOT NULL,
	`assignee_id` text,
	`created_by_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_issues_project_id_projects_id_fk` FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_issues_assignee_id_users_id_fk` FOREIGN KEY (`assignee_id`) REFERENCES `users`(`id`) ON DELETE SET NULL,
	CONSTRAINT `fk_issues_created_by_id_users_id_fk` FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`)
);
--> statement-breakpoint
CREATE INDEX `issues_project_id_idx` ON `issues` (`project_id`);--> statement-breakpoint
CREATE INDEX `issues_assignee_id_idx` ON `issues` (`assignee_id`);--> statement-breakpoint
CREATE INDEX `issues_state_idx` ON `issues` (`state`);