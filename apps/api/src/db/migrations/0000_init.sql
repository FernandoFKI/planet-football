CREATE TABLE `cities` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`region_id` bigint unsigned,
	`country_id` bigint unsigned NOT NULL,
	`name` varchar(120) NOT NULL,
	`normalized_name` varchar(120) NOT NULL,
	`lat` decimal(9,6) NOT NULL,
	`lng` decimal(9,6) NOT NULL,
	`timezone` varchar(64) NOT NULL,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `cities_id` PRIMARY KEY(`id`),
	CONSTRAINT `cities_region_name_uq` UNIQUE(`region_id`,`normalized_name`)
);
--> statement-breakpoint
CREATE TABLE `club_stadiums` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`club_id` bigint unsigned NOT NULL,
	`stadium_id` bigint unsigned NOT NULL,
	`is_primary` boolean NOT NULL DEFAULT true,
	`valid_from` date,
	`valid_until` date,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `club_stadiums_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `clubs` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`provider` varchar(32) NOT NULL,
	`external_id` varchar(64) NOT NULL,
	`country_id` bigint unsigned NOT NULL,
	`city_id` bigint unsigned,
	`name` varchar(120) NOT NULL,
	`short_name` varchar(40),
	`logo_url` varchar(255),
	`primary_color` char(7),
	`secondary_color` char(7),
	`text_color` char(7),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `clubs_id` PRIMARY KEY(`id`),
	CONSTRAINT `clubs_external_uq` UNIQUE(`provider`,`external_id`)
);
--> statement-breakpoint
CREATE TABLE `competitions` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`provider` varchar(32) NOT NULL,
	`external_id` varchar(64) NOT NULL,
	`country_id` bigint unsigned,
	`name` varchar(120) NOT NULL,
	`type` enum('LEAGUE','CUP','INTERNATIONAL') NOT NULL,
	`logo_url` varchar(255),
	`is_monitored` boolean NOT NULL DEFAULT false,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `competitions_id` PRIMARY KEY(`id`),
	CONSTRAINT `competitions_external_uq` UNIQUE(`provider`,`external_id`)
);
--> statement-breakpoint
CREATE TABLE `countries` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`iso2` char(2),
	`code` varchar(10) NOT NULL,
	`name` varchar(100) NOT NULL,
	`geo_key` varchar(64) NOT NULL,
	`centroid_lat` decimal(9,6) NOT NULL,
	`centroid_lng` decimal(9,6) NOT NULL,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `countries_id` PRIMARY KEY(`id`),
	CONSTRAINT `countries_code_uq` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `lineup_players` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`lineup_id` bigint unsigned NOT NULL,
	`player_id` bigint unsigned NOT NULL,
	`shirt_number` tinyint,
	`position` varchar(8),
	`grid` varchar(8),
	`is_starter` boolean NOT NULL,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `lineup_players_id` PRIMARY KEY(`id`),
	CONSTRAINT `lineup_players_uq` UNIQUE(`lineup_id`,`player_id`)
);
--> statement-breakpoint
CREATE TABLE `lineups` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`match_id` bigint unsigned NOT NULL,
	`team_id` bigint unsigned NOT NULL,
	`formation` varchar(12),
	`coach_name` varchar(120),
	`kit_primary_color` char(7),
	`kit_number_color` char(7),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `lineups_id` PRIMARY KEY(`id`),
	CONSTRAINT `lineups_match_team_uq` UNIQUE(`match_id`,`team_id`)
);
--> statement-breakpoint
CREATE TABLE `match_events` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`match_id` bigint unsigned NOT NULL,
	`external_id` varchar(64),
	`fingerprint` varchar(80) NOT NULL,
	`type` enum('GOAL','OWN_GOAL','PENALTY_GOAL','MISSED_PENALTY','YELLOW','SECOND_YELLOW','RED','SUBSTITUTION','VAR') NOT NULL,
	`detail` varchar(120),
	`team_id` bigint unsigned,
	`player_id` bigint unsigned,
	`assist_player_id` bigint unsigned,
	`minute` tinyint NOT NULL,
	`extra_minute` tinyint,
	`status` enum('VALID','CORRECTED','CANCELLED') NOT NULL DEFAULT 'VALID',
	`missing_count` tinyint NOT NULL DEFAULT 0,
	`first_seen_at` datetime(3) NOT NULL,
	`last_seen_at` datetime(3) NOT NULL,
	`cancelled_at` datetime(3),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `match_events_id` PRIMARY KEY(`id`),
	CONSTRAINT `match_events_fingerprint_uq` UNIQUE(`match_id`,`fingerprint`),
	CONSTRAINT `match_events_external_uq` UNIQUE(`match_id`,`external_id`)
);
--> statement-breakpoint
CREATE TABLE `match_statistics` (
	`match_id` bigint unsigned NOT NULL,
	`team_id` bigint unsigned NOT NULL,
	`period` enum('ALL','1H','2H','ET') NOT NULL,
	`stat_type` varchar(40) NOT NULL,
	`value_numeric` decimal(10,2),
	`value_text` varchar(40),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `match_statistics_match_id_team_id_period_stat_type_pk` PRIMARY KEY(`match_id`,`team_id`,`period`,`stat_type`)
);
--> statement-breakpoint
CREATE TABLE `matches` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`provider` varchar(32) NOT NULL,
	`external_id` varchar(64) NOT NULL,
	`competition_id` bigint unsigned NOT NULL,
	`season_id` bigint unsigned NOT NULL,
	`home_team_id` bigint unsigned NOT NULL,
	`away_team_id` bigint unsigned NOT NULL,
	`stadium_id` bigint unsigned,
	`status` enum('SCHEDULED','LIVE','HALFTIME','FINISHED','POSTPONED','CANCELLED','SUSPENDED') NOT NULL,
	`current_period` enum('1H','HT','2H','ET','PEN'),
	`minute` tinyint,
	`extra_minute` tinyint,
	`home_score` tinyint,
	`away_score` tinyint,
	`home_penalties` tinyint,
	`away_penalties` tinyint,
	`scheduled_at_utc` datetime(3) NOT NULL,
	`started_at_utc` datetime(3),
	`finished_at_utc` datetime(3),
	`round` varchar(60),
	`location_source` enum('STADIUM','CITY','CLUB','NONE') NOT NULL DEFAULT 'NONE',
	`location_lat` decimal(9,6),
	`location_lng` decimal(9,6),
	`last_synced_at` datetime(3),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `matches_id` PRIMARY KEY(`id`),
	CONSTRAINT `matches_external_uq` UNIQUE(`provider`,`external_id`)
);
--> statement-breakpoint
CREATE TABLE `players` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`provider` varchar(32) NOT NULL,
	`external_id` varchar(64) NOT NULL,
	`name` varchar(120) NOT NULL,
	`first_name` varchar(80),
	`last_name` varchar(80),
	`nationality_country_id` bigint unsigned,
	`position` enum('GK','DF','MF','FW'),
	`photo_url` varchar(255),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `players_id` PRIMARY KEY(`id`),
	CONSTRAINT `players_external_uq` UNIQUE(`provider`,`external_id`)
);
--> statement-breakpoint
CREATE TABLE `regions` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`country_id` bigint unsigned NOT NULL,
	`code` varchar(10) NOT NULL,
	`name` varchar(100) NOT NULL,
	`geo_key` varchar(64) NOT NULL,
	`centroid_lat` decimal(9,6) NOT NULL,
	`centroid_lng` decimal(9,6) NOT NULL,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `regions_id` PRIMARY KEY(`id`),
	CONSTRAINT `regions_country_code_uq` UNIQUE(`country_id`,`code`),
	CONSTRAINT `regions_geo_key_uq` UNIQUE(`geo_key`)
);
--> statement-breakpoint
CREATE TABLE `seasons` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`competition_id` bigint unsigned NOT NULL,
	`provider` varchar(32) NOT NULL,
	`external_id` varchar(64) NOT NULL,
	`name` varchar(20) NOT NULL,
	`start_date` date,
	`end_date` date,
	`is_current` boolean NOT NULL DEFAULT false,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `seasons_id` PRIMARY KEY(`id`),
	CONSTRAINT `seasons_external_uq` UNIQUE(`provider`,`external_id`),
	CONSTRAINT `seasons_competition_name_uq` UNIQUE(`competition_id`,`name`)
);
--> statement-breakpoint
CREATE TABLE `stadiums` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`provider` varchar(32) NOT NULL,
	`external_id` varchar(64) NOT NULL,
	`city_id` bigint unsigned,
	`name` varchar(150) NOT NULL,
	`capacity` int,
	`lat` decimal(9,6),
	`lng` decimal(9,6),
	`stadium_type` enum('SMALL','MEDIUM','LARGE','ARENA') NOT NULL DEFAULT 'MEDIUM',
	`tiers` tinyint NOT NULL DEFAULT 2,
	`has_roof` boolean NOT NULL DEFAULT false,
	`model_url` varchar(255),
	`camera_distance` decimal(6,2),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `stadiums_id` PRIMARY KEY(`id`),
	CONSTRAINT `stadiums_external_uq` UNIQUE(`provider`,`external_id`)
);
--> statement-breakpoint
CREATE TABLE `sync_state` (
	`match_id` bigint unsigned NOT NULL,
	`poll_tier` enum('SCHEDULED','UPCOMING','LIVE','COOLDOWN','DONE') NOT NULL,
	`next_poll_at` datetime(3) NOT NULL,
	`last_success_at` datetime(3),
	`last_snapshot_hash` char(64),
	`consecutive_errors` tinyint NOT NULL DEFAULT 0,
	`last_error` varchar(255),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `sync_state_match_id` PRIMARY KEY(`match_id`)
);
--> statement-breakpoint
CREATE TABLE `unmatched_locations` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`entity_type` enum('STADIUM','CLUB') NOT NULL,
	`entity_id` bigint unsigned NOT NULL,
	`raw_city` varchar(120) NOT NULL,
	`raw_country` varchar(100) NOT NULL,
	`resolved` boolean NOT NULL DEFAULT false,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `unmatched_locations_id` PRIMARY KEY(`id`),
	CONSTRAINT `unmatched_locations_uq` UNIQUE(`entity_type`,`entity_id`)
);
--> statement-breakpoint
ALTER TABLE `cities` ADD CONSTRAINT `cities_region_id_regions_id_fk` FOREIGN KEY (`region_id`) REFERENCES `regions`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `cities` ADD CONSTRAINT `cities_country_id_countries_id_fk` FOREIGN KEY (`country_id`) REFERENCES `countries`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `club_stadiums` ADD CONSTRAINT `club_stadiums_club_id_clubs_id_fk` FOREIGN KEY (`club_id`) REFERENCES `clubs`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `club_stadiums` ADD CONSTRAINT `club_stadiums_stadium_id_stadiums_id_fk` FOREIGN KEY (`stadium_id`) REFERENCES `stadiums`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `clubs` ADD CONSTRAINT `clubs_country_id_countries_id_fk` FOREIGN KEY (`country_id`) REFERENCES `countries`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `clubs` ADD CONSTRAINT `clubs_city_id_cities_id_fk` FOREIGN KEY (`city_id`) REFERENCES `cities`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `competitions` ADD CONSTRAINT `competitions_country_id_countries_id_fk` FOREIGN KEY (`country_id`) REFERENCES `countries`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `lineup_players` ADD CONSTRAINT `lineup_players_lineup_id_lineups_id_fk` FOREIGN KEY (`lineup_id`) REFERENCES `lineups`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `lineup_players` ADD CONSTRAINT `lineup_players_player_id_players_id_fk` FOREIGN KEY (`player_id`) REFERENCES `players`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `lineups` ADD CONSTRAINT `lineups_match_id_matches_id_fk` FOREIGN KEY (`match_id`) REFERENCES `matches`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `lineups` ADD CONSTRAINT `lineups_team_id_clubs_id_fk` FOREIGN KEY (`team_id`) REFERENCES `clubs`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `match_events` ADD CONSTRAINT `match_events_match_id_matches_id_fk` FOREIGN KEY (`match_id`) REFERENCES `matches`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `match_events` ADD CONSTRAINT `match_events_team_id_clubs_id_fk` FOREIGN KEY (`team_id`) REFERENCES `clubs`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `match_events` ADD CONSTRAINT `match_events_player_id_players_id_fk` FOREIGN KEY (`player_id`) REFERENCES `players`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `match_events` ADD CONSTRAINT `match_events_assist_player_id_players_id_fk` FOREIGN KEY (`assist_player_id`) REFERENCES `players`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `match_statistics` ADD CONSTRAINT `match_statistics_match_id_matches_id_fk` FOREIGN KEY (`match_id`) REFERENCES `matches`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `match_statistics` ADD CONSTRAINT `match_statistics_team_id_clubs_id_fk` FOREIGN KEY (`team_id`) REFERENCES `clubs`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `matches` ADD CONSTRAINT `matches_competition_id_competitions_id_fk` FOREIGN KEY (`competition_id`) REFERENCES `competitions`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `matches` ADD CONSTRAINT `matches_season_id_seasons_id_fk` FOREIGN KEY (`season_id`) REFERENCES `seasons`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `matches` ADD CONSTRAINT `matches_home_team_id_clubs_id_fk` FOREIGN KEY (`home_team_id`) REFERENCES `clubs`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `matches` ADD CONSTRAINT `matches_away_team_id_clubs_id_fk` FOREIGN KEY (`away_team_id`) REFERENCES `clubs`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `matches` ADD CONSTRAINT `matches_stadium_id_stadiums_id_fk` FOREIGN KEY (`stadium_id`) REFERENCES `stadiums`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `players` ADD CONSTRAINT `players_nationality_country_id_countries_id_fk` FOREIGN KEY (`nationality_country_id`) REFERENCES `countries`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `regions` ADD CONSTRAINT `regions_country_id_countries_id_fk` FOREIGN KEY (`country_id`) REFERENCES `countries`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `seasons` ADD CONSTRAINT `seasons_competition_id_competitions_id_fk` FOREIGN KEY (`competition_id`) REFERENCES `competitions`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `stadiums` ADD CONSTRAINT `stadiums_city_id_cities_id_fk` FOREIGN KEY (`city_id`) REFERENCES `cities`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sync_state` ADD CONSTRAINT `sync_state_match_id_matches_id_fk` FOREIGN KEY (`match_id`) REFERENCES `matches`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `cities_country_name_idx` ON `cities` (`country_id`,`normalized_name`);--> statement-breakpoint
CREATE INDEX `club_stadiums_club_idx` ON `club_stadiums` (`club_id`,`is_primary`);--> statement-breakpoint
CREATE INDEX `club_stadiums_stadium_idx` ON `club_stadiums` (`stadium_id`);--> statement-breakpoint
CREATE INDEX `clubs_name_idx` ON `clubs` (`name`);--> statement-breakpoint
CREATE INDEX `countries_iso2_idx` ON `countries` (`iso2`);--> statement-breakpoint
CREATE INDEX `match_events_timeline_idx` ON `match_events` (`match_id`,`status`,`minute`);--> statement-breakpoint
CREATE INDEX `matches_status_date_idx` ON `matches` (`status`,`scheduled_at_utc`);--> statement-breakpoint
CREATE INDEX `matches_stadium_date_idx` ON `matches` (`stadium_id`,`scheduled_at_utc`);--> statement-breakpoint
CREATE INDEX `matches_competition_season_idx` ON `matches` (`competition_id`,`season_id`);--> statement-breakpoint
CREATE INDEX `matches_home_idx` ON `matches` (`home_team_id`);--> statement-breakpoint
CREATE INDEX `matches_away_idx` ON `matches` (`away_team_id`);--> statement-breakpoint
CREATE INDEX `players_name_idx` ON `players` (`name`);--> statement-breakpoint
CREATE INDEX `stadiums_city_idx` ON `stadiums` (`city_id`);--> statement-breakpoint
CREATE INDEX `sync_state_tier_idx` ON `sync_state` (`poll_tier`,`next_poll_at`);