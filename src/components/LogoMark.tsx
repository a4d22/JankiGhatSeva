/** Janki Ghat Seva mark: a diya (oil lamp) with its flame above the river. Same artwork as public/logo.svg. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" aria-hidden="true" className={className}>
      <circle cx="60" cy="60" r="56" fill="#FFF7ED" stroke="#B45309" strokeWidth="4" />
      <path d="M60 40 C53 49 51 55 55 62 Q60 67 65 62 C69 55 67 49 60 40 Z" fill="#F59E0B" />
      <path d="M60 46 C57 52 57 56 60 60 C63 56 63 52 60 46 Z" fill="#FDE68A" />
      <path d="M34 70 H86 Q84 86 60 88 Q36 86 34 70 Z" fill="#B45309" />
      <g fill="none" stroke="#B45309" strokeWidth="3" strokeLinecap="round">
        <path d="M30 98 q7.5 -5 15 0 t15 0 t15 0 t15 0" />
        <path d="M40 106 q7.5 -5 15 0 t15 0 t15 0" />
      </g>
    </svg>
  );
}
