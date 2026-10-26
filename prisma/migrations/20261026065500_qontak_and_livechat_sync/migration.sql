-- AlterTable
ALTER TABLE `conversation_sessions` MODIFY `assigned_agent_id` INTEGER NULL;
ALTER TABLE `conversation_sessions` ALTER COLUMN `status` SET DEFAULT 'QUEUED';

-- AlterTable
ALTER TABLE `messages` ADD COLUMN `read_at` DATETIME(3) NULL;

-- CreateTable
CREATE TABLE `system_settings` (
    `key` VARCHAR(100) NOT NULL,
    `value` TEXT NOT NULL,
    `description` VARCHAR(255) NULL,
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`key`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `qontak_webhook_events` (
    `id` VARCHAR(191) NOT NULL,
    `event` VARCHAR(100) NOT NULL,
    `room_id` VARCHAR(120) NOT NULL,
    `channel_id` VARCHAR(120) NOT NULL,
    `sender_number` VARCHAR(64) NULL,
    `sender_name` VARCHAR(191) NULL,
    `status` VARCHAR(32) NOT NULL,
    `detail` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `qontak_webhook_events_room_id_idx`(`room_id`),
    INDEX `qontak_webhook_events_created_at_idx`(`created_at` DESC),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `qontak_reply_logs` (
    `id` VARCHAR(191) NOT NULL,
    `webhook_event_id` VARCHAR(191) NULL,
    `room_id` VARCHAR(120) NOT NULL,
    `recipient_phone` VARCHAR(64) NULL,
    `text` TEXT NOT NULL,
    `status` VARCHAR(32) NOT NULL,
    `http_code` INTEGER NULL,
    `qontak_message_id` VARCHAR(191) NULL,
    `detail` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `qontak_reply_logs_room_id_idx`(`room_id`),
    INDEX `qontak_reply_logs_created_at_idx`(`created_at` DESC),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `qontak_room_creations` (
    `id` VARCHAR(191) NOT NULL,
    `organization_id` VARCHAR(120) NOT NULL,
    `room_id` VARCHAR(120) NOT NULL,
    `channel_id` VARCHAR(120) NOT NULL,
    `channel` VARCHAR(40) NOT NULL,
    `room_created_at` DATETIME(3) NOT NULL,
    `room_updated_at` DATETIME(3) NOT NULL,
    `event_id` VARCHAR(64) NOT NULL,
    `enabled_at_receipt` BOOLEAN NOT NULL DEFAULT false,
    `attempt_id` VARCHAR(64) NULL,
    `attempt_status` VARCHAR(32) NULL,
    `attempt_http_code` INTEGER NULL,
    `attempt_message_id` VARCHAR(191) NULL,
    `attempt_text` TEXT NULL,
    `attempted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `qontak_room_creations_attempted_at_idx`(`attempted_at` DESC),
    UNIQUE INDEX `uq_qontak_room_creation`(`organization_id`, `room_id`, `channel_id`, `room_created_at`, `room_updated_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `conversation_sessions` ADD CONSTRAINT `conversation_sessions_assigned_agent_id_fkey` FOREIGN KEY (`assigned_agent_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `qontak_reply_logs` ADD CONSTRAINT `qontak_reply_logs_webhook_event_id_fkey` FOREIGN KEY (`webhook_event_id`) REFERENCES `qontak_webhook_events`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

