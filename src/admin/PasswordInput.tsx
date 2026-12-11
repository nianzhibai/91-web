import { useLayoutEffect, useRef, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { IconButton } from "@astryxdesign/core/IconButton";
import { TextInput, type TextInputStatus } from "@astryxdesign/core/TextInput";

type PasswordInputProps = {
  id?: string;
  name?: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoComplete?: string;
  hasAutoFocus?: boolean;
  isDisabled?: boolean;
  status?: TextInputStatus;
};

/**
 * Password field with a visibility toggle. The toggle sits inside the field's
 * trailing edge; the input reserves padding for it so text never runs under it.
 */
export function PasswordInput({
  id,
  name,
  label,
  value,
  onChange,
  placeholder,
  autoComplete,
  hasAutoFocus,
  isDisabled,
  status,
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  const toggleLabel = visible ? "隐藏密码" : "显示密码";
  const rootRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLSpanElement>(null);

  // The label and status message around the control can change
  // its offset, so center the toggle on the control box after every render.
  useLayoutEffect(() => {
    const root = rootRef.current;
    const toggle = toggleRef.current;
    const control = root?.querySelector<HTMLElement>(".admin-password-input__control");
    if (!root || !toggle || !control) return;
    const rootTop = root.getBoundingClientRect().top;
    const box = control.getBoundingClientRect();
    toggle.style.top = `${box.top - rootTop + box.height / 2}px`;
  });

  return (
    <div ref={rootRef} className="admin-password-input">
      <TextInput
        id={id}
        htmlName={name}
        label={label}
        type={visible ? "text" : "password"}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        autoComplete={autoComplete}
        hasAutoFocus={hasAutoFocus}
        isDisabled={isDisabled}
        status={status}
        statusVariant="detached"
        width="100%"
        controlClassName="admin-password-input__control"
      />
      <span ref={toggleRef} className="admin-password-input__toggle">
        <IconButton
          variant="ghost"
          size="sm"
          onClick={() => setVisible((v) => !v)}
          label={toggleLabel}
          tooltip={toggleLabel}
          isDisabled={isDisabled}
          icon={visible ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
        />
      </span>
    </div>
  );
}
