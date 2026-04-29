import { useCallback, useEffect, useRef, type MutableRefObject } from "react";

export function useGlobeStagePointer(
  globeStageRef: MutableRefObject<HTMLDivElement | null>,
) {
  const stagePointerRef = useRef({
    x: 0,
    y: 0,
    hasPosition: false,
  });

  useEffect(() => {
    const stage = globeStageRef.current;
    if (!stage) return;

    const updatePointerPosition = (event: PointerEvent) => {
      stagePointerRef.current = {
        x: event.clientX,
        y: event.clientY,
        hasPosition: true,
      };
    };
    const clearPointerPosition = () => {
      stagePointerRef.current.hasPosition = false;
    };

    stage.addEventListener("pointerenter", updatePointerPosition, {
      passive: true,
    });
    stage.addEventListener("pointermove", updatePointerPosition, {
      passive: true,
    });
    stage.addEventListener("pointerleave", clearPointerPosition, {
      passive: true,
    });
    stage.addEventListener("pointercancel", clearPointerPosition, {
      passive: true,
    });

    return () => {
      stage.removeEventListener("pointerenter", updatePointerPosition);
      stage.removeEventListener("pointermove", updatePointerPosition);
      stage.removeEventListener("pointerleave", clearPointerPosition);
      stage.removeEventListener("pointercancel", clearPointerPosition);
    };
  }, [globeStageRef]);

  return useCallback(() => {
    const stage = globeStageRef.current;
    if (!stage) return null;

    const stageRect = stage.getBoundingClientRect();
    const pointer = stagePointerRef.current;
    const targetX =
      pointer.hasPosition &&
      pointer.x >= stageRect.left &&
      pointer.x <= stageRect.right
        ? pointer.x
        : stageRect.left + stageRect.width / 2;
    const targetY =
      pointer.hasPosition &&
      pointer.y >= stageRect.top &&
      pointer.y <= stageRect.bottom
        ? pointer.y
        : stageRect.top + stageRect.height / 2;

    const issueLabels = Array.from(
      stage.querySelectorAll<HTMLElement>(
        '[data-globe-label-kind="issue"][data-globe-issue-id]',
      ),
    );
    let nearestIssueId: string | null = null;
    let nearestDistance = Number.POSITIVE_INFINITY;

    for (const label of issueLabels) {
      const issueId = label.dataset.globeIssueId;
      if (!issueId) continue;

      const rect = label.getBoundingClientRect();
      const labelCenterX = rect.left + rect.width / 2;
      const labelCenterY = rect.top + rect.height / 2;
      const distance =
        (labelCenterX - targetX) ** 2 + (labelCenterY - targetY) ** 2;

      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearestIssueId = issueId;
      }
    }

    return nearestIssueId;
  }, [globeStageRef]);
}
