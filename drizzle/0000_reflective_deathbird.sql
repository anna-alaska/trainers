CREATE TABLE `foods` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`date` text NOT NULL,
	`meal` text NOT NULL,
	`name` text NOT NULL,
	`mode` text NOT NULL,
	`kcal_per_100` real,
	`grams` real,
	`calories` real NOT NULL,
	`comment` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `foods_user_date_idx` ON `foods` (`user_id`,`date`);--> statement-breakpoint
CREATE TABLE `measurements` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`date` text NOT NULL,
	`weight` real NOT NULL,
	`waist` real NOT NULL,
	`hips` real NOT NULL,
	`chest` real NOT NULL,
	`left_calf` real NOT NULL,
	`right_calf` real NOT NULL,
	`right_arm` real NOT NULL,
	`left_arm` real NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `measurements_user_date_unique` ON `measurements` (`user_id`,`date`);--> statement-breakpoint
CREATE INDEX `measurements_user_date_idx` ON `measurements` (`user_id`,`date`);--> statement-breakpoint
CREATE TABLE `shares` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_user_id` text NOT NULL,
	`trainer_email` text NOT NULL,
	`trainer_user_id` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `shares_owner_email_unique` ON `shares` (`owner_user_id`,`trainer_email`);--> statement-breakpoint
CREATE INDEX `shares_trainer_idx` ON `shares` (`trainer_email`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`name` text NOT NULL,
	`role` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);