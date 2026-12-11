import { useState, useEffect, useRef, FC } from 'react';

export interface AnimatedNumberProps {
  value: number;
  durationMs?: number;
}

const AnimatedNumber: FC<AnimatedNumberProps> = ({ value, durationMs = 450 }) => {
  const [displayValue, setDisplayValue] = useState<number>(value);
  const fromRef = useRef<number>(value);

  useEffect(() => {
    const startVal = fromRef.current;
    if (startVal === value) return;

    let rafId = 0;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = Math.round(startVal + (value - startVal) * eased);
      setDisplayValue(current);

      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        fromRef.current = value;
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      fromRef.current = value;
    };
  }, [value, durationMs]);

  return <>{displayValue}</>;
};

export default AnimatedNumber;
