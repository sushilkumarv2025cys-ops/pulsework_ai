import { useMouseParallax } from '@/components/Motion';

export function Scene() {
  const { x, y } = useMouseParallax();

  const float = (depth: number) => ({
    transform: `translate3d(${x * depth}px, ${y * depth}px, 0)`,
    transition: 'transform 200ms ease-out',
  });

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {/* base gradient wash */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 80% 60% at 20% 10%, rgba(251,191,36,0.35), transparent 60%), radial-gradient(ellipse 70% 60% at 85% 80%, rgba(220,38,38,0.28), transparent 60%), linear-gradient(160deg, #FFFBEB 0%, #FFFFFF 45%, #FEF2F2 100%)',
        }}
      />
      {/* grid lines */}
      <div
        className="absolute inset-0 opacity-[0.06]"
        style={{
          backgroundImage:
            'linear-gradient(#DC2626 1px, transparent 1px), linear-gradient(90deg, #F59E0B 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />
      {/* 3D spheres reacting to cursor */}
      <div className="absolute top-[12%] left-[8%] h-40 w-40 rounded-full" style={float(30)}>
        <div
          className="h-full w-full rounded-full shadow-2xl"
          style={{
            background: 'radial-gradient(circle at 32% 28%, #FDE68A 0%, #F59E0B 55%, #B45309 100%)',
          }}
        />
      </div>
      <div className="absolute top-[55%] right-[10%] h-56 w-56 rounded-full" style={float(-40)}>
        <div
          className="h-full w-full rounded-full shadow-2xl"
          style={{
            background: 'radial-gradient(circle at 30% 25%, #FCA5A5 0%, #DC2626 60%, #7F1D1D 100%)',
          }}
        />
      </div>
      <div className="absolute bottom-[8%] left-[28%] h-20 w-20 rounded-full" style={float(55)}>
        <div
          className="h-full w-full rounded-full shadow-xl"
          style={{
            background: 'radial-gradient(circle at 35% 30%, #FEF3C7 0%, #F97316 70%, #9A3412 100%)',
          }}
        />
      </div>
      {/* 3D rotating cubes */}
      <div className="absolute top-[20%] right-[22%]" style={float(45)}>
        <div
          className="h-16 w-16 rounded-2xl shadow-xl animate-[spin_14s_linear_infinite]"
          style={{
            background: 'linear-gradient(135deg, #F59E0B 0%, #DC2626 100%)',
            transform: 'rotateX(45deg) rotateZ(45deg)',
          }}
        />
      </div>
      <div className="absolute bottom-[18%] right-[32%]" style={float(-25)}>
        <div
          className="h-10 w-10 rounded-lg shadow-lg animate-[spin_10s_linear_infinite_reverse]"
          style={{
            background: 'linear-gradient(135deg, #FBBF24 0%, #EF4444 100%)',
            transform: 'rotateX(45deg) rotateZ(45deg)',
          }}
        />
      </div>
      {/* soft blur blobs */}
      <div
        className="absolute top-1/3 left-1/2 h-72 w-72 rounded-full blur-3xl opacity-40"
        style={{ background: '#FBBF24', ...float(18) }}
      />
    </div>
  );
}
