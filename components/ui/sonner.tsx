"use client"

import { useTheme } from "next-themes"
import { Toaster as Sonner, type ToasterProps } from "sonner"
import {
  CircleCheckIcon,
  InfoIcon,
  TriangleAlertIcon,
  OctagonXIcon,
  Loader2Icon,
} from "lucide-react"

/**
 * Chalk surface, ink text, one hairline. Success borrows enamel, error
 * borrows signal — the colour never carries the message on its own, the
 * toast copy does (§7.4).
 */
const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4 text-enamel" />,
        info: <InfoIcon className="size-4 text-slate" />,
        warning: <TriangleAlertIcon className="size-4 text-amber" />,
        error: <OctagonXIcon className="size-4 text-signal" />,
        loading: <Loader2Icon className="size-4 animate-spin text-slate" />,
      }}
      style={
        {
          "--normal-bg": "var(--color-chalk)",
          "--normal-text": "var(--color-ink)",
          "--normal-border": "var(--color-line)",
          "--success-bg": "var(--color-chalk)",
          "--success-text": "var(--color-enamel-ink)",
          "--success-border": "var(--color-enamel)",
          "--error-bg": "var(--color-chalk)",
          /* `signal-ink`, not `signal`: the base hue is about 3.9:1 on chalk
             and fails the 4.5:1 floor. Design-system v2 §1 is explicit that
             status TEXT uses the `-ink` step; the border below keeps the base
             hue, where contrast is not a reading requirement. */
          "--error-text": "var(--color-signal-ink)",
          "--error-border": "var(--color-signal)",
          "--warning-bg": "var(--color-chalk)",
          "--warning-text": "var(--color-ink)",
          "--warning-border": "var(--color-amber)",
          "--info-bg": "var(--color-chalk)",
          "--info-text": "var(--color-ink)",
          "--info-border": "var(--color-line)",
          "--border-radius": "var(--radius-card)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast:
            "cn-toast t-body rounded-[var(--radius-card)] border border-line bg-chalk text-ink shadow-[var(--shadow-lg)]",
          title: "t-body font-medium",
          description: "t-meta text-slate",
          actionButton:
            "t-meta rounded-[var(--radius-field)] bg-enamel px-3 py-1.5 font-semibold text-chalk",
          cancelButton:
            "t-meta rounded-[var(--radius-field)] border border-line bg-mirror-deep px-3 py-1.5 text-ink",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
