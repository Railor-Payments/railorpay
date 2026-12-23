/* eslint-disable react-refresh/only-export-components */
import { useEffect, useRef, useState, useCallback } from "react";
import { QRCodeCanvas } from "qrcode.react";

interface BrandedQRCodeProps {
  id: string;
  value: string;
  size?: number;
  level?: "L" | "M" | "Q" | "H";
  fgColor?: string;
  bgColor?: string;
  logoUrl?: string | null;
  /** @deprecated use showRailorPayBranding */
  showArcPayBranding?: boolean;
  showRailorPayBranding?: boolean;
  isPremium?: boolean; // If false, force Railor Pay logo in center
}

// Fixed global settings
const LOGO_SIZE = 40; // Fixed size for center logo
const ARCPAY_LOGO_SIZE = 20; // Size for Railor Pay logo in branding
const QUIET_ZONE = 4; // Fixed quiet zone

export function BrandedQRCode({
  id,
  value,
  size = 200,
  level = "H",
  fgColor = "#000000",
  bgColor = "#FFFFFF",
  logoUrl,
  showArcPayBranding,
  showRailorPayBranding = showArcPayBranding ?? true,
  isPremium = false,
}: BrandedQRCodeProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [arcpayLogoLoaded, setArcpayLogoLoaded] = useState(false);
  const [merchantLogoLoaded, setMerchantLogoLoaded] = useState(false);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);

  // Premium gating: non-premium merchants must use Railor Pay logo in center
  const effectiveLogoUrl = isPremium ? logoUrl : "/brand/railor-pay-mark.svg";

  // Load Railor Pay logo
  useEffect(() => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => setArcpayLogoLoaded(true);
    img.onerror = () => setArcpayLogoLoaded(false);
    img.src = "/brand/railor-pay-mark.svg";
  }, []);

  // Load merchant logo if provided (or Railor Pay logo for non-premium)
  useEffect(() => {
    if (!effectiveLogoUrl) {
      setMerchantLogoLoaded(false);
      return;
    }
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => setMerchantLogoLoaded(true);
    img.onerror = () => setMerchantLogoLoaded(false);
    img.src = effectiveLogoUrl;
  }, [effectiveLogoUrl]);

  // Track premium QR branding usage when rendered (only once per QR code)
  const hasTrackedUsage = useRef(false);
  useEffect(() => {
    if (isPremium && logoUrl && !hasTrackedUsage.current) {
      hasTrackedUsage.current = true;
      fetch("/api/premium/usage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          featureType: "qr_branding",
          metadata: { qrId: id },
        }),
      }).catch(() => {
        // Silently fail - usage tracking is non-blocking
      });
    }
  }, [isPremium, logoUrl, id]);

  // Draw Railor Pay branding overlay after QR code renders
  useEffect(() => {
    if (!showRailorPayBranding || !arcpayLogoLoaded) return;
    
    // Find QR canvas by ID
    const findQRCanvas = () => {
      const canvas = document.getElementById(id) as HTMLCanvasElement;
      if (canvas) {
        qrCanvasRef.current = canvas;
        return canvas;
      }
      return null;
    };

    const qrCanvas = findQRCanvas();
    const overlayCanvas = overlayCanvasRef.current;
    if (!qrCanvas || !overlayCanvas) {
      // Retry after a short delay
      setTimeout(() => {
        const retryCanvas = findQRCanvas();
        if (retryCanvas && overlayCanvas) {
          drawBranding(retryCanvas, overlayCanvas);
        }
      }, 200);
      return;
    }

    drawBranding(qrCanvas, overlayCanvas);
  }, [showRailorPayBranding, arcpayLogoLoaded, size, id]);

  const drawBranding = (qrCanvas: HTMLCanvasElement, overlayCanvas: HTMLCanvasElement) => {
    // Wait for QR canvas to be ready
    const checkAndDraw = () => {
      if (qrCanvas.width === 0 || qrCanvas.height === 0) {
        setTimeout(checkAndDraw, 50);
        return;
      }

      // Set overlay canvas size to match QR canvas
      overlayCanvas.width = qrCanvas.width;
      overlayCanvas.height = qrCanvas.height;

      const ctx = overlayCanvas.getContext("2d");
      if (!ctx) return;

      // Clear overlay
      ctx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);

      // Calculate branding position (bottom-right, outside QR scannable area)
      const padding = 8; // Safe margin from edge
      const textSize = 10;
      const logoSize = ARCPAY_LOGO_SIZE;
      const textSpacing = 4;
      
      // Measure text width
      ctx.font = `${textSize}px sans-serif`;
      ctx.fillStyle = "#666666";
      const text = "Powered by";
      const textMetrics = ctx.measureText(text);
      const textWidth = textMetrics.width;
      
      // Total branding width (text + spacing + logo)
      const brandingWidth = textWidth + textSpacing + logoSize;
      const brandingHeight = Math.max(textSize, logoSize);
      
      // Position: bottom-right with padding
      const x = overlayCanvas.width - brandingWidth - padding;
      const y = overlayCanvas.height - brandingHeight - padding;

      // Draw "Powered by" text
      ctx.fillStyle = "#666666";
      ctx.font = `${textSize}px sans-serif`;
      ctx.fillText(text, x, y + textSize);

      // Draw Railor Pay logo next to text
      const arcpayLogo = new Image();
      arcpayLogo.crossOrigin = "anonymous";
      arcpayLogo.onload = () => {
        const logoX = x + textWidth + textSpacing;
        const logoY = y + (brandingHeight - logoSize) / 2;
        ctx.drawImage(arcpayLogo, logoX, logoY, logoSize, logoSize);
      };
      arcpayLogo.src = "/brand/railor-pay-mark.svg";
    };

    checkAndDraw();
  };

  return (
    <div ref={containerRef} className="relative inline-block">
      {/* QR Code Canvas */}
      <div className="relative">
        <QRCodeCanvas
          id={id}
          aria-label="Payment QR code"
          value={value}
          size={size}
          level={level}
          fgColor={fgColor}
          bgColor={bgColor}
          includeMargin={true}
          imageSettings={
            merchantLogoLoaded && effectiveLogoUrl
              ? {
                  src: effectiveLogoUrl,
                  height: LOGO_SIZE,
                  width: LOGO_SIZE,
                  excavate: true,
                }
              : undefined
          }
        />
        {/* Overlay canvas for Railor Pay branding */}
        {showRailorPayBranding && (
          <canvas
            ref={overlayCanvasRef}
            className="absolute top-0 left-0 pointer-events-none"
            style={{
              width: size,
              height: size,
            }}
          />
        )}
      </div>
    </div>
  );
}

/**
 * Generate a branded QR code as PNG data URL
 * Includes center logo (if provided) and Railor Pay branding
 * Uses the rendered QR canvas from the page
 */
export async function generateBrandedQRCodePNG(
  value: string,
  options: {
    size?: number;
    level?: "L" | "M" | "Q" | "H";
    fgColor?: string;
    bgColor?: string;
    logoUrl?: string | null;
    qrCanvasId?: string;
    isPremium?: boolean;
  } = {}
): Promise<string> {
  const {
    size = 512,
    level = "H",
    fgColor = "#000000",
    bgColor = "#FFFFFF",
    logoUrl,
    qrCanvasId,
    isPremium = false,
  } = options;

  // Premium gating: non-premium merchants must use Railor Pay logo in center
  const effectiveLogoUrl = isPremium ? logoUrl : "/brand/railor-pay-mark.svg";

  // Try to use existing QR canvas if available
  let qrCanvas: HTMLCanvasElement | null = null;
  if (qrCanvasId) {
    qrCanvas = document.getElementById(qrCanvasId) as HTMLCanvasElement;
  }

  // Create a new canvas for the final image
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Failed to get canvas context");

  // If we have an existing QR canvas, use it (scaled up)
  if (qrCanvas && qrCanvas.width > 0 && qrCanvas.height > 0) {
    // Use high-quality scaling
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(qrCanvas, 0, 0, size, size);
  } else {
    // If canvas not found, we need to generate QR code
    // Try to use qrcode library if available (it might be bundled)
    try {
      // Dynamic import - this will work if qrcode is available
      const QRCode = (await import("qrcode")).default;
      const qrDataUrl = await QRCode.toDataURL(value, {
        width: size,
        margin: QUIET_ZONE,
        color: {
          dark: fgColor,
          light: bgColor,
        },
        errorCorrectionLevel: level,
      });
      
      const qrImg = new Image();
      await new Promise<void>((resolve, reject) => {
        qrImg.onload = () => {
          ctx.drawImage(qrImg, 0, 0);
          resolve();
        };
        qrImg.onerror = reject;
        qrImg.src = qrDataUrl;
      });
    } catch (error) {
      // If qrcode library is not available, we need to install it or use server API
      // For now, throw an error with helpful message
      console.error("qrcode library not available. Please install it: npm install qrcode");
      throw new Error("QR code generation library not available. Please ensure the QR code is rendered on the page before downloading.");
    }
  }

  // Draw center logo if provided (or Railor Pay logo for non-premium)
  if (effectiveLogoUrl) {
    try {
      const logoImg = new Image();
      logoImg.crossOrigin = "anonymous";
      await new Promise<void>((resolve, reject) => {
        logoImg.onload = () => {
          const logoX = (size - LOGO_SIZE) / 2;
          const logoY = (size - LOGO_SIZE) / 2;
          // Draw background for logo
          ctx.fillStyle = bgColor;
          ctx.fillRect(logoX - 2, logoY - 2, LOGO_SIZE + 4, LOGO_SIZE + 4);
          ctx.drawImage(logoImg, logoX, logoY, LOGO_SIZE, LOGO_SIZE);
          resolve();
        };
        logoImg.onerror = () => {
          console.warn("Failed to load merchant logo");
          resolve(); // Continue without logo
        };
        logoImg.src = effectiveLogoUrl;
      });
    } catch (error) {
      console.warn("Failed to load merchant logo:", error);
    }
  }

  // Draw Railor Pay branding (bottom-right)
  const padding = Math.max(8, size / 25); // Scale padding with size
  const textSize = Math.max(10, size / 20);
  const logoSize = Math.max(ARCPAY_LOGO_SIZE, size / 10);
  const textSpacing = Math.max(4, size / 50);

  ctx.font = `${textSize}px sans-serif`;
  ctx.fillStyle = "#666666";
  const text = "Powered by";
  const textMetrics = ctx.measureText(text);
  const textWidth = textMetrics.width;

  const brandingWidth = textWidth + textSpacing + logoSize;
  const brandingHeight = Math.max(textSize, logoSize);

  const x = size - brandingWidth - padding;
  const y = size - brandingHeight - padding;

  // Draw text
  ctx.fillText(text, x, y + textSize);

  // Draw Railor Pay logo
  try {
    const arcpayLogo = new Image();
    arcpayLogo.crossOrigin = "anonymous";
    await new Promise<void>((resolve, reject) => {
      arcpayLogo.onload = () => {
        const logoX = x + textWidth + textSpacing;
        const logoY = y + (brandingHeight - logoSize) / 2;
        ctx.drawImage(arcpayLogo, logoX, logoY, logoSize, logoSize);
        resolve();
      };
      arcpayLogo.onerror = () => {
        console.warn("Failed to load Railor Pay logo");
        resolve(); // Continue without logo
      };
      arcpayLogo.src = "/brand/railor-pay-mark.svg";
    });
  } catch (error) {
    console.warn("Failed to load Railor Pay logo:", error);
  }

  return canvas.toDataURL("image/png");
}

/**
 * Generate a branded QR code as SVG string
 * Includes center logo (if provided) and Railor Pay branding
 */
export async function generateBrandedQRCodeSVG(
  value: string,
  options: {
    size?: number;
    level?: "L" | "M" | "Q" | "H";
    fgColor?: string;
    bgColor?: string;
    logoUrl?: string | null;
    isPremium?: boolean;
  } = {}
): Promise<string> {
  const {
    size = 512,
    level = "H",
    fgColor = "#000000",
    bgColor = "#FFFFFF",
    logoUrl,
    isPremium = false,
  } = options;

  // Premium gating: non-premium merchants must use Railor Pay logo in center
  const effectiveLogoUrl = isPremium ? logoUrl : "/brand/railor-pay-mark.svg";

  try {
    // Import QR code library dynamically
    const QRCode = (await import("qrcode")).default;

    // Generate QR code SVG
    const qrSvg = await QRCode.toString(value, {
      type: "svg",
      width: size,
      margin: QUIET_ZONE,
      color: {
        dark: fgColor,
        light: bgColor,
      },
      errorCorrectionLevel: level,
    });

    // Parse SVG and add logo + branding
    const parser = new DOMParser();
    const svgDoc = parser.parseFromString(qrSvg, "image/svg+xml");
    const svg = svgDoc.documentElement;

    // Add center logo if provided (or Railor Pay logo for non-premium)
    if (effectiveLogoUrl) {
      const logoX = (size - LOGO_SIZE) / 2;
      const logoY = (size - LOGO_SIZE) / 2;
      
      // Add white background for logo
      const bgRect = svgDoc.createElementNS("http://www.w3.org/2000/svg", "rect");
      bgRect.setAttribute("x", String(logoX - 2));
      bgRect.setAttribute("y", String(logoY - 2));
      bgRect.setAttribute("width", String(LOGO_SIZE + 4));
      bgRect.setAttribute("height", String(LOGO_SIZE + 4));
      bgRect.setAttribute("fill", bgColor);
      svg.appendChild(bgRect);

      // Add logo image
      const logoImg = svgDoc.createElementNS("http://www.w3.org/2000/svg", "image");
      logoImg.setAttribute("href", effectiveLogoUrl);
      logoImg.setAttribute("x", String(logoX));
      logoImg.setAttribute("y", String(logoY));
      logoImg.setAttribute("width", String(LOGO_SIZE));
      logoImg.setAttribute("height", String(LOGO_SIZE));
      svg.appendChild(logoImg);
    }

    // Add Railor Pay branding (bottom-right)
    const padding = Math.max(8, size / 25);
    const textSize = Math.max(10, size / 20);
    const logoSize = Math.max(ARCPAY_LOGO_SIZE, size / 10);
    const textSpacing = Math.max(4, size / 50);

    // Create text element
    const text = svgDoc.createElementNS("http://www.w3.org/2000/svg", "text");
    text.setAttribute("x", String(size - padding - logoSize - textSpacing - 60)); // Approximate text width for "Powered by"
    text.setAttribute("y", String(size - padding - logoSize / 2 + textSize / 2));
    text.setAttribute("font-size", String(textSize));
    text.setAttribute("font-family", "sans-serif");
    text.setAttribute("fill", "#666666");
    text.textContent = "Powered by";
    svg.appendChild(text);

    // Add Railor Pay logo
    const arcpayLogo = svgDoc.createElementNS("http://www.w3.org/2000/svg", "image");
    arcpayLogo.setAttribute("href", "/brand/railor-pay-mark.svg");
    arcpayLogo.setAttribute("x", String(size - padding - logoSize));
    arcpayLogo.setAttribute("y", String(size - padding - logoSize));
    arcpayLogo.setAttribute("width", String(logoSize));
    arcpayLogo.setAttribute("height", String(logoSize));
    svg.appendChild(arcpayLogo);

    // Serialize back to string
    const serializer = new XMLSerializer();
    return serializer.serializeToString(svg);
  } catch (error) {
    console.error("Failed to generate SVG QR code:", error);
    // Return a simple fallback SVG
    return `<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">
      <rect width="${size}" height="${size}" fill="${bgColor}"/>
      <text x="${size/2}" y="${size/2}" font-family="sans-serif" font-size="12" fill="${fgColor}" text-anchor="middle">QR Code</text>
    </svg>`;
  }
}
