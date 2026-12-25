const BUILTIN_VECTOR_LOGOS = new Set(['/assets/LogoWhite.svg', '/assets/LogoBlack.svg']);

export function isBuiltinVectorLogo(logoUrl: string): boolean {
  return BUILTIN_VECTOR_LOGOS.has(logoUrl.trim());
}

export function ClubLogo({
  logoUrl,
  surface,
  alt,
  className = 'h-9 w-9',
  imgClassName,
  loading,
}: {
  logoUrl: string;
  surface: 'dark' | 'light';
  alt: string;
  className?: string;
  imgClassName?: string;
  loading?: 'lazy' | 'eager';
}) {
  if (!isBuiltinVectorLogo(logoUrl)) {
    return (
      <img
        src={logoUrl}
        alt={alt}
        referrerPolicy="no-referrer"
        loading={loading}
        decoding="async"
        className={imgClassName ?? className}
      />
    );
  }

  const inkClass = surface === 'dark' ? 'text-[#FAF4E8]' : 'text-[#1D1D1B]';

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="-4 28 215 215"
      role="img"
      aria-label={alt}
      className={`${inkClass} ${className}`}
    >
      <path
        fill="currentColor"
        stroke="currentColor"
        strokeMiterlimit={10}
        strokeWidth={0.5}
        d="M365.31,231.74a1,1,0,0,0-1-1h-5.56v-17h-8.91V203.37h9v-4.68a1.23,1.23,0,0,0-1.23-1.23H339a4.49,4.49,0,0,0-4.49,4.49h-4.7v-.72a3.77,3.77,0,0,0-3.77-3.77l-25.15-.15a4.43,4.43,0,0,0-4.32,4.33V202H280.71v-9h1.42v-6.44h-2.62a48.32,48.32,0,0,1,2.14-4.69,13.67,13.67,0,0,1,1.7-2.62,7.63,7.63,0,0,1,2-1.78,6.32,6.32,0,0,1,1.69-.7c1.82-.4,3.9.67,4.66.78,1.05.15,5.05,1.38,8,0,2.1-1,7.82-3.72,10.61-3.65,3.65.1,4.08,2.2,6.4,3.41a8.91,8.91,0,0,0,2.93.92,12.26,12.26,0,0,0,4.22-.16,24.51,24.51,0,0,0,3.47-1.31A23.84,23.84,0,0,1,332.8,175a7.46,7.46,0,0,1,5.46,1.89,6.45,6.45,0,0,0,2.32,1.14,9.46,9.46,0,0,0,6.82-1.79,10.39,10.39,0,0,0,3.73-6.59,10.77,10.77,0,0,0-.84-5.35,12.58,12.58,0,0,0-7.47-6.95,5.33,5.33,0,0,0-2.89-.26,5.19,5.19,0,0,0-2.37,1.11c-.29.23-.6.47-.93.71a5.41,5.41,0,0,1-3.35,1.38c-1.56.05-3.86-1.68-5.44-2.86a10,10,0,0,0-6.75-2.14c-3.16.29-4.1,1.06-6.7,1.26a19.28,19.28,0,0,1-5,0,14.92,14.92,0,0,1-5.51-1.93c-.84-.53-1.73-1.23-2.8-1.9a20.45,20.45,0,0,0-3.57-1.82,8.2,8.2,0,0,0-2.24-.42,9.76,9.76,0,0,0-3.61.42,10.19,10.19,0,0,0-4.21,2.69,10.81,10.81,0,0,0-1.93,2.92c-.25.53-.5,1.08-.72,1.67a20.59,20.59,0,0,0-1.22,8.69,9.92,9.92,0,0,0-1.9.69,9.63,9.63,0,0,0-2.69,1.93,16.28,16.28,0,0,0-3.57,5.43,16.11,16.11,0,0,0-1,4.06,20.29,20.29,0,0,0,.18,5.39c.12.79.21,1.11.34,2.18H271.4v6.39h1.37l0,9h-8.91l-6.61,10.3,6.68,10.22h-5.52a1.25,1.25,0,0,0-1.26,1.25v7h-4.59a1.19,1.19,0,0,0-1.19,1.2v3.14h5.2a6,6,0,0,0-.8,3,6,6,0,1,0,11.12-3h8.43c0,.09,0,.17,0,.25a8.7,8.7,0,0,0,17.39,0c0-.08,0-.16,0-.25h5.59a2.18,2.18,0,0,0,0,.25,8.69,8.69,0,0,0,17.38,0v-.25h5.58v.25a8.69,8.69,0,0,0,17.38,0v-.25h9.08a6,6,0,1,0,10.32,0h7.32Z"
        transform="translate(-204.69 -70.17)"
      />
      <g fill="currentColor" className="font-display text-[19.85px] font-normal">
        <text transform="matrix(0.72, -0.69, 0.69, 0.72, 37.09, 79.42)">C</text>
        <text transform="matrix(0.82, -0.57, 0.57, 0.82, 47.35, 69.58)">H</text>
        <text transform="translate(59.29 61.42) rotate(-25.61)">A</text>
        <text transform="translate(71.56 55.62) rotate(-17.29)">T</text>
        <text transform="translate(83.46 51.95) rotate(-9.3)">T</text>
        <text transform="translate(95.68 49.93) rotate(-0.95)">A</text>
        <text transform="translate(109.13 49.66) rotate(8.34)">N</text>
        <text transform="translate(124.07 51.81) rotate(18.53)">O</text>
        <text transform="matrix(0.88, 0.48, -0.48, 0.88, 139.61, 57.05)">O</text>
        <text transform="translate(153.91 65) rotate(39.33)">G</text>
        <text transform="matrix(0.66, 0.75, -0.75, 0.66, 166.18, 75.21)">A</text>
      </g>
      <g fill="currentColor" className="font-sans text-[19px] font-bold">
        <text transform="translate(15.88 177.18) rotate(63.18)">S</text>
        <text transform="translate(21.55 188.86) rotate(52.62)">W</text>
        <text transform="matrix(0.73, 0.69, -0.69, 0.73, 35.74, 206.17)">I</text>
        <text transform="matrix(0.81, 0.59, -0.59, 0.81, 41.36, 211.69)">N</text>
        <text transform="translate(55.4 221.58) rotate(25.99)">G</text>
        <text transform="translate(69.9 228.21) rotate(19.28)"> </text>
        <text transform="translate(76.25 230.6) rotate(12.32)">D</text>
        <text transform="translate(92.42 233.91) rotate(2.76)">A</text>
        <text transform="matrix(0.99, -0.12, 0.12, 0.99, 108.17, 234.5)">N</text>
        <text transform="matrix(0.96, -0.29, 0.29, 0.96, 125.11, 232.08)">C</text>
        <text transform="translate(139.34 227.56) rotate(-25.14)">E</text>
        <text transform="matrix(0.86, -0.51, 0.51, 0.86, 150.94, 221.82)"> </text>
        <text transform="translate(156.77 218.45) rotate(-37.36)">C</text>
        <text transform="translate(168.43 209.21) rotate(-45.48)">L</text>
        <text transform="matrix(0.59, -0.81, 0.81, 0.59, 176.75, 200.77)">U</text>
        <text transform="matrix(0.45, -0.89, 0.89, 0.45, 186.29, 187.24)">B</text>
      </g>
      <g fill="currentColor" className="font-sans text-[10.49px] font-bold">
        <text transform="translate(7.92 133.62)">
          ES<tspan className="tracking-[-0.03em]" x={11.82} y={0}>T</tspan>
        </text>
        <text transform="translate(182.44 133.62)">2008</text>
      </g>
    </svg>
  );
}
