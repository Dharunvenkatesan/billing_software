import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "./prisma";
import { authConfig } from "./auth.config";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  tenantSlug: z.string().optional(),
});

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
        tenantSlug: { label: "Business Workspace", type: "text" },
      },
      async authorize(credentials) {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) return null;

        const email = parsed.data.email.trim().toLowerCase();
        const { password, tenantSlug } = parsed.data;

        const user = await prisma.user.findUnique({
          where: { email },
        });

        if (!user || !user.isActive) return null;

        const passwordValid = await bcrypt.compare(password, user.passwordHash);
        if (!passwordValid) return null;

        const membership = await prisma.$transaction(async (tx) => {
          await tx.$executeRaw`SELECT set_config('app.current_user_id', ${user.id}, true)`;
          return tx.tenantMembership.findFirst({
            where: {
              userId: user.id,
              ...(tenantSlug
                ? { tenant: { slug: tenantSlug.trim().toLowerCase() } }
                : {}),
            },
            include: {
              tenant: true,
            },
            orderBy: { createdAt: "asc" },
          });
        });

        if (!membership) return null;

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          tenantId: membership.tenant.id,
          tenantName: membership.tenant.name,
          tenantSlug: membership.tenant.slug,
          businessType: membership.tenant.businessType,
          currency: membership.tenant.currency,
          role: membership.role,
        };
      },
    }),
  ],
});
