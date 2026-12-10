export interface WhitelistedChannelItem {
  channelId: string;
  alias: string;
}

export interface WebhookSettingsDTO {
  autoReplyEnabled: boolean;
  openingMessageTemplate: string;
  followUpTemplateId: string;
  whitelistedChannelIds: string[];
  whitelistedChannels: WhitelistedChannelItem[];
  accessTokenConfigured: boolean;
  webhookTokenConfigured: boolean;
  callbackUrl: string;
  isHttpsCallback: boolean;
  lastRegisteredAt: string | null;
  lastRegisteredUrl: string | null;
}

export interface WebhookEventDTO {
  id: string;
  event: string;
  roomId: string;
  channelId: string;
  senderNumber: string | null;
  senderName: string | null;
  status: string;
  detail: string | null;
  createdAt: string;
}

export interface WebhookReplyLogDTO {
  id: string;
  webhookEventId: string | null;
  roomId: string;
  recipientPhone: string | null;
  text: string;
  status: string;
  httpCode: number | null;
  qontakMessageId: string | null;
  detail: string | null;
  createdAt: string;
}

export interface WebhookHistoryDTO {
  settings: WebhookSettingsDTO;
  events: WebhookEventDTO[];
  replies: WebhookReplyLogDTO[];
}

