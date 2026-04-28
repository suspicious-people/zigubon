"use client";

import { SendHorizonal } from "lucide-react";
import { Button } from "@/components/ui/action/button";
import { Textarea } from "@/components/ui/form/textarea";

type ChatbotComposerProps = {
  input: string;
  onInputChange: (value: string) => void;
  onSubmit: () => void;
  disabled?: boolean;
};

export function ChatbotComposer({
  input,
  onInputChange,
  onSubmit,
  disabled = false,
}: ChatbotComposerProps) {
  return (
    <div className="border-t border-white/10 bg-slate-950/85 px-4 py-4">
      <label htmlFor="main-chatbot-input" className="sr-only">
        챗봇 입력
      </label>
      <div className="flex items-end gap-3">
        <Textarea
          id="main-chatbot-input"
          value={input}
          disabled={disabled}
          onChange={(event) => onInputChange(event.target.value)}
          onKeyDown={(event) => {
            if (!disabled && event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              onSubmit();
            }
          }}
          rows={1}
          placeholder="궁금한 내용을 입력해 주세요."
          className="min-h-12 resize-none rounded-2xl border-white/12 bg-white/6 px-4 py-3 text-sm text-white placeholder:text-white/40"
        />
        <Button
          type="button"
          size="icon"
          onClick={onSubmit}
          disabled={disabled || !input.trim()}
          className="h-12 w-12 rounded-2xl"
          aria-label="메시지 전송"
        >
          <SendHorizonal className="h-4 w-4" />
        </Button>
      </div>
      <p className="mt-2 text-xs text-white/45">
        `Enter`로 전송하고 `Shift + Enter`로 줄바꿈할 수 있어요.
      </p>
    </div>
  );
}
