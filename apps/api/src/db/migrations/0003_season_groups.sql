CREATE TABLE `season_groups` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`season_id` bigint unsigned NOT NULL,
	`club_id` bigint unsigned NOT NULL,
	`name` varchar(40) NOT NULL,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `season_groups_id` PRIMARY KEY(`id`),
	CONSTRAINT `season_groups_uq` UNIQUE(`season_id`,`club_id`)
);
--> statement-breakpoint
ALTER TABLE `season_groups` ADD CONSTRAINT `season_groups_season_id_seasons_id_fk` FOREIGN KEY (`season_id`) REFERENCES `seasons`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `season_groups` ADD CONSTRAINT `season_groups_club_id_clubs_id_fk` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE no action ON UPDATE no action;