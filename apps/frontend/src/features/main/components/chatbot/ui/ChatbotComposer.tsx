"use client";

import type { RefObject } from "react";
import { SendHorizonal } from "lucide-react";
import { Button } from "@/components/ui/action/button";
import { Textarea } from "@/components/ui/form/textarea";
import {
  chatComposerClassName,
  chatInputClassName,
  chatSubtleTextClassName,
} from "@/features/main/components/chatbot/chatbot-panel-styles";
import { CHATBOT_INPUT_MAX_LENGTH } from "@/features/main/components/chatbot/core/chatbot.input-guard";
import { cn } from "@/lib/utils";

type ChatbotComposerProps = {
  inputRef?: RefObject<HTMLTextAreaElement | null>;
  input: string;
  onInputChange: (value: string) => void;
  onSubmit: () => void;
  disabled?: boolean;
};

export function ChatbotComposer({
  inputRef,
  input,
  onInputChange,
  onSubmit,
  disabled = false,
}: ChatbotComposerProps) {
  return (
    <div className={cn("px-4 py-4", chatComposerClassName)}>
      <label htmlFor="main-chatbot-input" className="sr-only">
        챗봇 입력
      </label>
      <div className="flex items-end gap-3">
        <Textarea
          ref={inputRef}
          id="main-chatbot-input"
          value={input}
          maxLength={CHATBOT_INPUT_MAX_LENGTH}
          onChange={(event) =>
            onInputChange(event.target.value.slice(0, CHATBOT_INPUT_MAX_LENGTH))
          }
          onKeyDown={(event) => {
            if (!disabled && event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              onSubmit();
            }
          }}
          rows={1}
          placeholder="국가별 이슈나 날씨를 물어보세요."
          className={cn(
            "min-h-12 resize-none px-4 py-3 text-sm",
            chatInputClassName,
          )}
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
      <p className={cn("mt-2 text-xs", chatSubtleTextClassName)}>
        Enter로 전송하고 Shift + Enter로 줄바꿈할 수 있어요. {input.length}/
        {CHATBOT_INPUT_MAX_LENGTH}
      </p>
    </div>
  );
}
