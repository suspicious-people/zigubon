import type { ReactNode } from "react";

type GlobalModalHostProps = {
  children: ReactNode;
};

export default function GlobalModalHost({ children }: GlobalModalHostProps) {
  return <div className="pointer-events-auto">{children}</div>;
}
