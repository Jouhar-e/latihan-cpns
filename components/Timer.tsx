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
      className="timer"
      aria-live="polite"
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "0.5rem",
        padding: "0.55rem 0.9rem",
        borderRadius: 10,
        border: "1px solid",
        borderColor: danger ? "#fecaca" : warning ? "#fde68a" : "#bfdbfe",
        background: danger ? "#fef2f2" : warning ? "#fffbeb" : "#eff6ff",
        color: danger ? "#b91c1c" : warning ? "#b45309" : "#0b4f8a",
        fontWeight: 800,
        fontVariantNumeric: "tabular-nums",
        minWidth: 120,
        justifyContent: "center",
      }}
    >
      <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.04em" }}>
        SISA WAKTU
      </span>
      <span style={{ fontSize: 22, lineHeight: 1 }}>{formatRemaining(remainingMs)}</span>
    </div>
  );
}
