import { useCallback, useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutUser,
  testConnection,
} from '../lib/firebase';
import { buildDemoDataset } from '../lib/demoSeed';
import {
  evaluateSafetyAndQa,
  resolvePublishRouting,
  runSundayFeedbackLoop,
  sanitizeString,
  VALIDATION_LIMITS,
} from '../lib/autoshortsEngine';
import type {
  AdapterHealth,
  AnalyticsSnapshot,
  Channel,
  ContentItem,
  FeedbackLoopReport,
  PublishingQueueItem,
  Topic,
  UserProfile,
  WorkflowRun,
} from '../types/autoshorts';

const PREVIEW_STORAGE_KEY = 'autoshorts_preview_workspace_v1';

interface WorkspaceState {
  channels: Channel[];
  topics: Topic[];
  contents: ContentItem[];
  queue: PublishingQueueItem[];
  analytics: AnalyticsSnapshot[];
  workflowRuns: WorkflowRun[];
}

const EMPTY_WORKSPACE: WorkspaceState = {
  channels: [],
  topics: [],
  contents: [],
  queue: [],
  analytics: [],
  workflowRuns: [],
};

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function useAutoShortsWorkspace() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [sessionMode, setSessionMode] = useState<'none' | 'firebase' | 'preview'>('none');
  const [loadingData, setLoadingData] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [adapterHealth, setAdapterHealth] = useState<AdapterHealth>({
    geminiConfigured: false,
    groqConfigured: false,
    pexelsConfigured: false,
    pixabayConfigured: false,
    telegramConfigured: false,
    youtubeConfigured: false,
    searxngConfigured: false,
  });
  const [workspace, setWorkspace] = useState<WorkspaceState>(EMPTY_WORKSPACE);
  const [feedbackReport, setFeedbackReport] = useState<FeedbackLoopReport | null>(null);

  const notify = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 4200);
  }, []);

  const fetchAdapterHealth = useCallback(async () => {
    try {
      const res = await fetch('/api/health');
      if (res.ok) {
        const json = (await res.json()) as { adapters?: AdapterHealth };
        if (json.adapters) setAdapterHealth(json.adapters);
      }
    } catch {
      // Non-blocking health check
    }
  }, []);

  const savePreviewToStorage = useCallback((next: WorkspaceState) => {
    try {
      localStorage.setItem(PREVIEW_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  }, []);

  const enterPreviewMode = useCallback(
    (forceDemoSeed = false) => {
      setSessionMode('preview');
      if (!forceDemoSeed) {
        try {
          const cached = localStorage.getItem(PREVIEW_STORAGE_KEY);
          if (cached) {
            const parsed = JSON.parse(cached) as WorkspaceState;
            if (Array.isArray(parsed.channels) && parsed.channels.length > 0) {
              setWorkspace(parsed);
              return;
            }
          }
        } catch {
          // Fall through to demo seed
        }
      }
      const demo = buildDemoDataset('preview-operator');
      const seeded: WorkspaceState = {
        channels: [demo.channel],
        topics: demo.topics,
        contents: demo.contents,
        queue: demo.queue,
        analytics: demo.analytics,
        workflowRuns: demo.workflowRuns,
      };
      setWorkspace(seeded);
      savePreviewToStorage(seeded);
    },
    [savePreviewToStorage]
  );

  const loadFirebaseWorkspace = useCallback(async (user: User) => {
    setLoadingData(true);
    setErrorBanner(null);
    const uid = user.uid;
    try {
      // Ensure user profile exists
      const userRef = doc(db, 'users', uid);
      try {
        const existingProfile = await getDocs(
          query(collection(db, 'channels'), where('userId', '==', uid), limit(10))
        );
        const profilePayload: UserProfile = {
          userId: uid,
          displayName: sanitizeString(user.displayName || 'Creator', 100),
          email: sanitizeString(user.email || 'creator@example.com', 160),
          telegramAlertsEnabled: true,
          demoSeeded: existingProfile.size > 0,
        };
        await setDoc(
          userRef,
          {
            ...profilePayload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      } catch {
        // Profile update may hit create/update rules; continue loading collections
      }

      const [chSnap, topSnap, cntSnap, pubSnap, anaSnap, runSnap] = await Promise.all([
        getDocs(query(collection(db, 'channels'), where('userId', '==', uid), limit(20))).catch((err) =>
          handleFirestoreError(err, OperationType.LIST, 'channels')
        ),
        getDocs(query(collection(db, 'topics'), where('userId', '==', uid), limit(50))).catch((err) =>
          handleFirestoreError(err, OperationType.LIST, 'topics')
        ),
        getDocs(query(collection(db, 'contents'), where('userId', '==', uid), limit(50))).catch((err) =>
          handleFirestoreError(err, OperationType.LIST, 'contents')
        ),
        getDocs(query(collection(db, 'publishingQueue'), where('userId', '==', uid), limit(50))).catch((err) =>
          handleFirestoreError(err, OperationType.LIST, 'publishingQueue')
        ),
        getDocs(query(collection(db, 'analyticsSnapshots'), where('userId', '==', uid), limit(50))).catch((err) =>
          handleFirestoreError(err, OperationType.LIST, 'analyticsSnapshots')
        ),
        getDocs(query(collection(db, 'workflowRuns'), where('userId', '==', uid), limit(30))).catch((err) =>
          handleFirestoreError(err, OperationType.LIST, 'workflowRuns')
        ),
      ]);

      setWorkspace({
        channels: chSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Channel, 'id'>) })),
        topics: topSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Topic, 'id'>) })),
        contents: cntSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ContentItem, 'id'>) })),
        queue: pubSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PublishingQueueItem, 'id'>) })),
        analytics: anaSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AnalyticsSnapshot, 'id'>) })),
        workflowRuns: runSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WorkflowRun, 'id'>) })),
      });
    } catch (error) {
      setErrorBanner(error instanceof Error ? error.message : 'Failed to load workspace from Firestore.');
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    void testConnection();
    void fetchAdapterHealth();

    const params = new URLSearchParams(window.location.search);
    const autoStart = params.get('autostart') === '1';

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        setSessionMode('firebase');
        void loadFirebaseWorkspace(user);
      } else if (autoStart) {
        enterPreviewMode(false);
      } else {
        setSessionMode('none');
      }
    });

    return unsubscribe;
  }, [enterPreviewMode, fetchAdapterHealth, loadFirebaseWorkspace]);

  const activeUserId = sessionMode === 'firebase' && firebaseUser ? firebaseUser.uid : 'preview-operator';
  const activeChannel = workspace.channels[0] ?? null;

  const commitState = useCallback(
    (updater: (prev: WorkspaceState) => WorkspaceState) => {
      setWorkspace((prev) => {
        const next = updater(prev);
        if (sessionMode === 'preview') {
          savePreviewToStorage(next);
        }
        return next;
      });
    },
    [savePreviewToStorage, sessionMode]
  );

  const handleSignIn = async () => {
    setErrorBanner(null);
    try {
      await signInWithGoogle();
    } catch (error) {
      setErrorBanner(
        error instanceof Error ? error.message : 'Google Sign-In failed or was cancelled.'
      );
    }
  };

  const handleSignOut = async () => {
    if (sessionMode === 'firebase') {
      await signOutUser();
    }
    setSessionMode('none');
    setWorkspace(EMPTY_WORKSPACE);
  };

  const loadDemoData = async () => {
    setBusyAction('Loading demo dataset...');
    setErrorBanner(null);
    try {
      const demo = buildDemoDataset(activeUserId);

      if (sessionMode === 'firebase' && firebaseUser) {
        const batch1 = writeBatch(db);
        const { id: chId, ...chRest } = demo.channel;
        batch1.set(doc(db, 'channels', chId), {
          ...chRest,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        for (const t of demo.topics) {
          const { id, ...rest } = t;
          batch1.set(doc(db, 'topics', id), { ...rest, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
        }
        await batch1.commit().catch((err) => handleFirestoreError(err, OperationType.WRITE, 'channels/topics'));

        const batch2 = writeBatch(db);
        for (const c of demo.contents) {
          const { id, ...rest } = c;
          batch2.set(doc(db, 'contents', id), { ...rest, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
        }
        for (const q of demo.queue) {
          const { id, ...rest } = q;
          batch2.set(doc(db, 'publishingQueue', id), { ...rest, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
        }
        for (const a of demo.analytics) {
          const { id, ...rest } = a;
          batch2.set(doc(db, 'analyticsSnapshots', id), { ...rest, createdAt: serverTimestamp() });
        }
        for (const r of demo.workflowRuns) {
          const { id, ...rest } = r;
          batch2.set(doc(db, 'workflowRuns', id), { ...rest, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
        }
        await batch2.commit().catch((err) => handleFirestoreError(err, OperationType.WRITE, 'contents/queue/analytics'));
      }

      commitState(() => ({
        channels: [demo.channel],
        topics: demo.topics,
        contents: demo.contents,
        queue: demo.queue,
        analytics: demo.analytics,
        workflowRuns: demo.workflowRuns,
      }));
      notify('Loaded Phase 0 demo dataset for Curiosity Atlas.');
    } catch (error) {
      setErrorBanner(error instanceof Error ? error.message : 'Failed to load demo data.');
    } finally {
      setBusyAction(null);
    }
  };

  const resetWorkspace = async () => {
    setBusyAction('Resetting workspace...');
    setErrorBanner(null);
    try {
      if (sessionMode === 'firebase' && firebaseUser) {
        const deletes = [
          ...workspace.workflowRuns.map((r) => deleteDoc(doc(db, 'workflowRuns', r.id))),
          ...workspace.analytics.map((a) => deleteDoc(doc(db, 'analyticsSnapshots', a.id))),
          ...workspace.queue.map((q) => deleteDoc(doc(db, 'publishingQueue', q.id))),
          ...workspace.contents.map((c) => deleteDoc(doc(db, 'contents', c.id))),
          ...workspace.topics.map((t) => deleteDoc(doc(db, 'topics', t.id))),
          ...workspace.channels.map((ch) => deleteDoc(doc(db, 'channels', ch.id))),
        ];
        await Promise.all(deletes).catch((err) => handleFirestoreError(err, OperationType.DELETE, 'workspace'));
      } else {
        localStorage.removeItem(PREVIEW_STORAGE_KEY);
      }
      setWorkspace(EMPTY_WORKSPACE);
      setFeedbackReport(null);
      notify('Workspace cleared.');
    } catch (error) {
      setErrorBanner(error instanceof Error ? error.message : 'Failed to reset workspace.');
    } finally {
      setBusyAction(null);
    }
  };

  const saveChannelSettings = async (updates: Partial<Channel>) => {
    setErrorBanner(null);
    try {
      if (!activeChannel) {
        const newChannel: Channel = {
          id: makeId('ch'),
          userId: activeUserId,
          name: sanitizeString(updates.name || 'Curiosity Atlas', VALIDATION_LIMITS.CHANNEL_NAME_MAX),
          handle: sanitizeString(updates.handle || '@curiosityatlas', VALIDATION_LIMITS.HANDLE_MAX),
          platform: 'youtube_shorts',
          niche: updates.niche || 'Educational',
          audience: updates.audience || 'Adults',
          language: updates.language || 'en-US',
          madeForKids: updates.audience === 'Kids',
          brandConfig: updates.brandConfig || { font: 'Plus Jakarta Sans', accentHex: '#F59E0B', watermarkText: 'CuriosityAtlas' },
          postingSlots: updates.postingSlots || ['12:30', '19:30'],
          dailyUploadCap: updates.dailyUploadCap || 2,
          subscribersCount: 0,
          views90dCount: 0,
          ytQuotaUsedToday: 0,
          isActive: true,
        };
        if (sessionMode === 'firebase') {
          const { id, ...rest } = newChannel;
          await setDoc(doc(db, 'channels', id), { ...rest, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }).catch((err) =>
            handleFirestoreError(err, OperationType.CREATE, `channels/${id}`)
          );
        }
        commitState((prev) => ({ ...prev, channels: [newChannel] }));
        notify('Channel created.');
        return;
      }

      const nextAudience = updates.audience ?? activeChannel.audience;
      const merged: Channel = {
        ...activeChannel,
        ...updates,
        name: sanitizeString(updates.name ?? activeChannel.name, VALIDATION_LIMITS.CHANNEL_NAME_MAX),
        handle: sanitizeString(updates.handle ?? activeChannel.handle, VALIDATION_LIMITS.HANDLE_MAX),
        audience: nextAudience,
        madeForKids: nextAudience === 'Kids' ? true : Boolean(updates.madeForKids ?? false),
      };

      if (sessionMode === 'firebase') {
        await updateDoc(doc(db, 'channels', activeChannel.id), {
          name: merged.name,
          handle: merged.handle,
          niche: merged.niche,
          audience: merged.audience,
          language: merged.language,
          madeForKids: merged.madeForKids,
          brandConfig: merged.brandConfig,
          postingSlots: merged.postingSlots,
          dailyUploadCap: merged.dailyUploadCap,
          isActive: merged.isActive,
          updatedAt: serverTimestamp(),
        }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `channels/${activeChannel.id}`));
      }

      commitState((prev) => ({
        ...prev,
        channels: prev.channels.map((ch) => (ch.id === activeChannel.id ? merged : ch)),
      }));
      notify('Channel configuration saved.');
    } catch (error) {
      setErrorBanner(error instanceof Error ? error.message : 'Failed to save channel settings.');
    }
  };

  const discoverTopics = async (seedKeyword: string) => {
    if (!activeChannel) {
      setErrorBanner('Create or load a channel first in Settings before discovering topics.');
      return;
    }
    setBusyAction('Running Trend & Research Engine...');
    setErrorBanner(null);
    try {
      const res = await fetch('/api/pipeline/research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          niche: activeChannel.niche,
          seedKeyword,
          existingKeywords: workspace.topics.map((t) => t.keyword),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Research request failed');

      const newTopics: Topic[] = (json.candidates || []).map(
        (c: { keyword: string; trendScore: number; source: string; isEvergreen: boolean; sources: Topic['sources'] }) => ({
          id: makeId('top'),
          userId: activeUserId,
          channelId: activeChannel.id,
          keyword: sanitizeString(c.keyword, VALIDATION_LIMITS.TOPIC_KEYWORD_MAX),
          source: sanitizeString(c.source, 60),
          trendScore: c.trendScore,
          status: 'CANDIDATE',
          isEvergreen: Boolean(c.isEvergreen),
          sources: c.sources,
        })
      );

      if (sessionMode === 'firebase' && newTopics.length > 0) {
        const batch = writeBatch(db);
        for (const t of newTopics) {
          const { id, ...rest } = t;
          batch.set(doc(db, 'topics', id), { ...rest, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
        }
        await batch.commit().catch((err) => handleFirestoreError(err, OperationType.WRITE, 'topics'));
      }

      commitState((prev) => ({
        ...prev,
        topics: [...newTopics, ...prev.topics],
      }));
      notify(`Discovered ${newTopics.length} topics with >= 5 verified sources each.`);
    } catch (error) {
      setErrorBanner(error instanceof Error ? error.message : 'Topic discovery failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const toggleTopicCooldown = async (topic: Topic) => {
    setErrorBanner(null);
    const nextStatus = topic.status === 'COOLDOWN' ? 'CANDIDATE' : 'COOLDOWN';
    const cooldownUntil =
      nextStatus === 'COOLDOWN' ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString() : '';

    try {
      if (sessionMode === 'firebase') {
        await updateDoc(doc(db, 'topics', topic.id), {
          status: nextStatus,
          cooldownUntil,
          updatedAt: serverTimestamp(),
        }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `topics/${topic.id}`));
      }
      commitState((prev) => ({
        ...prev,
        topics: prev.topics.map((t) =>
          t.id === topic.id ? { ...t, status: nextStatus, cooldownUntil } : t
        ),
      }));
      notify(nextStatus === 'COOLDOWN' ? 'Topic placed in 30-day cooldown.' : 'Topic restored to active candidates.');
    } catch (error) {
      setErrorBanner(error instanceof Error ? error.message : 'Failed to update topic status.');
    }
  };

  const deleteTopic = async (topicId: string) => {
    try {
      if (sessionMode === 'firebase') {
        await deleteDoc(doc(db, 'topics', topicId)).catch((err) =>
          handleFirestoreError(err, OperationType.DELETE, `topics/${topicId}`)
        );
      }
      commitState((prev) => ({
        ...prev,
        topics: prev.topics.filter((t) => t.id !== topicId),
      }));
      notify('Topic deleted.');
    } catch (error) {
      setErrorBanner(error instanceof Error ? error.message : 'Failed to delete topic.');
    }
  };

  const generateShortFromTopic = async (topic: Topic): Promise<ContentItem | null> => {
    if (!activeChannel) return null;
    if (topic.status === 'COOLDOWN') {
      setErrorBanner('This topic is in 30-day cooldown. Restore it before generating a Short.');
      return null;
    }

    setBusyAction('Running Multi-Agent Script & Asset Pipeline...');
    setErrorBanner(null);

    const runId = makeId('run');
    try {
      // Stage 1: Classify & Fact Verify via Gemini
      const verifyRes = await fetch('/api/pipeline/classify-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          keyword: topic.keyword,
          audience: activeChannel.audience,
          niche: activeChannel.niche,
          sources: topic.sources,
        }),
      });
      const verifyJson = await verifyRes.json();
      if (!verifyRes.ok) {
        throw new Error(verifyJson.error || 'Classification & Fact Verification failed.');
      }

      // Stage 2: Multi-Agent Script Generation via Gemini
      const scriptRes = await fetch('/api/pipeline/generate-script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          keyword: topic.keyword,
          audience: activeChannel.audience,
          niche: activeChannel.niche,
          watermarkText: activeChannel.brandConfig.watermarkText,
          feedbackHint: feedbackReport?.promptInjectionText || '',
          verifiedFacts: verifyJson.verifiedFacts || [],
        }),
      });
      const scriptJson = await scriptRes.json();
      if (!scriptRes.ok) {
        throw new Error(scriptJson.error || 'Multi-Agent Script Engine failed.');
      }

      // Stage 3: Free Visuals & Voiceover Adapter
      const assetsRes = await fetch('/api/pipeline/visuals-voice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scenes: scriptJson.scenes || [],
          audience: activeChannel.audience,
          accentColor: activeChannel.brandConfig.accentHex,
        }),
      });
      const assetsJson = await assetsRes.json();
      if (!assetsRes.ok) {
        throw new Error(assetsJson.error || 'Visual & Voiceover adapter failed.');
      }

      const contentId = makeId('cnt');
      const fullWords = `${scriptJson.hook} ${(scriptJson.scenes || []).map((s: { narration: string }) => s.narration).join(' ')} ${scriptJson.loopEnding}`
        .trim()
        .split(/\s+/).length;

      const draftContent: ContentItem = {
        id: contentId,
        userId: activeUserId,
        channelId: activeChannel.id,
        topicId: topic.id,
        title: sanitizeString(scriptJson.title || topic.keyword, VALIDATION_LIMITS.CONTENT_TITLE_MAX),
        hookText: sanitizeString(scriptJson.hook || topic.keyword, VALIDATION_LIMITS.HOOK_TEXT_MAX),
        scriptData: {
          description: scriptJson.description || `${topic.keyword} #Shorts`,
          tags: Array.isArray(scriptJson.tags) ? scriptJson.tags.slice(0, 10) : ['shorts'],
          hook: scriptJson.hook,
          hookArchetype: scriptJson.hookArchetype || 'Curiosity Gap',
          loopEnding: scriptJson.loopEnding || '',
          pinnedComment: activeChannel.audience === 'Kids' ? '' : (scriptJson.pinnedComment || ''),
          wordCount: fullWords,
          estimatedDurationSec: assetsJson.audioMeta.durationSec,
          criticScore: Number(scriptJson.criticScore) || 85,
          scenes: scriptJson.scenes || [],
        },
        audioMeta: assetsJson.audioMeta,
        visualAssets: assetsJson.visualAssets,
        similarityScore: 0,
        factConfidence: Number(verifyJson.factConfidence) || 0.85,
        qaReport: {
          technicalPassed: true,
          dedupPassed: true,
          safetyPassed: true,
          factGatePassed: true,
          escalationRequired: false,
          flaggedReason: '',
          checkedAt: new Date().toISOString(),
          checks: [],
        },
        syntheticDisclosure: true,
        editedManually: false,
        lifecycleState: 'RENDERED',
      };

      // Stage 4: Safety, Content Memory Dedup & QA Gate
      const qaEval = evaluateSafetyAndQa(draftContent, workspace.contents, activeChannel);
      draftContent.similarityScore = qaEval.maxSimilarity;
      draftContent.qaReport = qaEval.qaReport;
      draftContent.lifecycleState = qaEval.qaReport.escalationRequired ? 'QA_PENDING' : 'APPROVED';

      const workflowRun: WorkflowRun = {
        id: runId,
        userId: activeUserId,
        channelId: activeChannel.id,
        contentId,
        summary: `Generated "${draftContent.title}"`,
        currentStage: qaEval.qaReport.escalationRequired ? '9. Safety & QA Gate' : '9. QA Approved',
        status: qaEval.qaReport.escalationRequired ? 'FLAGGED' : 'SUCCEEDED',
        providerUsed: 'gemini-4-hydrogen + edge-tts + pexels/svg',
        errorLog: qaEval.qaReport.flaggedReason || '',
      };

      if (qaEval.qaReport.escalationRequired) {
        await fetch('/api/pipeline/telegram-alert', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: `[AutoShorts QA Escalation] "${draftContent.title}" flagged: ${qaEval.qaReport.flaggedReason}`,
          }),
        }).catch(() => null);
      }

      if (sessionMode === 'firebase') {
        const batch = writeBatch(db);
        const { id: cId, ...cRest } = draftContent;
        const { id: rId, ...rRest } = workflowRun;
        batch.set(doc(db, 'contents', cId), { ...cRest, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
        batch.set(doc(db, 'workflowRuns', rId), { ...rRest, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
        batch.update(doc(db, 'topics', topic.id), {
          status: 'USED',
          classification: verifyJson.classification,
          updatedAt: serverTimestamp(),
        });
        await batch.commit().catch((err) => handleFirestoreError(err, OperationType.WRITE, 'contents/workflowRuns'));
      }

      commitState((prev) => ({
        ...prev,
        contents: [draftContent, ...prev.contents],
        workflowRuns: [workflowRun, ...prev.workflowRuns],
        topics: prev.topics.map((t) =>
          t.id === topic.id ? { ...t, status: 'USED', classification: verifyJson.classification } : t
        ),
      }));

      notify(
        qaEval.qaReport.escalationRequired
          ? 'Short generated and routed to QA Escalation Queue.'
          : 'Short generated and approved for publishing!'
      );
      return draftContent;
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Pipeline execution failed.';
      setErrorBanner(msg);
      const failedRun: WorkflowRun = {
        id: runId,
        userId: activeUserId,
        channelId: activeChannel.id,
        summary: `Failed generating Short for "${topic.keyword}"`,
        currentStage: '5. Multi-Agent Script Engine',
        status: 'FAILED',
        providerUsed: 'gemini-4-hydrogen',
        errorLog: sanitizeString(msg, 480),
      };
      commitState((prev) => ({ ...prev, workflowRuns: [failedRun, ...prev.workflowRuns] }));
      return null;
    } finally {
      setBusyAction(null);
    }
  };

  const updateContentAndReRunQa = async (updated: ContentItem, markManualEdit = true) => {
    if (!activeChannel) return;
    setErrorBanner(null);
    try {
      const qaEval = evaluateSafetyAndQa(updated, workspace.contents, activeChannel);
      const nextItem: ContentItem = {
        ...updated,
        title: sanitizeString(updated.title, VALIDATION_LIMITS.CONTENT_TITLE_MAX),
        hookText: sanitizeString(updated.scriptData.hook, VALIDATION_LIMITS.HOOK_TEXT_MAX),
        similarityScore: qaEval.maxSimilarity,
        qaReport: qaEval.qaReport,
        editedManually: markManualEdit ? true : updated.editedManually,
        lifecycleState: qaEval.qaReport.escalationRequired ? 'QA_PENDING' : 'APPROVED',
      };

      if (sessionMode === 'firebase') {
        await updateDoc(doc(db, 'contents', nextItem.id), {
          title: nextItem.title,
          hookText: nextItem.hookText,
          scriptData: nextItem.scriptData,
          audioMeta: nextItem.audioMeta,
          visualAssets: nextItem.visualAssets,
          qaReport: nextItem.qaReport,
          similarityScore: nextItem.similarityScore,
          editedManually: nextItem.editedManually,
          lifecycleState: nextItem.lifecycleState,
          updatedAt: serverTimestamp(),
        }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `contents/${nextItem.id}`));
      }

      commitState((prev) => ({
        ...prev,
        contents: prev.contents.map((c) => (c.id === nextItem.id ? nextItem : c)),
      }));
      notify(
        nextItem.lifecycleState === 'APPROVED'
          ? 'Saved and passed all Safety & QA checks.'
          : 'Saved — item remains in QA Pending for review.'
      );
    } catch (error) {
      setErrorBanner(error instanceof Error ? error.message : 'Failed to update content.');
    }
  };

  const resolveQaItem = async (
    content: ContentItem,
    decision: 'APPROVED' | 'QUARANTINED',
    sendTelegram = false
  ) => {
    setErrorBanner(null);
    try {
      if (sendTelegram) {
        await fetch('/api/pipeline/telegram-alert', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: `[AutoShorts Review] "${content.title}" -> ${decision}. Reason: ${content.qaReport.flaggedReason || 'Operator decision'}`,
          }),
        });
      }

      if (sessionMode === 'firebase') {
        await updateDoc(doc(db, 'contents', content.id), {
          lifecycleState: decision,
          updatedAt: serverTimestamp(),
        }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `contents/${content.id}`));
      }

      commitState((prev) => ({
        ...prev,
        contents: prev.contents.map((c) => (c.id === content.id ? { ...c, lifecycleState: decision } : c)),
      }));
      notify(decision === 'APPROVED' ? 'Content approved for publishing.' : 'Content moved to Quarantine.');
    } catch (error) {
      setErrorBanner(error instanceof Error ? error.message : 'Failed to update QA status.');
    }
  };

  const scheduleOrPublishContent = async (params: {
    content: ContentItem;
    requiresPinnedCommentOrExactSchedule: boolean;
    simulateCaptcha: boolean;
    publishImmediately: boolean;
  }) => {
    if (!activeChannel) return;
    setBusyAction('Dispatching to YouTube Publishing Engine...');
    setErrorBanner(null);

    try {
      const todayPrefix = new Date().toISOString().slice(0, 10);
      const uploadsToday = workspace.queue.filter(
        (q) => q.status === 'PUBLISHED' && (q.publishedAt || '').startsWith(todayPrefix)
      ).length;

      const routing = resolvePublishRouting({
        ytQuotaUsedToday: activeChannel.ytQuotaUsedToday,
        uploadsScheduledToday: uploadsToday,
        dailyUploadCap: activeChannel.dailyUploadCap,
        requiresPinnedCommentOrExactSchedule: params.requiresPinnedCommentOrExactSchedule,
      });

      if (!routing.allowedToday && params.publishImmediately) {
        throw new Error(routing.reason);
      }

      const queueId = makeId('pub');
      const slotTime = activeChannel.postingSlots[0] || '19:30';
      const scheduledAt = new Date(Date.now() + 2 * 3600 * 1000).toISOString();

      let queueItem: PublishingQueueItem = {
        id: queueId,
        userId: activeUserId,
        channelId: activeChannel.id,
        contentId: params.content.id,
        title: params.content.title,
        publishMethod: routing.method,
        status: 'QUEUED',
        scheduledAt,
        retryCount: 0,
        pinnedCommentPosted: false,
      };

      let nextContentState: ContentItem['lifecycleState'] = 'SCHEDULED';
      let quotaDelta = 0;

      if (params.publishImmediately) {
        const pubRes = await fetch('/api/pipeline/publish', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: params.content.title,
            publishMethod: routing.method,
            simulateCaptcha: params.simulateCaptcha,
          }),
        });
        const pubJson = await pubRes.json();

        if (pubRes.status === 409 && pubJson.status === 'PAUSED_CAPTCHA') {
          queueItem = {
            ...queueItem,
            status: 'PAUSED_CAPTCHA',
            retryCount: 1,
            lastError: pubJson.error,
          };
          await fetch('/api/pipeline/telegram-alert', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              message: `[AutoShorts CAPTCHA Alert] Playwright upload paused for "${params.content.title}". Solve 2FA/CAPTCHA to resume.`,
            }),
          }).catch(() => null);
          setErrorBanner(pubJson.error);
        } else if (!pubRes.ok) {
          throw new Error(pubJson.error || 'Upload failed.');
        } else {
          queueItem = {
            ...queueItem,
            status: 'PUBLISHED',
            publishedAt: pubJson.publishedAt,
            externalVideoId: pubJson.externalVideoId,
            externalUrl: pubJson.externalUrl,
            pinnedCommentPosted: Boolean(pubJson.pinnedCommentPosted),
          };
          nextContentState = 'PUBLISHED';
          quotaDelta = Number(pubJson.quotaUnitsConsumed) || 0;
        }
      }

      if (sessionMode === 'firebase') {
        const batch = writeBatch(db);
        const { id: qId, ...qRest } = queueItem;
        batch.set(doc(db, 'publishingQueue', qId), {
          ...qRest,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.update(doc(db, 'contents', params.content.id), {
          lifecycleState: nextContentState,
          updatedAt: serverTimestamp(),
        });
        if (quotaDelta > 0) {
          batch.update(doc(db, 'channels', activeChannel.id), {
            ytQuotaUsedToday: activeChannel.ytQuotaUsedToday + quotaDelta,
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit().catch((err) => handleFirestoreError(err, OperationType.WRITE, 'publishingQueue'));
      }

      commitState((prev) => ({
        ...prev,
        queue: [queueItem, ...prev.queue],
        contents: prev.contents.map((c) =>
          c.id === params.content.id ? { ...c, lifecycleState: nextContentState } : c
        ),
        channels: prev.channels.map((ch) =>
          ch.id === activeChannel.id
            ? { ...ch, ytQuotaUsedToday: ch.ytQuotaUsedToday + quotaDelta }
            : ch
        ),
      }));

      if (queueItem.status === 'PUBLISHED') {
        notify(`Published via ${routing.method.toUpperCase()} (${slotTime} slot).`);
      } else if (queueItem.status === 'QUEUED') {
        notify(`Scheduled via ${routing.method.toUpperCase()} (${routing.reason})`);
      }
    } catch (error) {
      setErrorBanner(error instanceof Error ? error.message : 'Publishing error.');
    } finally {
      setBusyAction(null);
    }
  };

  const resolveCaptchaAndRetry = async (item: PublishingQueueItem) => {
    if (!activeChannel) return;
    setBusyAction('Resuming upload after CAPTCHA verification...');
    setErrorBanner(null);
    try {
      const pubRes = await fetch('/api/pipeline/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: item.title,
          publishMethod: item.publishMethod,
          simulateCaptcha: false,
        }),
      });
      const pubJson = await pubRes.json();
      if (!pubRes.ok) throw new Error(pubJson.error || 'Retry failed.');

      const updatedItem: PublishingQueueItem = {
        ...item,
        status: 'PUBLISHED',
        publishedAt: pubJson.publishedAt,
        externalVideoId: pubJson.externalVideoId,
        externalUrl: pubJson.externalUrl,
        pinnedCommentPosted: true,
        lastError: '',
      };

      if (sessionMode === 'firebase') {
        const batch = writeBatch(db);
        batch.update(doc(db, 'publishingQueue', item.id), {
          status: 'PUBLISHED',
          publishedAt: pubJson.publishedAt,
          externalVideoId: pubJson.externalVideoId,
          externalUrl: pubJson.externalUrl,
          pinnedCommentPosted: true,
          lastError: '',
          updatedAt: serverTimestamp(),
        });
        batch.update(doc(db, 'contents', item.contentId), {
          lifecycleState: 'PUBLISHED',
          updatedAt: serverTimestamp(),
        });
        await batch.commit().catch((err) => handleFirestoreError(err, OperationType.UPDATE, `publishingQueue/${item.id}`));
      }

      commitState((prev) => ({
        ...prev,
        queue: prev.queue.map((q) => (q.id === item.id ? updatedItem : q)),
        contents: prev.contents.map((c) =>
          c.id === item.contentId ? { ...c, lifecycleState: 'PUBLISHED' } : c
        ),
      }));
      notify(`Upload resumed and published: ${pubJson.externalUrl}`);
    } catch (error) {
      setErrorBanner(error instanceof Error ? error.message : 'Failed to retry upload.');
    } finally {
      setBusyAction(null);
    }
  };

  const runFeedbackLoopAction = async () => {
    if (!activeChannel) return;
    const report = runSundayFeedbackLoop(workspace.analytics, activeChannel.postingSlots);
    setFeedbackReport(report);

    // Apply slot shift if recommended and >= 20 videos
    if (
      workspace.analytics.length >= 20 &&
      report.recommendedSlots.join(',') !== activeChannel.postingSlots.join(',')
    ) {
      await saveChannelSettings({ postingSlots: report.recommendedSlots });
    }
    notify('Sunday Feedback Loop computed winning hooks & cooldown candidates.');
  };

  return {
    authReady,
    firebaseUser,
    sessionMode,
    loadingData,
    busyAction,
    errorBanner,
    setErrorBanner,
    toastMessage,
    adapterHealth,
    workspace,
    activeChannel,
    feedbackReport,
    handleSignIn,
    handleSignOut,
    enterPreviewMode,
    loadDemoData,
    resetWorkspace,
    saveChannelSettings,
    discoverTopics,
    toggleTopicCooldown,
    deleteTopic,
    generateShortFromTopic,
    updateContentAndReRunQa,
    resolveQaItem,
    scheduleOrPublishContent,
    resolveCaptchaAndRetry,
    runFeedbackLoopAction,
  };
}
