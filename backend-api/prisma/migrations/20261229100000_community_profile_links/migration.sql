-- Public contact links on a lookbook page.
ALTER TABLE `community_profiles`
  ADD COLUMN `whatsapp` VARCHAR(20) NULL,
  ADD COLUMN `facebook` VARCHAR(255) NULL,
  ADD COLUMN `instagram` VARCHAR(255) NULL,
  ADD COLUMN `youtube` VARCHAR(255) NULL,
  ADD COLUMN `tiktok` VARCHAR(255) NULL,
  ADD COLUMN `x` VARCHAR(255) NULL,
  ADD COLUMN `website` VARCHAR(255) NULL;
