interface DecoDividerProps {
  tone?: 'light' | 'dark';
  className?: string;
}

export function DecoDivider({ tone = 'light', className = '' }: DecoDividerProps) {
  const lineClass =
    tone === 'dark'
      ? 'bg-gradient-to-r from-[#F2A149]/55 via-white/15 to-transparent'
      : 'bg-gradient-to-r from-[#B85A06]/50 via-[#DFD3C1] to-transparent';
  const diamondClass = tone === 'dark' ? 'bg-[#F2A149]' : 'bg-[#B85A06]';

  return (
    <div aria-hidden="true" className={`flex items-center gap-2.5 ${className}`}>
      <span className={`h-1.5 w-1.5 shrink-0 rotate-45 ${diamondClass}`} />
      <span className={`h-px flex-1 ${lineClass}`} />
    </div>
  );
}
