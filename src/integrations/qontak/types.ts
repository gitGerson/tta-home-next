export interface SendMessagePayload {
  room_id: string;
  type: "text";
  text: string;
}

export interface SendTemplateMessagePayload {
  toNumber: string;
  toName: string;
  messageTemplateId: string;
  channelIntegrationId: string;
  languageCode?: string;
  bodyParams: { key: string; value: string; valueText: string }[];
}

export interface SendMessageResult {
  status: "accepted" | "failed" | "unknown";
  httpCode: number;
  messageId?: string;
  detail?: string;
}

export interface WebhookRegistrationResult {
  registered: boolean;
  messageInteractionDisabled: boolean;
  roomInteractionRegistered: boolean;
  httpCode: number;
  callbackUrl: string;
  error?: string;
  responseBody?: Record<string, unknown>;
}

