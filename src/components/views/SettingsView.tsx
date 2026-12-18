import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Save, Sparkles, Trash2 } from 'lucide-react';
import { VALIDATION_LIMITS } from '../../lib/autoshortsEngine';
import type { AdapterHealth, AudienceType, Channel, NicheType } from '../../types/autoshorts';
import { ConfirmDialog } from '../ConfirmDialog';

interface SettingsViewProps {
  channel: Channel | null;
  adapterHealth: AdapterHealth;
  busyAction: string | null;
  onSaveChannel: (updates: Partial<Channel>) => Promise<void>;
  onLoadDemo: () => Promise<void>;
  onResetWorkspace: () => Promise<void>;
}

export function SettingsView({
  channel,
  adapterHealth,
  busyAction,
  onSaveChannel,
  onLoadDemo,
  onResetWorkspace,
}: SettingsViewProps) {
  const [name, setName] = useState(channel?.name ?? 'Curiosity Atlas');
  const [handle, setHandle] = useState(channel?.handle ?? '@curiosityatlas');
  const [niche, setNiche] = useState<NicheType>(channel?.niche ?? 'Educational');
  const [audience, setAudience] = useState<AudienceType>(channel?.audience ?? 'Adults');
  const [language, setLanguage] = useState(channel?.language ?? 'en-US');
  const [watermarkText, setWatermarkText] = useState(channel?.brandConfig.watermarkText ?? 'CuriosityAtlas');
  const [accentHex, setAccentHex] = useState(channel?.brandConfig.accentHex ?? '#F59E0B');
  const [slotsText, setSlotsText] = useState((channel?.postingSlots ?? ['12:30', '19:30']).join(', '));
  const [dailyCap, setDailyCap] = useState(channel?.dailyUploadCap ?? 2);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (!channel) return;
    setName(channel.name);
    setHandle(channel.handle);
    setNiche(channel.niche);
    setAudience(channel.audience);
    setLanguage(channel.language);
    setWatermarkText(channel.brandConfig.watermarkText);
    setAccentHex(channel.brandConfig.accentHex);
    setSlotsText(channel.postingSlots.join(', '));
    setDailyCap(channel.dailyUploadCap);
  }, [channel]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < VALIDATION_LIMITS.CHANNEL_NAME_MIN) {
      setFormError(`Channel name must be at least ${VALIDATION_LIMITS.CHANNEL_NAME_MIN} characters.`);
      return;
    }
    if (handle.trim().length < VALIDATION_LIMITS.HANDLE_MIN) {
      setFormError(`Handle must be at least ${VALIDATION_LIMITS.HANDLE_MIN} characters.`);
      return;
    }
    const slots = slotsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 6);
    if (slots.length === 0) {
      setFormError('Specify at least 1 posting slot (e.g. 12:30, 19:30).');
      return;
    }
    setFormError(null);

    await onSaveChannel({
      name: name.trim(),
      handle: handle.trim(),
      niche,
      audience,
      language: language.trim() || 'en-US',
      madeForKids: audience === 'Kids',
      brandConfig: {
        font: 'Plus Jakarta Sans',
        accentHex: accentHex.trim() || '#F59E0B',
        watermarkText: watermarkText.trim() || 'AutoShorts',
      },
      postingSlots: slots,
      dailyUploadCap: Math.min(3, Math.max(1, Number(dailyCap) || 2)),
    });
  };

  const adapterRows = [
    { name: 'Google AI Studio (Gemini Free Tier)', ready: adapterHealth.geminiConfigured, fallback: 'Required for live LLM scripts' },
    { name: 'Groq Free Tier (Llama 3.3 70B)', ready: adapterHealth.groqConfigured, fallback: 'Gemini Free Tier primary' },
    { name: 'Pexels Free B-Roll API', ready: adapterHealth.pexelsConfigured, fallback: 'SVG/Pollinations adapter active' },
    { name: 'Pixabay Free Media API', ready: adapterHealth.pixabayConfigured, fallback: 'Pexels / Pollinations adapter active' },
    { name: 'YouTube Data API v3 (OAuth)', ready: adapterHealth.youtubeConfigured, fallback: 'Playwright Studio Uploader active' },
    { name: 'Telegram Bot Escalation', ready: adapterHealth.telegramConfigured, fallback: 'Local escalation preview active' },
    { name: 'SearXNG Meta-Search', ready: adapterHealth.searxngConfigured, fallback: 'YT Autocomplete + Wikipedia + Evergreen' },
  ];

  return (
    <div className="space-y-6 max-w-4xl">
      <form onSubmit={handleSubmit} className="rounded-xl border border-slate-800 bg-[#131A26] p-6 space-y-5">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold text-slate-100">Channel &amp; Audience Configuration</h1>
          <p className="text-sm text-slate-400">
            Phase 0 single-channel setup. COPPA classification (madeForKids) automatically locks to true when Audience is Kids.
          </p>
        </div>

        {formError && (
          <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
            {formError}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="ch-name" className="block text-xs font-medium text-slate-300">Channel Name</label>
            <input
              id="ch-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2 rounded-lg bg-[#0B0F17] border border-slate-700 text-sm text-slate-100"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ch-handle" className="block text-xs font-medium text-slate-300">Channel Handle</label>
            <input
              id="ch-handle"
              type="text"
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              className="w-full px-3.5 py-2 rounded-lg bg-[#0B0F17] border border-slate-700 text-sm text-slate-100"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ch-niche" className="block text-xs font-medium text-slate-300">Niche</label>
            <select
              id="ch-niche"
              value={niche}
              onChange={(e) => setNiche(e.target.value as NicheType)}
              className="w-full px-3.5 py-2 rounded-lg bg-[#0B0F17] border border-slate-700 text-sm text-slate-100"
            >
              <option value="Educational">Educational</option>
              <option value="Spiritual">Spiritual</option>
              <option value="Comedy">Comedy</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ch-audience" className="block text-xs font-medium text-slate-300">Target Audience</label>
            <select
              id="ch-audience"
              value={audience}
              onChange={(e) => setAudience(e.target.value as AudienceType)}
              className="w-full px-3.5 py-2 rounded-lg bg-[#0B0F17] border border-slate-700 text-sm text-slate-100"
            >
              <option value="Adults">Adults (MVP Recommended)</option>
              <option value="Teens">Teens</option>
              <option value="Seniors">Seniors (0.9x clear narration)</option>
              <option value="Kids">Kids (Strict COPPA / Zero CTAs)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ch-watermark" className="block text-xs font-medium text-slate-300">Watermark Text</label>
            <input
              id="ch-watermark"
              type="text"
              value={watermarkText}
              onChange={(e) => setWatermarkText(e.target.value)}
              className="w-full px-3.5 py-2 rounded-lg bg-[#0B0F17] border border-slate-700 text-sm text-slate-100"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ch-slots" className="block text-xs font-medium text-slate-300">Posting Slots (comma separated)</label>
            <input
              id="ch-slots"
              type="text"
              value={slotsText}
              onChange={(e) => setSlotsText(e.target.value)}
              className="w-full px-3.5 py-2 rounded-lg bg-[#0B0F17] border border-slate-700 text-sm font-mono text-slate-100"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ch-cap" className="block text-xs font-medium text-slate-300">Daily Anti-Bot Upload Cap (1–3)</label>
            <input
              id="ch-cap"
              type="number"
              min={1}
              max={3}
              value={dailyCap}
              onChange={(e) => setDailyCap(Number(e.target.value))}
              className="w-full px-3.5 py-2 rounded-lg bg-[#0B0F17] border border-slate-700 text-sm font-mono text-slate-100"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">COPPA Platform Classification</label>
            <div className="px-3.5 py-2 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs font-mono text-slate-300">
              selfDeclaredMadeForKids: {audience === 'Kids' ? 'true' : 'false'}
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={Boolean(busyAction)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
          >
            <Save className="w-4 h-4" />
            Save Channel Config
          </button>
        </div>
      </form>

      {/* Free-Tier & Jugadu Provider Adapter Readiness */}
      <section className="rounded-xl border border-slate-800 bg-[#131A26] p-6 space-y-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-slate-100">Zero-Cost Provider Adapter Status</h2>
          <p className="text-xs text-slate-400">
            Configure optional free-tier keys in your server environment (.env) or run immediately via modular Jugadu fallback adapters.
          </p>
        </div>

        <div className="divide-y divide-slate-800/80">
          {adapterRows.map((row) => (
            <div key={row.name} className="py-2.5 flex items-center justify-between gap-4 text-xs">
              <span className="font-medium text-slate-200">{row.name}</span>
              {row.ready ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-400 font-mono">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Live Env Key
                </span>
              ) : (
                <span className="text-slate-400 font-mono">{row.fallback}</span>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Workspace Data Management */}
      <section className="rounded-xl border border-slate-800 bg-[#131A26] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-slate-100">Workspace Seed &amp; Reset</h2>
          <p className="text-xs text-slate-400">
            Load the realistic Phase 0 demo dataset or clear all persisted workspace records.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => void onLoadDemo()}
            disabled={Boolean(busyAction)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-700 text-sm font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-4 h-4 text-amber-400" />
            Load Demo Data
          </button>
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            disabled={Boolean(busyAction)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-rose-500/40 text-sm font-medium text-rose-300 hover:bg-rose-500/10 whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-4 h-4" />
            Reset Workspace
          </button>
        </div>
      </section>

      <ConfirmDialog
        open={confirmReset}
        title="Reset Entire Workspace"
        description="This deletes your channels, discovered topics, Shorts drafts, publishing queue, and analytics snapshots. This cannot be undone."
        confirmLabel="Reset Workspace"
        destructive
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          setConfirmReset(false);
          void onResetWorkspace();
        }}
      />
    </div>
  );
}
