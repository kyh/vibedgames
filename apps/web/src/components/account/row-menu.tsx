import { Button } from "@repo/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import { EllipsisIcon } from "lucide-react";

/** What can be done to one row of a table, as `DropdownMenuItem`s. Stays above a link that covers the row. */
export const RowMenu = ({ children, name }: { children: React.ReactNode; name: string }) => (
  <DropdownMenu>
    <DropdownMenuTrigger
      aria-label={`Options for ${name}`}
      render={<Button variant="ghost" size="icon" className="relative z-10" />}
    >
      <EllipsisIcon />
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="w-auto min-w-40">
      {children}
    </DropdownMenuContent>
  </DropdownMenu>
);
