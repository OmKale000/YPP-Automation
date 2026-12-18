import { ArrowRight, Play, ShieldAlert, Sparkles } from 'lucide-react';
import {
  calculateApv,
  calculateAutomationRate,
  calculateEngagementRate,
  calculateHookHoldRate,
  calculateYppProgress,
  VALIDATION_LIMITS,
} from '../../lib/autoshortsEngine';
import type {
  AppScreen,
  Channel,
  ContentItem,
  PublishingQueueItem,
  Topic,
  WorkflowRun,
  AnalyticsSnapshot,
} from '../../types/autoshorts';

interface OverviewViewProps {
  channel: Channel | null;
  topics: Topic[];
  contents: ContentItem[];
  queue: PublishingQueueItem[];
  analytics: AnalyticsSnapshot[];
  workflowRuns: WorkflowRun[];
  loading: boolean;
  busyAction: string | null;
  onNavigate: (screen: AppScreen) => void;
  onLoadDemo: () => void;
  onRunDailyPipeline: () => void;
}

export function OverviewView({
  channel,
  topics,
  contents,
  queue,
  analytics,
  workflowRuns,
  loading,
  busyAction,
  onNavigate,
  onLoadDemo,
  onRunDailyPipeline,
}: OverviewViewProps) {
  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-36 rounded-xl bg-slate-900/70 border border-slate-800 animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((k) => (
            <div key={k} className="h-24 rounded-xl bg-slate-900/70 border border-slate-800 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (!channel) {
    return (
      <div className="rounded-xl border border-slate-800 bg-[#131A26] p-10 text-center max-w-2xl mx-auto mt-8 space-y-4">
        <h2 className="text-xl font-semibold text-slate-100">Launch Your Phase 0 Shorts Channel</h2>
        <p className="text-sm text-slate-400 leading-relaxed">
          Configure 1 YouTube Shorts channel (recommended: Adults + Educational) at $0/month burn rate, or load the pre-seeded Curiosity Atlas workspace to test every stage immediately.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={onLoadDemo}
            disabled={Boolean(busyAction)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            Load Demo Data
          </button>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-700 text-slate-200 text-sm font-medium hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            Configure Channel Manually
          </button>
        </div>
      </div>
    );
  }

  const ypp = calculateYppProgress(channel.subscribersCount, channel.views90dCount);
  const avgHookHold =
    analytics.length > 0
      ? (
          analytics.reduce((acc, a) => acc + calculateHookHoldRate(a.swipedAwayPct), 0) /
          analytics.length
        ).toFixed(1)
      : '0.0';
  const avgApv =
    analytics.length > 0
      ? (
          analytics.reduce((acc, a) => acc + calculateApv(a.avgViewDurationSec, a.videoDurationSec), 0) /
          analytics.length
        ).toFixed(1)
      : '0.0';
  const avgEng =
    analytics.length > 0
      ? (
          analytics.reduce(
            (acc, a) => acc + calculateEngagementRate(a.likes, a.comments, a.shares, a.views),
            0
          ) / analytics.length
        ).toFixed(2)
      : '0.00';
  const automationRate = calculateAutomationRate(contents);

  const qaFlaggedCount = contents.filter(
    (c) => c.lifecycleState === 'QA_PENDING' || c.lifecycleState === 'QUARANTINED'
  ).length;
  const pausedUploads = queue.filter((q) => q.status === 'PAUSED_CAPTCHA' || q.status === 'FAILED').length;
  const activeCandidate = topics.find((t) => t.status === 'CANDIDATE' || t.status === 'QUEUED');

  return (
    <div className="space-y-6">
      {/* YPP Monetization Progress Hero Card */}
      <section className="rounded-xl border border-slate-800 bg-[#131A26] p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-medium text-slate-400">
              {channel.name} · {channel.handle} · {channel.audience} + {channel.niche}
            </div>
            <h1 className="text-2xl font-semibold text-slate-100">
              YPP Monetization Path
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onRunDailyPipeline}
              disabled={Boolean(busyAction) || !activeCandidate}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="w-4 h-4" />
              {activeCandidate ? 'Run Daily Autonomous Pipeline' : 'No Candidate Topics Ready'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-slate-800/80">
          <div className="space-y-2">
            <div className="flex items-baseline justify-between text-sm">
              <span className="text-slate-300 font-medium">Subscribers Goal</span>
              <span className="font-mono text-slate-100 tabular-nums">
                {channel.subscribersCount.toLocaleString()} / 1,000 ({ypp.subsPct}%)
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-slate-900 overflow-hidden border border-slate-800">
              <div
                className="h-full bg-amber-500 transition-all"
                style={{ width: `${ypp.subsPct}%` }}
              />
            </div>
            <p className="text-xs text-slate-400 tabular-nums">
              {ypp.subsRemaining.toLocaleString()} subscribers remaining for YPP threshold
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-baseline justify-between text-sm">
              <span className="text-slate-300 font-medium">90-Day Public Shorts Views</span>
              <span className="font-mono text-slate-100 tabular-nums">
                {channel.views90dCount.toLocaleString()} / 10,000,000 ({ypp.viewsPct}%)
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-slate-900 overflow-hidden border border-slate-800">
              <div
                className="h-full bg-emerald-500 transition-all"
                style={{ width: `${ypp.viewsPct}%` }}
              />
            </div>
            <p className="text-xs text-slate-400 tabular-nums">
              {ypp.viewsRemaining.toLocaleString()} views remaining in rolling 90-day window
            </p>
          </div>
        </div>
      </section>

      {/* 6 Core PRD KPIs */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-800 bg-[#131A26] p-5 space-y-1.5">
          <div className="text-xs text-slate-400">Hook Hold Rate (First 3s)</div>
          <div className="text-2xl font-mono font-semibold text-slate-100 tabular-nums">{avgHookHold}%</div>
          <div className="text-xs text-emerald-400">Target &ge; 70% · 100% - Swiped Away</div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#131A26] p-5 space-y-1.5">
          <div className="text-xs text-slate-400">Avg % Viewed (APV)</div>
          <div className="text-2xl font-mono font-semibold text-slate-100 tabular-nums">{avgApv}%</div>
          <div className="text-xs text-emerald-400">Target &ge; 85% · Seamless loop boost</div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#131A26] p-5 space-y-1.5">
          <div className="text-xs text-slate-400">Engagement Rate</div>
          <div className="text-2xl font-mono font-semibold text-slate-100 tabular-nums">{avgEng}%</div>
          <div className="text-xs text-slate-400">Target &ge; 4.0% · Likes + Comments + Shares</div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#131A26] p-5 space-y-1.5">
          <div className="text-xs text-slate-400">Hands-Off Automation Rate</div>
          <div className="text-2xl font-mono font-semibold text-slate-100 tabular-nums">{automationRate}%</div>
          <div className="text-xs text-slate-400">Target &ge; 85% · Published without manual edit</div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#131A26] p-5 space-y-1.5">
          <div className="text-xs text-slate-400">Cost per Published Video</div>
          <div className="text-2xl font-mono font-semibold text-emerald-400 tabular-nums">$0.00</div>
          <div className="text-xs text-slate-400">Phase 0 Zero-Burn Stack</div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#131A26] p-5 space-y-1.5">
          <div className="text-xs text-slate-400">YouTube Data API v3 Daily Quota</div>
          <div className="text-2xl font-mono font-semibold text-slate-100 tabular-nums">
            {channel.ytQuotaUsedToday.toLocaleString()} / {VALIDATION_LIMITS.YT_DAILY_QUOTA_UNITS.toLocaleString()}
          </div>
          <div className="text-xs text-slate-400">Auto-routes to Playwright when exhausted</div>
        </div>
      </section>

      {/* Operator Escalations & Recent Workflow Runs */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="rounded-xl border border-slate-800 bg-[#131A26] p-5 space-y-4">
          <h2 className="text-base font-semibold text-slate-100">Operator Attention Needed</h2>
          <div className="space-y-3">
            <div className="flex items-center justify-between py-2 border-b border-slate-800/80">
              <div>
                <div className="text-sm font-medium text-slate-200">Safety QA & Escalations</div>
                <div className="text-xs text-slate-400">Flagged claims or policy terms</div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('qa')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0 tabular-nums"
              >
                {qaFlaggedCount} pending
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center justify-between py-2 border-b border-slate-800/80">
              <div>
                <div className="text-sm font-medium text-slate-200">Upload CAPTCHA / Retries</div>
                <div className="text-xs text-slate-400">Playwright session checkpoints</div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('publishing')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0 tabular-nums"
              >
                {pausedUploads} paused
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center justify-between py-2">
              <div>
                <div className="text-sm font-medium text-slate-200">Fresh Topic Candidates</div>
                <div className="text-xs text-slate-400">Non-cooldown topics ready</div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('trends')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0 tabular-nums"
              >
                {topics.filter((t) => t.status === 'CANDIDATE').length} ready
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-2 rounded-xl border border-slate-800 bg-[#131A26] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-100">Recent Pipeline Runs</h2>
            <span className="text-xs text-slate-400 tabular-nums">{workflowRuns.length} logged</span>
          </div>

          {workflowRuns.length === 0 ? (
            <p className="text-sm text-slate-400 py-6 text-center">
              No workflow runs yet. Discover a topic or run the daily autonomous pipeline.
            </p>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {workflowRuns.slice(0, 6).map((run) => (
                <div key={run.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-sm font-medium text-slate-200 truncate">{run.summary}</div>
                    <div className="text-xs text-slate-400">
                      {run.currentStage} · {run.providerUsed}
                    </div>
                    {run.errorLog && (
                      <div className="inline-flex items-center gap-1.5 text-xs text-amber-300 pt-0.5">
                        <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                        <span>{run.errorLog}</span>
                      </div>
                    )}
                  </div>
                  <span
                    className={`text-xs font-mono font-semibold whitespace-nowrap shrink-0 ${
                      run.status === 'SUCCEEDED'
                        ? 'text-emerald-400'
                        : run.status === 'FLAGGED'
                        ? 'text-amber-400'
                        : run.status === 'FAILED'
                        ? 'text-rose-400'
                        : 'text-sky-400'
                    }`}
                  >
                    {run.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
