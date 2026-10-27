-- CreateTable
CREATE TABLE `canned_responses` (
    `id` VARCHAR(191) NOT NULL,
    `shortcut` VARCHAR(64) NOT NULL,
    `title` VARCHAR(120) NOT NULL,
    `content` TEXT NOT NULL,
    `category` VARCHAR(32) NOT NULL DEFAULT 'GENERAL',
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `canned_responses_shortcut_key`(`shortcut`),
    INDEX `canned_responses_category_is_active_idx`(`category`, `is_active`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

