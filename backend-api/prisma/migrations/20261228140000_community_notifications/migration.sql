-- Community notifications, and a per-page switch for them on each follow.

ALTER TABLE `community_follows` ADD COLUMN `notify` BOOLEAN NOT NULL DEFAULT true AFTER `following_id`;

CREATE TABLE `community_notifications` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `actor_id` BIGINT UNSIGNED NOT NULL,
  `type` ENUM('post', 'live', 'follow', 'like', 'comment') NOT NULL,
  `post_id` BIGINT UNSIGNED NULL,
  `live_id` BIGINT UNSIGNED NULL,
  `read_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `community_notifications_user_id_id_idx`(`user_id`, `id`),
  INDEX `community_notifications_user_id_read_at_idx`(`user_id`, `read_at`),
  INDEX `community_notifications_post_id_idx`(`post_id`),
  INDEX `community_notifications_live_id_idx`(`live_id`),
  PRIMARY KEY (`id`),
  CONSTRAINT `community_notifications_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `community_notifications_actor_id_fkey` FOREIGN KEY (`actor_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `community_notifications_post_id_fkey` FOREIGN KEY (`post_id`) REFERENCES `community_posts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `community_notifications_live_id_fkey` FOREIGN KEY (`live_id`) REFERENCES `community_lives`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
