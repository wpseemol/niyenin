-- Signed-in lookbook views, used to rank the home feed.
CREATE TABLE `community_post_views` (
  `user_id` BIGINT UNSIGNED NOT NULL,
  `post_id` BIGINT UNSIGNED NOT NULL,
  `view_count` INTEGER NOT NULL DEFAULT 1,
  `last_viewed_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  INDEX `community_post_views_user_id_last_viewed_at_idx` (`user_id`, `last_viewed_at`),
  PRIMARY KEY (`user_id`, `post_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `community_post_views`
  ADD CONSTRAINT `community_post_views_user_id_fkey`
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `community_post_views`
  ADD CONSTRAINT `community_post_views_post_id_fkey`
  FOREIGN KEY (`post_id`) REFERENCES `community_posts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
