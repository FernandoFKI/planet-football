CREATE TABLE `season_leaders` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`season_id` bigint unsigned NOT NULL,
	`kind` enum('SCORERS','ASSISTS') NOT NULL,
	`position` tinyint unsigned NOT NULL,
	`player_id` bigint unsigned NOT NULL,
	`club_id` bigint unsigned,
	`goals` int unsigned NOT NULL DEFAULT 0,
	`penalties` int unsigned NOT NULL DEFAULT 0,
	`assists` int unsigned NOT NULL DEFAULT 0,
	`appearances` int unsigned,
	`source` varchar(32) NOT NULL,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `season_leaders_id` PRIMARY KEY(`id`),
	CONSTRAINT `season_leaders_uq` UNIQUE(`season_id`,`kind`,`player_id`)
);
--> statement-breakpoint
ALTER TABLE `season_leaders` ADD CONSTRAINT `season_leaders_season_id_seasons_id_fk` FOREIGN KEY (`season_id`) REFERENCES `seasons`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `season_leaders` ADD CONSTRAINT `season_leaders_player_id_players_id_fk` FOREIGN KEY (`player_id`) REFERENCES `players`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `season_leaders` ADD CONSTRAINT `season_leaders_club_id_clubs_id_fk` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `season_leaders_order_idx` ON `season_leaders` (`season_id`,`kind`,`position`);--> statement-breakpoint
CREATE INDEX `season_leaders_player_idx` ON `season_leaders` (`player_id`);