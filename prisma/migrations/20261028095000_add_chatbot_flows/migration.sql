-- AlterTable
ALTER TABLE `users`
    ADD COLUMN `specialization` VARCHAR(50) NULL,
    ADD COLUMN `working_hours` JSON NULL,
    ADD COLUMN `timezone` VARCHAR(50) NOT NULL DEFAULT 'Asia/Jakarta';

-- CreateTable
CREATE TABLE `chatbot_flows` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `description` VARCHAR(500) NULL,
    `status` ENUM('DRAFT', 'PUBLISHED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT',
    `version` INTEGER NOT NULL DEFAULT 1,
    `is_active` BOOLEAN NOT NULL DEFAULT false,
    `graph_data` JSON NOT NULL,
    `published_at` DATETIME(3) NULL,
    `created_by_id` INTEGER NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `chatbot_flows_status_idx`(`status`),
    INDEX `chatbot_flows_is_active_idx`(`is_active`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AlterTable
ALTER TABLE `conversation_sessions`
    ADD COLUMN `flow_id` VARCHAR(191) NULL,
    ADD COLUMN `current_flow_node_id` VARCHAR(120) NULL,
    ADD INDEX `conversation_sessions_flow_id_idx`(`flow_id`);

-- AddForeignKey
ALTER TABLE `chatbot_flows` ADD CONSTRAINT `chatbot_flows_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `conversation_sessions` ADD CONSTRAINT `conversation_sessions_flow_id_fkey` FOREIGN KEY (`flow_id`) REFERENCES `chatbot_flows`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

