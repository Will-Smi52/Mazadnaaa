import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald disabled:pointer-events-none disabled:opacity-50 min-h-[44px]",
  {
    variants: {
      variant: {
        default: "bg-emerald text-emerald-fg hover:brightness-110",
        destructive: "bg-danger text-white hover:brightness-110",
        outline: "border border-border bg-transparent text-ink-primary hover:bg-elevated",
        secondary: "bg-elevated text-ink-primary hover:bg-border",
        ghost: "text-ink-secondary hover:bg-elevated hover:text-ink-primary",
        link: "text-emerald underline-offset-4 hover:underline min-h-0",
      },
      size: {
        default: "px-5 py-2.5",
        sm: "min-h-[38px] px-3.5 text-xs",
        lg: "px-7 py-3 text-base",
        icon: "h-11 w-11 p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
  },
);
Button.displayName = "Button";
