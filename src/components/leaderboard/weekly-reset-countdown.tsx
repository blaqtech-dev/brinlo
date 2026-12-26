
"use client";

import { useEffect, useState } from "react";

type TimeLeft = {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
};

function getTimeLeft(target: string): TimeLeft {
  const difference = Math.max(
    0,
    new Date(target).getTime() - Date.now()
  );

  return {
    days: Math.floor(difference / 86400000),
    hours: Math.floor((difference % 86400000) / 3600000),
    minutes: Math.floor((difference % 3600000) / 60000),
    seconds: Math.floor((difference % 60000) / 1000),
  };
}

export default function WeeklyResetCountdown({
  nextResetAt,
}: {
  nextResetAt: string;
}) {
  const [remaining, setRemaining] = useState<TimeLeft | null>(null);

  useEffect(() => {
    const updateCountdown = () => {
      const timeLeft = getTimeLeft(nextResetAt);
      setRemaining(timeLeft);

      // Refresh the leaderboard when the new week begins.
      if (
        new Date(nextResetAt).getTime() <= Date.now()
      ) {
        window.location.reload();
      }
    };

    updateCountdown();

    const interval = window.setInterval(
      updateCountdown,
      1000
    );

    return () => window.clearInterval(interval);
  }, [nextResetAt]);

  const units = [
    { label: "Days", value: remaining?.days },
    { label: "Hours", value: remaining?.hours },
    { label: "Minutes", value: remaining?.minutes },
    { label: "Seconds", value: remaining?.seconds },
  ];

  return (
    <div className="mt-6">
      <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-indigo-100">
        Time remaining this week
      </p>

      <div className="grid max-w-sm grid-cols-4 gap-2">
        {units.map((unit) => (
          <div
            key={unit.label}
            className="rounded-xl border border-white/15 bg-white/10 px-2 py-3 text-center"
          >
            <p className="text-xl font-bold tabular-nums sm:text-2xl">
              {unit.value === undefined
                ? "--"
                : String(unit.value).padStart(2, "0")}
            </p>

            <p className="mt-1 text-[10px] font-medium uppercase tracking-wider text-indigo-100">
              {unit.label}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
