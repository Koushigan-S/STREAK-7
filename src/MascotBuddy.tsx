import { useState, useMemo, useRef, useEffect, FC } from 'react';
import { Flame, Shield, Sparkles, Moon } from 'lucide-react';
import GlowCard from './GlowCard';
import { getCreatureImage } from './themeUtils';
import { playTapSound } from './soundEffects';
import './MascotBuddy.css';

export type MascotMood = 'sleepy' | 'nudging' | 'cheering' | 'on-fire' | 'shielded';

export interface MascotBuddyProps {
  userName?: string;
  progressPercent: number;
  currentStreak: number;
  streakFreezes: number;
  totalItems: number;
  completedItems: number;
}

const MascotBuddy: FC<MascotBuddyProps> = ({
  userName,
  progressPercent,
  currentStreak,
  streakFreezes,
  totalItems,
  completedItems,
}) => {
  const [quipIndex, setQuipIndex] = useState<number>(0);
  const [isPoked, setIsPoked] = useState<boolean>(false);
  const pokeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (pokeTimerRef.current) clearTimeout(pokeTimerRef.current);
    };
  }, []);

  const mood: MascotMood = useMemo(() => {
    if (totalItems > 0 && progressPercent === 100) return 'on-fire';
    if (progressPercent >= 50) return 'cheering';
    if (streakFreezes > 0 && progressPercent === 0 && totalItems > 0) return 'shielded';
    if (totalItems === 0) return 'sleepy';
    return 'nudging';
  }, [progressPercent, streakFreezes, totalItems]);

  const quips = useMemo(() => {
    const name = userName?.trim() || 'Streak Builder';
    const remaining = Math.max(0, totalItems - completedItems);

    switch (mood) {
      case 'on-fire':
        return [
          `Daily goal crushed, ${name}! Your flame is unstoppable!`,
          `100% locked in! ${currentStreak > 0 ? `${currentStreak} days strong and counting.` : 'Streak ignited!'}`,
          `Zero items left today. Take a bow and rest easy!`,
        ];
      case 'cheering':
        return [
          `Halfway there, ${name}! Only ${remaining} ${remaining === 1 ? 'item' : 'items'} left to lock in today.`,
          `Momentum looks great—keep pushing for that 100% flame!`,
          `You're at ${progressPercent}%! Finish strong today.`,
        ];
      case 'shielded':
        return [
          `Your Streak Freeze is ready, ${name}—but let's earn today's flame anyway!`,
          `${remaining} ${remaining === 1 ? 'item' : 'items'} waiting. Save that freeze for a rainy day!`,
          `One quick check-off gets the streak rolling.`,
        ];
      case 'sleepy':
        return [
          `Add a habit or task below to spark today's streak, ${name}!`,
          `Every 7-day legend starts with a single daily habit.`,
          `Tap "Add Tasks" or load starter habits to wake up your flame!`,
        ];
      case 'nudging':
      default:
        return [
          `Let's knock out 1 habit to keep your ${currentStreak}d streak alive, ${name}!`,
          `${remaining} ${remaining === 1 ? 'step' : 'steps'} to go today. Small wins compound fast!`,
          `Ready when you are—tap any task or habit to build momentum.`,
        ];
    }
  }, [mood, userName, totalItems, completedItems, currentStreak, progressPercent]);

  const moodLabel = useMemo(() => {
    switch (mood) {
      case 'on-fire':
        return 'On Fire';
      case 'cheering':
        return 'Cheering You On';
      case 'shielded':
        return 'Freeze Armed';
      case 'sleepy':
        return 'Warming Up';
      case 'nudging':
      default:
        return 'Daily Nudge';
    }
  }, [mood]);

  const handlePokeMascot = () => {
    playTapSound();
    setQuipIndex((prev) => (prev + 1) % quips.length);
    setIsPoked(true);
    if (pokeTimerRef.current) clearTimeout(pokeTimerRef.current);
    pokeTimerRef.current = setTimeout(() => setIsPoked(false), 450);
  };

  const renderMoodIcon = () => {
    switch (mood) {
      case 'on-fire':
        return <Flame size={13} />;
      case 'shielded':
        return <Shield size={13} />;
      case 'sleepy':
        return <Moon size={13} />;
      default:
        return <Sparkles size={13} />;
    }
  };

  return (
    <GlowCard className="mascot-buddy-card">
      <div className="mascot-buddy-inner">
        <button
          type="button"
          className={`mascot-avatar-btn mood-${mood} ${isPoked ? 'is-poked' : ''}`}
          onClick={handlePokeMascot}
          aria-label="Interact with Streak 7 mascot"
          title="Tap for a tip"
        >
          <img
            src={getCreatureImage()}
            alt="Streak 7 Mascot"
            className="mascot-avatar-img"
          />
          <span className="mascot-mood-badge">{renderMoodIcon()}</span>
        </button>

        <div className={`mascot-speech-bubble mood-${mood}`}>
          <div className="mascot-speech-header">
            <span className="mascot-mood-tag">{moodLabel}</span>
            <span className="mascot-tap-hint">Tap mascot for more</span>
          </div>
          <p className="mascot-speech-text">{quips[quipIndex % quips.length]}</p>
        </div>
      </div>
    </GlowCard>
  );
};

export default MascotBuddy;
