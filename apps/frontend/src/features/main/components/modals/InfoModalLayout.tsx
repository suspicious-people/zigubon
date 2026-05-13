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
  variant?: "default" | "weather";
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
            : undefined
        }
        className={cn(
          isWeatherVariant
            ? "top-4 right-4 left-auto max-h-[calc(100vh-2rem)] translate-x-0 translate-y-0 gap-0 overflow-hidden p-0 transition-[width,max-height,box-shadow] duration-300 ease-out sm:top-5 sm:right-6 sm:max-w-none"
            : "max-h-[calc(100vh-1.5rem)] gap-0 overflow-hidden p-0",
          modalSurfaceMutedClassName,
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
            : undefined
        }
      >
        <DialogHeader
          className={cn(
            isWeatherVariant
              ? "text-left"
              : "px-4 py-3 text-left sm:px-6 sm:py-4",
            modalHeaderDividerClassName,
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
                    : "text-xl font-semibold tracking-tight text-card-foreground sm:text-2xl"
                }
              >
                {title}
              </DialogTitle>
              {description ? (
                <DialogDescription
                  className={
                    isWeatherVariant
                      ? cn("text-xs leading-relaxed", modalSubtleTextClassName)
                      : cn("text-sm", modalSubtleTextClassName)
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
              <DialogClose className={cn("p-2", modalIconButtonClassName)}>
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
          <div className="themed-scrollbar max-h-[calc(100vh-11rem)] overflow-y-auto px-4 py-4 sm:max-h-[calc(100vh-13rem)] sm:px-6 sm:py-5">
            {children}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
