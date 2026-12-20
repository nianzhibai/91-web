import { useEffect, useState } from "react";
import { ArrowUpIcon } from "@phosphor-icons/react/dist/csr/ArrowUp";
import { IconButton } from "@astryxdesign/core/IconButton";
import {
  pageScrollEventTarget,
  readPageScrollTop,
  scrollPageTo,
  usePageScrollRoot,
} from "@/lib/pageScroll";
import { useRouteActivity } from "@/lib/routeActivity";

type Props = {
  onVisibilityChange?: (visible: boolean) => void;
};

/**
 * 虚拟列表会在滚动过程中按实测行高做位置补偿，平滑滚动动画会被这些补偿
 * 打断、停在半路，所以返回顶部直接落到 0。
 */
export function BackToTop({ onVisibilityChange }: Props) {
  const scrollRootRef = usePageScrollRoot();
  const routeActive = useRouteActivity();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!routeActive) return;
    const scrollTarget = pageScrollEventTarget(scrollRootRef);
    if (!scrollTarget) return;
    function onScroll() {
      const nextVisible = readPageScrollTop(scrollRootRef) > 400;
      setVisible((current) => {
        if (current !== nextVisible) {
          onVisibilityChange?.(nextVisible);
        }
        return nextVisible;
      });
    }
    scrollTarget.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => scrollTarget.removeEventListener("scroll", onScroll);
  }, [onVisibilityChange, routeActive, scrollRootRef]);

  return (
    <IconButton
      className={`back-to-top ${visible ? "is-visible" : ""}`}
      label="返回顶部"
      icon={<ArrowUpIcon size={20} aria-hidden="true" />}
      variant="secondary"
      size="lg"
      elevation="med"
      onClick={() =>
        scrollPageTo(scrollRootRef, { top: 0, behavior: "auto" })
      }
    />
  );
}
