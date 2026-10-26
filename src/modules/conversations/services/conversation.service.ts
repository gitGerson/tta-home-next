import { conversationRepository } from "../repositories/conversation.repository";

export const conversationService = {
  async ensureCustomerRoomAndSession(data: {
    channelIntegrationId: string;
    accountUniqId: string;
    name?: string | null;
    phoneNumber?: string | null;
  }) {
    const { customer, room } = await conversationRepository.findOrCreateCustomerRoom(data);
    const existingSession = await conversationRepository.getActiveSession(room.id);
    const session = existingSession ?? (await conversationRepository.createSession(room.id));
    return { customer, room, session };
  },
};

