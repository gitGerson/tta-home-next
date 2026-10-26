import { prisma } from "../src/lib/prisma";
import crypto from "node:crypto";

async function seedConversation() {
  console.log("Seeding test customer, conversation room, session, and messages...");

  // 1. Find an agent user to optionally assign or test with
  const agent = await prisma.user.findFirst();

  console.log("Found agent:", agent ? `${agent.name} (${agent.username}, ID: ${agent.id})` : "None");

  // 2. Create or find customer identity
  const channelIntegrationId = "qontak-wa-channel-01";
  const accountUniqId = "6281234567890";

  const customer = await prisma.customerIdentity.upsert({
    where: {
      channelIntegrationId_accountUniqId: {
        channelIntegrationId,
        accountUniqId,
      },
    },
    update: {
      name: "Budi Santoso",
      phoneNumber: "+6281234567890",
      hasAcceptedConsent: true,
      consentAcceptedAt: new Date(),
    },
    create: {
      channelIntegrationId,
      accountUniqId,
      name: "Budi Santoso",
      phoneNumber: "+6281234567890",
      hasAcceptedConsent: true,
      consentAcceptedAt: new Date(),
    },
  });

  console.log("Customer Identity:", customer.id, customer.name);

  // 3. Create or find conversation room
  const sessionToken = crypto.randomBytes(24).toString("hex");
  const room = await prisma.conversationRoom.upsert({
    where: { customerIdentityId: customer.id },
    update: {},
    create: {
      customerIdentityId: customer.id,
      sessionToken,
    },
  });

  console.log("Conversation Room:", room.id);

  // 4. Create an active/queued conversation session
  const session = await prisma.conversationSession.create({
    data: {
      roomId: room.id,
      status: "QUEUED",
      serviceCategory: "PRODUK",
      assignedAgentId: agent ? agent.id : null,
      messages: {
        create: [
          {
            senderType: "CUSTOMER",
            senderId: customer.id,
            content: "Halo Customer Care Tong Tji, saya ingin menanyakan ketersediaan produk Jasmine Tea kemasan 250g di area Surabaya.",
            createdAt: new Date(Date.now() - 1000 * 60 * 5),
          },
          {
            senderType: "BOT",
            content: "Halo Budi Santoso! Terima kasih telah menghubungi Customer Care Tong Tji. Pertanyaan Anda mengenai produk sedang diteruskan ke tim Customer Care.",
            createdAt: new Date(Date.now() - 1000 * 60 * 4),
          },
          {
            senderType: "CUSTOMER",
            content: "Baik, terima kasih. Mohon info toko atau supermarket yang ready ya.",
            createdAt: new Date(Date.now() - 1000 * 60 * 2),
          },
        ],
      },
    },
    include: {
      messages: true,
    },
  });

  console.log(`Successfully created conversation session ${session.id} with ${session.messages.length} messages.`);
}

seedConversation()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
