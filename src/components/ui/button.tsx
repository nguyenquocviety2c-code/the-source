import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-all disabled:pointer-events-none disabled:opacity-50 disabled:shadow-none disabled:translate-y-0 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive",
  {
    variants: {
      variant: {
        // Nút nổi 3D bóng sáng: đỉnh sáng như kẹo bóng (gradient gương), viền bắt
        // sáng trên, đế màu đậm phía dưới — hover sáng thêm, nhấn là "chìm"
        default:
          "btn-gloss bg-linear-to-b from-[color-mix(in_oklab,var(--primary)_80%,white)] to-[color-mix(in_oklab,var(--primary)_90%,black)] text-primary-foreground border border-primary-deep/60 shadow-[inset_0_1px_0_0_oklch(1_0_0/0.5),inset_0_-1px_0_0_oklch(0_0_0/0.18),0_4px_0_0_var(--primary-deep),0_8px_16px_-6px_color-mix(in_oklab,var(--primary)_45%,transparent)] hover:-translate-y-0.5 hover:brightness-[1.05] hover:shadow-[inset_0_1px_0_0_oklch(1_0_0/0.55),inset_0_-1px_0_0_oklch(0_0_0/0.18),0_5px_0_0_var(--primary-deep),0_12px_22px_-6px_color-mix(in_oklab,var(--primary)_55%,transparent)] active:translate-y-[3px] active:brightness-95 active:shadow-[inset_0_1px_0_0_oklch(1_0_0/0.35),inset_0_2px_4px_0_oklch(0_0_0/0.22),0_1px_0_0_var(--primary-deep)]",
        destructive:
          "btn-gloss bg-linear-to-b from-[color-mix(in_oklab,var(--destructive)_80%,white)] to-[color-mix(in_oklab,var(--destructive)_90%,black)] text-white border border-destructive-deep/60 shadow-[inset_0_1px_0_0_oklch(1_0_0/0.4),inset_0_-1px_0_0_oklch(0_0_0/0.2),0_4px_0_0_var(--destructive-deep),0_8px_16px_-6px_color-mix(in_oklab,var(--destructive)_45%,transparent)] hover:-translate-y-0.5 hover:brightness-[1.05] hover:shadow-[inset_0_1px_0_0_oklch(1_0_0/0.45),inset_0_-1px_0_0_oklch(0_0_0/0.2),0_5px_0_0_var(--destructive-deep),0_12px_22px_-6px_color-mix(in_oklab,var(--destructive)_55%,transparent)] active:translate-y-[3px] active:brightness-95 active:shadow-[inset_0_1px_0_0_oklch(1_0_0/0.3),inset_0_2px_4px_0_oklch(0_0_0/0.25),0_1px_0_0_var(--destructive-deep)] focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40 dark:from-[color-mix(in_oklab,var(--destructive)_70%,black)] dark:bg-destructive/60",
        outline:
          "btn-gloss border border-border bg-card bg-linear-to-b from-white/55 to-transparent dark:from-white/10 shadow-[inset_0_1px_0_0_oklch(1_0_0/0.55),0_3px_0_0_var(--border-deep),0_6px_12px_-6px_oklch(0.3_0.05_145/0.18)] hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-[inset_0_1px_0_0_oklch(1_0_0/0.6),0_4px_0_0_var(--border-deep),0_10px_16px_-6px_oklch(0.3_0.05_145/0.22)] hover:text-primary active:translate-y-[2px] active:shadow-[inset_0_1px_0_0_oklch(1_0_0/0.4),0_1px_0_0_var(--border-deep)] dark:bg-input/30 dark:border-input dark:hover:bg-input/50 dark:hover:text-primary",
        secondary:
          "btn-gloss bg-secondary text-secondary-foreground border border-border/80 bg-linear-to-b from-white/60 to-transparent dark:from-white/10 shadow-[inset_0_1px_0_0_oklch(1_0_0/0.5),0_3px_0_0_var(--border-deep),0_6px_12px_-6px_oklch(0.3_0.05_145/0.16)] hover:-translate-y-0.5 hover:shadow-[inset_0_1px_0_0_oklch(1_0_0/0.55),0_4px_0_0_var(--border-deep),0_10px_16px_-6px_oklch(0.3_0.05_145/0.2)] active:translate-y-[2px] active:shadow-[inset_0_1px_0_0_oklch(1_0_0/0.35),0_1px_0_0_var(--border-deep)]",
        ghost:
          "hover:bg-accent hover:text-accent-foreground dark:hover:bg-accent/50",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-8 px-3.5 py-1.5 has-[>svg]:px-3",
        sm: "h-7 rounded-md gap-1.5 px-2.5 has-[>svg]:px-2",
        lg: "h-9 rounded-md px-5 has-[>svg]:px-3.5",
        icon: "size-8",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot : "button"

  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
