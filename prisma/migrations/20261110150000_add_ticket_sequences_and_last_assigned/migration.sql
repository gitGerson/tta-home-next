-- CreateTable: collision-free ticket numbering
CREATE TABLE IF NOT EXISTS `ticket_sequences` (
    `prefix` VARCHAR(32) NOT NULL,
    `last_seq` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`prefix`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AlterTable: round-robin tie-break (least recently assigned)
ALTER TABLE `users` ADD COLUMN `last_assigned_at` DATETIME(3) NULL;
