/**
 * Optimizer tRPC route tests
 * Tests the optimizer server module (listRuns, triggerOptimization, cancelRun, rollbackConfig)
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock fetch globally for Supabase calls
const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

// Use real env vars (injected by the platform)
const SUPABASE_URL = process.env.SUPABASE_URL || "https://test-project.supabase.co";
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || "test-anon-key-12345";

import {
  triggerOptimization,
  getRunStatus,
  cancelRun,
  listRuns,
  listConfigBackups,
  rollbackConfig,
} from "./optimizer";

describe("Optimizer Server Module", () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  describe("triggerOptimization", () => {
    it("calls the optimizer edge function with start action", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ runId: "abc-123", status: "started" }),
      });

      const result = await triggerOptimization({ trials: 30, dryRun: false });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("/functions/v1/optimizer"),
        expect.objectContaining({
          method: "POST",
          headers: expect.objectContaining({
            "Content-Type": "application/json",
          }),
        })
      );

      const body = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(body.action).toBe("start");
      expect(body.trials).toBe(30);
      expect(body.dryRun).toBe(false);
      expect(result.runId).toBe("abc-123");
    });

    it("passes dryRun and coreOnly options", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ runId: "def-456", status: "started" }),
      });

      await triggerOptimization({ dryRun: true, coreOnly: true, trials: 10 });

      const body = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(body.dryRun).toBe(true);
      expect(body.coreOnly).toBe(true);
      expect(body.trials).toBe(10);
    });

    it("throws on non-ok response", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        text: () => Promise.resolve("Internal Server Error"),
      });

      await expect(triggerOptimization()).rejects.toThrow("Optimizer function error (500)");
    });
  });

  describe("getRunStatus", () => {
    it("calls edge function with status action", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ status: "running", progress: 45 }),
      });

      const result = await getRunStatus("run-123");

      const body = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(body.action).toBe("status");
      expect(body.runId).toBe("run-123");
      expect(result.progress).toBe(45);
    });
  });

  describe("cancelRun", () => {
    it("calls edge function with cancel action", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ status: "cancelled", runId: "run-123" }),
      });

      const result = await cancelRun("run-123");

      const body = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(body.action).toBe("cancel");
      expect(body.runId).toBe("run-123");
      expect(result.status).toBe("cancelled");
    });
  });

  describe("listRuns", () => {
    it("queries the optimizer_runs table via REST API", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve([
          { id: "run-1", status: "completed", progress: 100, best_score: 3.5 },
          { id: "run-2", status: "failed", progress: 20, error_message: "timeout" },
        ]),
      });

      const runs = await listRuns(10);

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("/rest/v1/optimizer_runs"),
        expect.objectContaining({
          headers: expect.objectContaining({
            "Prefer": "return=representation",
          }),
        })
      );
      expect(runs).toHaveLength(2);
      expect(runs[0].status).toBe("completed");
      expect(runs[1].error_message).toBe("timeout");
    });

    it("returns empty array on error", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 401,
        text: () => Promise.resolve("Unauthorized"),
      });

      const runs = await listRuns();
      expect(runs).toEqual([]);
    });
  });

  describe("listConfigBackups", () => {
    it("queries the config_backups table", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve([
          { id: "backup-1", config_id: "cfg-1", reason: "optimizer_auto_apply" },
        ]),
      });

      const backups = await listConfigBackups(5);

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("/rest/v1/config_backups"),
        expect.anything()
      );
      expect(backups).toHaveLength(1);
      expect(backups[0].reason).toBe("optimizer_auto_apply");
    });

    it("returns empty array on error", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        text: () => Promise.resolve("Server Error"),
      });

      const backups = await listConfigBackups();
      expect(backups).toEqual([]);
    });
  });

  describe("rollbackConfig", () => {
    it("fetches backup then patches bot_configs", async () => {
      // First call: fetch the backup
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve([
          { config_id: "cfg-1", config_json: { minConfluence: 5, riskPerTrade: 1.5 } },
        ]),
      });
      // Second call: PATCH bot_configs
      mockFetch.mockResolvedValueOnce({
        ok: true,
      });

      const result = await rollbackConfig("backup-1");

      expect(result.success).toBe(true);
      expect(mockFetch).toHaveBeenCalledTimes(2);

      // Verify the PATCH call
      const patchCall = mockFetch.mock.calls[1];
      expect(patchCall[0]).toContain("/rest/v1/bot_configs");
      expect(patchCall[1].method).toBe("PATCH");
    });

    it("returns error when backup not found", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve([]),
      });

      const result = await rollbackConfig("nonexistent");
      expect(result.success).toBe(false);
      expect(result.error).toContain("Backup not found");
    });

    it("returns error when PATCH fails", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve([
          { config_id: "cfg-1", config_json: { minConfluence: 5 } },
        ]),
      });
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 403,
        text: () => Promise.resolve("Forbidden"),
      });

      const result = await rollbackConfig("backup-1");
      expect(result.success).toBe(false);
      expect(result.error).toContain("Failed to write config");
    });
  });
});
