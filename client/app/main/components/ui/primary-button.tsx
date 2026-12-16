import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "@/main/lib/utils";
import "./primary-button.css";

export interface PrimaryButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "solid" | "subtle";
  size?: "default" | "icon";
}

/** Shared raised action button; icon-only actions must supply an accessible label. */
export const PrimaryButton = forwardRef<HTMLButtonElement, PrimaryButtonProps>(
  ({ variant = "solid", size = "default", className, children, type = "button", ...props }, ref) => (
    <button ref={ref} type={type} className={cn("primary-button", `primary-button--${variant}`, `primary-button--${size}`, className)} {...props}>
      <span className="primary-button__content">{children}</span>
    </button>
  ),
);
PrimaryButton.displayName = "PrimaryButton";
