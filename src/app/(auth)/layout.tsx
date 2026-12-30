import type { ReactNode } from "react";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-[#FAF6F0] flex flex-col items-center justify-center p-4">
      {children}
    </div>
  );
}
