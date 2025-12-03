'use client';

import { SVGProps } from 'react';

type MenuIconProps = SVGProps<SVGSVGElement> & {
  isOpen: boolean;
  onClick: () => void;
};

export default function MenuIcon({ isOpen, onClick, ...props }: MenuIconProps) {
  const css = `.nc-int-menu-to-close-2{--transition-duration:.3s}.nc-int-menu-to-close-2 :nth-child(1),.nc-int-menu-to-close-2 :nth-child(2){transition:opacity 0s calc(var(--transition-duration)/2),transform calc(var(--transition-duration)/2) calc(var(--transition-duration)/2) cubic-bezier(.86,0,.07,1)}.nc-int-menu-to-close-2 :nth-child(1){transform-origin:16px 9px}.nc-int-menu-to-close-2 :nth-child(2){transform-origin:16px 23px}.nc-int-menu-to-close-2 :nth-child(3),.nc-int-menu-to-close-2 :nth-child(4){transform-origin:50% 50%;transition:transform calc(var(--transition-duration)/2) cubic-bezier(.86,0,.07,1)}.nc-int-menu-to-close-2.nc-int-icon-state-b :nth-child(1),.nc-int-menu-to-close-2.nc-int-icon-state-b :nth-child(2){transition:transform calc(var(--transition-duration)/2) cubic-bezier(.86,0,.07,1),opacity 0s calc(var(--transition-duration)/2);opacity:0}.nc-int-menu-to-close-2.nc-int-icon-state-b :nth-child(1){transform:translateY(7px)}.nc-int-menu-to-close-2.nc-int-icon-state-b :nth-child(2){transform:translateY(-7px)}.nc-int-menu-to-close-2.nc-int-icon-state-b :nth-child(3),.nc-int-menu-to-close-2.nc-int-icon-state-b :nth-child(4){transition:transform calc(var(--transition-duration)/2) calc(var(--transition-duration)/2) cubic-bezier(.86,0,.07,1)}.nc-int-menu-to-close-2.nc-int-icon-state-b :nth-child(3){transform:rotate(45deg)}.nc-int-menu-to-close-2.nc-int-icon-state-b :nth-child(4){transform:rotate(-45deg)}`;

  return (
    <svg
      onClick={onClick}
      height="32"
      width="32"
      viewBox="0 0 32 32"
      xmlns="http://www.w3.org/2000/svg"
      className="cursor-pointer hover:opacity-80 transition-opacity"
      aria-label={isOpen ? 'Close menu' : 'Open menu'}
      {...props}
    >
      <g
        fill="#FFFFFF"
        strokeLinecap="square"
        strokeLinejoin="miter"
        strokeMiterlimit="10"
        transform="translate(0.5 0.5)"
      >
        <g className={`nc-int-menu-to-close-2 ${isOpen ? 'nc-int-icon-state-b' : ''}`}>
          <line fill="none" stroke="#FFFFFF" strokeWidth="1" x1="2" x2="30" y1="8" y2="8" />
          <line fill="none" stroke="#FFFFFF" strokeWidth="1" x1="30" x2="2" y1="24" y2="24" />
          <line fill="none" stroke="#FFFFFF" strokeWidth="1" x1="30" x2="2" y1="16" y2="16" />
          <line fill="none" stroke="#FFFFFF" strokeWidth="1" x1="30" x2="2" y1="16" y2="16" />
        </g>
        <style>{css}</style>
      </g>
    </svg>
  );
}
