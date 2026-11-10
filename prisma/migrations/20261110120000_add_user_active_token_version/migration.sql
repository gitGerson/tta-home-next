-- AlterTable: account disable flag + session revocation counter
ALTER TABLE `users`
    ADD COLUMN `is_active` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `token_version` INTEGER NOT NULL DEFAULT 0;
