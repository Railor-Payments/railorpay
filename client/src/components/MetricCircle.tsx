import { useEffect, useState } from "react";

interface MetricCircleProps {
    value: number;
    max: number;
    label: string;
    color?: string;
    gradient?: [string, string];
    size?: number;
    strokeWidth?: number;
}

export function MetricCircle({
    value,
    max,
    label,
    color,
    gradient = ["#22C55E", "#16A34A"],
    size = 200,
    strokeWidth = 12,
}: MetricCircleProps) {
    const [animatedValue, setAnimatedValue] = useState(0);

    // Calculate percentage
    const percentage = max > 0 ? (value / max) * 100 : 0;

    // Circle calculations
    const radius = (size - strokeWidth) / 2;
    const circumference = 2 * Math.PI * radius;
    const strokeDashoffset = circumference - (animatedValue / 100) * circumference;

    // Animate on mount
    useEffect(() => {
        const timer = setTimeout(() => {
            setAnimatedValue(percentage);
        }, 100);
        return () => clearTimeout(timer);
    }, [percentage]);

    // Gradient ID for unique SVG reference
    const gradientId = `gradient-${label.replace(/\s+/g, '-')}`;

    return (
        <div className="flex flex-col items-center gap-4">
            <div className="relative" style={{ width: size, height: size }}>
                <svg
                    width={size}
                    height={size}
                    className="transform -rotate-90"
                >
                    {/* Gradient definition */}
                    <defs>
                        <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
                            <stop offset="0%" stopColor={gradient[0]} />
                            <stop offset="100%" stopColor={gradient[1]} />
                        </linearGradient>
                    </defs>

                    {/* Background circle */}
                    <circle
                        cx={size / 2}
                        cy={size / 2}
                        r={radius}
                        fill="none"
                        stroke="rgba(255, 255, 255, 0.05)"
                        strokeWidth={strokeWidth}
                    />

                    {/* Progress circle */}
                    <circle
                        cx={size / 2}
                        cy={size / 2}
                        r={radius}
                        fill="none"
                        stroke={color || `url(#${gradientId})`}
                        strokeWidth={strokeWidth}
                        strokeDasharray={circumference}
                        strokeDashoffset={strokeDashoffset}
                        strokeLinecap="round"
                        className="transition-all duration-1000 ease-out"
                    />
                </svg>

                {/* Center text */}
                <div className="absolute inset-0 flex items-center justify-center">
                    <div className="text-center">
                        <div className="text-4xl font-bold text-foreground">
                            {percentage.toFixed(1)}%
                        </div>
                    </div>
                </div>
            </div>

            {/* Label */}
            <div className="text-sm text-muted-foreground font-medium">
                {label}
            </div>
        </div>
    );
}
