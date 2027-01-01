"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { AppState } from "./data";

class RequestError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

async function request(path: string, input?: Record<string, unknown>) {
  let response: Response;
  try {
    response = await fetch(`/api/${path}`, {
      method: input === undefined ? "GET" : "POST",
      credentials: "same-origin", cache: "no-store",
      ...(input === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) }),
    });
  } catch { throw new RequestError("Tidak dapat menghubungi server. Periksa koneksi lalu coba lagi.", 0); }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new RequestError(result.error || "Permintaan gagal. Coba lagi.", response.status);
  return result;
}

export async function openCheckout(id: number) {
  const { url } = await request("payments/checkout", { id });
  if (url) window.location.assign(url);
}

export function useKas() {
  const [data, setData] = useState<AppState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const sequence = useRef(0);
  const refresh = useCallback(async () => {
    const id = ++sequence.current;
    try {
      const next = await request("state");
      if (id === sequence.current) { setData(next); setError(""); }
    } catch (e) {
      if (id === sequence.current) {
        if (e instanceof RequestError && e.status === 401) { setData(null); setError(""); }
        else setError(e instanceof Error ? e.message : "Gagal memuat data.");
      }
    } finally { if (id === sequence.current) setLoading(false); }
  }, []);
  useEffect(() => {
    void refresh();
    const onFocus = () => { void refresh(); };
    window.addEventListener("focus", onFocus);
    return () => { sequence.current++; window.removeEventListener("focus", onFocus); };
  }, [refresh]);
  const login = async (username: string, password: string) => {
    await request("auth/login", { username, password });
    await refresh();
  };
  const logout = async () => {
    await request("auth/logout", {});
    sequence.current++; setData(null); setError("");
  };
  const mutate = async (path: string, input: Record<string, unknown>) => {
    try { await request(path, input); }
    catch (e) {
      if (e instanceof RequestError && e.status === 401) { sequence.current++; setData(null); }
      throw e;
    }
    await refresh();
  };
  return { data, loading, error, refresh, login, logout, mutate };
}
