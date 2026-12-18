import { useState } from 'react';
import {
  Activity,
  BarChart3,
  Film,
  Flame,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OverviewView } from './components/views/OverviewView';
import { TrendsView } from './components/views/TrendsView';
import { StudioView } from './components/views/StudioView';
import { QaQueueView } from './components/views/QaQueueView';
import { PublishingView } from './components/views/PublishingView';
import { AnalyticsView } from './components/views/AnalyticsView';
import { SettingsView } from './components/views/SettingsView';
import { useAutoShortsWorkspace } from './hooks/useAutoShortsWorkspace';
import type { AppScreen } from './types/autoshorts';

const NAV_ITEMS: Array<{ id: AppScreen; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview & YPP', icon: LayoutDashboard },
  { id: 'trends', label: 'Trend Engine', icon: Flame },
  { id: 'studio', label: '9:16 Studio', icon: Film },
  { id: 'qa', label: 'Safety QA', icon: ShieldCheck },
  { id: 'publishing', label: 'Publishing', icon: Send },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

function StudioShell() {
  const ws = useAutoShortsWorkspace();
  const [screen, setScreen] = useState<AppScreen>('overview');
  const [selectedContentId, setSelectedContentId] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  if (!ws.authReady) {
    return (
      <div className="min-h-screen bg-[#0B0F17] flex items-center justify-center p-6">
        <div className="text-sm text-slate-400">Initializing AutoShorts Studio...</div>
      </div>
    );
  }

  // Auth Gate Screen
  if (ws.sessionMode === 'none') {
    return (
      <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-lg w-full rounded-xl border border-slate-800 bg-[#131A26] p-8 space-y-6">
          <div className="space-y-2">
            <div className="text-xs font-mono text-amber-400">Zero-Cost Bootstrapped Edition</div>
            <h1 className="text-2xl font-bold text-slate-100">AutoShorts Engine</h1>
            <p className="text-sm text-slate-400 leading-relaxed">
              Autonomous YouTube Shorts trend research, multi-agent script synthesis, 9:16 safe-zone previewing, Safety QA escalation, and dual-mode publishing.
            </p>
          </div>

          {ws.errorBanner && (
            <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{ws.errorBanner}</span>
            </div>
          )}

          <div className="space-y-3">
            <button
              type="button"
              onClick={() => void ws.handleSignIn()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition-colors"
            >
              <LogIn className="w-4 h-4" />
              Sign in with Google (Cloud Firestore Sync)
            </button>

            <button
              type="button"
              onClick={() => ws.enterPreviewMode(true)}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-700 text-slate-200 font-medium text-sm hover:bg-slate-800 transition-colors"
            >
              <Sparkles className="w-4 h-4 text-amber-400" />
              Launch Demo Workspace (Local Preview)
            </button>
          </div>
        </div>
      </div>
    );
  }

  const qaCount = ws.workspace.contents.filter(
    (c) => c.lifecycleState === 'QA_PENDING' || c.lifecycleState === 'QUARANTINED'
  ).length;

  const activeNavLabel = NAV_ITEMS.find((n) => n.id === screen)?.label ?? 'Overview';

  const handleRunDailyPipeline = async () => {
    const candidate = ws.workspace.topics.find(
      (t) => t.status === 'CANDIDATE' || t.status === 'QUEUED'
    );
    if (!candidate) return;
    const created = await ws.generateShortFromTopic(candidate);
    if (created) {
      setSelectedContentId(created.id);
      setScreen(created.lifecycleState === 'QA_PENDING' ? 'qa' : 'studio');
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-60 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-800 bg-[#0E1420]">
        <div className="h-16 px-5 flex items-center border-b border-slate-800">
          <span className="text-base font-bold tracking-tight text-slate-100 whitespace-nowrap">
            AutoShorts Engine
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1" aria-label="Primary studio navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = screen === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setScreen(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-amber-500/15 text-amber-300 border border-amber-500/25'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 border border-transparent'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.id === 'qa' && qaCount > 0 && (
                  <span className="font-mono text-xs text-amber-400 tabular-nums">{qaCount}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-2">
          <div className="text-xs text-slate-400 truncate">
            {ws.sessionMode === 'firebase'
              ? ws.firebaseUser?.email || 'Authenticated User'
              : 'Local Preview Session'}
          </div>
          <button
            type="button"
            onClick={() => void ws.handleSignOut()}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg border border-slate-700 text-xs font-medium text-slate-300 hover:bg-slate-800 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            {ws.sessionMode === 'firebase' ? 'Sign Out' : 'Exit Preview'}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-64 max-w-full bg-[#0E1420] border-r border-slate-800 p-4 flex flex-col justify-between z-50">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-base font-bold text-slate-100">AutoShorts Engine</span>
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  aria-label="Close navigation menu"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <nav className="space-y-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = screen === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setScreen(item.id);
                        setMobileNavOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium ${
                        active
                          ? 'bg-amber-500/15 text-amber-300'
                          : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2.5">
                        <Icon className="w-4 h-4" />
                        <span>{item.label}</span>
                      </span>
                      {item.id === 'qa' && qaCount > 0 && (
                        <span className="font-mono text-xs text-amber-400 tabular-nums">{qaCount}</span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>
            <button
              type="button"
              onClick={() => void ws.handleSignOut()}
              className="inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-700 text-xs font-medium text-slate-300"
            >
              <LogOut className="w-3.5 h-3.5" />
              {ws.sessionMode === 'firebase' ? 'Sign Out' : 'Exit Preview'}
            </button>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-60 flex flex-col min-w-0">
        {/* Top Bar Contract */}
        <header className="h-16 px-4 sm:px-6 border-b border-slate-800 bg-[#0B0F17]/95 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg border border-slate-800 text-slate-300 hover:bg-slate-800"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-sm font-medium text-slate-300 truncate">
              <span className="text-slate-500">Studio</span>
              <span className="mx-2 text-slate-600">/</span>
              <span className="text-slate-100">{activeNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {ws.busyAction && (
              <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-amber-300 font-mono">
                <Activity className="w-3.5 h-3.5 animate-spin" />
                {ws.busyAction}
              </span>
            )}
            <button
              type="button"
              onClick={() => void ws.loadDemoData()}
              disabled={Boolean(ws.busyAction)}
              className="px-3.5 py-1.5 rounded-lg border border-slate-700 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              Load Demo Data
            </button>
          </div>
        </header>

        {/* Error Banner */}
        {ws.errorBanner && (
          <div className="mx-4 sm:mx-6 mt-4 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-between gap-4 text-xs text-rose-200">
            <div className="flex items-center gap-2 min-w-0">
              <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
              <span className="break-words">{ws.errorBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => ws.setErrorBanner(null)}
              className="px-2.5 py-1 rounded border border-rose-500/40 text-rose-200 hover:bg-rose-500/20 whitespace-nowrap shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Toast */}
        {ws.toastMessage && (
          <div
            role="status"
            className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-slate-900 border border-amber-500/40 text-xs font-medium text-slate-100 shadow-lg"
          >
            {ws.toastMessage}
          </div>
        )}

        {/* Active View */}
        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {screen === 'overview' && (
            <OverviewView
              channel={ws.activeChannel}
              topics={ws.workspace.topics}
              contents={ws.workspace.contents}
              queue={ws.workspace.queue}
              analytics={ws.workspace.analytics}
              workflowRuns={ws.workspace.workflowRuns}
              loading={ws.loadingData}
              busyAction={ws.busyAction}
              onNavigate={setScreen}
              onLoadDemo={() => void ws.loadDemoData()}
              onRunDailyPipeline={() => void handleRunDailyPipeline()}
            />
          )}

          {screen === 'trends' && (
            <TrendsView
              channel={ws.activeChannel}
              topics={ws.workspace.topics}
              busyAction={ws.busyAction}
              onDiscover={ws.discoverTopics}
              onPromoteToStudio={async (topic) => {
                const created = await ws.generateShortFromTopic(topic);
                if (created) {
                  setSelectedContentId(created.id);
                  setScreen(created.lifecycleState === 'QA_PENDING' ? 'qa' : 'studio');
                }
              }}
              onToggleCooldown={ws.toggleTopicCooldown}
              onDeleteTopic={ws.deleteTopic}
            />
          )}

          {screen === 'studio' && (
            <StudioView
              channel={ws.activeChannel}
              contents={ws.workspace.contents}
              selectedContentId={selectedContentId}
              onSelectContent={setSelectedContentId}
              onSaveAndReRunQa={ws.updateContentAndReRunQa}
              onSendToPublishing={(content) => {
                setSelectedContentId(content.id);
                setScreen('publishing');
              }}
            />
          )}

          {screen === 'qa' && (
            <QaQueueView
              contents={ws.workspace.contents}
              onResolve={ws.resolveQaItem}
              onOpenInStudio={(id) => {
                setSelectedContentId(id);
                setScreen('studio');
              }}
            />
          )}

          {screen === 'publishing' && (
            <PublishingView
              channel={ws.activeChannel}
              contents={ws.workspace.contents}
              queue={ws.workspace.queue}
              busyAction={ws.busyAction}
              onDispatch={ws.scheduleOrPublishContent}
              onResolveCaptcha={ws.resolveCaptchaAndRetry}
            />
          )}

          {screen === 'analytics' && (
            <AnalyticsView
              analytics={ws.workspace.analytics}
              feedbackReport={ws.feedbackReport}
              onRunFeedbackLoop={ws.runFeedbackLoopAction}
              onApplyCooldownForBottom={async (contentIds) => {
                const matchedTopics = ws.workspace.topics.filter((t) =>
                  ws.workspace.contents.some(
                    (c) => contentIds.includes(c.id) && c.topicId === t.id && t.status !== 'COOLDOWN'
                  )
                );
                for (const topic of matchedTopics) {
                  await ws.toggleTopicCooldown(topic);
                }
              }}
            />
          )}

          {screen === 'settings' && (
            <SettingsView
              channel={ws.activeChannel}
              adapterHealth={ws.adapterHealth}
              busyAction={ws.busyAction}
              onSaveChannel={ws.saveChannelSettings}
              onLoadDemo={ws.loadDemoData}
              onResetWorkspace={ws.resetWorkspace}
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StudioShell />
    </ErrorBoundary>
  );
}
