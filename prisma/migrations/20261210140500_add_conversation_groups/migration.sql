-- CreateTable: per-user conversation groups and session-to-group assignments
CREATE TABLE `conversation_groups` (
    `id` VARCHAR(191) NOT NULL,
    `user_id` INTEGER NOT NULL,
    `name` VARCHAR(60) NOT NULL,
    `color` VARCHAR(20) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `conversation_groups_user_id_idx`(`user_id`),
    UNIQUE INDEX `conversation_groups_user_id_name_key`(`user_id`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `conversation_group_items` (
    `id` VARCHAR(191) NOT NULL,
    `user_id` INTEGER NOT NULL,
    `group_id` VARCHAR(191) NOT NULL,
    `session_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `conversation_group_items_group_id_idx`(`group_id`),
    INDEX `conversation_group_items_session_id_idx`(`session_id`),
    UNIQUE INDEX `conversation_group_items_user_id_session_id_key`(`user_id`, `session_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `conversation_groups` ADD CONSTRAINT `conversation_groups_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `conversation_group_items` ADD CONSTRAINT `conversation_group_items_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `conversation_group_items` ADD CONSTRAINT `conversation_group_items_group_id_fkey` FOREIGN KEY (`group_id`) REFERENCES `conversation_groups`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `conversation_group_items` ADD CONSTRAINT `conversation_group_items_session_id_fkey` FOREIGN KEY (`session_id`) REFERENCES `conversation_sessions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
