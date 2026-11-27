import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { IconButton } from "@astryxdesign/core/IconButton";
import { InputGroup } from "@astryxdesign/core/InputGroup";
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
 * Password field with a visibility toggle. The group owns the visible label and
 * status message; the input only takes the status type for its border.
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

  return (
    <InputGroup label={label} isDisabled={isDisabled} status={status} className="admin-password-input">
      <TextInput
        id={id}
        htmlName={name}
        label={label}
        isLabelHidden
        type={visible ? "text" : "password"}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        autoComplete={autoComplete}
        hasAutoFocus={hasAutoFocus}
        isDisabled={isDisabled}
        status={status ? { type: status.type } : undefined}
        width="100%"
      />
      <IconButton
        variant="secondary"
        onClick={() => setVisible((v) => !v)}
        label={toggleLabel}
        tooltip={toggleLabel}
        isDisabled={isDisabled}
        icon={visible ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
      />
    </InputGroup>
  );
}
