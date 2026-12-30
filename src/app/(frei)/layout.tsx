import type { ReactNode } from "react";
import FreiHeader from "@/components/frei/FreiHeader";

export default function FreiLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-gray-50">
      <FreiHeader />
      <main className="p-4 sm:p-8">{children}</main>
    </div>
  );
}
