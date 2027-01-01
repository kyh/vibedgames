import { cn } from "cn";
import { ChevronDownIcon } from "lucide-react";

import { inputClassName } from "#/components/input.tsx";

/** The browser's own select, in the look of an `Input`. */
const NativeSelect = ({ className, ...props }: React.ComponentProps<"select">) => (
  <div data-slot="native-select" className={cn("relative", className)}>
    <select className={cn(inputClassName, "appearance-none pr-8")} {...props} />
    <ChevronDownIcon className="text-muted-foreground pointer-events-none absolute inset-y-0 right-3 my-auto size-3.5" />
  </div>
);

export { NativeSelect };
