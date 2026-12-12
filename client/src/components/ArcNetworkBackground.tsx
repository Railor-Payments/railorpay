import { useEffect, useRef } from "react";

/**
 * ArcNetworkBackground - Decorative background layer for landing page
 * 
 * Provides Arc Network-style visual aesthetic:
 * - Deep blue → navy gradient background
 * - Animated grid overlay (very subtle, 3% opacity)
 * - Large curved SVG arcs (decorative, low opacity)
 * - Slow ambient animation (GPU-accelerated)
 * 
 * This component is purely decorative and does NOT affect:
 * - Layout or content positioning
 * - User interactions (pointer-events: none)
 * - Business logic or data flow
 */
export function ArcNetworkBackground() {
    const gridRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        // Respect user's motion preferences
        const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        if (prefersReducedMotion && gridRef.current) {
            gridRef.current.style.animation = 'none';
        }
    }, []);

    return (
        <div
            className="fixed inset-0 -z-50 overflow-hidden pointer-events-none"
            aria-hidden="true"
        >
            {/* Deep blue gradient background - Arc Network style */}
            <div
                className="absolute inset-0"
                style={{
                    background: `
            radial-gradient(ellipse 80% 60% at 50% -10%, rgba(59, 130, 246, 0.2), transparent 50%),
            radial-gradient(ellipse 70% 50% at 90% 40%, rgba(99, 102, 241, 0.15), transparent 50%),
            radial-gradient(ellipse 60% 50% at 10% 60%, rgba(79, 70, 229, 0.1), transparent 50%),
            linear-gradient(180deg, #0a1628 0%, #050b14 50%, #020408 100%)
          `
                }}
            />

            {/* Animated grid overlay - very subtle */}
            <div
                ref={gridRef}
                className="absolute inset-0 opacity-[0.03]"
                style={{
                    backgroundImage: `
            linear-gradient(rgba(59, 130, 246, 0.5) 1px, transparent 1px),
            linear-gradient(90deg, rgba(59, 130, 246, 0.5) 1px, transparent 1px)
          `,
                    backgroundSize: '80px 80px',
                    animation: 'gridPulse 30s ease-in-out infinite',
                }}
            />

            {/* Large curved arc - top right */}
            <svg
                className="absolute -top-40 -right-40 w-[800px] h-[800px] opacity-[0.06]"
                viewBox="0 0 800 800"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                style={{
                    animation: 'arcFloat 40s ease-in-out infinite',
                }}
            >
                <path
                    d="M 100 0 Q 400 200 800 100 Q 600 400 800 800"
                    stroke="url(#arcGradient1)"
                    strokeWidth="2"
                    fill="none"
                    strokeLinecap="round"
                />
                <defs>
                    <linearGradient id="arcGradient1" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="rgba(59, 130, 246, 0.8)" />
                        <stop offset="50%" stopColor="rgba(99, 102, 241, 0.6)" />
                        <stop offset="100%" stopColor="rgba(139, 92, 246, 0.4)" />
                    </linearGradient>
                </defs>
            </svg>

            {/* Large curved arc - bottom left */}
            <svg
                className="absolute -bottom-40 -left-40 w-[700px] h-[700px] opacity-[0.05]"
                viewBox="0 0 700 700"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                style={{
                    animation: 'arcFloat 35s ease-in-out infinite reverse',
                }}
            >
                <path
                    d="M 0 200 Q 200 100 400 200 Q 600 300 700 200"
                    stroke="url(#arcGradient2)"
                    strokeWidth="2"
                    fill="none"
                    strokeLinecap="round"
                />
                <defs>
                    <linearGradient id="arcGradient2" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="rgba(79, 70, 229, 0.6)" />
                        <stop offset="100%" stopColor="rgba(59, 130, 246, 0.4)" />
                    </linearGradient>
                </defs>
            </svg>

            {/* Subtle radial glow accent - center */}
            <div
                className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] opacity-[0.08]"
                style={{
                    background: 'radial-gradient(circle, rgba(99, 102, 241, 0.3), transparent 70%)',
                    filter: 'blur(60px)',
                    animation: 'glowPulse 25s ease-in-out infinite',
                }}
            />

            {/* CSS Animations - GPU accelerated */}
            <style>{`
        @keyframes gridPulse {
          0%, 100% { opacity: 0.03; }
          50% { opacity: 0.04; }
        }

        @keyframes arcFloat {
          0%, 100% { 
            transform: translateY(0) translateX(0);
          }
          50% { 
            transform: translateY(-20px) translateX(10px);
          }
        }

        @keyframes glowPulse {
          0%, 100% { 
            opacity: 0.08;
            transform: translate(-50%, -50%) scale(1);
          }
          50% { 
            opacity: 0.12;
            transform: translate(-50%, -50%) scale(1.05);
          }
        }

        /* Respect reduced motion preference */
        @media (prefers-reduced-motion: reduce) {
          * {
            animation-duration: 0.01ms !important;
            animation-iteration-count: 1 !important;
          }
        }
      `}</style>
        </div>
    );
}
