-- CreateTable (MediaObject - ownership metadata for private S3 uploads)
CREATE TABLE IF NOT EXISTS `media_objects` (
    `id` VARCHAR(191) NOT NULL,
    `key` VARCHAR(512) NOT NULL,
    `room_id` VARCHAR(191) NULL,
    `uploader_type` VARCHAR(16) NOT NULL,
    `uploader_id` VARCHAR(64) NOT NULL,
    `file_name` VARCHAR(255) NOT NULL,
    `mime_type` VARCHAR(128) NOT NULL,
    `size` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `media_objects_key_key`(`key`),
    INDEX `media_objects_room_id_idx`(`room_id`),
    PRIMARY KEY (`id`),
    CONSTRAINT `media_objects_room_id_fkey` FOREIGN KEY (`room_id`) REFERENCES `conversation_rooms`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
