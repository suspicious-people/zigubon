export const surfaceSize = {
  modalSm: "w-[360px] max-w-[calc(100vw-32px)]",
  modalMd: "w-[520px] max-w-[calc(100vw-32px)]",
  modalLg: "w-[720px] max-w-[calc(100vw-32px)]",
  modalXl: "w-[960px] max-w-[calc(100vw-32px)]",
  chatPanel:
    "w-[min(384px,calc(100vw-5.125rem))] sm:w-[384px] sm:max-w-[calc(100vw-32px)]",
} as const;

export const surfaceWidth = {
  rightInspector: "clamp(672px,43.2vw,864px)",
} as const;
