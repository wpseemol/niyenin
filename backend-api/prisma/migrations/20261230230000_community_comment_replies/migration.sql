-- Replies sit under a root comment. Edits keep the original created_at and bump updated_at.
ALTER TABLE `community_comments`
  ADD COLUMN `parent_id` BIGINT UNSIGNED NULL,
  ADD COLUMN `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3);

UPDATE `community_comments` SET `updated_at` = `created_at`;

CREATE INDEX `community_comments_parent_id_idx` ON `community_comments`(`parent_id`);

ALTER TABLE `community_comments`
  ADD CONSTRAINT `community_comments_parent_id_fkey`
  FOREIGN KEY (`parent_id`) REFERENCES `community_comments`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
