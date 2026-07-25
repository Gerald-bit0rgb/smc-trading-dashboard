/**
 * OptimizerView — Autonomous Optimizer Dashboard
 * Shows run history, live progress, trigger controls, and rollback.
 * Clean, simple layout matching the existing dashboard aesthetic.
 */

import { useState, useEffect } from 'react';
import { trpc } from '@/lib/trpc';
import {
  Zap, Play, Square, RotateCcw, CheckCircle2, XCircle,
  Clock, TrendingUp, AlertTriangle, Loader2, FlaskConical
} from 'lucide-react';
import { toast } from 'sonner';

// ─── Status Badge ───

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    running: 'bg-cyan/20 text-cyan border-cyan/30',
    completed: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
    failed: 'bg-red-500/20 text-red-400 border-red-500/30',
    cancelled: 'bg-zinc-500/20 text-zinc-400 border-zinc-500/30',
    skipped: 'bg-amber-500/20 text-amber-400 border-amber-500/30',
  };

  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-mono uppercase border rounded ${styles[status] || styles.cancelled}`}>
      {status === 'running' && <Loader2 className="w-3 h-3 animate-spin" />}
      {status === 'completed' && <CheckCircle2 className="w-3 h-3" />}
      {status === 'failed' && <XCircle className="w-3 h-3" />}
      {status}
    </span>
  );
}

// ─── Progress Bar ───

function ProgressBar({ progress, message }: { progress: number; message?: string | null }) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[10px] font-mono text-muted-foreground">
        <span>{message || 'Processing...'}</span>
        <span>{progress}%</span>
      </div>
      <div className="h-1.5 bg-muted rounded-full overflow-hidden">
        <div
          className="h-full bg-cyan rounded-full transition-all duration-500"
          style={{ width: `${Math.min(100, progress)}%` }}
        />
      </div>
    </div>
  );
}

// ─── Run Card ───

function RunCard({ run, onRollback }: { run: any; onRollback?: (id: string) => void }) {
  const startedAt = run.started_at ? new Date(run.started_at).toLocaleString() : '—';
  const duration = run.completed_at && run.started_at
    ? Math.round((new Date(run.completed_at).getTime() - new Date(run.started_at).getTime()) / 1000 / 60)
    : null;

  return (
    <div className="bg-card border border-border rounded-lg p-4 space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <StatusBadge status={run.status} />
          {run.auto_applied && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-mono bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded">
              <CheckCircle2 className="w-3 h-3" /> Applied
            </span>
          )}
        </div>
        <span className="text-[10px] font-mono text-muted-foreground">{startedAt}</span>
      </div>

      {/* Progress (if running) */}
      {run.status === 'running' && (
        <ProgressBar progress={run.progress || 0} message={run.progress_message} />
      )}

      {/* Stats */}
      {run.status === 'completed' && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <div className="text-[10px] font-mono text-muted-foreground uppercase">Trials</div>
            <div className="text-sm font-bold text-foreground">{run.trials_count || 0}</div>
          </div>
          <div>
            <div className="text-[10px] font-mono text-muted-foreground uppercase">Baseline</div>
            <div className="text-sm font-bold text-foreground">{run.baseline_score?.toFixed(2) ?? '—'}</div>
          </div>
          <div>
            <div className="text-[10px] font-mono text-muted-foreground uppercase">Best</div>
            <div className="text-sm font-bold text-cyan">{run.best_score?.toFixed(2) ?? '—'}</div>
          </div>
          <div>
            <div className="text-[10px] font-mono text-muted-foreground uppercase">Improvement</div>
            <div className={`text-sm font-bold ${(run.improvement_percent ?? 0) > 0 ? 'text-emerald-400' : 'text-muted-foreground'}`}>
              {run.improvement_percent != null ? `+${run.improvement_percent.toFixed(1)}%` : '—'}
            </div>
          </div>
        </div>
      )}

      {/* Reject reason */}
      {run.reject_reason && (
        <div className="flex items-start gap-2 text-[11px] text-amber-400/80 bg-amber-500/5 border border-amber-500/10 rounded px-3 py-2">
          <AlertTriangle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
          <span>{run.reject_reason}</span>
        </div>
      )}

      {/* Error */}
      {run.error_message && (
        <div className="flex items-start gap-2 text-[11px] text-red-400/80 bg-red-500/5 border border-red-500/10 rounded px-3 py-2">
          <XCircle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
          <span>{run.error_message}</span>
        </div>
      )}

      {/* Footer */}
      <div className="flex items-center justify-between pt-1 border-t border-border/50">
        <div className="flex items-center gap-3 text-[10px] font-mono text-muted-foreground">
          {duration != null && (
            <span className="flex items-center gap-1">
              <Clock className="w-3 h-3" /> {duration}m
            </span>
          )}
          {run.config_snapshot?.source && (
            <span className="uppercase">{run.config_snapshot.source}</span>
          )}
        </div>
        {run.auto_applied && onRollback && (
          <button
            onClick={() => onRollback(run.id)}
            className="flex items-center gap-1 px-2 py-1 text-[10px] font-mono text-amber-400 hover:text-amber-300 hover:bg-amber-500/10 rounded transition-colors"
          >
            <RotateCcw className="w-3 h-3" /> Rollback
          </button>
        )}
      </div>
    </div>
  );
}

// ─── Main View ───

export default function OptimizerView() {
  const [isTriggering, setIsTriggering] = useState(false);
  const [trials, setTrials] = useState(30);
  const [dryRun, setDryRun] = useState(false);
  const [coreOnly, setCoreOnly] = useState(false);

  // Queries
  const runsQuery = trpc.optimizer.listRuns.useQuery({ limit: 20 });
  const triggerMutation = trpc.optimizer.trigger.useMutation();
  const cancelMutation = trpc.optimizer.cancel.useMutation();

  // Auto-refresh when a run is active
  const hasActiveRun = runsQuery.data?.some((r: any) => r.status === 'running');

  useEffect(() => {
    if (!hasActiveRun) return;
    const interval = setInterval(() => {
      runsQuery.refetch();
    }, 5000);
    return () => clearInterval(interval);
  }, [hasActiveRun]);

  // Handlers
  const handleTrigger = async () => {
    setIsTriggering(true);
    try {
      const result = await triggerMutation.mutateAsync({ trials, dryRun, coreOnly });
      toast.success(`Optimization started (Run: ${result.runId?.slice(0, 8)}...)`);
      runsQuery.refetch();
    } catch (err: any) {
      toast.error(`Failed to start: ${err.message}`);
    } finally {
      setIsTriggering(false);
    }
  };

  const handleCancel = async (runId: string) => {
    try {
      await cancelMutation.mutateAsync({ runId });
      toast.info('Optimization cancelled');
      runsQuery.refetch();
    } catch (err: any) {
      toast.error(`Cancel failed: ${err.message}`);
    }
  };

  const handleRollback = async (runId: string) => {
    toast.info('Rollback feature coming soon — use Supabase dashboard for now');
  };

  const activeRun = runsQuery.data?.find((r: any) => r.status === 'running');

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-cyan/10 border border-cyan/20 flex items-center justify-center">
            <Zap className="w-4 h-4 text-cyan" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-foreground">Autonomous Optimizer</h1>
            <p className="text-[11px] font-mono text-muted-foreground">
              TPE-based config optimization with walk-forward validation
            </p>
          </div>
        </div>
        {hasActiveRun && (
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-cyan animate-pulse" />
            <span className="text-[10px] font-mono text-cyan">RUNNING</span>
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="bg-card border border-border rounded-lg p-4 space-y-4">
        <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground uppercase tracking-wider">
          <FlaskConical className="w-3.5 h-3.5" />
          New Optimization Run
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {/* Trials */}
          <div>
            <label className="text-[10px] font-mono text-muted-foreground uppercase block mb-1">Trials</label>
            <input
              type="number"
              min={5}
              max={100}
              value={trials}
              onChange={(e) => setTrials(Number(e.target.value))}
              className="w-full h-8 px-2 bg-muted border border-border rounded text-sm font-mono text-foreground focus:outline-none focus:border-cyan"
            />
          </div>
          {/* Toggles */}
          <div className="flex items-end gap-4">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={dryRun}
                onChange={(e) => setDryRun(e.target.checked)}
                className="w-3.5 h-3.5 rounded border-border accent-cyan"
              />
              <span className="text-[11px] font-mono text-muted-foreground">Dry Run</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={coreOnly}
                onChange={(e) => setCoreOnly(e.target.checked)}
                className="w-3.5 h-3.5 rounded border-border accent-cyan"
              />
              <span className="text-[11px] font-mono text-muted-foreground">Core Only</span>
            </label>
          </div>
          {/* Button */}
          <div className="flex items-end">
            {activeRun ? (
              <button
                onClick={() => handleCancel(activeRun.id)}
                className="w-full h-8 flex items-center justify-center gap-2 bg-red-500/10 border border-red-500/30 text-red-400 rounded text-xs font-mono hover:bg-red-500/20 transition-colors"
              >
                <Square className="w-3.5 h-3.5" /> Cancel Run
              </button>
            ) : (
              <button
                onClick={handleTrigger}
                disabled={isTriggering}
                className="w-full h-8 flex items-center justify-center gap-2 bg-cyan/10 border border-cyan/30 text-cyan rounded text-xs font-mono hover:bg-cyan/20 transition-colors disabled:opacity-50"
              >
                {isTriggering ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
                {isTriggering ? 'Starting...' : 'Start Optimization'}
              </button>
            )}
          </div>
        </div>

        {/* Info */}
        <div className="text-[10px] font-mono text-muted-foreground/60 flex items-center gap-4">
          <span>Auto-runs every Sunday 22:00 UTC</span>
          <span>•</span>
          <span>{trials} trials × ~5min each ≈ {Math.ceil(trials * 5 / 60)}h total</span>
          <span>•</span>
          <span>Chunked: {Math.ceil(trials / 3)} invocations</span>
        </div>
      </div>

      {/* Active Run Progress */}
      {activeRun && (
        <div className="bg-card border border-cyan/20 rounded-lg p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-mono text-cyan">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Active Run
          </div>
          <ProgressBar progress={activeRun.progress || 0} message={activeRun.progress_message} />
          <div className="grid grid-cols-3 gap-3 text-center">
            <div>
              <div className="text-[10px] font-mono text-muted-foreground">Trials Done</div>
              <div className="text-sm font-bold">{activeRun.trials_count || 0}</div>
            </div>
            <div>
              <div className="text-[10px] font-mono text-muted-foreground">Best Score</div>
              <div className="text-sm font-bold text-cyan">{activeRun.best_score?.toFixed(2) ?? '—'}</div>
            </div>
            <div>
              <div className="text-[10px] font-mono text-muted-foreground">Baseline</div>
              <div className="text-sm font-bold">{activeRun.baseline_score?.toFixed(2) ?? '—'}</div>
            </div>
          </div>
        </div>
      )}

      {/* Run History */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-mono text-muted-foreground uppercase tracking-wider flex items-center gap-2">
            <TrendingUp className="w-3.5 h-3.5" /> Run History
          </h2>
          <button
            onClick={() => runsQuery.refetch()}
            className="text-[10px] font-mono text-muted-foreground hover:text-foreground transition-colors"
          >
            Refresh
          </button>
        </div>

        {runsQuery.isLoading && (
          <div className="flex items-center justify-center py-12 text-muted-foreground">
            <Loader2 className="w-5 h-5 animate-spin" />
          </div>
        )}

        {runsQuery.data && runsQuery.data.length === 0 && (
          <div className="text-center py-12 text-muted-foreground">
            <Zap className="w-8 h-8 mx-auto mb-3 opacity-30" />
            <p className="text-sm">No optimization runs yet</p>
            <p className="text-[10px] font-mono mt-1">Start your first run above or wait for the weekly cron</p>
          </div>
        )}

        {runsQuery.data?.filter((r: any) => r.status !== 'running').map((run: any) => (
          <RunCard key={run.id} run={run} onRollback={handleRollback} />
        ))}
      </div>
    </div>
  );
}
