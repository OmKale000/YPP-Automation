import { useState, type FormEvent } from 'react';
import { ChevronDown, ChevronUp, Clock, ExternalLink, Search, Sparkles, Trash2 } from 'lucide-react';
import { VALIDATION_LIMITS } from '../../lib/autoshortsEngine';
import type { Channel, Topic } from '../../types/autoshorts';
import { ConfirmDialog } from '../ConfirmDialog';

interface TrendsViewProps {
  channel: Channel | null;
  topics: Topic[];
  busyAction: string | null;
  onDiscover: (seedKeyword: string) => Promise<void>;
  onPromoteToStudio: (topic: Topic) => Promise<void>;
  onToggleCooldown: (topic: Topic) => Promise<void>;
  onDeleteTopic: (topicId: string) => Promise<void>;
}

export function TrendsView({
  channel,
  topics,
  busyAction,
  onDiscover,
  onPromoteToStudio,
  onToggleCooldown,
  onDeleteTopic,
}: TrendsViewProps) {
  const [seedInput, setSeedInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'ALL' | Topic['status']>('ALL');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Topic | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = seedInput.trim();
    if (trimmed.length > 0 && trimmed.length < VALIDATION_LIMITS.TOPIC_KEYWORD_MIN) {
      setFormError(`Seed keyword must be at least ${VALIDATION_LIMITS.TOPIC_KEYWORD_MIN} characters.`);
      return;
    }
    if (trimmed.length > VALIDATION_LIMITS.TOPIC_KEYWORD_MAX) {
      setFormError(`Seed keyword cannot exceed ${VALIDATION_LIMITS.TOPIC_KEYWORD_MAX} characters.`);
      return;
    }
    setFormError(null);
    await onDiscover(trimmed);
    setSeedInput('');
  };

  const filtered = topics.filter((t) => (statusFilter === 'ALL' ? true : t.status === statusFilter));

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-800 bg-[#131A26] p-6 space-y-4">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold text-slate-100">Trend Discovery & Research Engine</h1>
          <p className="text-sm text-slate-400">
            Pulls YouTube Autocomplete, Wikipedia open search, Google Trends, Reddit feeds, and Playwright Inspiration fallbacks with &ge;5 unique sources per topic.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1 space-y-1">
            <label htmlFor="seed-keyword-input" className="sr-only">
              Seed keyword or niche topic
            </label>
            <input
              id="seed-keyword-input"
              type="text"
              value={seedInput}
              onChange={(e) => {
                setSeedInput(e.target.value);
                if (formError) setFormError(null);
              }}
              placeholder={
                channel
                  ? `Enter optional seed keyword for ${channel.niche} (or leave blank for daily scan)`
                  : 'Enter seed keyword...'
              }
              className="w-full px-3.5 py-2 rounded-lg bg-[#0B0F17] border border-slate-700 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
            />
            {formError && <p className="text-xs text-rose-400">{formError}</p>}
          </div>
          <button
            type="submit"
            disabled={Boolean(busyAction) || !channel}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Search className="w-4 h-4" />
            Discover Trends
          </button>
        </form>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#131A26] border border-slate-800">
          {(['ALL', 'CANDIDATE', 'QUEUED', 'USED', 'COOLDOWN'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === tab
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {tab === 'ALL' ? 'All Topics' : tab}
            </button>
          ))}
        </div>
        <span className="text-xs font-mono text-slate-400 tabular-nums">{filtered.length} topics</span>
      </div>

      {/* Topics List */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-[#131A26] p-10 text-center space-y-2">
          <p className="text-sm text-slate-300">No topics match the current filter.</p>
          <p className="text-xs text-slate-500">Run Trend Discovery above to gather fresh Shorts candidates.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((topic) => {
            const isExpanded = expandedId === topic.id;
            return (
              <div
                key={topic.id}
                className="rounded-xl border border-slate-800 bg-[#131A26] p-5 space-y-3"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="text-xs text-slate-400">
                      <span
                        className={`font-mono font-semibold ${
                          topic.status === 'COOLDOWN'
                            ? 'text-rose-400'
                            : topic.status === 'CANDIDATE'
                            ? 'text-emerald-400'
                            : 'text-amber-400'
                        }`}
                      >
                        {topic.status}
                      </span>
                      <span className="mx-1.5">·</span>
                      <span className="font-mono tabular-nums">Score {topic.trendScore}/100</span>
                      <span className="mx-1.5">·</span>
                      <span>{topic.source}</span>
                      <span className="mx-1.5">·</span>
                      <span>{topic.sources.length} sources</span>
                      {topic.isEvergreen && (
                        <>
                          <span className="mx-1.5">·</span>
                          <span className="text-slate-300">Evergreen bank</span>
                        </>
                      )}
                    </div>
                    <h3 className="text-base font-medium text-slate-100">{topic.keyword}</h3>
                    {topic.status === 'COOLDOWN' && topic.cooldownUntil && (
                      <p className="text-xs text-rose-400">
                        30-day cooldown active until {new Date(topic.cooldownUntil).toLocaleDateString()}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : topic.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0"
                    >
                      {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      Sources ({topic.sources.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => void onToggleCooldown(topic)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      {topic.status === 'COOLDOWN' ? 'Restore' : '30d Cooldown'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void onPromoteToStudio(topic)}
                      disabled={Boolean(busyAction) || topic.status === 'COOLDOWN'}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 disabled:opacity-40 whitespace-nowrap shrink-0"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Generate Short
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(topic)}
                      aria-label={`Delete topic ${topic.keyword}`}
                      className="p-1.5 rounded-lg border border-slate-800 text-slate-400 hover:text-rose-400 hover:border-rose-500/40 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="pt-3 border-t border-slate-800 space-y-2">
                    {topic.sources.map((src, idx) => (
                      <div key={`${topic.id}-src-${idx}`} className="flex items-start justify-between gap-4 text-xs">
                        <div className="space-y-0.5 min-w-0">
                          <div className="font-medium text-slate-200">
                            {idx + 1}. {src.title}
                            <span className="text-slate-500 ml-2 font-mono">[{src.provider}]</span>
                          </div>
                          <p className="text-slate-400">{src.snippet}</p>
                        </div>
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-amber-400 hover:underline whitespace-nowrap shrink-0"
                        >
                          Source
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Topic Candidate"
        description={`Remove "${deleteTarget?.keyword ?? ''}" from your topic intelligence memory?`}
        confirmLabel="Delete Topic"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) void onDeleteTopic(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
