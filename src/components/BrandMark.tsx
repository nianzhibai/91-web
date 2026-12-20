import type { SVGProps } from "react";

type Props = SVGProps<SVGSVGElement> & {
  accent?: string;
  ink?: string;
};

// The counter of the 9 is a transparent play symbol. The app icon generator
// renders these same paths with explicit colors on a dark launcher surface.
export function BrandMark({
  accent = "var(--brand)",
  ink = "var(--text-strong)",
  ...props
}: Props) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 100 68"
      role="img"
      aria-label="91"
      focusable="false"
      {...props}
    >
      <path
        fill={accent}
        fillRule="evenodd"
        d="M31 1C14 1 1 13.2 1 28c0 12 9 20.5 21 20.5h3.8L10 67h24.2L52 41Q59 30.7 59 23C59 9.2 47.8 1 31 1Zm-5.3 12.2a2.3 2.3 0 0 0-3.5 2v19.6a2.3 2.3 0 0 0 3.5 2l17.2-9.9a2.2 2.2 0 0 0 0-3.8Z"
      />
      <path fill={ink} d="M81 2H99L85 67H63L72.4 23.2 61 29l4-19Z" />
    </svg>
  );
}
