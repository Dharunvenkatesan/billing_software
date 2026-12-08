import { MemberRole, BusinessType } from "@prisma/client";
import "next-auth";
import "next-auth/jwt";

declare module "next-auth" {
  interface User {
    id: string;
    name: string;
    email: string;
    tenantId: string;
    tenantName: string;
    tenantSlug: string;
    businessType: BusinessType;
    currency: string;
    role: MemberRole;
  }

  interface Session {
    user: {
      id: string;
      name: string;
      email: string;
      tenantId: string;
      tenantName: string;
      tenantSlug: string;
      businessType: BusinessType;
      currency: string;
      role: MemberRole;
    };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    userId: string;
    tenantId: string;
    tenantName: string;
    tenantSlug: string;
    businessType: BusinessType;
    currency: string;
    role: MemberRole;
  }
}
