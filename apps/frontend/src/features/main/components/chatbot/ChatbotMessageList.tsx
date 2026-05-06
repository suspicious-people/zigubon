"use client";

import { Bot, User } from "lucide-react";
import { Button } from "@/components/ui/action/button";
import { cn } from "@/lib/utils";
import type {
  ChatAction,
  ChatMessage,
} from "@/features/main/components/chatbot/chatbot.types";

type ChatbotMessageListProps = {
  messages: ChatMessage[];
  onActionClick: (action: ChatAction) => void;
  messageListRef: React.RefObject<HTMLDivElement | null>;
};

export function ChatbotMessageList({
  messages,
  onActionClick,
  messageListRef,
}: ChatbotMessageListProps) {
  return (
    <div
      ref={messageListRef}
      className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-4"
    >
      {messages.map((message) => (
        <article
          key={message.id}
          className={cn(
            "flex gap-3",
            message.role === "user" ? "justify-end" : "justify-start",
          )}
        >
          {message.role === "bot" ? (
            <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-2xl bg-sky-400/15 text-sky-100">
              <Bot className="h-4 w-4" />
            </div>
          ) : null}

          <div
            className={cn(
              "max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-6 shadow-[0_12px_30px_rgba(2,6,23,0.18)]",
              message.role === "user"
                ? "rounded-tr-md bg-sky-500 text-white"
                : "rounded-tl-md border border-white/10 bg-white/7 text-white/90",
            )}
          >
            {message.status === "typing" ? (
              <div
                className="flex h-6 items-center gap-1.5"
                role="status"
                aria-label="챗봇 응답 작성 중"
              >
                {[0, 1, 2].map((dot) => (
                  <span
                    key={dot}
                    className="h-2 w-2 animate-pulse rounded-full bg-white/70"
                    style={{ animationDelay: `${dot * 140}ms` }}
                  />
                ))}
              </div>
            ) : (
              <p className="whitespace-pre-wrap break-words">{message.text}</p>
            )}
            {message.actions?.length ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {message.actions.map((action, index) => (
                  <Button
                    key={`${message.id}-${action.kind}-${action.label}-${index}`}
                    type="button"
                    variant="outline"
                    size="sm"
                    className="border-sky-300/20 bg-sky-400/10 text-xs text-sky-50 hover:bg-sky-400/20"
                    onClick={() => onActionClick(action)}
                  >
                    {action.label}
                  </Button>
                ))}
              </div>
            ) : null}
          </div>

          {message.role === "user" ? (
            <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-white/85">
              <User className="h-4 w-4" />
            </div>
          ) : null}
        </article>
      ))}
    </div>
  );
}
