import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/cn";

/** One button: primary (the one filled action on a screen), secondary (outlined) and quiet (text only). Always a pill, always at least 44 px
 *  tall and wide. `default`, `outline` and `ghost` are the older names for the same three looks. `w-auto` undoes the legacy full-width rule. */
const buttonVariants = cva(
  "inline-flex w-auto cursor-pointer items-center justify-center gap-2 rounded-[var(--r-pill)] border border-transparent text-base font-semibold transition-colors disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary: "bg-accent text-accent-fg hover:opacity-90 active:opacity-80",
        secondary: "border-input-line bg-surface text-ink hover:bg-surface-2 active:opacity-80",
        quiet: "bg-transparent text-ink hover:bg-surface-2 active:opacity-80",
        default: "bg-accent text-accent-fg hover:opacity-90 active:opacity-80",
        outline: "border-input-line bg-surface text-ink hover:bg-surface-2 active:opacity-80",
        ghost: "bg-transparent text-ink hover:bg-surface-2 active:opacity-80",
      },
      size: {
        default: "min-h-[44px] min-w-[44px] px-5 py-2",
        sm: "min-h-[44px] min-w-[44px] px-3 py-1.5 text-sm",
        icon: "size-[44px] p-0",
      },
    },
    defaultVariants: { variant: "primary", size: "default" },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, type, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        ref={ref}
        {...(asChild ? {} : { type: type ?? "button" })}
        className={cn(buttonVariants({ variant, size }), className)}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
