import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[4px] text-sm font-medium tracking-[0.01em] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default:
          "bg-bhumi-700 text-ivory-50 hover:bg-bhumi-900 shadow-[0_1px_2px_rgba(22,54,40,0.12)]",
        swarna:
          "bg-swarna-400 text-bhumi-900 hover:bg-swarna-500 shadow-[0_1px_2px_rgba(73,50,11,0.1)]",
        bhumi:
          "bg-bhumi-600 text-ivory-50 hover:bg-bhumi-700 shadow-[0_1px_2px_rgba(22,54,40,0.12)]",
        destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90",
        outline:
          "border border-ivory-300 bg-card text-foreground hover:border-bhumi-700/40 hover:bg-ivory-200/70",
        ghost: "hover:bg-ivory-200/80 text-foreground",
        link: "text-bhumi-700 underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 px-5 py-2",
        sm: "h-9 rounded-[4px] px-3.5 text-xs",
        lg: "h-12 rounded-[4px] px-7 text-sm",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";
