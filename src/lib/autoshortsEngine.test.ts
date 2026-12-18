import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateApv,
  calculateAutomationRate,
  calculateEngagementRate,
  calculateHookHoldRate,
  calculateYppProgress,
  computeCosineSimilarity,
  evaluateSafetyAndQa,
  resolvePublishRouting,
  runSundayFeedbackLoop,
  validateScriptRules,
} from './autoshortsEngine';
import type { AnalyticsSnapshot, ScriptData } from '../types/autoshorts';

const baseScript: ScriptData = {
  description: 'A quick science breakdown on why Roman concrete heals itself. #Shorts',
  tags: ['science', 'history', 'shorts'],
  hook: 'Modern concrete cracks in 30 years, yet this 2,000-year-old Roman pier still heals itself.',
  hookArchetype: 'Paradox / Contrast',
  loopEnding: 'which is the exact reason why modern concrete cracks in 30 years.',
  pinnedComment: 'Which ancient engineering marvel still beats modern tech? Drop your pick below.',
  wordCount: 92,
  estimatedDurationSec: 34,
  criticScore: 91,
  scenes: [
    {
      narration: 'Engineers assumed Roman builders just got lucky with volcanic ash.',
      visual_prompt: 'Aerial view of ancient Roman harbor ruins in crystal blue Mediterranean water',
      stock_query: 'ancient roman ruins sea',
      durationSec: 8,
    },
    {
      narration: 'Then MIT researchers sliced open 2,000-year-old walls and found bright white lime clasts.',
      visual_prompt: 'Macro microscopic texture of concrete mineral crystals glowing softly',
      stock_query: 'stone texture close up',
      durationSec: 9,
    },
    {
      narration: 'Romans hot-mixed quicklime at extreme heat, locking reactive calcium inside every wall.',
      visual_prompt: 'Molten limestone kiln sparks in dark workshop',
      stock_query: 'sparks fire forge dark',
      durationSec: 9,
    },
    {
      narration: 'Whenever rainwater enters a crack, that calcium dissolves and seals the gap solid,',
      visual_prompt: 'Water droplets sealing micro fracture on stone surface',
      stock_query: 'water droplets stone',
      durationSec: 8,
    },
  ],
};

test('KPI calculations match PRD section 11 formulas', () => {
  assert.equal(calculateHookHoldRate(24.5), 75.5);
  assert.equal(calculateApv(31.5, 35), 90);
  assert.equal(calculateEngagementRate(320, 45, 35, 10000), 4);
  assert.equal(
    calculateAutomationRate([
      { lifecycleState: 'PUBLISHED', editedManually: false },
      { lifecycleState: 'PUBLISHED', editedManually: false },
      { lifecycleState: 'PUBLISHED', editedManually: true },
      { lifecycleState: 'DRAFT', editedManually: true },
    ]),
    66.7
  );
  const ypp = calculateYppProgress(640, 2_500_000);
  assert.equal(ypp.subsPct, 64);
  assert.equal(ypp.viewsPct, 25);
});

test('Script validation blocks Hey guys fluff and Kids COPPA CTAs', () => {
  const fluffScript: ScriptData = {
    ...baseScript,
    hook: 'Hey guys! Today we are looking at Roman concrete.',
  };
  const fluffRes = validateScriptRules(fluffScript, 'Adults');
  assert.equal(fluffRes.valid, false);
  assert.ok(fluffRes.errors.some((e) => e.includes('Hey guys')));

  const kidsRes = validateScriptRules(baseScript, 'Kids');
  assert.equal(kidsRes.valid, false);
  assert.ok(kidsRes.errors.some((e) => e.includes('COPPA')));
});

test('Cosine similarity detects duplicate scripts over 0.80 threshold', () => {
  const full = `${baseScript.hook} ${baseScript.scenes.map((s) => s.narration).join(' ')} ${baseScript.loopEnding}`;
  const exactSim = computeCosineSimilarity(full, full);
  assert.ok(exactSim > 0.99);

  const differentSim = computeCosineSimilarity(
    full,
    'Stoic emperor Marcus Aurelius wrote private notes at dawn to master anger and focus.'
  );
  assert.ok(differentSim < 0.35);
});

test('Safety & QA gate flags low fact confidence and duplicates', () => {
  const res = evaluateSafetyAndQa(
    {
      id: 'new-1',
      title: 'Roman Concrete Self-Healing',
      hookText: baseScript.hook,
      scriptData: baseScript,
      audioMeta: { provider: 'edge-tts', voiceName: 'en-US-Andrew', lufsTarget: -14, durationSec: 34, speechRate: 1, peakDb: -1.2 },
      visualAssets: [
        { sceneIndex: 0, provider: 'pexels', mediaType: 'video', url: '', resolution: '1080x1920', watermarkFree: true, captionText: 'a', accentColor: '#F59E0B' },
      ],
      factConfidence: 0.62,
    },
    [{ id: 'old-1', scriptData: baseScript, lifecycleState: 'PUBLISHED' }],
    { audience: 'Adults', madeForKids: false }
  );

  assert.equal(res.qaReport.factGatePassed, false);
  assert.equal(res.qaReport.dedupPassed, false);
  assert.equal(res.qaReport.escalationRequired, true);
});

test('Publish routing falls back to Playwright when quota exhausted or pinned comment requested', () => {
  const exhausted = resolvePublishRouting({
    ytQuotaUsedToday: 9600,
    uploadsScheduledToday: 1,
    dailyUploadCap: 2,
    requiresPinnedCommentOrExactSchedule: false,
  });
  assert.equal(exhausted.allowedToday, true);
  assert.equal(exhausted.method, 'playwright');

  const capped = resolvePublishRouting({
    ytQuotaUsedToday: 0,
    uploadsScheduledToday: 2,
    dailyUploadCap: 2,
    requiresPinnedCommentOrExactSchedule: false,
  });
  assert.equal(capped.allowedToday, false);
});

test('Sunday feedback loop extracts top/bottom performers and shifts slots after 20 videos', () => {
  const snapshots: AnalyticsSnapshot[] = Array.from({ length: 20 }, (_, i) => ({
    id: `snap-${i}`,
    userId: 'u1',
    channelId: 'c1',
    contentId: `content-${i}`,
    title: `Short ${i}`,
    hookArchetype: i < 5 ? 'Paradox / Contrast' : 'Question Gap',
    snapshotWindow: '7d',
    views: 15000 + i * 500,
    swipedAwayPct: i < 5 ? 18 : 38,
    avgViewDurationSec: i < 5 ? 34 : 22,
    videoDurationSec: 35,
    likes: i < 5 ? 900 : 200,
    comments: 60,
    shares: 40,
    subsGained: 25,
    postedSlot: i < 5 ? '19:30' : '12:30',
  }));

  const report = runSundayFeedbackLoop(snapshots, ['12:30', '19:30']);
  assert.equal(report.topVideos.length, 4);
  assert.equal(report.bottomVideos.length, 4);
  assert.ok(report.winningHookArchetypes.includes('Paradox / Contrast'));
  assert.equal(report.recommendedSlots[0], '19:30');
});
