import { useState } from 'react';
import { RefreshCw, TrendingUp } from 'lucide-react';
import {
  calculateApv,
  calculateEngagementRate,
  calculateHookHoldRate,
} from '../../lib/autoshortsEngine';
import type { AnalyticsSnapshot, FeedbackLoopReport, SnapshotWindow } from '../../types/autoshorts';

interface AnalyticsViewProps {
  analytics: AnalyticsSnapshot[];
  feedbackReport: FeedbackLoopReport | null;
  onRunFeedbackLoop: () => Promise<void>;
  onApplyCooldownForBottom: (contentIds: string[]) => Promise<void>;
}

export function AnalyticsView({
  analytics,
  feedbackReport,
  onRunFeedbackLoop,
  onApplyCooldownForBottom,
}: AnalyticsViewProps) {
  const [windowFilter, setWindowFilter] = useState<'ALL' | SnapshotWindow>('ALL');

  const filtered = analytics.filter((a) => (windowFilter === 'ALL' ? true : a.snapshotWindow === windowFilter));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">Analytics &amp; Sunday Feedback Loop</h1>
          <p className="text-sm text-slate-400">
            Tracks Viewed vs. Swiped Away %, APV, and Engagement Rate, then feeds Top 20% hook archetypes back into ScriptWriterAgent.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#131A26] border border-slate-800">
            {(['ALL', '24h', '7d', '30d'] as const).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setWindowFilter(w)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap ${
                  windowFilter === w ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {w === 'ALL' ? 'All Windows' : w}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void onRunFeedbackLoop()}
            disabled={analytics.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-sm font-semibold hover:bg-amber-400 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-4 h-4" />
            Run Sunday Feedback Loop
          </button>
        </div>
      </div>

      {/* Sunday Feedback Loop Report */}
      {feedbackReport && (
        <section className="rounded-xl border border-amber-500/30 bg-[#131A26] p-6 space-y-4">
          <div className="flex items-center gap-2 text-amber-400">
            <TrendingUp className="w-4 h-4" />
            <h2 className="text-base font-semibold">Sunday Optimization Digest</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="p-4 rounded-lg bg-[#0B0F17] border border-slate-800 space-y-1.5">
              <div className="text-slate-400">Winning Hook Archetypes (Top 20%)</div>
              <div className="text-sm font-semibold text-emerald-400">
                {feedbackReport.winningHookArchetypes.join(', ')}
              </div>
              <div className="text-slate-400 font-mono tabular-nums">
                Optimal length: {feedbackReport.optimalDurationRangeSec[0]}–{feedbackReport.optimalDurationRangeSec[1]}s
              </div>
            </div>

            <div className="p-4 rounded-lg bg-[#0B0F17] border border-slate-800 space-y-1.5">
              <div className="text-slate-400">Posting Slot Recommendation</div>
              <div className="text-sm font-mono font-semibold text-slate-100">
                {feedbackReport.recommendedSlots.join(' · ')}
              </div>
              <div className="text-slate-400">
                {analytics.length >= 20 ? 'Auto-shifted to top windows' : `Auto-shifts after 20 videos (${analytics.length}/20)`}
              </div>
            </div>

            <div className="p-4 rounded-lg bg-[#0B0F17] border border-slate-800 space-y-2">
              <div className="text-slate-400">Bottom 20% (30-Day Cooldown Candidates)</div>
              <div className="text-sm font-medium text-rose-300">
                {feedbackReport.bottomVideos.map((v) => v.title).join(', ') || 'None'}
              </div>
              {feedbackReport.cooldownTopicContentIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => void onApplyCooldownForBottom(feedbackReport.cooldownTopicContentIds)}
                  className="px-2.5 py-1 rounded border border-rose-500/40 text-[11px] font-medium text-rose-200 hover:bg-rose-500/10"
                >
                  Apply 30-Day Cooldown
                </button>
              )}
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-300 space-y-1">
            <div className="font-semibold text-slate-200">Injected ScriptWriterAgent Prompt Context</div>
            <p className="font-mono text-slate-400">{feedbackReport.promptInjectionText}</p>
          </div>
        </section>
      )}

      {/* Performance Table */}
      <div className="rounded-xl border border-slate-800 bg-[#131A26] overflow-x-auto">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            No analytics snapshots recorded for this window yet.
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-xs text-slate-400">
                <th className="py-3 px-4 font-medium">Short Title</th>
                <th className="py-3 px-4 font-medium">Hook Style</th>
                <th className="py-3 px-4 font-medium text-right">Views</th>
                <th className="py-3 px-4 font-medium text-right">Hook Hold</th>
                <th className="py-3 px-4 font-medium text-right">APV</th>
                <th className="py-3 px-4 font-medium text-right">Engagement</th>
                <th className="py-3 px-4 font-medium text-right">Subs</th>
                <th className="py-3 px-4 font-medium text-right">Slot</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 text-sm">
              {filtered.map((row) => {
                const hold = calculateHookHoldRate(row.swipedAwayPct);
                const apv = calculateApv(row.avgViewDurationSec, row.videoDurationSec);
                const eng = calculateEngagementRate(row.likes, row.comments, row.shares, row.views);
                return (
                  <tr key={row.id} className="hover:bg-slate-800/30">
                    <td className="py-3 px-4 font-medium text-slate-100 max-w-xs truncate">{row.title}</td>
                    <td className="py-3 px-4 text-xs text-slate-400 whitespace-nowrap">{row.hookArchetype}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-200">
                      {row.views.toLocaleString()}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono tabular-nums ${
                        hold >= 70 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {hold}%
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono tabular-nums ${
                        apv >= 85 ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      {apv}%
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono tabular-nums ${
                        eng >= 4 ? 'text-emerald-400' : 'text-slate-300'
                      }`}
                    >
                      {eng}%
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-200">
                      +{row.subsGained}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-400">
                      {row.postedSlot}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
