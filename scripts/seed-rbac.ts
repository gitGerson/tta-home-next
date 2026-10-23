import "dotenv/config";
import { prisma } from "../src/lib/prisma";
import { hashPassword } from "../src/lib/auth";
import { rbacService } from "../src/modules/rbac/services/rbac.service";
import { ROLES } from "../src/modules/rbac/constants";

async function main() {
  console.log("🌱 Seeding CRM default permissions and roles...");
  try {
    const result = await rbacService.seedDefaultRbac();
    console.log(`✅ Permissions & Roles seeded:`);
    console.log(`   - Permissions count: ${result.permissionsCount}`);
    console.log(`   - Roles count:       ${result.rolesCount}`);

    // Roles map
    const superAdminRole = await prisma.role.findUnique({ where: { name: ROLES.SUPER_ADMIN } });
    const agentProdukRole = await prisma.role.findUnique({ where: { name: ROLES.AGENT_PRODUK } });
    const agentKulinerRole = await prisma.role.findUnique({ where: { name: ROLES.AGENT_KULINER } });

    // Seed default admin user if not exists
    const defaultPasswordHash = await hashPassword("admin123");

    const defaultUsers = [
      {
        username: "admin",
        password: defaultPasswordHash,
        name: "System Administrator",
        email: "admin@tongtji.com",
        domain: "default",
        roleId: superAdminRole?.id,
      },
      {
        username: "agent.produk",
        password: defaultPasswordHash,
        name: "Agent Produk (Tong Tji Tea)",
        email: "agent.produk@tongtji.com",
        domain: "default",
        roleId: agentProdukRole?.id,
      },
      {
        username: "agent.kuliner",
        password: defaultPasswordHash,
        name: "Agent Kuliner (Tea House / F&B)",
        email: "agent.kuliner@tongtji.com",
        domain: "default",
        roleId: agentKulinerRole?.id,
      },
    ];

    console.log("\n👤 Verifying default accounts...");
    for (const u of defaultUsers) {
      const existing = await prisma.user.findUnique({
        where: { username: u.username },
        include: { userRoles: true },
      });

      let userId: number;
      if (!existing) {
        const created = await prisma.user.create({
          data: {
            username: u.username,
            password: u.password,
            name: u.name,
            email: u.email,
            domain: u.domain,
          },
        });
        userId = created.id;
        console.log(`   + Created account: @${u.username} (${u.name})`);
      } else {
        userId = existing.id;
        console.log(`   ✓ Found existing account: @${u.username}`);
      }

      // Ensure appropriate role is assigned
      if (u.roleId) {
        const hasRole = existing?.userRoles.some((ur) => ur.roleId === u.roleId);
        if (!hasRole) {
          await prisma.userRole.create({
            data: {
              userId,
              roleId: u.roleId,
            },
          });
          console.log(`     ↳ Assigned role ID ${u.roleId} to @${u.username}`);
        }
      }
    }

    console.log("\n🎉 Database seeding completed successfully!");
    console.log("   Credentials: username: [admin / agent.produk / agent.kuliner] | password: [admin123]\n");
    process.exit(0);
  } catch (error) {
    console.error("❌ Failed to seed RBAC defaults:", error);
    process.exit(1);
  }
}

main();
