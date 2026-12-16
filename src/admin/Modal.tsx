import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { DialogCloseButton } from "@/components/DialogCloseButton";
import { useNativeBackHandler } from "@/lib/useNativeBack";
import { useAdminRouteActive } from "./AdminRouteCache";

export type ModalSize = "xs" | "sm" | "md" | "lg" | "xl";

const MODAL_WIDTH_BY_SIZE: Record<ModalSize, number> = {
  xs: 380,
  sm: 440,
  md: 520,
  lg: 680,
  xl: 920,
};

type Props = {
  open: boolean;
  title?: string;
  ariaLabel?: string;
  size?: ModalSize;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  /** Failure of the dialog's own action, shown beside its buttons instead of as a toast. */
  error?: string;
  className?: string;
  restoreFocus?: boolean;
};

export function Modal({
  open,
  title,
  ariaLabel,
  size = "md",
  onClose,
  children,
  footer,
  error,
  className = "",
  restoreFocus = true,
}: Props) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const restoreFocusRef = useRef(restoreFocus);
  const titleId = useId();
  const routeActive = useAdminRouteActive();
  const visible = open && routeActive;

  useNativeBackHandler(visible, () => {
    const dialog = dialogRef.current;
    if (!dialog || !isTopDialog(dialog)) return false;
    onCloseRef.current();
  });

  useEffect(() => {
    onCloseRef.current = onClose;
    restoreFocusRef.current = restoreFocus;
  }, [onClose, restoreFocus]);

  const detachedOnCloseRef = useRef(false);

  useLayoutEffect(() => {
    if (!visible) return;
    detachedOnCloseRef.current = false;
    return () => {
      if (restoreFocusRef.current) return;
      detachedOnCloseRef.current =
        !document.activeElement || document.activeElement === document.body;
    };
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    return () => {
      if (restoreFocusRef.current || !detachedOnCloseRef.current) return;
      // Child Dialog's useEffect cleanup queues focus repair in a microtask
      // before this parent cleanup runs; queuing one microtask here runs
      // right after that repair and clears the unwanted focus.
      queueMicrotask(() => {
        if (
          document.activeElement instanceof HTMLElement &&
          document.activeElement !== document.body
        ) {
          document.activeElement.blur();
        }
      });
    };
  }, [visible]);

  if (!visible) return null;

  const dialogWidth = MODAL_WIDTH_BY_SIZE[size];

  return (
    <Dialog
      isOpen={visible}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onCloseRef.current();
      }}
      purpose="form"
      width={dialogWidth}
      maxHeight="88dvh"
      padding={0}
      aria-labelledby={title ? titleId : undefined}
      aria-label={title ? undefined : ariaLabel ?? "对话框"}
    >
      <div
        ref={dialogRef}
        className={`admin-modal${className ? ` ${className}` : ""}`}
      >
        <div className={`admin-modal__header${title ? "" : " is-titleless"}`}>
          <DialogHeader
            title={title ? <span id={titleId}>{title}</span> : undefined}
            endContent={<DialogCloseButton onClose={() => onCloseRef.current()} />}
            endContentEdgeCompensation="all"
            hasDivider={false}
          />
        </div>
        <div className="admin-modal__body">{children}</div>
        {error && (
          <div className="admin-modal__error" role="alert">
            <Banner status="error" title={error} />
          </div>
        )}
        {footer && <div className="admin-modal__footer">{footer}</div>}
      </div>
    </Dialog>
  );
}

function isTopDialog(dialog: HTMLElement): boolean {
  const dialogs = Array.from(
    document.querySelectorAll<HTMLElement>(".admin-modal")
  );
  return dialogs[dialogs.length - 1] === dialog;
}
