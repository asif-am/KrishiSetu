import { useRef, useState } from "react";

/**
 * Touch pull-to-refresh hook for scrollable mobile viewports.
 */
export function usePullToRefresh(onRefresh: () => Promise<void>) {
  const [pullDistance, setPullDistance] = useState(0);
  const [isPullRefreshing, setIsPullRefreshing] = useState(false);
  const pullDistanceRef = useRef(0);
  const pullStartYRef = useRef<number | null>(null);
  const scrollContainerRef = useRef<HTMLElement>(null);

  const updatePull = (next: number) => {
    if (pullDistanceRef.current !== next) {
      pullDistanceRef.current = next;
      setPullDistance(next);
    }
  };

  const onTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    if ((scrollContainerRef.current?.scrollTop ?? 0) <= 0 && !isPullRefreshing && e.touches.length === 1) {
      pullStartYRef.current = e.touches[0].clientY;
    } else {
      pullStartYRef.current = null;
    }
  };

  const onTouchMove = (e: React.TouchEvent<HTMLElement>) => {
    if (pullStartYRef.current === null || (scrollContainerRef.current?.scrollTop ?? 0) > 0) return;
    const delta = e.touches[0].clientY - pullStartYRef.current;
    updatePull(delta > 0 ? Math.min(72, Math.round(delta * 0.45)) : 0);
  };

  const onTouchEnd = () => {
    if (pullDistanceRef.current >= 52 && !isPullRefreshing) {
      setIsPullRefreshing(true);
      updatePull(44);
      void onRefresh().finally(() => {
        setIsPullRefreshing(false);
        updatePull(0);
      });
    } else {
      updatePull(0);
    }
    pullStartYRef.current = null;
  };

  return {
    scrollContainerRef,
    pullDistance,
    isPullRefreshing,
    touchHandlers: { onTouchStart, onTouchMove, onTouchEnd },
  };
}
