import type { CSSProperties, ReactNode } from "react";

/** A panel that carries one of the night artworks behind its content. */
export function Scene({ art = "night", at = "100% 50%", className = "", children, ...rest }: {
  art?: "night" | "lamps" | "line" | "switch";
  /** Which part of the picture stays in view when the panel is cropped. */
  at?: string;
  className?: string;
  children: ReactNode;
  "aria-label"?: string;
}) {
  return <section className={"scene " + className} data-art={art} style={{ "--at": at } as CSSProperties} {...rest}>
    <img src={`/brand/scene/${art}.webp`} alt="" width="2200" height="1238" decoding="async"/>
    {art === "night" && <Rails/>}
    {children}
  </section>;
}

/** Traces the two rails in the picture, so a light can run down them toward the reader. */
function Rails() {
  return <svg className="scene-rails" viewBox="0 0 2200 1238" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
    <path pathLength="100" d="M1560 595C1576 597 1636 602 1655 607C1674 612 1678 616 1675 622C1672 628 1661 633 1640 640C1619 647 1590 653 1550 663C1510 673 1458 687 1400 700C1342 713 1267 726 1200 742C1133 758 1067 775 1000 795C933 815 867 838 800 862C733 886 667 915 600 942C533 969 467 997 400 1025C333 1053 267 1083 200 1112C133 1141 33 1185 0 1200"/>
    <path pathLength="100" d="M1600 598C1617 600 1680 607 1700 612C1720 617 1720 622 1718 628C1716 634 1710 640 1690 648C1670 656 1648 661 1600 675C1552 689 1467 708 1400 730C1333 752 1257 783 1200 810C1143 837 1100 861 1060 893C1020 925 990 966 960 1000C930 1034 910 1060 880 1100C850 1140 797 1215 780 1238"/>
  </svg>;
}
