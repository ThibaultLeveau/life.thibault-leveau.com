import { useId, type ReactNode } from "react";
import { Icon } from "./Icon";
import "../styles/application-mark.css";

// Artwork only: names, descriptions, routes and activation come from the API.
export function ApplicationMark({
  icon,
  size = 48,
}: {
  icon: string;
  size?: number;
}) {
  const id = useId();
  const marks: Record<string, ReactNode> = {
    agenda: (
      <>
        <rect
          x="17"
          y="20"
          width="38"
          height="38"
          rx="5"
          stroke="white"
          strokeWidth="4"
        />
        <path
          d="M17 31h38M26 14v12M46 14v12"
          stroke="white"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path
          d="M36 38v9h9"
          stroke="white"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </>
    ),
    notebook: (
      <>
        <rect
          x="20"
          y="14"
          width="34"
          height="46"
          rx="4"
          stroke="white"
          strokeWidth="4"
          fill="none"
        />
        <path
          d="M29 15v44M16 24h9M16 36h9M16 48h9M36 28h10M36 37h10M36 46h6"
          stroke="white"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </>
    ),
    vault: (
      <>
        <rect
          x="18"
          y="15"
          width="38"
          height="43"
          rx="6"
          stroke="white"
          strokeWidth="4"
        />
        <path
          d="M26 16v41"
          stroke="white"
          strokeOpacity=".45"
          strokeWidth="4"
        />
        <circle cx="41" cy="36" r="9" stroke="white" strokeWidth="4" />
        <path
          d="M41 32v8m-4-4h8"
          stroke="white"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </>
    ),
    check: (
      <>
        <path
          d="M22 30h25M22 40h16"
          stroke="white"
          strokeOpacity=".35"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <path
          d="m21 41 10 10 22-29"
          stroke="white"
          strokeWidth="8"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </>
    ),
    dumbbell: (
      <>
        <path d="m20 44 14-24h17L37 44Z" fill="white" />
        <path d="m34 51 9-16h12l-9 16Z" fill="white" fillOpacity=".5" />
      </>
    ),
    calendar: (
      <>
        <path
          d="M51 25a21 21 0 1 0 0 22"
          stroke="white"
          strokeWidth="7"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M29 43V31m10 15V26m10 13v-7"
          stroke="white"
          strokeWidth="5"
          strokeLinecap="round"
        />
      </>
    ),
    flag: (
      <>
        <circle
          cx="36"
          cy="36"
          r="20"
          stroke="white"
          strokeOpacity=".35"
          strokeWidth="5"
          fill="none"
        />
        <circle
          cx="36"
          cy="36"
          r="10"
          stroke="white"
          strokeWidth="5"
          fill="none"
        />
        <path
          d="m36 36 18-18m-10 0h10v10"
          stroke="white"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </>
    ),
    book: (
      <>
        <path d="M17 37h38c0 12-8 20-19 20S17 49 17 37Z" fill="white" />
        <path
          d="M26 29c-7-8 8-9 1-17m12 17c-7-8 8-9 1-17m10 17c-5-6 6-7 1-13"
          stroke="white"
          strokeOpacity=".8"
          strokeWidth="3.5"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M26 61h20"
          stroke="white"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </>
    ),
    wallet: (
      <>
        <path
          d="M18 49V33l10-6v22Zm13 0V25l10-6v30Zm13 0V17l10-6v38Z"
          fill="white"
        />
        <path
          d="M18 57h36"
          stroke="white"
          strokeOpacity=".5"
          strokeWidth="4"
          strokeLinecap="round"
        />
      </>
    ),
    sparkles: (
      <>
        <path
          d="M36 13c4 14 9 19 23 23-14 4-19 9-23 23-4-14-9-19-23-23 14-4 19-9 23-23Z"
          fill="white"
        />
        <circle cx="36" cy="36" r="7" fill="var(--mark-start)" />
        <circle cx="56" cy="16" r="4" fill="white" fillOpacity=".6" />
      </>
    ),
  };
  if (!Object.hasOwn(marks, icon)) return <Icon name="grid" size={size} />;
  return (
    <svg
      className="application-mark"
      data-mark={icon}
      width={size}
      height={size}
      viewBox="0 0 72 72"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient
          id={id}
          x1="0"
          y1="0"
          x2="72"
          y2="72"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="var(--mark-start)" />
          <stop offset="1" stopColor="var(--mark-end)" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="70" height="70" rx="19" fill={`url(#${id})`} />
      <path
        d="M2 32C20 39 42 21 70 28V20A18 18 0 0 0 52 2H20A18 18 0 0 0 2 20Z"
        fill="white"
        fillOpacity=".08"
      />
      {marks[icon]}
      <rect
        x="1.5"
        y="1.5"
        width="69"
        height="69"
        rx="18.5"
        stroke="white"
        strokeOpacity=".18"
      />
    </svg>
  );
}
