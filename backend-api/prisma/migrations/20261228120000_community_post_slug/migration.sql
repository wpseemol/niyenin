-- Readable links for community posts. Existing posts get a slug from their text plus their id.

ALTER TABLE `community_posts` ADD COLUMN `slug` VARCHAR(191) NULL AFTER `id`;

UPDATE `community_posts`
SET `slug` = CONCAT(
  COALESCE(
    NULLIF(TRIM(BOTH '-' FROM LEFT(TRIM(BOTH '-' FROM REGEXP_REPLACE(LOWER(`body`), '[^a-z0-9]+', '-')), 60)), ''),
    'post'
  ),
  '-',
  `id`
);

ALTER TABLE `community_posts` MODIFY `slug` VARCHAR(191) NOT NULL;

CREATE UNIQUE INDEX `community_posts_slug_key` ON `community_posts`(`slug`);
