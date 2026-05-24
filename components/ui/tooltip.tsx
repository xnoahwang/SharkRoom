"use client"

import { Popover as PopoverPrimitive } from "@base-ui/react/popover"

import { cn } from "@/lib/utils"

// Note: named "Tooltip*" for backwards compatibility with consumers, but uses base-ui's
// Popover primitive so it supports click-to-open (regular tooltips only show on hover).
const TooltipProvider = ({ children }: { children: React.ReactNode }) => <>{children}</>
const Tooltip = PopoverPrimitive.Root
const TooltipTrigger = PopoverPrimitive.Trigger

function TooltipContent({
    className,
    sideOffset = 6,
    ...props
}: React.ComponentProps<typeof PopoverPrimitive.Popup> & { sideOffset?: number }) {
    return (
        <PopoverPrimitive.Portal>
            <PopoverPrimitive.Positioner sideOffset={sideOffset} className="z-[100]">
                <PopoverPrimitive.Popup
                    data-slot="tooltip-content"
                    className={cn(
                        "z-[100] max-w-xs rounded-md border border-border/60 bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md outline-none",
                        "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
                        className
                    )}
                    {...props}
                />
            </PopoverPrimitive.Positioner>
        </PopoverPrimitive.Portal>
    )
}

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider }
