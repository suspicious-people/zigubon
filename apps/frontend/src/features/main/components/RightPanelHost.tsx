import type { ReactNode } from "react";

type RightPanelHostProps = {
  children: ReactNode;
};

export default function RightPanelHost({ children }: RightPanelHostProps) {
  return (
    <aside className="absolute right-0 top-[73px] bottom-0 z-40 w-[360px] border-l border-white/10 bg-[#0d1a2f]/88 p-4 backdrop-blur-md hidden lg:block">
      {children}
    </aside>
  );
}
