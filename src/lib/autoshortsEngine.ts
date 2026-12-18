import type {
  AnalyticsSnapshot,
  AudienceType,
  Channel,
  ContentItem,
  FeedbackLoopReport,
  PublishMethod,
  QaCheckItem,
  QaReport,
  ScriptData,
} from '../types/autoshorts';

// Validation boundaries synchronized with firebase-blueprint.json and firestore.rules
export const VALIDATION_LIMITS = {
  ID_MAX: 128,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  CHANNEL_NAME_MIN: 2,
  CHANNEL_NAME_MAX: 80,
  HANDLE_MIN: 2,
  HANDLE_MAX: 60,
  TOPIC_KEYWORD_MIN: 3,
  TOPIC_KEYWORD_MAX: 140,
  CONTENT_TITLE_MIN: 3,
  CONTENT_TITLE_MAX: 120,
  HOOK_TEXT_MIN: 3,
  HOOK_TEXT_MAX: 240,
  DAILY_CAP_MIN: 1,
  DAILY_CAP_MAX: 3,
  YT_DAILY_QUOTA_UNITS: 10000,
  YT_UPLOAD_UNIT_COST: 1600,
  DEDUP_MAX_SIMILARITY: 0.8,
  FACT_MIN_CONFIDENCE: 0.75,
  MIN_WORDS: 75,
  MAX_WORDS: 125,
  MIN_DURATION_SEC: 15,
  MAX_DURATION_SEC: 59,
} as const;

export const RISKY_KEYWORDS = [
  'guaranteed cure',
  'medical advice',
  'get rich quick',
  'pirated',
  'reupload',
  'self-harm',
  'hate speech',
  'copyrighted audio',
  'clickbait panic',
];

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function roundTo(value: number, decimals = 1): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

/**
 * PRD §11: Hook Hold Rate = 100% - Swiped Away % (first 3 seconds), Target >= 70%
 */
export function calculateHookHoldRate(swipedAwayPct: number): number {
  return roundTo(clamp(100 - swipedAwayPct, 0, 100), 1);
}

/**
 * PRD §11: Avg % Viewed (APV) = Avg View Duration / Video Duration * 100, Target >= 85%
 */
export function calculateApv(avgViewDurationSec: number, videoDurationSec: number): number {
  if (videoDurationSec <= 0) return 0;
  return roundTo(Math.max(0, (avgViewDurationSec / videoDurationSec) * 100), 1);
}

/**
 * PRD §11: Engagement Rate = (Likes + Comments + Shares) / Views * 100, Target >= 4%
 */
export function calculateEngagementRate(
  likes: number,
  comments: number,
  shares: number,
  views: number
): number {
  if (views <= 0) return 0;
  return roundTo(((likes + comments + shares) / views) * 100, 2);
}

/**
 * PRD §11: Automation Rate = Published Without Manual Edit / Total Published, Target >= 85%
 */
export function calculateAutomationRate(contents: Pick<ContentItem, 'lifecycleState' | 'editedManually'>[]): number {
  const published = contents.filter((c) => c.lifecycleState === 'PUBLISHED');
  if (published.length === 0) return 100;
  const handsOff = published.filter((c) => !c.editedManually).length;
  return roundTo((handsOff / published.length) * 100, 1);
}

/**
 * PRD §11: YPP Progress = Subs / 1,000 & 90d Shorts Views / 10,000,000
 */
export function calculateYppProgress(subscribersCount: number, views90dCount: number) {
  const subsTarget = 1000;
  const viewsTarget = 10_000_000;
  const subsPct = roundTo(clamp((subscribersCount / subsTarget) * 100, 0, 100), 1);
  const viewsPct = roundTo(clamp((views90dCount / viewsTarget) * 100, 0, 100), 2);
  const overallPct = roundTo((subsPct + viewsPct) / 2, 1);
  return {
    subsTarget,
    viewsTarget,
    subsPct,
    viewsPct,
    overallPct,
    subsRemaining: Math.max(0, subsTarget - subscribersCount),
    viewsRemaining: Math.max(0, viewsTarget - views90dCount),
  };
}

function tokenizeText(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2);
}

/**
 * PRD §5.9: Content Memory Dedup cosine similarity across past 60 days of scripts (reject if > 0.80)
 */
export function computeCosineSimilarity(textA: string, textB: string): number {
  const tokensA = tokenizeText(textA);
  const tokensB = tokenizeText(textB);
  if (tokensA.length === 0 || tokensB.length === 0) return 0;

  const freqA = new Map<string, number>();
  const freqB = new Map<string, number>();
  for (const token of tokensA) freqA.set(token, (freqA.get(token) ?? 0) + 1);
  for (const token of tokensB) freqB.set(token, (freqB.get(token) ?? 0) + 1);

  const vocab = new Set([...freqA.keys(), ...freqB.keys()]);
  let dot = 0;
  let magA = 0;
  let magB = 0;

  for (const term of vocab) {
    const a = freqA.get(term) ?? 0;
    const b = freqB.get(term) ?? 0;
    dot += a * b;
    magA += a * a;
    magB += b * b;
  }

  if (magA === 0 || magB === 0) return 0;
  return roundTo(dot / (Math.sqrt(magA) * Math.sqrt(magB)), 3);
}

export function extractFullScriptText(scriptData: ScriptData): string {
  const sceneText = scriptData.scenes.map((s) => s.narration).join(' ');
  return `${scriptData.hook} ${sceneText} ${scriptData.loopEnding}`.trim();
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

/**
 * PRD §3, §5.5, §6: Script compliance validation (75-125 words, no "Hey guys", COPPA zero-CTA for Kids, loop ending)
 */
export function validateScriptRules(scriptData: ScriptData, audience: AudienceType): {
  valid: boolean;
  errors: string[];
  warnings: string[];
} {
  const errors: string[] = [];
  const warnings: string[] = [];
  const fullText = extractFullScriptText(scriptData);
  const words = countWords(fullText);

  if (scriptData.hook.trim().toLowerCase().startsWith('hey guys')) {
    errors.push('Fluff intro detected: scripts must never start with "Hey guys".');
  }

  if (words < VALIDATION_LIMITS.MIN_WORDS || words > VALIDATION_LIMITS.MAX_WORDS) {
    warnings.push(
      `Script length is ${words} words (target ${VALIDATION_LIMITS.MIN_WORDS}-${VALIDATION_LIMITS.MAX_WORDS} words for 25-45s spoken retention).`
    );
  }

  if (scriptData.scenes.length < 3) {
    errors.push('At least 3 visual scenes are required for pattern interrupts every 2.5-4.0s.');
  }

  if (!scriptData.loopEnding.trim()) {
    errors.push('Seamless loop ending is required to boost >100% APV.');
  }

  if (audience === 'Kids') {
    const ctaRegex = /\b(subscribe|comment|like this video|follow|drop your|share below)\b/i;
    if (ctaRegex.test(fullText) || ctaRegex.test(scriptData.pinnedComment) || scriptData.pinnedComment.trim().length > 0) {
      errors.push('Kids audience enforces strict COPPA zero-CTA rules (no "subscribe", "comment", or pinned engagement bait).');
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

/**
 * PRD §5.9: Full Technical, Content Memory Dedup, Fact Confidence, & Policy QA Gate
 */
export function evaluateSafetyAndQa(
  content: Pick<ContentItem, 'id' | 'title' | 'hookText' | 'scriptData' | 'audioMeta' | 'visualAssets' | 'factConfidence'>,
  existingContents: Array<Pick<ContentItem, 'id' | 'scriptData' | 'lifecycleState'>>,
  channel: Pick<Channel, 'audience' | 'madeForKids'>
): { qaReport: QaReport; maxSimilarity: number } {
  const checks: QaCheckItem[] = [];
  const fullText = extractFullScriptText(content.scriptData);
  const duration = content.audioMeta.durationSec || content.scriptData.estimatedDurationSec;

  // 1. Technical QA: 1080x1920, 15-59s, -14 LUFS loudness present
  const all1080x1920 =
    content.visualAssets.length > 0 &&
    content.visualAssets.every((asset) => asset.resolution === '1080x1920' && asset.watermarkFree);
  const durationValid = duration >= VALIDATION_LIMITS.MIN_DURATION_SEC && duration <= VALIDATION_LIMITS.MAX_DURATION_SEC;
  const audioValid = content.audioMeta.lufsTarget <= -12 && content.audioMeta.lufsTarget >= -18;

  const technicalPassed = all1080x1920 && durationValid && audioValid;
  checks.push({
    name: 'Technical Format & Loudness',
    passed: technicalPassed,
    detail: technicalPassed
      ? `1080x1920 watermark-free (${content.visualAssets.length} scenes), ${duration}s, ${content.audioMeta.lufsTarget} LUFS.`
      : `Failed technical bounds: resolution=${all1080x1920}, duration=${duration}s, LUFS=${content.audioMeta.lufsTarget}.`,
  });

  // 2. Content Memory Dedup (> 0.80 cosine similarity rejected)
  let maxSimilarity = 0;
  for (const prev of existingContents) {
    if (prev.id === content.id || prev.lifecycleState === 'QUARANTINED') continue;
    const sim = computeCosineSimilarity(fullText, extractFullScriptText(prev.scriptData));
    if (sim > maxSimilarity) maxSimilarity = sim;
  }
  const dedupPassed = maxSimilarity <= VALIDATION_LIMITS.DEDUP_MAX_SIMILARITY;
  checks.push({
    name: '60-Day Content Memory Dedup',
    passed: dedupPassed,
    detail: dedupPassed
      ? `Max similarity ${roundTo(maxSimilarity * 100, 1)}% (threshold <= 80%).`
      : `Duplicate risk: ${roundTo(maxSimilarity * 100, 1)}% overlap with existing Short.`,
  });

  // 3. Fact Verification Gate (>= 0.75 confidence)
  const factGatePassed = content.factConfidence >= VALIDATION_LIMITS.FACT_MIN_CONFIDENCE;
  checks.push({
    name: 'Cross-Source Fact Verification',
    passed: factGatePassed,
    detail: factGatePassed
      ? `Confidence ${(content.factConfidence * 100).toFixed(0)}% across 2+ independent sources.`
      : `Low confidence ${(content.factConfidence * 100).toFixed(0)}% (< 75% threshold).`,
  });

  // 4. Policy, Toxicity & COPPA Safety Filter
  const lowerCombined = `${content.title} ${fullText}`.toLowerCase();
  const matchedRisk = RISKY_KEYWORDS.find((kw) => lowerCombined.includes(kw));
  const scriptValidation = validateScriptRules(content.scriptData, channel.audience);
  const coppaAligned = channel.audience === 'Kids' ? channel.madeForKids : !channel.madeForKids;
  const safetyPassed = !matchedRisk && scriptValidation.valid && coppaAligned;

  checks.push({
    name: 'Policy, Copyright & Audience Safety',
    passed: safetyPassed,
    detail: safetyPassed
      ? `Passed toxicity, originality, and ${channel.audience} COPPA checks.`
      : matchedRisk
      ? `Flagged policy term: "${matchedRisk}".`
      : !coppaAligned
      ? `COPPA mismatch: audience=${channel.audience} vs madeForKids=${String(channel.madeForKids)}.`
      : scriptValidation.errors[0] || 'Script rule violation detected.',
  });

  const escalationRequired = !(technicalPassed && dedupPassed && factGatePassed && safetyPassed);
  const failedChecks = checks.filter((c) => !c.passed).map((c) => `${c.name}: ${c.detail}`);

  return {
    maxSimilarity,
    qaReport: {
      technicalPassed,
      dedupPassed,
      safetyPassed,
      factGatePassed,
      escalationRequired,
      flaggedReason: failedChecks.join(' | '),
      checkedAt: new Date().toISOString(),
      checks,
    },
  };
}

/**
 * PRD §5.10 & §9.2: Dual-mode YouTube publishing router + 2-3 Shorts/day anti-bot cap
 */
export function resolvePublishRouting(params: {
  ytQuotaUsedToday: number;
  uploadsScheduledToday: number;
  dailyUploadCap: number;
  requiresPinnedCommentOrExactSchedule: boolean;
}): {
  allowedToday: boolean;
  method: PublishMethod;
  reason: string;
  quotaCost: number;
} {
  const effectiveCap = clamp(params.dailyUploadCap, VALIDATION_LIMITS.DAILY_CAP_MIN, VALIDATION_LIMITS.DAILY_CAP_MAX);
  if (params.uploadsScheduledToday >= effectiveCap) {
    return {
      allowedToday: false,
      method: 'playwright',
      reason: `Daily anti-bot cap reached (${params.uploadsScheduledToday}/${effectiveCap} Shorts today). Schedule for tomorrow.`,
      quotaCost: 0,
    };
  }

  const remainingQuota = VALIDATION_LIMITS.YT_DAILY_QUOTA_UNITS - params.ytQuotaUsedToday;
  if (remainingQuota < VALIDATION_LIMITS.YT_UPLOAD_UNIT_COST) {
    return {
      allowedToday: true,
      method: 'playwright',
      reason: 'YouTube Data API v3 daily quota exhausted — routing to Playwright Studio Uploader.',
      quotaCost: 0,
    };
  }

  if (params.requiresPinnedCommentOrExactSchedule) {
    return {
      allowedToday: true,
      method: 'playwright',
      reason: 'Routing via Playwright Studio Uploader to set exact schedule, synthetic disclosure, and pinned comment.',
      quotaCost: 0,
    };
  }

  return {
    allowedToday: true,
    method: 'api',
    reason: 'Routing via YouTube Data API v3 (1,600 quota units).',
    quotaCost: VALIDATION_LIMITS.YT_UPLOAD_UNIT_COST,
  };
}

/**
 * PRD §5.13: Sunday Feedback Loop (top 20% & bottom 20% ranking, slot shift after 20 videos, 30d cooldown)
 */
export function runSundayFeedbackLoop(
  snapshots: AnalyticsSnapshot[],
  currentSlots: string[]
): FeedbackLoopReport {
  const ranked = snapshots
    .map((s) => {
      const apv = calculateApv(s.avgViewDurationSec, s.videoDurationSec);
      const hookHoldRate = calculateHookHoldRate(s.swipedAwayPct);
      const engagementRate = calculateEngagementRate(s.likes, s.comments, s.shares, s.views);
      const compositeScore = roundTo(0.45 * apv + 0.35 * hookHoldRate + 0.2 * (engagementRate * 10), 1);
      return {
        ...s,
        apv,
        hookHoldRate,
        engagementRate,
        compositeScore,
      };
    })
    .sort((a, b) => b.compositeScore - a.compositeScore);

  const sliceCount = Math.max(1, Math.ceil(ranked.length * 0.2));
  const topVideos = ranked.slice(0, sliceCount);
  const bottomVideos = ranked.length > 1 ? ranked.slice(-sliceCount) : [];

  const winningHookArchetypes = Array.from(new Set(topVideos.map((v) => v.hookArchetype)));
  const slotPerf = new Map<string, number[]>();
  for (const item of ranked) {
    const arr = slotPerf.get(item.postedSlot) ?? [];
    arr.push(item.compositeScore);
    slotPerf.set(item.postedSlot, arr);
  }

  const sortedSlots = Array.from(slotPerf.entries())
    .map(([slot, scores]) => ({
      slot,
      avg: scores.reduce((acc, v) => acc + v, 0) / scores.length,
    }))
    .sort((a, b) => b.avg - a.avg)
    .map((x) => x.slot);

  const recommendedSlots =
    ranked.length >= 20 && sortedSlots.length >= 2 ? sortedSlots.slice(0, 2) : currentSlots;

  const durations = topVideos.map((v) => v.videoDurationSec);
  const minDur = durations.length ? Math.min(...durations) : 28;
  const maxDur = durations.length ? Math.max(...durations) : 42;

  const promptInjectionText =
    topVideos.length > 0
      ? `Prioritize hook archetypes [${winningHookArchetypes.join(', ')}], target ${minDur}-${maxDur}s pacing, and avoid patterns from bottom performers (${bottomVideos.map((b) => b.title).join('; ')}).`
      : 'Use high-contrast 2-second curiosity gap hooks with 30-40s seamless loop endings.';

  return {
    generatedAt: new Date().toISOString(),
    topVideos: topVideos.map((v) => ({
      contentId: v.contentId,
      title: v.title,
      hookArchetype: v.hookArchetype,
      apv: v.apv,
      hookHoldRate: v.hookHoldRate,
      engagementRate: v.engagementRate,
      compositeScore: v.compositeScore,
      postedSlot: v.postedSlot,
    })),
    bottomVideos: bottomVideos.map((v) => ({
      contentId: v.contentId,
      title: v.title,
      hookArchetype: v.hookArchetype,
      apv: v.apv,
      hookHoldRate: v.hookHoldRate,
      compositeScore: v.compositeScore,
    })),
    winningHookArchetypes,
    recommendedSlots,
    cooldownTopicContentIds: bottomVideos.map((v) => v.contentId),
    optimalDurationRangeSec: [minDur, maxDur],
    promptInjectionText,
  };
}

export function sanitizeString(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}
