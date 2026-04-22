import { Container } from "@/components/common/Container";
import { cn } from "@/lib/utils";

type AppPageLayoutProps = {
  children: React.ReactNode;
  className?: string;
  containerClassName?: string;
};

export function AppPageLayout({
  children,
  className,
  containerClassName,
}: AppPageLayoutProps) {
  return (
    <main className={cn("pointer-events-auto py-6", className)}>
      <Container className={containerClassName}>{children}</Container>
    </main>
  );
}
