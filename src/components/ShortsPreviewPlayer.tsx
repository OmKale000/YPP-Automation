import { useEffect, useMemo, useState } from 'react';
import {
  Eye,
  Heart,
  MessageSquare,
  Pause,
  Play,
  RotateCcw,
  Share2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { Channel, ContentItem } from '../types/autoshorts';

interface ShortsPreviewPlayerProps {
  content: ContentItem;
  channel: Channel;
}

const SCENE_BACKDROPS = [
  'from-slate-900 via-amber-950/50 to-slate-950',
  'from-slate-900 via-sky-950/50 to-slate-950',
  'from-slate-900 via-emerald-950/40 to-slate-950',
  'from-slate-900 via-indigo-950/50 to-slate-950',
  'from-slate-900 via-rose-950/40 to-slate-950',
];

export function ShortsPreviewPlayer({ content, channel }: ShortsPreviewPlayerProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [showSafeZone, setShowSafeZone] = useState(true);
  const [speakAudio, setSpeakAudio] = useState(false);

  const totalDuration = useMemo(() => {
    const sum = content.scriptData.scenes.reduce((acc, s) => acc + (s.durationSec || 6), 0);
    return Math.max(15, sum);
  }, [content.scriptData.scenes]);

  // Determine active scene and word index
  const { activeSceneIdx, activeScene, words, activeWordIdx } = useMemo(() => {
    let cursor = 0;
    let idx = 0;
    for (let i = 0; i < content.scriptData.scenes.length; i++) {
      const dur = content.scriptData.scenes[i].durationSec || 6;
      if (elapsedSec >= cursor && elapsedSec < cursor + dur) {
        idx = i;
        break;
      }
      cursor += dur;
      if (i === content.scriptData.scenes.length - 1) idx = i;
    }
    const scene = content.scriptData.scenes[idx] ?? content.scriptData.scenes[0];
    const sceneWords = (scene?.narration || content.hookText).split(/\s+/).filter(Boolean);
    const sceneDur = scene?.durationSec || 6;
    const localProgress = Math.max(0, Math.min(1, (elapsedSec - cursor) / sceneDur));
    const wordIdx = Math.min(sceneWords.length - 1, Math.floor(localProgress * sceneWords.length));
    return {
      activeSceneIdx: idx,
      activeScene: scene,
      words: sceneWords,
      activeWordIdx: wordIdx,
    };
  }, [content.scriptData.scenes, content.hookText, elapsedSec]);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => {
        const next = prev + 0.25;
        return next >= totalDuration ? 0 : next;
      });
    }, 250);
    return () => window.clearInterval(timer);
  }, [isPlaying, totalDuration]);

  useEffect(() => {
    if (!speakAudio || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (!isPlaying) {
      window.speechSynthesis.cancel();
      return;
    }
    window.speechSynthesis.cancel();
    const narrationText = `${content.scriptData.hook} ${content.scriptData.scenes
      .slice(1)
      .map((s) => s.narration)
      .join(' ')}`;
    const utterance = new SpeechSynthesisUtterance(narrationText);
    utterance.rate = content.audioMeta.speechRate || 1.0;
    window.speechSynthesis.speak(utterance);
    return () => {
      window.speechSynthesis.cancel();
    };
  }, [speakAudio, isPlaying, content.id]);

  const asset = content.visualAssets[activeSceneIdx] ?? content.visualAssets[0];
  const backdropClass = SCENE_BACKDROPS[activeSceneIdx % SCENE_BACKDROPS.length];

  // Show a rolling 5-word Hormozi subtitle window
  const windowStart = Math.max(0, activeWordIdx - 2);
  const visibleWords = words.slice(windowStart, windowStart + 5);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-300">9:16 Vertical Preview (1080x1920)</span>
        <button
          type="button"
          onClick={() => setShowSafeZone((v) => !v)}
          className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            showSafeZone
              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
              : 'bg-slate-800 text-slate-400 border border-slate-700'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            <Eye className="w-3.5 h-3.5" />
            {showSafeZone ? 'Safe-Zone On' : 'Safe-Zone Off'}
          </span>
        </button>
      </div>

      {/* 9:16 Frame */}
      <div className="relative mx-auto w-[270px] aspect-[9/16] rounded-2xl overflow-hidden border border-slate-700 bg-slate-950 select-none">
        {asset?.url ? (
          <img
            src={asset.url}
            alt={activeScene?.visual_prompt || content.title}
            referrerPolicy="no-referrer"
            className={`absolute inset-0 w-full h-full object-cover ${isPlaying ? 'animate-ken-burns' : ''}`}
          />
        ) : (
          <div
            className={`absolute inset-0 bg-gradient-to-br ${backdropClass} ${
              isPlaying ? 'animate-ken-burns' : ''
            }`}
          >
            <div
              className="absolute inset-0 opacity-45"
              style={{
                backgroundImage:
                  'radial-gradient(circle at 50% 38%, rgba(245, 158, 11, 0.28), transparent 62%)',
              }}
            />
            <div className="absolute inset-x-6 top-16 text-center space-y-2 opacity-75">
              <div className="mx-auto w-14 h-14 rounded-full border border-amber-400/30 bg-amber-500/10 flex items-center justify-center">
                <div className="w-4 h-4 rounded-sm bg-amber-400/60 rotate-45" />
              </div>
              <p className="text-[11px] text-slate-300 leading-snug line-clamp-2 px-2">
                {activeScene?.visual_prompt}
              </p>
            </div>
          </div>
        )}

        {/* Scrim for subtitle contrast */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/45" />

        {/* Top Channel Watermark & Synthetic Disclosure */}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between text-[11px] text-slate-200/90">
          <span className="font-semibold tracking-tight">{channel.brandConfig.watermarkText}</span>
          <span className="font-mono text-[10px] text-slate-300">
            Scene {activeSceneIdx + 1}/{content.scriptData.scenes.length}
          </span>
        </div>

        {/* Center-Lower Safe-Zone Hormozi Animated Subtitles */}
        <div className="absolute left-4 right-12 bottom-24 flex flex-col items-center text-center pointer-events-none">
          <div className="flex flex-wrap justify-center gap-x-1.5 gap-y-1">
            {visibleWords.map((word, i) => {
              const globalIdx = windowStart + i;
              const isActive = globalIdx === activeWordIdx;
              return (
                <span
                  key={`${globalIdx}-${word}`}
                  className={`text-lg font-extrabold uppercase tracking-tight leading-tight drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)] transition-transform ${
                    isActive ? 'text-amber-400 scale-105' : 'text-white'
                  }`}
                >
                  {word}
                </span>
              );
            })}
          </div>
        </div>

        {/* Optional YouTube Shorts UI Safe-Zone Overlay */}
        {showSafeZone && (
          <>
            <div className="absolute right-2.5 bottom-16 flex flex-col items-center gap-3 text-white/75 pointer-events-none">
              <div className="flex flex-col items-center text-[10px]">
                <Heart className="w-5 h-5" />
                <span>8.9K</span>
              </div>
              <div className="flex flex-col items-center text-[10px]">
                <MessageSquare className="w-5 h-5" />
                <span>412</span>
              </div>
              <div className="flex flex-col items-center text-[10px]">
                <Share2 className="w-5 h-5" />
                <span>1.3K</span>
              </div>
            </div>
            <div className="absolute left-3 right-12 bottom-3 space-y-1 pointer-events-none">
              <div className="text-[11px] font-semibold text-white truncate">{channel.handle}</div>
              <div className="text-[11px] text-slate-200 line-clamp-2 leading-snug">{content.title}</div>
            </div>
          </>
        )}

        {/* Progress Bar */}
        <div className="absolute bottom-0 left-0 right-0 h-1 bg-slate-800">
          <div
            className="h-full bg-amber-400 transition-all duration-200"
            style={{ width: `${Math.min(100, (elapsedSec / totalDuration) * 100)}%` }}
          />
        </div>
      </div>

      {/* Transport Controls */}
      <div className="flex items-center justify-between gap-2 max-w-[270px] mx-auto">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            aria-label={isPlaying ? 'Pause Shorts preview' : 'Play Shorts preview'}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isPlaying ? 'Pause' : 'Play'}
          </button>
          <button
            type="button"
            onClick={() => {
              setElapsedSec(0);
              setIsPlaying(false);
            }}
            aria-label="Restart Shorts preview"
            className="p-1.5 rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setSpeakAudio((v) => !v)}
            aria-label={speakAudio ? 'Mute browser TTS voice' : 'Speak script via browser TTS'}
            className={`p-1.5 rounded-lg border transition-colors ${
              speakAudio
                ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                : 'border-slate-700 text-slate-300 hover:bg-slate-800'
            }`}
          >
            {speakAudio ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>
        </div>
        <span className="font-mono text-xs text-slate-400 tabular-nums">
          {elapsedSec.toFixed(0)}s / {totalDuration}s
        </span>
      </div>
    </div>
  );
}
