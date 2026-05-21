type IssueFreshnessInput = {
  firstDetectedAt?: string | null;
  lastDetectedAt?: string | null;
};

export type IssueFreshnessMeta = {
  isNew: boolean;
  label: string | null;
  title: string | null;
};

const HOUR_MS = 60 * 60 * 1000;

function parseTime(value: string | null | undefined) {
  if (!value) return null;

  const time = new Date(value).getTime();
  return Number.isNaN(time) ? null : time;
}

function formatDurationLabel(durationMs: number) {
  const hours = Math.max(1, Math.round(durationMs / HOUR_MS));

  if (hours < 24) {
    return `${hours}시간째🔥`;
  }

  const days = Math.max(1, Math.round(hours / 24));
  return `${days}일🔥`;
}

export function getIssueFreshnessMeta(
  item: IssueFreshnessInput,
  _referenceIso?: string | null,
): IssueFreshnessMeta {
  const firstDetectedTime = parseTime(item.firstDetectedAt);
  const lastDetectedTime = parseTime(item.lastDetectedAt);
  if (firstDetectedTime === null || lastDetectedTime === null) {
    return {
      isNew: false,
      label: null,
      title: null,
    };
  }

  const durationMs = Math.max(0, lastDetectedTime - firstDetectedTime);
  const isNew = firstDetectedTime === lastDetectedTime;
  const label = isNew ? "NEW" : formatDurationLabel(durationMs);

  return {
    isNew,
    label,
    title: isNew ? "이번 수집에서 처음 감지된 이슈" : label,
  };
}
