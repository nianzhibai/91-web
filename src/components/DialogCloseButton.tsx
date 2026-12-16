import { Icon } from "@astryxdesign/core/Icon";
import { IconButton } from "@astryxdesign/core/IconButton";

type DialogCloseButtonProps = {
  onClose: () => void;
  label?: string;
};

/**
 * Dialog header close button without Astryx's built-in hover tooltip.
 * Pass via `DialogHeader`'s `endContent` with `endContentEdgeCompensation="all"`
 * instead of `DialogHeader`'s `onOpenChange`.
 */
export function DialogCloseButton({
  onClose,
  label = "关闭",
}: DialogCloseButtonProps) {
  return (
    <IconButton
      variant="ghost"
      label={label}
      icon={<Icon icon="close" color="inherit" />}
      onClick={() => onClose()}
    />
  );
}
