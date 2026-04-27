import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'

import { cn } from '@/lib/utils'

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-transparent text-sm font-medium tracking-[0.01em] shadow-[0_10px_30px_rgba(3,8,20,0.18)] transition-[transform,color,background-color,border-color,box-shadow] backdrop-blur-md outline-none disabled:pointer-events-none disabled:opacity-50 disabled:shadow-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 focus-visible:border-ring/70 focus-visible:ring-[3px] focus-visible:ring-ring/35 aria-invalid:border-destructive/70 aria-invalid:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40",
  {
    variants: {
      variant: {
        default:
          'border-sky-300/20 bg-primary/85 text-primary-foreground shadow-[0_16px_40px_rgba(22,62,150,0.35)] hover:-translate-y-0.5 hover:bg-primary',
        destructive:
          'border-rose-300/20 bg-destructive/85 text-white shadow-[0_16px_40px_rgba(160,30,55,0.28)] hover:-translate-y-0.5 hover:bg-destructive focus-visible:ring-destructive/25 dark:bg-destructive/70',
        outline:
          'border-white/12 bg-white/5 text-foreground shadow-[0_10px_30px_rgba(2,6,23,0.16)] hover:-translate-y-0.5 hover:bg-white/10 hover:text-white dark:border-white/10 dark:bg-white/6 dark:hover:bg-white/12',
        secondary:
          'border-white/8 bg-secondary/85 text-secondary-foreground hover:-translate-y-0.5 hover:bg-secondary',
        ghost:
          'border-transparent bg-transparent text-foreground shadow-none hover:bg-white/8 hover:text-white dark:hover:bg-white/10',
        link: 'border-transparent bg-transparent text-accent shadow-none underline-offset-4 hover:text-primary hover:underline',
      },
      size: {
        default: 'h-10 px-4 py-2 has-[>svg]:px-3',
        sm: 'h-9 gap-1.5 px-3.5 text-[0.8125rem] has-[>svg]:px-3',
        lg: 'h-11 px-6 text-[0.9375rem] has-[>svg]:px-4.5',
        icon: 'size-10',
        'icon-sm': 'size-9',
        'icon-lg': 'size-11',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot : 'button'

  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
