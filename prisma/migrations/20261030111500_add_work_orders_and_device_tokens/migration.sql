-- CreateTable (WorkOrder - idempotent IF NOT EXISTS)
CREATE TABLE IF NOT EXISTS `work_orders` (
    `id` VARCHAR(191) NOT NULL,
    `ticket_id` VARCHAR(191) NOT NULL,
    `home_wo_id` VARCHAR(120) NULL,
    `department` VARCHAR(50) NOT NULL,
    `pic_id` VARCHAR(100) NOT NULL,
    `pic_name` VARCHAR(150) NOT NULL,
    `pic_email` VARCHAR(150) NULL,
    `status` VARCHAR(50) NOT NULL DEFAULT 'SUBMITTED',
    `notes` TEXT NULL,
    `resolution_notes` TEXT NULL,
    `escalated_by_id` INTEGER NOT NULL,
    `payload` JSON NULL,
    `home_response` JSON NULL,
    `retry_count` INTEGER NOT NULL DEFAULT 0,
    `last_error` TEXT NULL,
    `escalated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `synced_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `work_orders_ticket_id_key`(`ticket_id`),
    INDEX `work_orders_home_wo_id_idx`(`home_wo_id`),
    INDEX `work_orders_status_idx`(`status`),
    INDEX `work_orders_department_idx`(`department`),
    PRIMARY KEY (`id`),
    CONSTRAINT `work_orders_ticket_id_fkey` FOREIGN KEY (`ticket_id`) REFERENCES `tickets`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `work_orders_escalated_by_id_fkey` FOREIGN KEY (`escalated_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable (DeviceToken - idempotent IF NOT EXISTS)
CREATE TABLE IF NOT EXISTS `device_tokens` (
    `id` VARCHAR(191) NOT NULL,
    `user_id` INTEGER NOT NULL,
    `token` VARCHAR(512) NOT NULL,
    `platform` VARCHAR(64) NOT NULL DEFAULT 'web',
    `user_agent` VARCHAR(500) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `last_seen_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `device_tokens_token_key`(`token`),
    INDEX `device_tokens_user_id_is_active_idx`(`user_id`, `is_active`),
    PRIMARY KEY (`id`),
    CONSTRAINT `device_tokens_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

