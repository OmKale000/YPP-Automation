import { useState } from 'react';
import { ExternalLink, RefreshCw, Send, ShieldAlert } from 'lucide-react';
import { resolvePublishRouting, VALIDATION_LIMITS } from '../../lib/autoshortsEngine';
import type { Channel, ContentItem, PublishingQueueItem } from '../../types/autoshorts';

interface PublishingViewProps {
  channel: Channel | null;
  contents: ContentItem[];
  queue: PublishingQueueItem[];
  busyAction: string | null;
  onDispatch: (params: {
    content: ContentItem;
    requiresPinnedCommentOrExactSchedule: boolean;
    simulateCaptcha: boolean;
    publishImmediately: boolean;
  }) => Promise<void>;
  onResolveCaptcha: (item: PublishingQueueItem) => Promise<void>;
}

export function PublishingView({
  channel,
  contents,
  queue,
  busyAction,
  onDispatch,
  onResolveCaptcha,
}: PublishingViewProps) {
  const approvedContents = contents.filter((c) => c.lifecycleState === 'APPROVED');
  const [selectedId, setSelectedId] = useState<string>('');
  const [usePlaywrightFeatures, setUsePlaywrightFeatures] = useState(true);
  const [simulateCaptcha, setSimulateCaptcha] = useState(false);

  if (!channel) {
    return (
      <div className="rounded-xl border border-slate-800 bg-[#131A26] p-10 text-center text-sm text-slate-400">
        Configure or load a channel first to manage the publishing queue.
      </div>
    );
  }

  const targetContent = approvedContents.find((c) => c.id === selectedId) ?? approvedContents[0] ?? null;
  const todayPrefix = new Date().toISOString().slice(0, 10);
  const uploadsToday = queue.filter(
    (q) => q.status === 'PUBLISHED' && (q.publishedAt || '').startsWith(todayPrefix)
  ).length;

  const routingPreview = resolvePublishRouting({
    ytQuotaUsedToday: channel.ytQuotaUsedToday,
    uploadsScheduledToday: uploadsToday,
    dailyUploadCap: channel.dailyUploadCap,
    requiresPinnedCommentOrExactSchedule: usePlaywrightFeatures,
  });

  const quotaPct = Math.min(100, Math.round((channel.ytQuotaUsedToday / VALIDATION_LIMITS.YT_DAILY_QUOTA_UNITS) * 100));

  return (
    <div className="space-y-6">
      {/* Quota & Anti-Bot Safeguards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-800 bg-[#131A26] p-5 space-y-2.5">
          <div className="flex items-baseline justify-between text-sm">
            <span className="font-medium text-slate-200">YouTube Data API v3 Quota</span>
            <span className="font-mono text-slate-100 tabular-nums">
              {channel.ytQuotaUsedToday.toLocaleString()} / {VALIDATION_LIMITS.YT_DAILY_QUOTA_UNITS.toLocaleString()} units ({quotaPct}%)
            </span>
          </div>
          <div className="h-2 rounded-full bg-slate-900 overflow-hidden border border-slate-800">
            <div className="h-full bg-amber-500" style={{ width: `${quotaPct}%` }} />
          </div>
          <p className="text-xs text-slate-400">
            1,600 units per API upload. Automatically switches to Playwright Studio Uploader if exhausted.
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#131A26] p-5 space-y-2.5">
          <div className="flex items-baseline justify-between text-sm">
            <span className="font-medium text-slate-200">Anti-Bot Daily Upload Cap</span>
            <span className="font-mono text-slate-100 tabular-nums">
              {uploadsToday} / {channel.dailyUploadCap} Shorts today
            </span>
          </div>
          <div className="text-xs text-slate-400">
            Active posting windows: <span className="font-mono text-slate-200">{channel.postingSlots.join(' · ')}</span>
          </div>
          <p className="text-xs text-slate-400">
            Enforces max 2–3 Shorts/day per channel with human-like Playwright delays and synthetic content disclosures.
          </p>
        </div>
      </div>

      {/* Dispatch Approved Short */}
      <div className="rounded-xl border border-slate-800 bg-[#131A26] p-6 space-y-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-slate-100">Publish or Schedule Approved Short</h2>
          <p className="text-xs text-slate-400">{routingPreview.reason}</p>
        </div>

        {approvedContents.length === 0 ? (
          <p className="text-sm text-slate-400 py-2">
            No APPROVED Shorts waiting. Approve a draft in Script Studio or QA Escalation Queue first.
          </p>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="publish-short-select" className="block text-xs font-medium text-slate-300">
                  Approved Short
                </label>
                <select
                  id="publish-short-select"
                  value={targetContent?.id || ''}
                  onChange={(e) => setSelectedId(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg bg-[#0B0F17] border border-slate-700 text-sm text-slate-100"
                >
                  {approvedContents.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col justify-end gap-2 text-xs text-slate-300">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={usePlaywrightFeatures}
                    onChange={(e) => setUsePlaywrightFeatures(e.target.checked)}
                    className="rounded border-slate-600 bg-slate-900 text-amber-500"
                  />
                  <span>Set pinned comment &amp; exact schedule via Playwright Studio</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={simulateCaptcha}
                    onChange={(e) => setSimulateCaptcha(e.target.checked)}
                    className="rounded border-slate-600 bg-slate-900 text-amber-500"
                  />
                  <span>Simulate 2FA/CAPTCHA pause (tests Telegram recovery flow)</span>
                </label>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={Boolean(busyAction) || !targetContent}
                onClick={() =>
                  targetContent &&
                  void onDispatch({
                    content: targetContent,
                    requiresPinnedCommentOrExactSchedule: usePlaywrightFeatures,
                    simulateCaptcha,
                    publishImmediately: true,
                  })
                }
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-sm font-semibold hover:bg-amber-400 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Send className="w-4 h-4" />
                Publish Now ({routingPreview.method.toUpperCase()})
              </button>

              <button
                type="button"
                disabled={Boolean(busyAction) || !targetContent}
                onClick={() =>
                  targetContent &&
                  void onDispatch({
                    content: targetContent,
                    requiresPinnedCommentOrExactSchedule: usePlaywrightFeatures,
                    simulateCaptcha: false,
                    publishImmediately: false,
                  })
                }
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-700 text-slate-200 text-sm font-medium hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                Schedule Next Slot ({channel.postingSlots[0] || '19:30'})
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Publishing Queue Table */}
      <div className="rounded-xl border border-slate-800 bg-[#131A26] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-100">Publishing Queue &amp; Upload Log</h2>
          <span className="text-xs font-mono text-slate-400 tabular-nums">{queue.length} jobs</span>
        </div>

        {queue.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">No uploads queued yet.</div>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {queue.map((item) => (
              <div key={item.id} className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="text-xs font-mono text-slate-400">
                    <span
                      className={`font-semibold ${
                        item.status === 'PUBLISHED'
                          ? 'text-emerald-400'
                          : item.status === 'PAUSED_CAPTCHA' || item.status === 'FAILED'
                          ? 'text-rose-400'
                          : 'text-amber-400'
                      }`}
                    >
                      {item.status}
                    </span>
                    <span className="mx-1.5">·</span>
                    <span>Method: {item.publishMethod.toUpperCase()}</span>
                    <span className="mx-1.5">·</span>
                    <span className="tabular-nums">Retries: {item.retryCount}</span>
                    <span className="mx-1.5">·</span>
                    <span>{item.pinnedCommentPosted ? 'Pinned comment posted' : 'Pinned comment pending'}</span>
                  </div>
                  <div className="text-sm font-medium text-slate-100 truncate">{item.title}</div>
                  {item.lastError && (
                    <div className="inline-flex items-center gap-1.5 text-xs text-rose-300">
                      <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                      <span>{item.lastError}</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {(item.status === 'PAUSED_CAPTCHA' || item.status === 'FAILED' || item.status === 'QUEUED') && (
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={() => void onResolveCaptcha(item)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 whitespace-nowrap shrink-0"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      {item.status === 'PAUSED_CAPTCHA' ? 'CAPTCHA Solved — Resume' : 'Execute Upload'}
                    </button>
                  )}
                  {item.externalUrl && (
                    <a
                      href={item.externalUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0"
                    >
                      View Short
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
