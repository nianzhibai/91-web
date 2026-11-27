import type { ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@astryxdesign/core/Button";
import { Modal, type ModalSize } from "./Modal";

type ConfirmModalProps = {
  open: boolean;
  title: string;
  message: string;
  details?: string[];
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
  plainConfirm?: boolean;
  hideIcon?: boolean;
  centerMessage?: boolean;
  modalClassName?: string;
  size?: ModalSize;
  loading?: boolean;
  /** Why the last confirm failed; the dialog stays open so the action can be retried. */
  error?: string;
  restoreFocus?: boolean;
  children?: ReactNode;
  onCancel: () => void;
  onConfirm: () => void;
};

export function ConfirmModal({
  open,
  title,
  message,
  details,
  confirmText = "确认",
  cancelText = "取消",
  danger = false,
  plainConfirm = false,
  hideIcon = false,
  centerMessage = false,
  modalClassName = "",
  size = "sm",
  loading = false,
  error,
  restoreFocus = true,
  children,
  onCancel,
  onConfirm,
}: ConfirmModalProps) {
  // A running action owns the dialog until it settles, whatever closes it.
  const cancel = () => { if (!loading) onCancel(); };
  const confirmVariant = plainConfirm
    ? "secondary"
    : danger
      ? "destructive"
      : "primary";

  return (
    <Modal
      open={open}
      title={title}
      size={size}
      onClose={cancel}
      error={error}
      className={`admin-modal--confirm${modalClassName ? ` ${modalClassName}` : ""}`}
      restoreFocus={restoreFocus}
      footer={
        <>
          <Button
            variant="secondary"
            label={cancelText}
            onClick={cancel}
            isDisabled={loading}
          />
          <Button
            variant={confirmVariant}
            label={loading ? "处理中..." : confirmText}
            onClick={onConfirm}
            isLoading={loading}
            isDisabled={loading}
          />
        </>
      }
    >
      <div className={`admin-confirm${centerMessage ? " is-message-centered" : ""}${hideIcon ? " has-no-icon" : ""}`}>
        {!hideIcon && (
          <div className={`admin-confirm__icon${danger ? " is-danger" : ""}`} aria-hidden={centerMessage}>
            <AlertTriangle size={20} />
          </div>
        )}
        <div className="admin-confirm__content">
          <p className="admin-confirm__message">{message}</p>
          {details && details.length > 0 && (
            <ul className="admin-confirm__list">
              {details.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          )}
          {children}
        </div>
      </div>
    </Modal>
  );
}
