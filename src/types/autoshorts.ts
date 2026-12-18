export type AudienceType = 'Kids' | 'Teens' | 'Adults' | 'Seniors';
export type NicheType = 'Educational' | 'Spiritual' | 'Comedy';
export type PlatformType = 'youtube_shorts' | 'instagram_reels';

export type LifecycleState =
  | 'DRAFT'
  | 'RENDERED'
  | 'QA_PENDING'
  | 'APPROVED'
  | 'SCHEDULED'
  | 'PUBLISHED'
  | 'FAILED'
  | 'QUARANTINED';

export type TopicStatus = 'CANDIDATE' | 'QUEUED' | 'USED' | 'COOLDOWN';
export type PublishMethod = 'api' | 'playwright';
export type QueueStatus = 'QUEUED' | 'UPLOADING' | 'PUBLISHED' | 'PAUSED_CAPTCHA' | 'FAILED';
export type SnapshotWindow = '24h' | '7d' | '30d';
export type WorkflowStatus = 'RUNNING' | 'SUCCEEDED' | 'FLAGGED' | 'FAILED';

export interface BrandConfig {
  font: string;
  accentHex: string;
  watermarkText: string;
}

export interface UserProfile {
  userId: string;
  displayName: string;
  email: string;
  activeChannelId?: string;
  telegramAlertsEnabled: boolean;
  demoSeeded: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Channel {
  id: string;
  userId: string;
  name: string;
  handle: string;
  platform: PlatformType;
  niche: NicheType;
  audience: AudienceType;
  language: string;
  madeForKids: boolean;
  brandConfig: BrandConfig;
  postingSlots: string[];
  dailyUploadCap: number;
  subscribersCount: number;
  views90dCount: number;
  ytQuotaUsedToday: number;
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TopicSource {
  title: string;
  url: string;
  snippet: string;
  provider: string;
}

export interface TopicClassification {
  audience: AudienceType;
  niche: NicheType;
  complexity_level: 'simple' | 'moderate' | 'advanced';
  risk_flag: 'none' | 'review_recommended' | 'blocked';
}

export interface Topic {
  id: string;
  userId: string;
  channelId: string;
  keyword: string;
  source: string;
  trendScore: number;
  status: TopicStatus;
  isEvergreen: boolean;
  cooldownUntil?: string;
  sources: TopicSource[];
  classification?: TopicClassification;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ScriptScene {
  narration: string;
  visual_prompt: string;
  stock_query: string;
  durationSec: number;
}

export interface ScriptData {
  description: string;
  tags: string[];
  hook: string;
  hookArchetype: string;
  loopEnding: string;
  pinnedComment: string;
  wordCount: number;
  estimatedDurationSec: number;
  criticScore: number;
  scenes: ScriptScene[];
}

export interface AudioMeta {
  provider: 'edge-tts' | 'kokoro-82m' | 'piper-tts';
  voiceName: string;
  lufsTarget: number;
  durationSec: number;
  speechRate: number;
  peakDb: number;
}

export interface VisualAsset {
  sceneIndex: number;
  provider: 'pexels' | 'pixabay' | 'pollinations' | 'playwright-web' | 'svg-card';
  mediaType: 'video' | 'image';
  url: string;
  resolution: string;
  watermarkFree: boolean;
  captionText: string;
  accentColor: string;
}

export interface QaCheckItem {
  name: string;
  passed: boolean;
  detail: string;
}

export interface QaReport {
  technicalPassed: boolean;
  dedupPassed: boolean;
  safetyPassed: boolean;
  factGatePassed: boolean;
  escalationRequired: boolean;
  flaggedReason: string;
  checkedAt: string;
  checks: QaCheckItem[];
}

export interface ContentItem {
  id: string;
  userId: string;
  channelId: string;
  topicId: string;
  title: string;
  hookText: string;
  scriptData: ScriptData;
  audioMeta: AudioMeta;
  visualAssets: VisualAsset[];
  similarityScore: number;
  factConfidence: number;
  qaReport: QaReport;
  syntheticDisclosure: boolean;
  editedManually: boolean;
  lifecycleState: LifecycleState;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PublishingQueueItem {
  id: string;
  userId: string;
  channelId: string;
  contentId: string;
  title: string;
  publishMethod: PublishMethod;
  status: QueueStatus;
  scheduledAt: string;
  publishedAt?: string;
  externalVideoId?: string;
  externalUrl?: string;
  retryCount: number;
  lastError?: string;
  pinnedCommentPosted: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AnalyticsSnapshot {
  id: string;
  userId: string;
  channelId: string;
  contentId: string;
  title: string;
  hookArchetype: string;
  snapshotWindow: SnapshotWindow;
  views: number;
  swipedAwayPct: number;
  avgViewDurationSec: number;
  videoDurationSec: number;
  likes: number;
  comments: number;
  shares: number;
  subsGained: number;
  postedSlot: string;
  createdAt?: unknown;
}

export interface WorkflowRun {
  id: string;
  userId: string;
  channelId: string;
  contentId?: string;
  summary: string;
  currentStage: string;
  status: WorkflowStatus;
  providerUsed: string;
  errorLog?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdapterHealth {
  geminiConfigured: boolean;
  groqConfigured: boolean;
  pexelsConfigured: boolean;
  pixabayConfigured: boolean;
  telegramConfigured: boolean;
  youtubeConfigured: boolean;
  searxngConfigured: boolean;
}

export interface FeedbackLoopReport {
  generatedAt: string;
  topVideos: Array<{
    contentId: string;
    title: string;
    hookArchetype: string;
    apv: number;
    hookHoldRate: number;
    engagementRate: number;
    compositeScore: number;
    postedSlot: string;
  }>;
  bottomVideos: Array<{
    contentId: string;
    title: string;
    hookArchetype: string;
    apv: number;
    hookHoldRate: number;
    compositeScore: number;
  }>;
  winningHookArchetypes: string[];
  recommendedSlots: string[];
  cooldownTopicContentIds: string[];
  optimalDurationRangeSec: [number, number];
  promptInjectionText: string;
}

export type AppScreen =
  | 'overview'
  | 'trends'
  | 'studio'
  | 'qa'
  | 'publishing'
  | 'analytics'
  | 'settings';
