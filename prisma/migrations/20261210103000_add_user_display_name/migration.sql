-- AlterTable: optional display name for live chat
ALTER TABLE `users`
    ADD COLUMN `display_name` VARCHAR(100) NULL;
