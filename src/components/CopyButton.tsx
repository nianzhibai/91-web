import { type ReactNode, useEffect, useRef, useState } from "react";
import { Check, X } from "lucide-react";
import { Button, type ButtonProps } from "@astryxdesign/core/Button";
import { copyTextToClipboard } from "@/lib/clipboard";

const COPY_FEEDBACK_MS = 1500;

type CopyButtonProps = Omit<ButtonProps, "onClick" | "label" | "icon" | "children"> & {
  /** Text to copy, or a function that builds it at click time. */
  text: string | (() => string);
  label: string;
  icon?: ReactNode;
  copiedLabel?: string;
};

/**
 * Copies text and confirms on the button itself: clipboard writes leave no
 * other trace on the page, so the control that acted is where feedback goes.
 */
export function CopyButton({ text, label, icon, copiedLabel = "已复制", ...buttonProps }: CopyButtonProps) {
  const [result, setResult] = useState<"copied" | "failed" | null>(null);
  const request = useRef(0);

  useEffect(() => {
    if (!result) return;
    const timer = window.setTimeout(() => setResult(null), COPY_FEEDBACK_MS);
    return () => window.clearTimeout(timer);
  }, [result]);

  // Ignore a clipboard write that settles after the button unmounts.
  useEffect(() => () => { request.current += 1; }, []);

  async function copy() {
    const current = ++request.current;
    const copied = await copyTextToClipboard(typeof text === "function" ? text() : text);
    if (current === request.current) setResult(copied ? "copied" : "failed");
  }

  return (
    <>
      <Button
        {...buttonProps}
        icon={
          result === "copied" ? <Check size={14} aria-hidden="true" />
          : result === "failed" ? <X size={14} aria-hidden="true" />
          : icon
        }
        label={result === "copied" ? copiedLabel : result === "failed" ? "复制失败" : label}
        onClick={() => void copy()}
      />
      <span className="sr-only" role="status" aria-live="polite">
        {result === "copied" ? copiedLabel : result === "failed" ? "复制失败，请手动复制" : ""}
      </span>
    </>
  );
}
