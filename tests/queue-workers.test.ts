import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  JOB_NAMES,
  homeWorkOrderRetryJobSchema,
  qontakResolveRoomJobSchema,
  outboxPublishJobSchema,
  notificationDispatchJobSchema,
} from "../src/jobs/schemas";
import {
  processIntegrationJob,
  processOutboxJob,
  processNotificationJob,
  type ProcessorDependencies,
} from "../src/jobs/processors";

describe("BullMQ Queue Worker Schemas & Processors", () => {
  describe("Zod Payload Schemas", () => {
    it("validates homeWorkOrderRetryJobSchema properly", () => {
      const valid = homeWorkOrderRetryJobSchema.parse({
        ticketId: "tkt_01",
        actor: { id: 10, name: "Agent Rina", email: "rina@tongtji.co.id" },
      });
      assert.equal(valid.ticketId, "tkt_01");
      assert.equal(valid.actor.id, 10);

      assert.throws(() => {
        homeWorkOrderRetryJobSchema.parse({ ticketId: "" });
      });
    });

    it("validates qontakResolveRoomJobSchema properly", () => {
      const valid = qontakResolveRoomJobSchema.parse({
        qontakRoomId: "room_999",
        sessionId: "sess_888",
        triggeredBy: "agent_resolve",
      });
      assert.equal(valid.qontakRoomId, "room_999");
      assert.equal(valid.channelId, "unknown");
    });

    it("validates outboxPublishJobSchema and notificationDispatchJobSchema", () => {
      const outbox = outboxPublishJobSchema.parse({
        type: "ticket.updated",
        scope: "tickets",
        entityId: "tkt_01",
        revision: 2,
        payload: { status: "ESCALATED" },
      });
      assert.equal(outbox.type, "ticket.updated");

      const notif = notificationDispatchJobSchema.parse({
        recipientUserId: 12,
        title: "Tiket Baru",
        body: "Keluhan produk diterima",
        deepLink: "/conversations?sessionId=sess_1",
      });
      assert.equal(notif.recipientUserId, 12);
    });
  });

  describe("processIntegrationJob - HOME Work Order Retry", () => {
    it("skips idempotently when work order was already escalated manually", async () => {
      const mockDeps: ProcessorDependencies = {
        retryHomeWorkOrder: async () => ({
          skipped: true,
          reason: "already_escalated",
          homeWoId: "WO-PROD-2026-1001",
        }),
        resolveRoomOnQontak: async () => ({ success: true, httpCode: 200, message: "OK" }),
        logWebhookEvent: async () => ({} as never),
        publishRealtime: async () => ({} as never),
      };

      const res = await processIntegrationJob(
        {
          id: "home-wo-retry_tkt_1",
          name: JOB_NAMES.HOME_WORK_ORDER_RETRY,
          data: {
            ticketId: "tkt_1",
            actor: { id: 1, name: "System", email: "sys@tongtji.co.id" },
          },
        },
        mockDeps
      );

      assert.equal(res.skipped, true);
      assert.equal(res.reason, "already_escalated");
      assert.equal(res.homeWoId, "WO-PROD-2026-1001");
    });

    it("succeeds when retry escalation creates a HOME Work Order", async () => {
      const mockDeps: ProcessorDependencies = {
        retryHomeWorkOrder: async () => ({
          skipped: false,
          homeWoId: "WO-AUDIT-2026-2002",
        }),
        resolveRoomOnQontak: async () => ({ success: true, httpCode: 200, message: "OK" }),
        logWebhookEvent: async () => ({} as never),
        publishRealtime: async () => ({} as never),
      };

      const res = await processIntegrationJob(
        {
          id: "home-wo-retry_tkt_2",
          name: JOB_NAMES.HOME_WORK_ORDER_RETRY,
          data: {
            ticketId: "tkt_2",
            actor: { id: 1, name: "System", email: "sys@tongtji.co.id" },
          },
        },
        mockDeps
      );

      assert.equal(res.skipped, false);
      assert.equal(res.homeWoId, "WO-AUDIT-2026-2002");
    });

    it("propagates error when HOME retry fails so BullMQ triggers exponential backoff", async () => {
      const mockDeps: ProcessorDependencies = {
        retryHomeWorkOrder: async () => {
          throw new Error("HOME API 503 Service Unavailable");
        },
        resolveRoomOnQontak: async () => ({ success: true, httpCode: 200, message: "OK" }),
        logWebhookEvent: async () => ({} as never),
        publishRealtime: async () => ({} as never),
      };

      await assert.rejects(
        () =>
          processIntegrationJob(
            {
              id: "home-wo-retry_tkt_3",
              name: JOB_NAMES.HOME_WORK_ORDER_RETRY,
              data: {
                ticketId: "tkt_3",
                actor: { id: 1, name: "System", email: "sys@tongtji.co.id" },
              },
            },
            mockDeps
          ),
        /HOME API 503 Service Unavailable/
      );
    });
  });

  describe("processIntegrationJob - Qontak Resolve Room Retry", () => {
    it("resolves Qontak room and records audit log on success", async () => {
      let loggedStatus = "";
      const mockDeps: ProcessorDependencies = {
        retryHomeWorkOrder: async () => ({ skipped: true }),
        resolveRoomOnQontak: async (roomId) => {
          assert.equal(roomId, "qontak_room_77");
          return { success: true, httpCode: 200, message: "Room resolved" };
        },
        logWebhookEvent: async (data) => {
          loggedStatus = data.status;
          return {} as never;
        },
        publishRealtime: async () => ({} as never),
      };

      const res = await processIntegrationJob(
        {
          id: "qontak-resolve_qontak_room_77_sess_1",
          name: JOB_NAMES.QONTAK_RESOLVE_ROOM_RETRY,
          attemptsMade: 1,
          data: {
            qontakRoomId: "qontak_room_77",
            sessionId: "sess_1",
            channelId: "ch_wa",
            triggeredBy: "agent_resolve",
          },
        },
        mockDeps
      );

      assert.equal(res.resolved, true);
      assert.equal(res.httpCode, 200);
      assert.equal(loggedStatus, "accepted");
    });

    it("throws when Qontak resolve fails so BullMQ schedules next attempt", async () => {
      const mockDeps: ProcessorDependencies = {
        retryHomeWorkOrder: async () => ({ skipped: true }),
        resolveRoomOnQontak: async () => ({
          success: false,
          httpCode: 502,
          message: "Bad Gateway",
        }),
        logWebhookEvent: async () => ({} as never),
        publishRealtime: async () => ({} as never),
      };

      await assert.rejects(
        () =>
          processIntegrationJob(
            {
              id: "qontak-resolve_qontak_room_88_sess_2",
              name: JOB_NAMES.QONTAK_RESOLVE_ROOM_RETRY,
              attemptsMade: 0,
              data: {
                qontakRoomId: "qontak_room_88",
                sessionId: "sess_2",
                triggeredBy: "chatbot_resolve",
              },
            },
            mockDeps
          ),
        /Qontak resolve room qontak_room_88 failed \(HTTP 502\): Bad Gateway/
      );
    });
  });

  describe("processOutboxJob & processNotificationJob", () => {
    it("publishes realtime event via processOutboxJob", async () => {
      let publishedScope = "";
      const mockDeps: ProcessorDependencies = {
        retryHomeWorkOrder: async () => ({ skipped: true }),
        resolveRoomOnQontak: async () => ({ success: true, httpCode: 200, message: "OK" }),
        logWebhookEvent: async () => ({} as never),
        publishRealtime: async (evt) => {
          publishedScope = evt.scope;
          return {} as never;
        },
      };

      const res = await processOutboxJob(
        {
          name: JOB_NAMES.OUTBOX_PUBLISH,
          data: {
            type: "conversation.resolved",
            scope: "conversations",
            entityId: "sess_9",
            payload: { sessionId: "sess_9" },
          },
        },
        mockDeps
      );

      assert.equal(res.published, true);
      assert.equal(publishedScope, "conversations");
    });

    it("dispatches notification job cleanly", async () => {
      const mockDeps: ProcessorDependencies = {
        retryHomeWorkOrder: async () => ({ skipped: true }),
        resolveRoomOnQontak: async () => ({ success: true, httpCode: 200, message: "OK" }),
        logWebhookEvent: async () => ({} as never),
        publishRealtime: async () => ({} as never),
        dispatchNotification: async (payload) => ({
          recipientUserId: payload.recipientUserId,
          title: payload.title,
          activeTokenCount: 1,
          fcmSentCount: 1,
          deactivatedTokenCount: 0,
          realtimePublished: true,
        }),
      };

      const res = await processNotificationJob(
        {
          name: JOB_NAMES.NOTIFICATION_DISPATCH,
          data: {
            recipientUserId: 7,
            title: "Pesan Baru",
            body: "Pelanggan mengirim pesan",
          },
        },
        mockDeps
      );

      assert.equal(res.sent, true);
      assert.equal(res.recipientUserId, 7);
    });
  });
});

