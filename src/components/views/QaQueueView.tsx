import { useState } from 'react';
import { Bell, CheckCircle2, ShieldAlert, XCircle } from 'lucide-react';
import type { ContentItem } from '../../types/autoshorts';
import { ConfirmDialog } from '../ConfirmDialog';

interface QaQueueViewProps {
  contents: ContentItem[];
  onResolve: (content: ContentItem, decision: 'APPROVED' | 'QUARANTINED', sendTelegram?: boolean) => Promise<void>;
  onOpenInStudio: (contentId: string) => void;
}

export function QaQueueView({ contents, onResolve, onOpenInStudio }: QaQueueViewProps) {
  const [filter, setFilter] = useState<'FLAGGED' | 'ALL'>('FLAGGED');
  const [quarantineTarget, setQuarantineTarget] = useState<ContentItem | null>(null);

  const items = contents.filter((c) =>
    filter === 'FLAGGED'
      ? c.lifecycleState === 'QA_PENDING' || c.lifecycleState === 'QUARANTINED'
      : true
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">Safety QA &amp; Telegram Escalation Queue</h1>
          <p className="text-sm text-slate-400">
            Items failing technical QA, 60-day similarity dedup (&gt;80%), fact confidence (&lt;75%), or policy filters pause here for human approval.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#131A26] border border-slate-800 shrink-0">
          <button
            type="button"
            onClick={() => setFilter('FLAGGED')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
              filter === 'FLAGGED' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            Flagged &amp; Quarantined
          </button>
          <button
            type="button"
            onClick={() => setFilter('ALL')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
              filter === 'ALL' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            All Items ({contents.length})
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-[#131A26] p-10 text-center space-y-2">
          <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
          <p className="text-sm font-medium text-slate-200">Zero flagged Shorts waiting in QA</p>
          <p className="text-xs text-slate-400">All current drafts cleared technical, similarity, fact, and safety checks.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item) => (
            <div key={item.id} className="rounded-xl border border-slate-800 bg-[#131A26] p-5 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-xs font-mono text-slate-400">
                    <span
                      className={
                        item.lifecycleState === 'QUARANTINED'
                          ? 'text-rose-400 font-semibold'
                          : item.lifecycleState === 'QA_PENDING'
                          ? 'text-amber-400 font-semibold'
                          : 'text-emerald-400 font-semibold'
                      }
                    >
                      {item.lifecycleState}
                    </span>
                    <span className="mx-1.5">·</span>
                    <span>Fact {(item.factConfidence * 100).toFixed(0)}%</span>
                    <span className="mx-1.5">·</span>
                    <span>Dedup {(item.similarityScore * 100).toFixed(0)}%</span>
                  </div>
                  <h3 className="text-base font-semibold text-slate-100">{item.title}</h3>
                  {item.qaReport.flaggedReason && (
                    <p className="text-xs text-amber-300 flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4 shrink-0" />
                      <span>{item.qaReport.flaggedReason}</span>
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenInStudio(item.id)}
                    className="px-3 py-1.5 rounded-lg border border-slate-700 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    Edit in Studio
                  </button>
                  <button
                    type="button"
                    onClick={() => void onResolve(item, 'APPROVED', true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500 whitespace-nowrap shrink-0"
                  >
                    <Bell className="w-3.5 h-3.5" />
                    Approve &amp; Notify
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuarantineTarget(item)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-500/40 text-rose-300 text-xs font-medium hover:bg-rose-500/10 whitespace-nowrap shrink-0"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    Quarantine
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3 border-t border-slate-800">
                {item.qaReport.checks.map((chk, idx) => (
                  <div key={idx} className="p-3 rounded-lg bg-[#0B0F17] border border-slate-800/80 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-slate-200">{chk.name}</span>
                      <span className={chk.passed ? 'text-emerald-400 font-mono' : 'text-rose-400 font-mono'}>
                        {chk.passed ? 'PASS' : 'FLAGGED'}
                      </span>
                    </div>
                    <p className="text-slate-400">{chk.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(quarantineTarget)}
        title="Quarantine Short"
        description={`Move "${quarantineTarget?.title ?? ''}" to Quarantine? It will be blocked from publishing until edited and re-checked.`}
        confirmLabel="Confirm Quarantine"
        destructive
        onCancel={() => setQuarantineTarget(null)}
        onConfirm={() => {
          if (quarantineTarget) void onResolve(quarantineTarget, 'QUARANTINED', true);
          setQuarantineTarget(null);
        }}
      />
    </div>
  );
}
