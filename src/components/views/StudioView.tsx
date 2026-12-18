import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Save, Send, ShieldAlert, Sparkles } from 'lucide-react';
import { countWords, extractFullScriptText, validateScriptRules, VALIDATION_LIMITS } from '../../lib/autoshortsEngine';
import type { Channel, ContentItem } from '../../types/autoshorts';
import { ShortsPreviewPlayer } from '../ShortsPreviewPlayer';

interface StudioViewProps {
  channel: Channel | null;
  contents: ContentItem[];
  selectedContentId: string | null;
  onSelectContent: (id: string) => void;
  onSaveAndReRunQa: (updated: ContentItem) => Promise<void>;
  onSendToPublishing: (content: ContentItem) => void;
}

export function StudioView({
  channel,
  contents,
  selectedContentId,
  onSelectContent,
  onSaveAndReRunQa,
  onSendToPublishing,
}: StudioViewProps) {
  const activeContent = useMemo(
    () => contents.find((c) => c.id === selectedContentId) ?? contents[0] ?? null,
    [contents, selectedContentId]
  );

  const [draftTitle, setDraftTitle] = useState('');
  const [draftHook, setDraftHook] = useState('');
  const [draftLoopEnding, setDraftLoopEnding] = useState('');
  const [draftPinnedComment, setDraftPinnedComment] = useState('');
  const [draftScenes, setDraftScenes] = useState<ContentItem['scriptData']['scenes']>([]);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!activeContent) return;
    setDraftTitle(activeContent.title);
    setDraftHook(activeContent.scriptData.hook);
    setDraftLoopEnding(activeContent.scriptData.loopEnding);
    setDraftPinnedComment(activeContent.scriptData.pinnedComment);
    setDraftScenes(activeContent.scriptData.scenes);
    setValidationError(null);
  }, [activeContent?.id]);

  if (!channel || !activeContent) {
    return (
      <div className="rounded-xl border border-slate-800 bg-[#131A26] p-10 text-center space-y-2">
        <h2 className="text-lg font-semibold text-slate-100">Script & 9:16 Studio</h2>
        <p className="text-sm text-slate-400">
          Generate a Short from Trend Discovery (or load Demo Data in Settings) to edit scripts and preview 9:16 captions.
        </p>
      </div>
    );
  }

  const candidateScriptData = {
    ...activeContent.scriptData,
    hook: draftHook,
    loopEnding: draftLoopEnding,
    pinnedComment: draftPinnedComment,
    scenes: draftScenes,
  };
  const liveWordCount = countWords(extractFullScriptText(candidateScriptData));
  const liveRuleCheck = validateScriptRules(candidateScriptData, channel.audience);

  const handleSave = async () => {
    if (draftTitle.trim().length < VALIDATION_LIMITS.CONTENT_TITLE_MIN) {
      setValidationError(`Title must be at least ${VALIDATION_LIMITS.CONTENT_TITLE_MIN} characters.`);
      return;
    }
    if (draftHook.trim().length < VALIDATION_LIMITS.HOOK_TEXT_MIN) {
      setValidationError('2-second opening hook cannot be empty.');
      return;
    }
    if (!liveRuleCheck.valid) {
      setValidationError(liveRuleCheck.errors[0]);
      return;
    }
    setValidationError(null);

    const updated: ContentItem = {
      ...activeContent,
      title: draftTitle.trim(),
      hookText: draftHook.trim(),
      scriptData: {
        ...candidateScriptData,
        wordCount: liveWordCount,
      },
      visualAssets: activeContent.visualAssets.map((a, idx) => ({
        ...a,
        captionText: draftScenes[idx]?.narration || a.captionText,
      })),
    };
    await onSaveAndReRunQa(updated);
  };

  return (
    <div className="space-y-6">
      {/* Selector Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-slate-800 bg-[#131A26] p-4">
        <div className="flex items-center gap-3 min-w-0">
          <label htmlFor="studio-content-select" className="text-xs font-medium text-slate-400 whitespace-nowrap">
            Active Short
          </label>
          <select
            id="studio-content-select"
            value={activeContent.id}
            onChange={(e) => onSelectContent(e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-[#0B0F17] border border-slate-700 text-sm text-slate-100 max-w-md truncate"
          >
            {contents.map((c) => (
              <option key={c.id} value={c.id}>
                [{c.lifecycleState}] {c.title}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
          <span className={activeContent.factConfidence >= 0.75 ? 'text-emerald-400' : 'text-rose-400'}>
            Fact {(activeContent.factConfidence * 100).toFixed(0)}%
          </span>
          <span className={activeContent.similarityScore <= 0.8 ? 'text-emerald-400' : 'text-rose-400'}>
            Dedup {(activeContent.similarityScore * 100).toFixed(0)}%
          </span>
          <span className="text-amber-400">Critic {activeContent.scriptData.criticScore}/100</span>
        </div>
      </div>

      {/* Main Two-Column Studio Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Multi-Agent Script & Asset Editor */}
        <div className="xl:col-span-7 rounded-xl border border-slate-800 bg-[#131A26] p-6 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-100">Multi-Agent Script Editor</h2>
              <p className="text-xs text-slate-400">
                HookAgent &rarr; ScriptWriterAgent &rarr; CriticAgent · Hook style: {activeContent.scriptData.hookArchetype}
              </p>
            </div>
            <span
              className={`text-xs font-mono tabular-nums whitespace-nowrap shrink-0 ${
                liveWordCount >= 75 && liveWordCount <= 125 ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {liveWordCount} words (target 75–125)
            </span>
          </div>

          {validationError && (
            <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{validationError}</span>
            </div>
          )}

          {liveRuleCheck.warnings.length > 0 && !validationError && (
            <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300">
              {liveRuleCheck.warnings[0]}
            </div>
          )}

          <div className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="short-title" className="block text-xs font-medium text-slate-300">
                Shorts Title (#Shorts SEO)
              </label>
              <input
                id="short-title"
                type="text"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg bg-[#0B0F17] border border-slate-700 text-sm text-slate-100"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="short-hook" className="block text-xs font-medium text-slate-300">
                0–2s Curiosity-Gap Hook (Blocks &ldquo;Hey guys&rdquo;)
              </label>
              <textarea
                id="short-hook"
                rows={2}
                value={draftHook}
                onChange={(e) => setDraftHook(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg bg-[#0B0F17] border border-slate-700 text-sm text-slate-100"
              />
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-300">
                Visual Scenes & Pattern Interrupts (2.5–4.0s cadence)
              </div>
              <div className="space-y-3">
                {draftScenes.map((scene, idx) => (
                  <div key={idx} className="p-3.5 rounded-lg bg-[#0B0F17] border border-slate-800 space-y-2">
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span className="font-mono">
                        Scene {idx + 1} · {activeContent.visualAssets[idx]?.provider ?? 'svg-card'} (1080x1920)
                      </span>
                      <span className="font-mono tabular-nums">{scene.durationSec}s</span>
                    </div>
                    <textarea
                      aria-label={`Scene ${idx + 1} narration`}
                      rows={2}
                      value={scene.narration}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDraftScenes((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, narration: val } : item))
                        );
                      }}
                      className="w-full px-3 py-1.5 rounded bg-[#131A26] border border-slate-700 text-sm text-slate-100"
                    />
                    <div className="text-[11px] text-slate-400">
                      Visual cue: {scene.visual_prompt} · Stock query: <span className="font-mono">{scene.stock_query}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="short-loop" className="block text-xs font-medium text-slate-300">
                  Seamless Loop Ending
                </label>
                <input
                  id="short-loop"
                  type="text"
                  value={draftLoopEnding}
                  onChange={(e) => setDraftLoopEnding(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg bg-[#0B0F17] border border-slate-700 text-sm text-slate-100"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="short-pinned" className="block text-xs font-medium text-slate-300">
                  Comment Bait (Pinned Comment)
                </label>
                <input
                  id="short-pinned"
                  type="text"
                  value={draftPinnedComment}
                  disabled={channel.audience === 'Kids'}
                  placeholder={channel.audience === 'Kids' ? 'Disabled by COPPA Kids rule' : 'Thought-provoking question...'}
                  onChange={(e) => setDraftPinnedComment(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg bg-[#0B0F17] border border-slate-700 text-sm text-slate-100 disabled:opacity-50"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-800">
            <div className="text-xs text-slate-400 font-mono">
              Voice: {activeContent.audioMeta.provider} ({activeContent.audioMeta.lufsTarget} LUFS)
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => void handleSave()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-700 text-sm font-medium text-slate-100 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Save className="w-4 h-4" />
                Save &amp; Re-run QA
              </button>
              <button
                type="button"
                onClick={() => onSendToPublishing(activeContent)}
                disabled={activeContent.lifecycleState !== 'APPROVED'}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
              >
                <Send className="w-4 h-4" />
                Publish / Schedule
              </button>
            </div>
          </div>
        </div>

        {/* Right: Interactive 9:16 Safe-Zone Preview + QA Summary */}
        <div className="xl:col-span-5 rounded-xl border border-slate-800 bg-[#131A26] p-6 space-y-5">
          <ShortsPreviewPlayer content={{ ...activeContent, title: draftTitle, scriptData: candidateScriptData }} channel={channel} />

          <div className="pt-4 border-t border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-200">Automated Safety &amp; QA Checks</span>
              <span
                className={`text-xs font-mono font-semibold ${
                  activeContent.lifecycleState === 'APPROVED' || activeContent.lifecycleState === 'PUBLISHED'
                    ? 'text-emerald-400'
                    : 'text-amber-400'
                }`}
              >
                {activeContent.lifecycleState}
              </span>
            </div>
            {activeContent.qaReport.checks.map((chk, idx) => (
              <div key={idx} className="flex items-start gap-2 text-xs">
                {chk.passed ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <Sparkles className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="font-medium text-slate-200">{chk.name}</div>
                  <div className="text-slate-400">{chk.detail}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
