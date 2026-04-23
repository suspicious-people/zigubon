import * as React from "react";

import { Badge } from "@/components/ui/display/badge";
import { cn } from "@/lib/utils";

function Tag({ className, ...props }: React.ComponentProps<typeof Badge>) {
  return (
    <Badge
      data-slot="tag"
      className={cn("rounded-full px-2.5 py-1", className)}
      {...props}
    />
  );
}

export { Tag };
