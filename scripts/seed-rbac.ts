import "dotenv/config";
import { prisma } from "../src/lib/prisma";
import { hashPassword } from "../src/lib/auth";
import { rbacService } from "../src/modules/rbac/services/rbac.service";
import { ROLES } from "../src/modules/rbac/constants";

async function main() {
  console.log("🌱 Seeding CRM permissions and super_admin role...");
  try {
    const result = await rbacService.seedDefaultRbac();
    console.log(`✅ Permissions & Roles seeded:`);
    console.log(`   - Permissions count: ${result.permissionsCount}`);
    console.log(`   - Roles count:       ${result.rolesCount}`);

    // Roles map
    const superAdminRole = await prisma.role.findUnique({ where: { name: ROLES.SUPER_ADMIN } });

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
          console.log(`     ↳ Assigned role ID ${u.roleId} (${ROLES.SUPER_ADMIN}) to @${u.username}`);
        }
      }
    }

    // Ensure User ID 1 (or ID specified via argument) also has super_admin role
    const customIdArg = process.argv[2] ? parseInt(process.argv[2], 10) : 1;
    if (superAdminRole && !isNaN(customIdArg)) {
      const targetUser = await prisma.user.findUnique({
        where: { id: customIdArg },
        include: { userRoles: true },
      });
      if (targetUser) {
        const hasSuperAdmin = targetUser.userRoles.some((ur) => ur.roleId === superAdminRole.id);
        if (!hasSuperAdmin) {
          await prisma.userRole.create({
            data: {
              userId: targetUser.id,
              roleId: superAdminRole.id,
            },
          });
          console.log(`     ↳ Explicitly assigned ${ROLES.SUPER_ADMIN} to User ID ${targetUser.id} (@${targetUser.username})`);
        } else {
          console.log(`     ✓ User ID ${targetUser.id} (@${targetUser.username}) already has role ${ROLES.SUPER_ADMIN}`);
        }
      }
    }

    console.log("\n🎉 Database seeding completed successfully!");
    console.log("   Credentials: username: [admin] | password: [admin123]\n");
    process.exit(0);
  } catch (error) {
    console.error("❌ Failed to seed RBAC defaults:", error);
    process.exit(1);
  }
}

main();
