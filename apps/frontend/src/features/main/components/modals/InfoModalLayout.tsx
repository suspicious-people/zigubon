"use client";

import type { ReactNode } from "react";
import { X } from "lucide-react";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/overlay/dialog";

type InfoModalLayoutProps = {
  open: boolean;
  title: string;
  description?: string;
  children: ReactNode;
  onOpenChange: (open: boolean) => void;
};

export function InfoModalLayout({
  open,
  title,
  description,
  children,
  onOpenChange,
}: InfoModalLayoutProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="w-[min(56rem,calc(100%-1.5rem))] max-h-[calc(100vh-1.5rem)] gap-0 overflow-hidden border border-white/20 bg-[#0d1a2f]/95 p-0 text-white shadow-[0_28px_90px_rgba(2,8,22,0.72)] backdrop-blur-xl"
      >
        <DialogHeader className="border-b border-white/10 px-4 py-3 text-left sm:px-6 sm:py-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <DialogTitle className="text-xl font-semibold tracking-tight text-white sm:text-2xl">
                {title}
              </DialogTitle>
              {description ? (
                <DialogDescription className="text-sm text-white/70">
                  {description}
                </DialogDescription>
              ) : null}
            </div>
            <DialogClose className="rounded-full border border-white/15 bg-white/5 p-2 text-white/80 transition-colors hover:bg-white/15 hover:text-white">
              <X className="h-4 w-4" />
              <span className="sr-only">닫기</span>
            </DialogClose>
          </div>
        </DialogHeader>
        <div className="max-h-[calc(100vh-11rem)] overflow-y-auto px-4 py-4 sm:max-h-[calc(100vh-13rem)] sm:px-6 sm:py-5">
          {children}
        </div>
      </DialogContent>
    </Dialog>
  );
}
