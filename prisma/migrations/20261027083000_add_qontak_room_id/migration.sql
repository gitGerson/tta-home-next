-- AlterTable
ALTER TABLE `conversation_sessions` ADD COLUMN `qontak_room_id` VARCHAR(120) NULL;

-- CreateIndex
CREATE INDEX `conversation_sessions_qontak_room_id_idx` ON `conversation_sessions`(`qontak_room_id`);

