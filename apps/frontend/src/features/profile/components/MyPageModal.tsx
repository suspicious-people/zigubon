"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/overlay/dialog";
import type { UserRole } from "@/store/auth-store";

type MyPageModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string | null;
  userRole: UserRole | null;
};

export function MyPageModal({
  open,
  onOpenChange,
  userId,
  userRole,
}: MyPageModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl border border-white/20 bg-[#0d1a2f]/95 p-0 text-white shadow-[0_28px_90px_rgba(2,8,22,0.72)] backdrop-blur-xl">
        <DialogHeader className="px-8 pb-3 pt-8 text-left">
          <DialogTitle className="text-3xl font-semibold tracking-tight text-white">
            My Page
          </DialogTitle>
          <DialogDescription className="text-base text-white/70">
            내 계정 상태와 개인화 설정을 확인할 수 있어요.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 px-8 pb-6 pt-3 text-sm md:grid-cols-2">
          <div className="rounded-xl border border-white/10 bg-white/5 p-5">
            <p className="text-white/60">userId</p>
            <p className="mt-1 text-base font-medium text-white">
              {userId ?? "-"}
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 p-5">
            <p className="text-white/60">userRole</p>
            <p className="mt-1 text-base font-medium text-white">
              {userRole ?? "USER"}
            </p>
          </div>
          <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.03] p-5 md:col-span-2">
            <p className="text-base font-medium text-white">
              개인화 화면 준비 중
            </p>
            <p className="mt-1 text-sm text-white/60">
              관심사/영향도 기반 추천 이슈를 표시합니다.
            </p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
