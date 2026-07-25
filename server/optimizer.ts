/**
 * Optimizer — Server module that proxies calls to the Supabase optimizer edge function.
 * 
 * The optimizer runs as a Supabase Edge Function with chunked self-invocation.
 * This module provides typed helpers for the tRPC layer to:
 * - Trigger optimization runs
 * - Poll run status/progress
 * - Cancel running optimizations
 * - List run history
 * - Rollback applied configs
 */

const SUPABASE_URL = process.env.SUPABASE_URL || "";
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || "";

// ─── Types ───

export interface OptimizerRun {
  id: string;
  user_id: string;
  status: "running" | "completed" | "failed" | "cancelled";
  progress: number;
  progress_message: string | null;
  trials_count: number;
  baseline_score: number | null;
  best_score: number | null;
  improvement_percent: number | null;
  auto_applied: boolean;
  reject_reason: string | null;
  config_snapshot: Record<string, any> | null;
  result_summary: Record<string, any> | null;
  error_message: string | null;
  started_at: string;
  completed_at: string | null;
}

export interface TriggerOptions {
  userId?: string;
  dryRun?: boolean;
  trials?: number;
  coreOnly?: boolean;
}

// ─── Edge Function Caller ───

async function callOptimizerFunction(body: Record<string, any>): Promise<any> {
  const url = `${SUPABASE_URL}/functions/v1/optimizer`;
  
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${SUPABASE_ANON_KEY}`,
      "apikey": SUPABASE_ANON_KEY,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => "Unknown error");
    throw new Error(`Optimizer function error (${response.status}): ${errorText}`);
  }

  return response.json();
}

// ─── Supabase REST API Caller (for reading tables) ───

async function querySupabaseTable(
  table: string,
  params: Record<string, string> = {},
): Promise<any[]> {
  const queryString = new URLSearchParams(params).toString();
  const url = `${SUPABASE_URL}/rest/v1/${table}${queryString ? `?${queryString}` : ""}`;

  const response = await fetch(url, {
    headers: {
      "apikey": SUPABASE_ANON_KEY,
      "Authorization": `Bearer ${SUPABASE_ANON_KEY}`,
      "Prefer": "return=representation",
    },
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => "Unknown error");
    throw new Error(`Supabase query error (${response.status}): ${errorText}`);
  }

  return response.json();
}

// ─── Public API ───

/**
 * Trigger a new optimization run via the edge function.
 */
export async function triggerOptimization(options: TriggerOptions = {}): Promise<{ runId: string; status: string; message?: string }> {
  return callOptimizerFunction({
    action: "start",
    source: "manual",
    ...options,
  });
}

/**
 * Get the status of a specific run.
 */
export async function getRunStatus(runId: string): Promise<any> {
  return callOptimizerFunction({
    action: "status",
    runId,
  });
}

/**
 * Cancel a running optimization.
 */
export async function cancelRun(runId: string): Promise<{ status: string; runId: string }> {
  return callOptimizerFunction({
    action: "cancel",
    runId,
  });
}

/**
 * List recent optimizer runs from the database.
 */
export async function listRuns(limit = 20): Promise<OptimizerRun[]> {
  try {
    const data = await querySupabaseTable("optimizer_runs", {
      select: "id,user_id,status,progress,progress_message,trials_count,baseline_score,best_score,improvement_percent,auto_applied,reject_reason,config_snapshot,result_summary,error_message,started_at,completed_at",
      order: "started_at.desc",
      limit: String(limit),
    });
    return data as OptimizerRun[];
  } catch (err) {
    console.error("[optimizer] Failed to list runs:", err);
    return [];
  }
}

/**
 * List config backups (for rollback UI).
 */
export async function listConfigBackups(limit = 10): Promise<any[]> {
  try {
    const data = await querySupabaseTable("config_backups", {
      select: "id,user_id,config_id,config_json,reason,optimizer_run_id,created_at",
      order: "created_at.desc",
      limit: String(limit),
    });
    return data;
  } catch (err) {
    console.error("[optimizer] Failed to list config backups:", err);
    return [];
  }
}

/**
 * Rollback to a previous config backup.
 * This writes the backup's config_json back to bot_configs.
 */
export async function rollbackConfig(backupId: string): Promise<{ success: boolean; error?: string }> {
  try {
    // Fetch the backup
    const backups = await querySupabaseTable("config_backups", {
      select: "config_id,config_json",
      id: `eq.${backupId}`,
      limit: "1",
    });

    if (!backups || backups.length === 0) {
      return { success: false, error: "Backup not found" };
    }

    const backup = backups[0];

    // Write it back to bot_configs via REST API PATCH
    const patchUrl = `${SUPABASE_URL}/rest/v1/bot_configs?id=eq.${backup.config_id}`;
    const response = await fetch(patchUrl, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "apikey": SUPABASE_ANON_KEY,
        "Authorization": `Bearer ${SUPABASE_ANON_KEY}`,
        "Prefer": "return=minimal",
      },
      body: JSON.stringify({ config_json: backup.config_json }),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "Unknown");
      return { success: false, error: `Failed to write config: ${errorText}` };
    }

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}
