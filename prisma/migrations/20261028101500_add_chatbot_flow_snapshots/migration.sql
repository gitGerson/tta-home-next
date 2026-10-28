-- CreateTable
CREATE TABLE `chatbot_flow_snapshots` (
    `id` VARCHAR(191) NOT NULL,
    `flow_id` VARCHAR(191) NOT NULL,
    `version` INTEGER NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `graph_data` JSON NOT NULL,
    `notes` VARCHAR(500) NULL,
    `released_by_id` INTEGER NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `chatbot_flow_snapshots_flow_id_idx`(`flow_id`),
    UNIQUE INDEX `chatbot_flow_snapshots_flow_id_version_key`(`flow_id`, `version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `chatbot_flow_snapshots` ADD CONSTRAINT `chatbot_flow_snapshots_released_by_id_fkey` FOREIGN KEY (`released_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `chatbot_flow_snapshots` ADD CONSTRAINT `chatbot_flow_snapshots_flow_id_fkey` FOREIGN KEY (`flow_id`) REFERENCES `chatbot_flows`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

