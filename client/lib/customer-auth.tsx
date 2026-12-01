"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { ApiError, apiBaseUrl } from "./api";

const CUSTOMER_TOKEN_KEY = "supportpilot_customer_token";
const CUSTOMER_SESSION_EVENT = "supportpilot-customer-session-change";

interface CustomerSession {
  accessToken: string;
  customerId: string;
}

interface CustomerAuthValue {
  customerId: string | null;
  ready: boolean;
  signIn(input: { organizationSlug: string; email: string; password: string }): Promise<void>;
  signOut(): void;
}

const CustomerAuthContext = createContext<CustomerAuthValue | null>(null);

function readSession(): CustomerSession | null {
  if (typeof window === "undefined") return null;
  const raw = window.sessionStorage.getItem(CUSTOMER_TOKEN_KEY);
  const session = parseSession(raw);
  if (raw && !session) window.sessionStorage.removeItem(CUSTOMER_TOKEN_KEY);
  return session;
}

function parseSession(raw: string | null | undefined): CustomerSession | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === "object" && parsed !== null &&
      "accessToken" in parsed && typeof parsed.accessToken === "string" &&
      "customerId" in parsed && typeof parsed.customerId === "string"
    ) return { accessToken: parsed.accessToken, customerId: parsed.customerId };
  } catch {
    return null;
  }
  return null;
}

function subscribeCustomerSession(onChange: () => void): () => void {
  window.addEventListener(CUSTOMER_SESSION_EVENT, onChange);
  return () => window.removeEventListener(CUSTOMER_SESSION_EVENT, onChange);
}

function getCustomerSessionSnapshot(): string | null {
  return window.sessionStorage.getItem(CUSTOMER_TOKEN_KEY);
}

function getServerCustomerSessionSnapshot(): undefined {
  return undefined;
}

export const customerApiFetch = async (path: string, init: RequestInit = {}): Promise<Response> => {
  const headers = new Headers(init.headers);
  const session = readSession();
  if (session) headers.set("Authorization", `Bearer ${session.accessToken}`);
  return fetch(`${apiBaseUrl}${path}`, { ...init, headers });
};

export async function customerApiJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await customerApiFetch(path, init);
  if (!response.ok) {
    let message = "The request could not be completed.";
    try {
      const body = (await response.json()) as { error?: { message?: string } };
      message = body.error?.message ?? message;
    } catch {
      // Preserve the standard API error for non-JSON responses.
    }
    throw new ApiError(message, response.status);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export const customerApiBlob = async (path: string): Promise<Blob> => {
  const response = await customerApiFetch(path);
  if (!response.ok) throw new ApiError("The attachment could not be downloaded.", response.status);
  return response.blob();
};

export function CustomerAuthProvider({ children }: { children: ReactNode }) {
  const rawSession = useSyncExternalStore(
    subscribeCustomerSession,
    getCustomerSessionSnapshot,
    getServerCustomerSessionSnapshot,
  );
  const session = useMemo(() => parseSession(rawSession), [rawSession]);
  const ready = rawSession !== undefined;

  const signIn = useCallback(async (input: { organizationSlug: string; email: string; password: string }) => {
    const result = await customerApiJson<{ data: { accessToken: string; customerId: string } }>(
      "/auth/customer/login",
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) },
    );
    const next = { accessToken: result.data.accessToken, customerId: result.data.customerId };
    window.sessionStorage.setItem(CUSTOMER_TOKEN_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(CUSTOMER_SESSION_EVENT));
  }, []);

  const signOut = useCallback(() => {
    window.sessionStorage.removeItem(CUSTOMER_TOKEN_KEY);
    window.dispatchEvent(new Event(CUSTOMER_SESSION_EVENT));
  }, []);

  const value = useMemo(
    () => ({ customerId: session?.customerId ?? null, ready, signIn, signOut }),
    [ready, session?.customerId, signIn, signOut],
  );
  return <CustomerAuthContext.Provider value={value}>{children}</CustomerAuthContext.Provider>;
}

export function useCustomerAuth(): CustomerAuthValue {
  const value = useContext(CustomerAuthContext);
  if (!value) throw new Error("useCustomerAuth must be used within a CustomerAuthProvider");
  return value;
}
