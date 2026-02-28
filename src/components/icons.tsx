import type { SVGProps } from 'react';

export function Logo(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      width="32"
      height="32"
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      {...props}
    >
      <path
        d="M16 2L10 6V10L16 14L22 10V6L16 2Z"
        fill="hsl(var(--primary))"
        fillOpacity="0.7"
      />
      <path
        d="M10 10V18L16 22V14L10 10Z"
        fill="hsl(var(--primary))"
      />
      <path
        d="M16 14V22L22 18V10L16 14Z"
        fill="hsl(var(--primary))"
        fillOpacity="0.5"
      />
      <path
        d="M10 18L16 22V30L10 26V18Z"
        fill="hsl(var(--accent))"
        fillOpacity="0.8"
      />
      <path
        d="M16 30V22L22 18V26L16 30Z"
        fill="hsl(var(--accent))"
      />
    </svg>
  );
}
