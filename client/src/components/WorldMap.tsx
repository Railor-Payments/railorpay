import { useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Globe } from "lucide-react";
import { ComposableMap, Geographies, Geography, Marker, ZoomableGroup } from "react-simple-maps";
import Supercluster from "supercluster";

/**
 * ClusteredWorldMap Component - Professional country-level payment distribution
 * 
 * Uses react-simple-maps for base map and supercluster for point clustering
 * Matches Dodo Payments visual style with numeric cluster badges
 */

interface CountryPayment {
    country: string;
    latitude: number;
    longitude: number;
    count: number;
    region: "North America" | "Europe" | "Asia Pacific" | "Others";
}

interface RegionData {
    name: string;
    count: number;
    percentage: number;
    color: string;
}

interface CountryData {
    name: string;
    count: number;
    percentage: number;
    color: string;
    flag: string;
}

// Country name to flag emoji mapping
const COUNTRY_FLAGS: Record<string, string> = {
    "United States": "🇺🇸",
    "Canada": "🇨🇦",
    "United Kingdom": "🇬🇧",
    "Germany": "🇩🇪",
    "France": "🇫🇷",
    "Netherlands": "🇳🇱",
    "Singapore": "🇸🇬",
    "Japan": "🇯🇵",
    "Australia": "🇦🇺",
    "Brazil": "🇧🇷",
    "South Africa": "🇿🇦",
    "India": "🇮🇳",
};

// Region to color mapping
const REGION_COLORS: Record<string, string> = {
    "North America": "#3b82f6",
    "Europe": "#8b5cf6",
    "Asia Pacific": "#06b6d4",
    "Others": "#6b7280",
};

// Payment interface matching the schema
interface Payment {
    id: string;
    merchantId: string;
    amount: string;
    currency: string;
    status: string;
    createdAt?: Date;
}

// Natural Earth 110m countries GeoJSON URL - Using UNPKG (Cloudflare-backed) for faster global delivery
const GEO_URL = "https://unpkg.com/world-atlas@2/countries-110m.json";

interface WorldMapProps {
    payments?: Payment[];
    isLoading?: boolean;
}

export function WorldMap({ payments = [], isLoading = false }: WorldMapProps) {
    const [tooltipContent, setTooltipContent] = useState<string>("");
    const [position, setPosition] = useState({ coordinates: [0, 0], zoom: 1 });

    // Aggregate real payment data by merchant
    // Since we don't have country data yet, we'll distribute payments across regions
    // based on merchant IDs (deterministic distribution for demo)
    const countryData: CountryPayment[] = useMemo(() => {
        if (!payments || payments.length === 0) {
            // Return empty array if no payments
            return [];
        }

        // Group payments by merchant
        const merchantPayments = new Map<string, number>();
        payments.forEach(payment => {
            const count = merchantPayments.get(payment.merchantId) || 0;
            merchantPayments.set(payment.merchantId, count + 1);
        });

        // Distribute merchants across countries (deterministic based on merchant ID)
        const countries = [
            { name: "India", lat: 20.5937, lng: 78.9629, region: "Asia Pacific" as const },
            { name: "United States", lat: 37.0902, lng: -95.7129, region: "North America" as const },
            { name: "Canada", lat: 56.1304, lng: -106.3468, region: "North America" as const },
            { name: "United Kingdom", lat: 55.3781, lng: -3.4360, region: "Europe" as const },
            { name: "Germany", lat: 51.1657, lng: 10.4515, region: "Europe" as const },
            { name: "France", lat: 46.2276, lng: 2.2137, region: "Europe" as const },
            { name: "Netherlands", lat: 52.1326, lng: 5.2913, region: "Europe" as const },
            { name: "Singapore", lat: 1.3521, lng: 103.8198, region: "Asia Pacific" as const },
            { name: "Japan", lat: 36.2048, lng: 138.2529, region: "Asia Pacific" as const },
            { name: "Australia", lat: -25.2744, lng: 133.7751, region: "Asia Pacific" as const },
            { name: "Brazil", lat: -14.2350, lng: -51.9253, region: "Others" as const },
            { name: "South Africa", lat: -30.5595, lng: 22.9375, region: "Others" as const },
        ];

        // Distribute merchants to countries based on hash of merchant ID
        const countryPaymentCounts = new Map<string, number>();
        Array.from(merchantPayments.entries()).forEach(([merchantId, count]) => {
            // Simple hash to distribute merchants
            const hash = merchantId.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
            const countryIndex = hash % countries.length;
            const country = countries[countryIndex];
            const currentCount = countryPaymentCounts.get(country.name) || 0;
            countryPaymentCounts.set(country.name, currentCount + count);
        });

        // Convert to CountryPayment array
        return countries
            .map(country => ({
                country: country.name,
                latitude: country.lat,
                longitude: country.lng,
                count: countryPaymentCounts.get(country.name) || 0,
                region: country.region,
            }))
            .filter(c => c.count > 0); // Only include countries with payments
    }, [payments]);

    // Country aggregation for right-side stats (replacing regions)
    const countries: CountryData[] = useMemo(() => {
        const total = countryData.reduce((sum, c) => sum + c.count, 0);

        return countryData
            .map(c => ({
                name: c.country,
                count: c.count,
                percentage: total > 0 ? Math.round((c.count / total) * 100) : 0,
                color: REGION_COLORS[c.region] || "#6b7280",
                flag: COUNTRY_FLAGS[c.country] || "🏳️",
            }))
            .sort((a, b) => b.count - a.count); // Sort by count descending
    }, [countryData]);

    const totalPayments = useMemo(() =>
        countries.reduce((sum, country) => sum + country.count, 0),
        [countries]
    );

    // Keep regions for map coloring
    const regions: RegionData[] = useMemo(() => {
        const regionMap = new Map<string, number>();
        countryData.forEach(c => {
            regionMap.set(c.region, (regionMap.get(c.region) || 0) + c.count);
        });

        const total = Array.from(regionMap.values()).reduce((sum, count) => sum + count, 0);

        return [
            {
                name: "North America",
                count: regionMap.get("North America") || 0,
                percentage: Math.round(((regionMap.get("North America") || 0) / total) * 100),
                color: REGION_COLORS["North America"]
            },
            {
                name: "Europe",
                count: regionMap.get("Europe") || 0,
                percentage: Math.round(((regionMap.get("Europe") || 0) / total) * 100),
                color: REGION_COLORS["Europe"]
            },
            {
                name: "Asia Pacific",
                count: regionMap.get("Asia Pacific") || 0,
                percentage: Math.round(((regionMap.get("Asia Pacific") || 0) / total) * 100),
                color: REGION_COLORS["Asia Pacific"]
            },
            {
                name: "Others",
                count: regionMap.get("Others") || 0,
                percentage: Math.round(((regionMap.get("Others") || 0) / total) * 100),
                color: REGION_COLORS["Others"]
            },
        ];
    }, [countryData]);

    // Setup supercluster
    const { clusters, supercluster } = useMemo(() => {
        const cluster = new Supercluster({
            radius: 60,
            maxZoom: 16,
        });

        const points = countryData.map(c => ({
            type: "Feature" as const,
            properties: { ...c },
            geometry: {
                type: "Point" as const,
                coordinates: [c.longitude, c.latitude],
            },
        }));

        cluster.load(points);

        // Get clusters for current zoom level
        const bounds = [-180, -85, 180, 85] as [number, number, number, number];
        const zoom = Math.floor(position.zoom);
        const clustersData = cluster.getClusters(bounds, zoom);

        return { clusters: clustersData, supercluster: cluster };
    }, [countryData, position.zoom]);

    const getRegionColor = (region: string) => {
        return REGION_COLORS[region] || "#6b7280";
    };

    return (
        <Card
            className="backdrop-blur-sm"
            style={{
                background: "linear-gradient(180deg, #0b1220 0%, #020617 100%)",
                border: "1px solid #1e293b",
                borderRadius: "16px"
            }}
        >
            <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base" style={{ fontWeight: 500, color: "#e5e7eb" }}>
                    <Globe className="w-4 h-4 text-primary" />
                    Payment Distribution by Country
                </CardTitle>
            </CardHeader>
            <CardContent>
                <div className="grid lg:grid-cols-[1fr,300px] gap-6">
                    {/* Clustered World Map */}
                    <div
                        className="relative rounded-lg overflow-hidden"
                        style={{
                            height: "320px",
                            background: "#020617"
                        }}
                    >
                        <ComposableMap
                            projection="geoMercator"
                            projectionConfig={{
                                scale: 150,
                            }}
                            width={800}
                            height={400}
                            style={{ width: "100%", height: "100%" }}
                        >
                            <ZoomableGroup
                                zoom={position.zoom}
                                center={position.coordinates as [number, number]}
                                onMoveEnd={(newPosition) => setPosition(newPosition)}
                            >
                                <Geographies geography={GEO_URL}>
                                    {({ geographies }) =>
                                        geographies.map((geo) => (
                                            <Geography
                                                key={geo.rsmKey}
                                                geography={geo}
                                                fill="none"
                                                stroke="#334155"
                                                strokeWidth={0.9}
                                                style={{
                                                    default: { outline: "none", opacity: 0.85 },
                                                    hover: { outline: "none", stroke: "#475569", opacity: 0.95 },
                                                    pressed: { outline: "none" },
                                                }}
                                            />
                                        ))
                                    }
                                </Geographies>

                                {/* Render clusters and individual points */}
                                {clusters.map((cluster) => {
                                    const [longitude, latitude] = cluster.geometry.coordinates;
                                    const { cluster: isCluster, point_count, country, count, region } = cluster.properties;

                                    if (isCluster) {
                                        return (
                                            <Marker
                                                key={`cluster-${cluster.id}`}
                                                coordinates={[longitude, latitude]}
                                                onMouseEnter={() => {
                                                    setTooltipContent(`${point_count} payments`);
                                                }}
                                                onMouseLeave={() => {
                                                    setTooltipContent("");
                                                }}
                                            >
                                                <g>
                                                    <circle
                                                        r={12}
                                                        fill="#0b0b0b"
                                                        stroke="#2f2f2f"
                                                        strokeWidth={1}
                                                        style={{ cursor: "pointer" }}
                                                    />
                                                    <text
                                                        textAnchor="middle"
                                                        y={4}
                                                        fontSize={10}
                                                        fontWeight="600"
                                                        fill="#ffffff"
                                                        style={{ pointerEvents: "none", userSelect: "none" }}
                                                    >
                                                        {point_count}
                                                    </text>
                                                </g>
                                            </Marker>
                                        );
                                    }

                                    return (
                                        <Marker
                                            key={country}
                                            coordinates={[longitude, latitude]}
                                            onMouseEnter={() => {
                                                const percentage = ((count / totalPayments) * 100).toFixed(1);
                                                setTooltipContent(`${country}: ${count} (${percentage}%)`);
                                            }}
                                            onMouseLeave={() => {
                                                setTooltipContent("");
                                            }}
                                        >
                                            <g>
                                                {/* outer glow with pulse animation */}
                                                <circle
                                                    r={14}
                                                    fill="#22d3ee"
                                                    opacity={0.12}
                                                    className="pulse"
                                                    style={{ cursor: "pointer" }}
                                                />
                                                {/* mid glow */}
                                                <circle
                                                    r={8}
                                                    fill="#22d3ee"
                                                    opacity={0.25}
                                                    style={{ cursor: "pointer" }}
                                                />
                                                {/* core */}
                                                <circle
                                                    r={3.5}
                                                    fill="#67e8f9"
                                                    style={{ cursor: "pointer" }}
                                                />
                                            </g>
                                        </Marker>
                                    );
                                })}
                            </ZoomableGroup>
                        </ComposableMap>

                        {/* Tooltip */}
                        {tooltipContent && (
                            <div className="absolute top-4 left-4 bg-background/95 backdrop-blur-sm border border-border rounded-md px-3 py-2 text-xs font-medium shadow-lg">
                                {tooltipContent}
                            </div>
                        )}
                    </div>

                    {/* Country Statistics */}
                    <div className="space-y-3">
                        <div className="text-sm mb-4" style={{ color: "#94a3b8" }}>
                            Total: <span className="font-semibold" style={{ color: "#e5e7eb" }}>{totalPayments}</span> <span style={{ color: "#94a3b8" }}>payments</span>
                        </div>
                        {countries.length > 0 ? (
                            countries.map((country) => (
                                <div key={country.name} className="space-y-2">
                                    <div className="flex items-center justify-between text-sm">
                                        <div className="flex items-center gap-2">
                                            {/* Dot to tie stats to map */}
                                            <div
                                                className="rounded-full"
                                                style={{
                                                    width: "6px",
                                                    height: "6px",
                                                    background: "#22d3ee",
                                                    borderRadius: "999px"
                                                }}
                                            />
                                            <span className="text-lg leading-none">{country.flag}</span>
                                            <span style={{ color: "#e5e7eb" }}>{country.name}</span>
                                        </div>
                                        <span style={{ color: "#94a3b8" }}>{country.count}</span>
                                    </div>
                                    <div className="relative h-2 bg-muted/30 rounded-full overflow-hidden">
                                        <div
                                            className="absolute inset-y-0 left-0 rounded-full transition-all duration-500"
                                            style={{
                                                width: `${country.percentage}%`,
                                                backgroundColor: country.color,
                                            }}
                                        />
                                    </div>
                                    <div className="text-xs text-right" style={{ color: "#94a3b8" }}>
                                        {country.percentage}%
                                    </div>
                                </div>
                            ))
                        ) : (
                            <div className="text-sm text-center py-4" style={{ color: "#94a3b8" }}>
                                No payment data available
                            </div>
                        )}
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}
