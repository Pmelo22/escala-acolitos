import type { ReactNode } from "react";
import Sidebar from "@/components/Sidebar";
import BottomNav from "@/components/BottomNav";
import MobileHeader from "@/components/MobileHeader";
import { UserProvider } from "@/context/UserContext";

export default function AcolitoLayout({ children }: { children: ReactNode }) {
  return (
    <UserProvider>
      <div className="h-screen overflow-hidden flex" style={{ backgroundColor: "#FAF6F0" }}>
        {/* Sidebar fixa — visível só em desktop (lg+) */}
        <Sidebar />

        {/* Coluna principal: ocupa todo espaço à direita da sidebar */}
        <div className="flex flex-col flex-1 lg:ml-[270px] overflow-hidden min-w-0">
          {/* Header mobile */}
          <MobileHeader />

          {/* Única região scrollável da página */}
          <main
            className="flex-1 overflow-y-auto pb-[calc(4rem+env(safe-area-inset-bottom,0px))] lg:pb-0"
            style={{
              WebkitOverflowScrolling: "touch",
            }}
          >
            {children}
          </main>

          {/* Nav inferior — só mobile */}
          <BottomNav />
        </div>
      </div>
    </UserProvider>
  );
}
