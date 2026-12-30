-- Ended live recordings become posts. Authors can unpublish, and a post can be followers-only.
ALTER TABLE `community_posts`
  ADD COLUMN `audience` ENUM('public', 'followers') NOT NULL DEFAULT 'public',
  ADD COLUMN `published` BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN `live_id` BIGINT UNSIGNED NULL;

CREATE UNIQUE INDEX `community_posts_live_id_key` ON `community_posts`(`live_id`);
CREATE INDEX `community_posts_published_audience_idx` ON `community_posts`(`published`, `audience`);

ALTER TABLE `community_posts`
  ADD CONSTRAINT `community_posts_live_id_fkey`
  FOREIGN KEY (`live_id`) REFERENCES `community_lives`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
