"use client";

import { useCallback, useEffect, useRef, type MutableRefObject } from "react";
import type { GlobeInteractiveLabelElement } from "@/features/main/components/globe/lib/globe.types";

type UseGlobeInteractiveLabelHoverParams = {
  globeStageRef: MutableRefObject<HTMLDivElement | null>;
  hoverReleaseHoldMs: number;
};

export function useGlobeInteractiveLabelHover({
  globeStageRef,
  hoverReleaseHoldMs,
}: UseGlobeInteractiveLabelHoverParams) {
  const pointerStateRef = useRef({
    x: 0,
    y: 0,
    isInside: false,
    hasPosition: false,
  });
  const hoveredLabelRef = useRef<{
    id: string;
    element: GlobeInteractiveLabelElement;
  } | null>(null);
  const hoveredLabelLastSeenAtRef = useRef(0);

  const clearInteractiveLabelHover = useCallback(() => {
    const current = hoveredLabelRef.current;
    if (!current) return;

    current.element.__setGlobeHovered?.(false);
    current.element.__emitGlobeHoverEnd?.();
    hoveredLabelRef.current = null;
  }, []);

  const syncInteractiveLabelHover = useCallback(
    (
      nextElement: GlobeInteractiveLabelElement | null,
      now: number,
      stage: HTMLDivElement,
    ) => {
      const current = hoveredLabelRef.current;
      const nextId = nextElement?.dataset.globeLabelId;

      if (nextElement && nextId) {
        hoveredLabelLastSeenAtRef.current = now;
        stage.style.cursor = "pointer";

        if (current && current.id === nextId) {
          if (current.element !== nextElement) {
            current.element.__setGlobeHovered?.(false);
            nextElement.__setGlobeHovered?.(true);
            hoveredLabelRef.current = {
              id: nextId,
              element: nextElement,
            };
          }
          return;
        }

        if (current) {
          current.element.__setGlobeHovered?.(false);
          current.element.__emitGlobeHoverEnd?.();
        }

        nextElement.__setGlobeHovered?.(true);
        nextElement.__emitGlobeHoverStart?.();
        hoveredLabelRef.current = {
          id: nextId,
          element: nextElement,
        };
        return;
      }

      if (!current) {
        stage.style.removeProperty("cursor");
        return;
      }

      const elapsed = now - hoveredLabelLastSeenAtRef.current;
      if (elapsed < hoverReleaseHoldMs) {
        stage.style.cursor = "pointer";
        return;
      }

      current.element.__setGlobeHovered?.(false);
      current.element.__emitGlobeHoverEnd?.();
      hoveredLabelRef.current = null;
      stage.style.removeProperty("cursor");
    },
    [hoverReleaseHoldMs],
  );

  useEffect(() => {
    const stage = globeStageRef.current;
    if (!stage) return;

    const pointerState = pointerStateRef.current;
    let rafId = 0;

    const updatePointerState = (event: PointerEvent) => {
      pointerState.x = event.clientX;
      pointerState.y = event.clientY;
      pointerState.isInside = true;
      pointerState.hasPosition = true;
    };
    const markPointerOutside = () => {
      pointerState.isInside = false;
    };
    const resolveInteractiveLabelAtPoint = (
      x: number,
      y: number,
    ): GlobeInteractiveLabelElement | null => {
      const hitElements = document.elementsFromPoint(x, y);

      for (const hitElement of hitElements) {
        if (!(hitElement instanceof HTMLElement)) continue;
        if (!stage.contains(hitElement)) continue;

        const interactiveLabel = hitElement.closest(
          '[data-globe-interactive-label="1"]',
        );
        if (
          interactiveLabel instanceof HTMLDivElement &&
          stage.contains(interactiveLabel)
        ) {
          return interactiveLabel as GlobeInteractiveLabelElement;
        }
      }

      return null;
    };
    const handleInteractiveLabelPointerDown = (event: PointerEvent) => {
      const targetLabel = resolveInteractiveLabelAtPoint(
        event.clientX,
        event.clientY,
      );
      if (!targetLabel) return;
      if (targetLabel.dataset.globeLabelKind !== "countryTopIssue") return;

      event.stopPropagation();
      event.preventDefault();
      targetLabel.__emitGlobeClick?.();
    };
    const resolveInteractiveLabelFromPointer =
      (): GlobeInteractiveLabelElement | null => {
        if (!pointerState.hasPosition) return null;

        const rect = stage.getBoundingClientRect();
        const withinStageBounds =
          pointerState.x >= rect.left &&
          pointerState.x <= rect.right &&
          pointerState.y >= rect.top &&
          pointerState.y <= rect.bottom;

        if (!pointerState.isInside && !withinStageBounds) {
          return null;
        }

        return resolveInteractiveLabelAtPoint(pointerState.x, pointerState.y);
      };
    const tick = () => {
      const nextElement = resolveInteractiveLabelFromPointer();
      syncInteractiveLabelHover(nextElement, performance.now(), stage);
      rafId = window.requestAnimationFrame(tick);
    };

    stage.addEventListener("pointerenter", updatePointerState, {
      passive: true,
    });
    stage.addEventListener("pointermove", updatePointerState, {
      passive: true,
    });
    stage.addEventListener("pointerleave", markPointerOutside, {
      passive: true,
    });
    stage.addEventListener("pointercancel", markPointerOutside, {
      passive: true,
    });
    stage.addEventListener("pointerdown", handleInteractiveLabelPointerDown, {
      capture: true,
    });
    rafId = window.requestAnimationFrame(tick);

    return () => {
      stage.removeEventListener("pointerenter", updatePointerState);
      stage.removeEventListener("pointermove", updatePointerState);
      stage.removeEventListener("pointerleave", markPointerOutside);
      stage.removeEventListener("pointercancel", markPointerOutside);
      stage.removeEventListener(
        "pointerdown",
        handleInteractiveLabelPointerDown,
        { capture: true },
      );
      window.cancelAnimationFrame(rafId);
      stage.style.removeProperty("cursor");
      clearInteractiveLabelHover();
    };
  }, [clearInteractiveLabelHover, globeStageRef, syncInteractiveLabelHover]);

  return {
    clearInteractiveLabelHover,
  };
}
