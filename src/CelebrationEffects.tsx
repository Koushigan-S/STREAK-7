import { FC } from 'react';
import { Flame, Sparkles } from 'lucide-react';
import { getCreatureImage } from './themeUtils';
import './CelebrationEffects.css';

export interface XpBurst {
  id: number;
  x: number;
  y: number;
  amount: number;
}

export const XpBurstLayer: FC<{ bursts: XpBurst[] }> = ({ bursts }) => {
  if (bursts.length === 0) return null;
  return (
    <div className="xp-burst-layer" aria-hidden="true">
      {bursts.map((b) => (
        <div key={b.id} className="xp-burst-item" style={{ left: b.x, top: b.y }}>
          <span className="xp-float-pill">
            <Sparkles size={13} /> +{b.amount} XP
          </span>
          <span className="xp-spark" />
          <span className="xp-spark" />
          <span className="xp-spark" />
          <span className="xp-spark" />
          <span className="xp-spark" />
        </div>
      ))}
    </div>
  );
};

export interface DayCompleteModalProps {
  isOpen: boolean;
  currentStreak: number;
  onClose: () => void;
}

export const DayCompleteModal: FC<DayCompleteModalProps> = ({ isOpen, currentStreak, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="day-complete-overlay" role="dialog" aria-modal="true" aria-labelledby="day-complete-title">
      <div className="day-complete-modal">
        <img src={getCreatureImage()} alt="Celebrating Streak 7 Mascot" className="day-complete-mascot" />
        <div className="day-complete-badge">
          <Sparkles size={14} /> 100% Daily Goal
        </div>
        <h2 id="day-complete-title" className="day-complete-title">
          Day Complete!
        </h2>
        <p className="day-complete-subtitle">
          Every habit and task for today is locked in. Keep that momentum burning!
        </p>
        <div className="day-complete-streak-box">
          <Flame size={22} color="var(--color-primary)" />
          <span>Active Streak:</span>
          <span className="day-complete-streak-num">{currentStreak}d</span>
        </div>
        <button type="button" className="day-complete-continue-btn" onClick={onClose}>
          Continue
        </button>
      </div>
    </div>
  );
};
