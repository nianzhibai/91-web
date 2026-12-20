import { ListBulletsIcon } from "@phosphor-icons/react/dist/csr/ListBullets";

/** 手机端推荐栏在真实内容和整页骨架之间共享的稳定标题。 */
export function VideoRailMobileHeading() {
  return (
    <header className="vd-rail__head vd-rail__head--mobile-only">
      <ListBulletsIcon className="vd-rail__head-icon" size={20} aria-hidden="true" />
      <h2 className="vd-rail__head-title">推荐视频</h2>
    </header>
  );
}
