import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-[3px] border px-2 py-0.5 text-[11px] font-medium tracking-[0.04em] transition-colors",
  {
    variants: {
      variant: {
        default: "border-swarna-200 bg-swarna-50 text-swarna-900",
        bhumi: "border-bhumi-200 bg-bhumi-50 text-bhumi-900",
        success: "border-bhumi-200 bg-bhumi-100/80 text-bhumi-900",
        warning: "border-amber-200/80 bg-amber-50/70 text-amber-900",
        danger: "border-red-200 bg-red-50/80 text-red-900",
        outline: "border-border bg-ivory-50 text-muted-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
