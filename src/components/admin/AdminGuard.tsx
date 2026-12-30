// src/components/admin/AdminGuard.tsx
"use client";

import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { isAdminLike } from "@/lib/auth-utils";

export default function AdminGuard({ children }: { children: React.ReactNode }) {
  const { data: session, status } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (status === "loading") return;
    if (!session || !isAdminLike(session.user?.perfil as string)) {
      router.replace("/painel");
    }
  }, [session, status, router]);

  if (status === "loading") {
    return (
      <div className="flex items-center justify-center h-full py-24">
        <span className="material-symbols-outlined text-4xl animate-spin text-[#8B2635]">
          progress_activity
        </span>
      </div>
    );
  }

  if (!session || !isAdminLike(session.user?.perfil as string)) {
    return null;
  }

  return <>{children}</>;
}
