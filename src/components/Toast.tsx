"use client";

/**
 * Toast system — powered by Sonner (shadcn-style).
 *
 * API pública mantida idêntica à implementação anterior:
 *   const { showToast } = useToast();
 *   showToast("Mensagem", "success" | "warning" | "danger" | "info");
 *
 * O <Toaster> é montado em SessionProvider.tsx — não duplicar aqui.
 */

import {
  createContext,
  useContext,
  useCallback,
  type ReactNode,
} from "react";
import { toast } from "sonner";

type ToastType = "success" | "warning" | "danger" | "info";

interface ToastContextValue {
  showToast: (message: string, type?: ToastType) => void;
}

const ToastContext = createContext<ToastContextValue>({
  showToast: () => {},
});

export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const showToast = useCallback((message: string, type: ToastType = "info") => {
    switch (type) {
      case "success": return toast.success(message);
      case "danger":  return toast.error(message);
      case "warning": return toast.warning(message);
      default:        return toast.info(message);
    }
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
    </ToastContext.Provider>
  );
}
