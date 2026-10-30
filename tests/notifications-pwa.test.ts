import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  registerDeviceTokenSchema,
  unregisterDeviceTokenSchema,
  dispatchNotificationPayloadSchema,
} from "../src/modules/notifications/schemas/notification.schema";
import {
  sendFcmToToken,
  sendFcmMulticast,
} from "../src/integrations/firebase/adapter";
import { notificationService } from "../src/modules/notifications/services/notification.service";
import { processNotificationJob } from "../src/jobs/processors";
import { JOB_NAMES } from "../src/jobs/schemas";

async function runTests() {
  console.log("Running Agent PWA & FCM Push Notification Tests...\n");
  let passed = 0;

  // Test 1: Zod boundary schema validation
  {
    const validReg = registerDeviceTokenSchema.safeParse({
      token: "fcm_token_example_1234567890",
      platform: "pwa",
      userAgent: "Mozilla/5.0 Chrome/131.0",
    });
    assert.equal(validReg.success, true);

    const invalidShort = registerDeviceTokenSchema.safeParse({
      token: "short",
    });
    assert.equal(invalidShort.success, false);

    const validUnreg = unregisterDeviceTokenSchema.safeParse({
      token: "fcm_token_example_1234567890",
    });
    assert.equal(validUnreg.success, true);

    const validDispatch = dispatchNotificationPayloadSchema.safeParse({
      recipientUserId: 1,
      title: "Chat Baru Ditugaskan",
      body: "Pelanggan membutuhkan bantuan",
      deepLink: "/live-chat?sessionId=cm123",
    });
    assert.equal(validDispatch.success, true);

    console.log("✓ [1/7] Zod schemas validate DeviceToken & dispatch payloads");
    passed++;
  }

  // Test 2: Firebase adapter skips synthetic local PWA tokens or when unconfigured
  {
    const localTokenResult = await sendFcmToToken(
      "ttacrm-pwa:123e4567-e89b-12d3-a456-426614174000",
      {
        title: "Test",
        body: "Local PWA notification",
      },
      {
        isConfigured: () => true,
      }
    );
    assert.equal(localTokenResult.status, "SKIPPED_UNCONFIGURED");

    const unconfiguredResult = await sendFcmToToken(
      "real_fcm_token_123456789",
      {
        title: "Test",
        body: "Unconfigured server",
      },
      {
        isConfigured: () => false,
      }
    );
    assert.equal(unconfiguredResult.status, "SKIPPED_UNCONFIGURED");

    console.log("✓ [2/7] Firebase adapter gracefully skips synthetic or unconfigured tokens");
    passed++;
  }

  // Test 3: Firebase adapter multicast with SENT, UNREGISTERED, and FAILED tokens
  {
    const multicastRes = await sendFcmMulticast(
      ["token_valid_1", "token_expired_2", "token_server_err_3"],
      {
        title: "Pesan Baru",
        body: "Halo kak, saya ingin tanya produk",
        deepLink: "/live-chat?sessionId=sess_99",
      },
      {
        isConfigured: () => true,
        getProjectId: () => "tongtji-crm-test",
        getAccessToken: async () => "ya29.mock_access_token",
        sendHttp: async (_url, _accessToken, payload) => {
          const msg = (payload as { message: { token: string } }).message;
          if (msg.token === "token_valid_1") {
            return {
              ok: true,
              status: 200,
              body: { name: "projects/tongtji-crm-test/messages/msg_001" },
            };
          }
          if (msg.token === "token_expired_2") {
            return {
              ok: false,
              status: 404,
              body: {
                error: {
                  code: 404,
                  message: "Requested entity was not found.",
                  status: "NOT_FOUND",
                  details: [
                    {
                      "@type": "type.googleapis.com/google.firebase.fcm.v1.FcmError",
                      errorCode: "UNREGISTERED",
                    },
                  ],
                },
              },
            };
          }
          return {
            ok: false,
            status: 500,
            body: {
              error: {
                code: 500,
                message: "Internal FCM error",
                status: "INTERNAL",
              },
            },
          };
        },
      }
    );

    assert.equal(multicastRes.totalTokens, 3);
    assert.equal(multicastRes.sentCount, 1);
    assert.deepEqual(multicastRes.unregisteredTokens, ["token_expired_2"]);
    assert.equal(multicastRes.failedCount, 1);

    console.log("✓ [3/7] Firebase multicast classifies SENT, UNREGISTERED, and FAILED tokens");
    passed++;
  }

  // Test 4: notificationService.registerDeviceToken & unregisterDeviceToken
  {
    const storedTokens: Array<{
      id: string;
      userId: number;
      token: string;
      platform: string;
      isActive: boolean;
    }> = [];

    const mockRepo = {
      async upsertDeviceToken(data: {
        userId: number;
        token: string;
        platform: string;
      }) {
        const record = {
          id: "dt_1",
          userId: data.userId,
          token: data.token,
          platform: data.platform,
          userAgent: null,
          isActive: true,
          lastSeenAt: new Date(),
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        storedTokens.push(record);
        return record;
      },
      async countActiveTokensForUser(userId: number) {
        return storedTokens.filter((t) => t.userId === userId && t.isActive).length;
      },
      async deactivateTokenForUser(userId: number, token: string) {
        let count = 0;
        for (const t of storedTokens) {
          if (t.userId === userId && t.token === token && t.isActive) {
            t.isActive = false;
            count++;
          }
        }
        return { count };
      },
      async findActiveTokensByUserId() {
        return [];
      },
      async deactivateTokensBatch() {
        return { count: 0 };
      },
    };

    const reg = await notificationService.registerDeviceToken(
      7,
      {
        token: "ttacrm-pwa:agent7-device1",
        platform: "pwa",
      },
      { repo: mockRepo }
    );
    assert.equal(reg.isActive, true);
    assert.equal(reg.activeDeviceCount, 1);

    const unreg = await notificationService.unregisterDeviceToken(
      7,
      {
        token: "ttacrm-pwa:agent7-device1",
      },
      { repo: mockRepo }
    );
    assert.equal(unreg.deactivated, true);
    assert.equal(unreg.activeDeviceCount, 0);

    console.log("✓ [4/7] notificationService registers and deactivates device tokens");
    passed++;
  }

  // Test 5: notificationService.dispatchPushToUser auto-deactivates unregistered tokens & publishes WS event
  {
    const deactivatedBatch: string[] = [];
    const publishedRealtimeEvents: Array<{
      type: string;
      scope: string;
      payload: unknown;
    }> = [];

    const dispatchRes = await notificationService.dispatchPushToUser(
      {
        recipientUserId: 12,
        title: "Transfer Chat dari Admin",
        body: "Pelanggan Candra Wijaya membutuhkan bantuan Produk",
        deepLink: "/live-chat?sessionId=sess_abc",
        metadata: { sessionId: "sess_abc" },
      },
      {
        repo: {
          async findActiveTokensByUserId() {
            return [
              {
                id: "dt_active",
                userId: 12,
                token: "fcm_active_token",
                platform: "pwa",
                userAgent: null,
                isActive: true,
                lastSeenAt: new Date(),
                createdAt: new Date(),
                updatedAt: new Date(),
              },
              {
                id: "dt_stale",
                userId: 12,
                token: "fcm_stale_token",
                platform: "web",
                userAgent: null,
                isActive: true,
                lastSeenAt: new Date(),
                createdAt: new Date(),
                updatedAt: new Date(),
              },
            ];
          },
          async deactivateTokensBatch(tokens: string[]) {
            deactivatedBatch.push(...tokens);
            return { count: tokens.length };
          },
          async upsertDeviceToken() {
            throw new Error("not used");
          },
          async deactivateTokenForUser() {
            return { count: 0 };
          },
          async countActiveTokensForUser() {
            return 1;
          },
        },
        sendFcm: async () => ({
          configured: true,
          totalTokens: 2,
          sentCount: 1,
          unregisteredTokens: ["fcm_stale_token"],
          failedCount: 0,
          results: [],
        }),
        publishRealtime: async (evt) => {
          publishedRealtimeEvents.push({
            type: evt.type,
            scope: evt.scope,
            payload: evt.payload,
          });
        },
      }
    );

    assert.equal(dispatchRes.activeTokenCount, 2);
    assert.equal(dispatchRes.fcmSentCount, 1);
    assert.equal(dispatchRes.deactivatedTokenCount, 1);
    assert.deepEqual(deactivatedBatch, ["fcm_stale_token"]);
    assert.equal(dispatchRes.realtimePublished, true);
    assert.equal(publishedRealtimeEvents.length, 1);
    assert.equal(publishedRealtimeEvents[0].scope, "user:12");
    assert.equal(publishedRealtimeEvents[0].type, "notification.created");

    console.log(
      "✓ [5/7] notificationService.dispatchPushToUser cleans stale tokens & publishes WS event"
    );
    passed++;
  }

  // Test 6: BullMQ processNotificationJob delegates to dispatchNotification
  {
    let calledUserId = 0;
    const jobRes = await processNotificationJob(
      {
        id: "notif-job-1",
        name: JOB_NAMES.NOTIFICATION_DISPATCH,
        data: {
          recipientUserId: 42,
          title: "Pesan Baru",
          body: "Halo, apakah produk tersedia?",
          deepLink: "/live-chat?sessionId=sess_42",
        },
      },
      {
        retryHomeWorkOrder: async () => ({}),
        resolveRoomOnQontak: async () => ({
          success: true,
          httpCode: 200,
          message: "OK",
        }),
        logWebhookEvent: async () => ({} as never),
        publishRealtime: async () => {},
        dispatchNotification: async (payload) => {
          calledUserId = payload.recipientUserId;
          return {
            recipientUserId: payload.recipientUserId,
            title: payload.title,
            activeTokenCount: 2,
            fcmSentCount: 2,
            deactivatedTokenCount: 0,
            realtimePublished: true,
          };
        },
      }
    );

    assert.equal(calledUserId, 42);
    assert.equal(jobRes.sent, true);
    assert.equal(jobRes.fcmSentCount, 2);
    assert.equal(jobRes.activeTokenCount, 2);

    console.log("✓ [6/7] BullMQ processNotificationJob executes dispatchPushToUser");
    passed++;
  }

  // Test 7: PWA Manifest & Service Worker files check
  {
    const manifestPath = path.join(
      process.cwd(),
      "public",
      "favicon",
      "site.webmanifest"
    );
    const manifestRaw = fs.readFileSync(manifestPath, "utf-8");
    const manifest = JSON.parse(manifestRaw) as {
      start_url?: string;
      display?: string;
      icons?: unknown[];
    };
    assert.equal(manifest.start_url, "/live-chat");
    assert.equal(manifest.display, "standalone");
    assert.equal(Array.isArray(manifest.icons) && manifest.icons.length >= 2, true);

    const swPath = path.join(process.cwd(), "public", "sw.js");
    const swRaw = fs.readFileSync(swPath, "utf-8");
    assert.equal(swRaw.includes('addEventListener("push"'), true);
    assert.equal(swRaw.includes('addEventListener("notificationclick"'), true);

    console.log("✓ [7/7] PWA Manifest (site.webmanifest) & Service Worker (sw.js) verified");
    passed++;
  }

  console.log(`\n🎉 All ${passed}/7 PWA & FCM Push Notification tests passed!`);
}

runTests().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});

