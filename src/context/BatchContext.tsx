"use client";

import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { sortBatchesLatestFirst } from "@/lib/batchUtils";

export interface BatchItemOption {
  code: string;
  year: number;
  term: "F" | "S";
}

interface BatchContextType {
  batches: BatchItemOption[];
  selectedBatch: string; // e.g., "2026F" or "" for All Batches
  setBatch: (code: string) => void;
  createBatch: (year: number, term: "F" | "S") => Promise<string | null>;
  refreshBatches: () => Promise<void>;
  loading: boolean;
}

const BatchContext = createContext<BatchContextType>({
  batches: [],
  selectedBatch: "",
  setBatch: () => {},
  createBatch: async () => null,
  refreshBatches: async () => {},
  loading: false,
});

export function BatchProvider({
  children,
  initialBatches = [],
  initialSelected = "",
}: {
  children: React.ReactNode;
  initialBatches?: BatchItemOption[];
  initialSelected?: string;
}) {
  const router = useRouter();
  const [batches, setBatches] = useState<BatchItemOption[]>(() =>
    sortBatchesLatestFirst(initialBatches)
  );
  const [selectedBatch, setSelectedBatch] = useState<string>(
    initialSelected || sortBatchesLatestFirst(initialBatches)[0]?.code || ""
  );
  const [loading, setLoading] = useState(false);

  const refreshBatches = useCallback(async () => {
    try {
      const r = await fetch("/api/batches", { cache: "no-store" });
      const data = await r.json();
      const list = sortBatchesLatestFirst(
        Array.isArray(data?.items) ? (data.items as BatchItemOption[]) : []
      );
      setBatches(list);
      setSelectedBatch((curr) => {
        if (curr && list.some((b) => b.code === curr)) return curr;
        const latest = list[0]?.code || "";
        if (latest) {
          document.cookie = `ytk_active_batch=${latest}; path=/; max-age=2592000`;
        } else {
          document.cookie = "ytk_active_batch=; path=/; max-age=0";
        }
        return latest;
      });
    } catch {
      // Keep current batches on network hiccup
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Server layout already hydrates initialBatches; only fetch on mount if empty
    if (initialBatches.length > 0) return;
    let active = true;
    fetch("/api/batches", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        const list = sortBatchesLatestFirst(
          Array.isArray(data?.items) ? (data.items as BatchItemOption[]) : []
        );
        setBatches(list);
        setSelectedBatch((curr) => {
          if (curr && list.some((b) => b.code === curr)) return curr;
          const latest = list[0]?.code || "";
          if (latest) {
            document.cookie = `ytk_active_batch=${latest}; path=/; max-age=2592000`;
          } else {
            document.cookie = "ytk_active_batch=; path=/; max-age=0";
          }
          return latest;
        });
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initialBatches.length]);

  const setBatch = (code: string) => {
    setSelectedBatch(code);
    if (code) {
      document.cookie = `ytk_active_batch=${code}; path=/; max-age=2592000`;
    } else {
      // Persist explicit "ALL" choice so server components don't revert to latest batch
      document.cookie = `ytk_active_batch=ALL; path=/; max-age=2592000`;
    }
    router.refresh();
  };

  const createBatch = async (year: number, term: "F" | "S") => {
    const res = await fetch("/api/batches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ year, term }),
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData?.error || `HTTP ${res.status}`);
    }

    const data = await res.json();
    if (!Array.isArray(data?.items)) return null;

    const sorted = sortBatchesLatestFirst(data.items as BatchItemOption[]);
    setBatches(sorted);
    const createdCode = data.createdCode || `${year}${term}`;
    const latestCode = sorted[0]?.code || createdCode;
    setBatch(latestCode);
    return createdCode;
  };

  return (
    <BatchContext.Provider
      value={{ batches, selectedBatch, setBatch, createBatch, refreshBatches, loading }}
    >
      {children}
    </BatchContext.Provider>
  );
}

export const useBatch = () => useContext(BatchContext);
