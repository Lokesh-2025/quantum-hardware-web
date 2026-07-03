"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

type IbmTokenContextValue = {
  token: string | null;
  setToken: (token: string | null) => void;
};

// In-memory only, on purpose — no localStorage, no cookie. A pasted-in IBM
// token lives in this React state for the tab's lifetime and nowhere else;
// closing or reloading the tab discards it.
const IbmTokenContext = createContext<IbmTokenContextValue | null>(null);

export function IbmTokenProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  return (
    <IbmTokenContext.Provider value={{ token, setToken }}>
      {children}
    </IbmTokenContext.Provider>
  );
}

export function useIbmToken() {
  const ctx = useContext(IbmTokenContext);
  if (!ctx) {
    throw new Error("useIbmToken must be used within IbmTokenProvider");
  }
  return ctx;
}
