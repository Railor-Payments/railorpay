import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Monitor, Smartphone } from "lucide-react";

interface MobileRestrictionProps {
  children: React.ReactNode;
}

const MOBILE_BREAKPOINT = 768;

export function MobileRestriction({ children }: MobileRestrictionProps) {
  const [isMobile, setIsMobile] = useState<boolean | null>(null);

  useEffect(() => {
    // Check immediately on mount
    const checkMobile = () => {
      setIsMobile(window.innerWidth < MOBILE_BREAKPOINT);
    };

    // Initial check
    checkMobile();

    // Listen for resize events
    const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`);
    const handleChange = () => {
      checkMobile();
    };

    mql.addEventListener("change", handleChange);
    window.addEventListener("resize", checkMobile);

    return () => {
      mql.removeEventListener("change", handleChange);
      window.removeEventListener("resize", checkMobile);
    };
  }, []);

  // Show nothing while checking (prevents flash)
  if (isMobile === null) {
    return null;
  }

  if (isMobile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <Card className="w-full max-w-md border-2">
          <CardHeader className="text-center space-y-4">
            <div className="mx-auto w-16 h-16 rounded-full bg-muted flex items-center justify-center">
              <Smartphone className="w-8 h-8 text-muted-foreground" />
            </div>
            <CardTitle className="text-2xl">Desktop Experience Required</CardTitle>
            <CardDescription className="text-base">
              For the best experience, please open this application on a desktop or laptop computer.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-center gap-3 p-4 bg-muted/50 rounded-lg">
              <Monitor className="w-6 h-6 text-primary" />
              <p className="text-sm text-muted-foreground">
                This application is optimized for desktop viewing and provides enhanced features on larger screens.
              </p>
            </div>
            <div className="pt-2 text-center">
              <p className="text-xs text-muted-foreground">
                Switch to a desktop or laptop to access the full application.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}
