export interface FcmPushNotificationInput {
  title: string;
  body: string;
  deepLink?: string;
  metadata?: Record<string, string>;
}

export type FcmTokenSendStatus = "SENT" | "UNREGISTERED" | "FAILED" | "SKIPPED_UNCONFIGURED";

export interface FcmSingleSendResult {
  token: string;
  status: FcmTokenSendStatus;
  messageId?: string;
  errorCode?: string;
  errorMessage?: string;
}

export interface FcmMulticastResult {
  configured: boolean;
  totalTokens: number;
  sentCount: number;
  unregisteredTokens: string[];
  failedCount: number;
  results: FcmSingleSendResult[];
}

