import { useLayoutEffect, useRef, type ReactNode } from "react";
import { Button } from "@astryxdesign/core/Button";

type EditorFooterProps = {
  confirmDiscard: boolean;
  onCancel: () => void;
  onDiscard: () => void;
  disabled: boolean;
  children: ReactNode;
};

export function EditorFooter({ confirmDiscard, onCancel, onDiscard, disabled, children }: EditorFooterProps) {
  const cancel = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    if (confirmDiscard) cancel.current?.focus();
  }, [confirmDiscard]);

  return (
    <>
      {confirmDiscard && <span className="admin-discard-prompt" role="status">放弃未保存的更改？</span>}
      <Button
        ref={cancel}
        variant="secondary"
        label={confirmDiscard ? "继续编辑" : "取消"}
        isDisabled={disabled}
        onClick={onCancel}
      />
      {confirmDiscard ? (
        <Button variant="destructive" label="放弃更改" isDisabled={disabled} onClick={onDiscard} />
      ) : children}
    </>
  );
}
