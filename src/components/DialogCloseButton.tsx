import type { ReactNode } from "react";
import { Icon } from "@astryxdesign/core/Icon";
import { IconButton } from "@astryxdesign/core/IconButton";

type DialogCloseButtonProps = {
  onClose: () => void;
  label?: string;
  icon?: ReactNode;
};

/**
 * Dialog header close button without Astryx's built-in hover tooltip.
 * Pass via `DialogHeader`'s `endContent` with `endContentEdgeCompensation="all"`
 * instead of `DialogHeader`'s `onOpenChange`.
 */
export function DialogCloseButton({
  onClose,
  label = "关闭",
  icon = <Icon icon="close" color="inherit" />,
}: DialogCloseButtonProps) {
  return (
    <IconButton
      variant="ghost"
      label={label}
      icon={icon}
      onClick={() => onClose()}
    />
  );
}
