"use client";

import { useEffect, useRef, useState } from "react";

interface TimerProps {
  endTimestamp: number;
  onExpire: () => void;
}

function formatRemaining(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const mm = String(minutes + hours * 60).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");
  return `${mm}:${ss}`;
}

export default function Timer({ endTimestamp, onExpire }: TimerProps) {
  const [remainingMs, setRemainingMs] = useState<number>(() =>
    Math.max(0, endTimestamp - Date.now()),
  );
  const firedRef = useRef(false);

  useEffect(() => {
    const tick = () => {
      const left = Math.max(0, endTimestamp - Date.now());
      setRemainingMs(left);
      if (left === 0 && !firedRef.current) {
        firedRef.current = true;
        onExpire();
      }
    };

    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [endTimestamp, onExpire]);

  const danger = remainingMs <= 5 * 60 * 1000;
  const warning = remainingMs <= 15 * 60 * 1000 && !danger;

  return (
    <div
      className={[
        "inline-flex h-11 items-center gap-2 rounded-lg border px-2 sm:px-3",
        danger
          ? "bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]"
          : warning
            ? "bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]"
            : "bg-[#EBF3FA] border-[#DCE4EC] text-[#0F4C81]",
      ].join(" ")}
      aria-live="polite"
      aria-label={`Sisa waktu ${formatRemaining(remainingMs)}`}
    >
      <span className="hidden sm:inline text-[10px] font-semibold tracking-wider uppercase">Sisa</span>
      <span className="num font-semibold text-sm sm:text-base tabular-nums">
        {formatRemaining(remainingMs)}
      </span>
    </div>
  );
}
