-- AlterTable
ALTER TABLE `chatbot_flows` ADD COLUMN `channel_ids` JSON NULL;

-- AlterTable
ALTER TABLE `chatbot_flow_snapshots` ADD COLUMN `channel_ids` JSON NULL;

