"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Maximize2, Minus, X } from "lucide-react";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/overlay/dialog";
import { surfaceSize } from "@/lib/surface-size";
import { cn } from "@/lib/utils";
import {
  modalHeaderDividerClassName,
  modalIconButtonClassName,
  modalSurfaceMutedClassName,
  modalSubtleTextClassName,
} from "@/components/ui/overlay/modal-styles";

type InfoModalLayoutProps = {
  open: boolean;
  title: string;
  description?: string;
  children: ReactNode;
  onOpenChange: (open: boolean) => void;
  variant?: "default" | "fresh" | "weather";
  bodyScrollable?: boolean;
};

export function InfoModalLayout({
  open,
  title,
  description,
  children,
  onOpenChange,
  variant = "default",
  bodyScrollable = true,
}: InfoModalLayoutProps) {
  const isWeatherVariant = variant === "weather";
  const isFreshVariant = variant === "fresh";
  const [isMinimized, setIsMinimized] = useState(false);

  useEffect(() => {
    if (!open) {
      setIsMinimized(false);
    }
  }, [open]);

  return (
    <Dialog open={open} modal={!isWeatherVariant} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        onInteractOutside={(event) => {
          if (isWeatherVariant) {
            event.preventDefault();
          }
        }}
        overlayClassName={
          isWeatherVariant
            ? isMinimized
              ? "pointer-events-none bg-transparent transition-colors duration-300"
              : "bg-black/20 transition-colors duration-300"
            : "bg-slate-950/24 backdrop-blur-[1.5px]"
        }
        className={cn(
          isWeatherVariant
            ? "top-4 right-4 left-auto max-h-[calc(100vh-2rem)] translate-x-0 translate-y-0 gap-0 overflow-hidden p-0 transition-[width,max-height,box-shadow] duration-300 ease-out sm:top-5 sm:right-6 sm:max-w-none"
            : "max-h-[calc(100vh-1.5rem)] gap-0 overflow-hidden p-0",
          isFreshVariant
            ? "rounded-[1.65rem] border border-transparent bg-slate-950/[0.34] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_28px_90px_rgba(2,8,23,0.42),0_0_48px_rgba(103,232,249,0.14)] ring-1 ring-white/12 backdrop-blur-2xl"
            : modalSurfaceMutedClassName,
          !isWeatherVariant && surfaceSize.modalLg,
          isWeatherVariant &&
            (isMinimized
              ? "!w-max !max-w-[calc(100vw-1rem)]"
              : "w-[min(38rem,calc(100%-1rem))]"),
        )}
        style={
          isWeatherVariant && isMinimized
            ? {
                width: "fit-content",
                maxWidth: "calc(100vw - 1rem)",
              }
            : isFreshVariant
              ? {
                  backgroundImage:
                    "radial-gradient(circle at 0% 0%, rgba(255,255,255,0.18), rgba(255,255,255,0.08) 18%, transparent 42%)",
                }
              : undefined
        }
      >
        <DialogHeader
          className={cn(
            isWeatherVariant
              ? "text-left"
              : "px-4 py-3 text-left sm:px-6 sm:py-4",
            isFreshVariant
              ? "border-b border-transparent bg-white/[0.04]"
              : modalHeaderDividerClassName,
            isWeatherVariant && (isMinimized ? "px-3 py-2" : "px-4 py-3"),
          )}
        >
          <div
            className={cn(
              "flex",
              isWeatherVariant && isMinimized
                ? "items-center justify-start gap-4"
                : "items-start justify-between gap-3",
            )}
          >
            <div
              className={cn(
                isWeatherVariant ? "space-y-0.5" : "space-y-1",
                isWeatherVariant && isMinimized && "whitespace-nowrap",
              )}
            >
              <DialogTitle
                className={
                  isWeatherVariant
                    ? cn(
                        "text-base font-semibold tracking-tight text-card-foreground",
                        isMinimized && "leading-none",
                      )
                    : cn(
                        isFreshVariant
                          ? "text-lg font-bold tracking-tight sm:text-xl"
                          : "text-xl font-semibold tracking-tight sm:text-2xl",
                        isFreshVariant
                          ? "text-white drop-shadow-[0_0_14px_rgba(255,255,255,0.12)]"
                          : "text-card-foreground",
                      )
                }
              >
                {title}
              </DialogTitle>
              {description ? (
                <DialogDescription
                  className={
                    isWeatherVariant
                      ? cn("text-xs leading-relaxed", modalSubtleTextClassName)
                      : cn(
                          "text-sm",
                          isFreshVariant
                            ? "text-white/64"
                            : modalSubtleTextClassName,
                        )
                  }
                >
                  {description}
                </DialogDescription>
              ) : null}
            </div>
            <div
              className={cn(
                "flex shrink-0 items-center",
                isWeatherVariant && isMinimized ? "gap-1" : "gap-2",
              )}
            >
              {isWeatherVariant ? (
                <button
                  type="button"
                  onClick={() => setIsMinimized((current) => !current)}
                  className={cn("p-2", modalIconButtonClassName)}
                  aria-label={
                    isMinimized ? "날씨 정보 펼치기" : "날씨 정보 최소화"
                  }
                >
                  {isMinimized ? (
                    <Maximize2 className="h-4 w-4" />
                  ) : (
                    <Minus className="h-4 w-4" />
                  )}
                </button>
              ) : null}
              <DialogClose
                className={cn(
                  "p-2",
                  isFreshVariant
                    ? "inline-flex items-center justify-center text-cyan-50/72 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200/45"
                    : modalIconButtonClassName,
                )}
              >
                <X className="h-4 w-4" />
                <span className="sr-only">닫기</span>
              </DialogClose>
            </div>
          </div>
        </DialogHeader>
        {isWeatherVariant ? (
          <div
            aria-hidden={isMinimized}
            inert={isMinimized ? true : undefined}
            className={cn(
              "grid overflow-hidden transition-[grid-template-rows,opacity] duration-300 ease-out",
              isMinimized
                ? "w-0 grid-rows-[0fr] opacity-0"
                : "w-full grid-rows-[1fr] opacity-100",
            )}
          >
            <div className="min-h-0 overflow-hidden">
              <div
                className={cn(
                  "themed-scrollbar max-h-[calc(100vh-7.5rem)] px-4 transition-[padding] duration-300 ease-out",
                  bodyScrollable ? "overflow-y-auto" : "overflow-hidden",
                  isMinimized ? "py-0" : "py-4",
                )}
              >
                {children}
              </div>
            </div>
          </div>
        ) : (
          <div
            className={cn(
              "max-h-[calc(100vh-11rem)] overflow-y-auto px-4 py-4 sm:max-h-[calc(100vh-13rem)] sm:px-6 sm:py-5",
              !isFreshVariant && "themed-scrollbar",
              isFreshVariant &&
                "bg-slate-950/[0.08] [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
            )}
          >
            {children}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
