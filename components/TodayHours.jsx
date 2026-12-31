'use client';

import { useEffect, useState } from 'react';
import { todayHours } from '@/lib/today-hours';

/** rule: todayHours (contact page) or headerHours (header), both in lib/today-hours.js. */
export function useTodayHours(rule = todayHours) {
  const [t, setT] = useState(null);
  useEffect(() => {
    const tick = () => setT(rule());
    tick();
    const id = setInterval(tick, 60_000);
    return () => clearInterval(id);
  }, [rule]);
  return t;
}

/**
 * Today's hours in one line. Nothing on the server (the page is cached, a baked-in "Open now" would
 * go stale), so the fixed min height keeps the card from jumping when the line arrives.
 */
export default function TodayHours({ className = '' }) {
  const t = useTodayHours();
  return (
    <p className={`min-h-[3rem] ${className}`} data-today-hours>
      {t && (
        <>
          <span className={`block font-semibold ${t.state === 'Open now' ? 'text-emerald-700' : 'text-slate-900'}`}>{t.state}</span>
          <span className="block text-slate-700">{t.line}</span>
        </>
      )}
    </p>
  );
}
