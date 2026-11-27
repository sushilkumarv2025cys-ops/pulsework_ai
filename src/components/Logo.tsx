export function Logo({ size = 'md', light = false }: { size?: 'sm' | 'md' | 'lg'; light?: boolean }) {
  const dims = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-16 w-16' : 'h-10 w-10';
  const text = size === 'sm' ? 'text-sm' : size === 'lg' ? 'text-3xl' : 'text-lg';
  return (
    <div className="flex items-center gap-2.5">
      <div
        className={`${dims} rounded-xl flex items-center justify-center shadow-lg shadow-red-500/30`}
        style={{
          background: 'linear-gradient(135deg, #FBBF24 0%, #F97316 55%, #DC2626 100%)',
          transform: 'perspective(200px) rotateX(8deg) rotateY(-8deg)',
        }}
      >
        <span
          className={`font-extrabold text-white ${text}`}
          style={{ lineHeight: 1, textShadow: '0 2px 4px rgba(0,0,0,0.25)' }}
        >
          P
        </span>
      </div>
      <span className={`${text} font-bold tracking-tight ${light ? 'text-white' : 'text-neutral-900'}`}>
        Pulse Work <span className="text-red-600">AI</span>
      </span>
    </div>
  );
}
