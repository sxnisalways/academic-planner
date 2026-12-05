import { useEffect, useMemo, useState } from 'react';
import {
  getBangkokNowParts,
  getWeekRangeMondayFirst,
  type BangkokNowParts,
  type WeekRangeInfo,
} from '@/utils';

export interface BangkokClockState {
  now: BangkokNowParts;
  week: WeekRangeInfo;
}

export function useBangkokClock(): BangkokClockState {
  const [now, setNow] = useState<BangkokNowParts>(() => getBangkokNowParts());

  useEffect(() => {
    const syncClock = () => {
      const next = getBangkokNowParts();
      setNow((prev) =>
        prev.isoDate === next.isoDate && prev.hour === next.hour ? prev : next,
      );
    };

    const intervalId = window.setInterval(syncClock, 60_000);
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        syncClock();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  const week = useMemo(
    () => getWeekRangeMondayFirst(now.isoDate, now.isoDate),
    [now.isoDate],
  );

  return { now, week };
}
