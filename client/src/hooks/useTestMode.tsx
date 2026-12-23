import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { readTestModePreference, writeTestModePreference } from "@/lib/testModeStorage";

interface TestModeContextType {
  testMode: boolean;
  setTestMode: (value: boolean) => void;
  toggleTestMode: () => void;
  isActivated: boolean | undefined;
  canUseLiveMode: boolean;
}

const TestModeContext = createContext<TestModeContextType | undefined>(undefined);

export function TestModeProvider({ children }: { children: ReactNode }) {
  const [testMode, setTestModeState] = useState<boolean>(() => {
    // Load from localStorage, default to true for v1
    if (typeof window !== "undefined") {
      const stored = readTestModePreference();
      return stored !== null ? stored : true;
    }
    return true;
  });

  // Only the workspace needs this. Public and checkout pages have no session to ask about.
  const [path] = useLocation();
  const { data: activationStatus, isLoading: isActivationLoading } = useQuery<{ activated: boolean; isVerified?: boolean }>({
    queryKey: ["/api/business/activation-status"],
    enabled: typeof window !== "undefined" && /^\/(dashboard|developers|activate)(\/|$)/.test(path),
    retry: false,
    refetchOnWindowFocus: true,
  });

  const isActivated = activationStatus?.activated;
  const isVerified = activationStatus?.isVerified;
  // Allow live mode if activated (which now includes verified users)
  const canUseLiveMode = isActivated === true;
  const isLoadingActivation = isActivationLoading;

  useEffect(() => {
    // Persist to localStorage
    if (typeof window !== "undefined") {
      writeTestModePreference(testMode);

      // Only force test mode if we KNOW the user is not activated (not during loading)
      if (!testMode && !canUseLiveMode && isActivated === false && !isLoadingActivation) {
        setTestModeState(true);
        writeTestModePreference(true);
      }

    }
  }, [testMode, canUseLiveMode, isActivated, isLoadingActivation]);

  const setTestMode = (value: boolean) => {
    // Don't allow live mode if not activated (and we know for sure they're not activated)
    if (!value && !canUseLiveMode && isActivated === false) {
      return;
    }
    setTestModeState(value);
  };

  const toggleTestMode = () => {
    // Don't allow toggling from test mode to live mode if not activated
    // Only block if we KNOW they're not activated (isActivated === false), not during loading
    if (testMode && !canUseLiveMode && isActivated === false) {
      return;
    }
    setTestModeState((prev) => !prev);
  };

  return (
    <TestModeContext.Provider value={{ testMode, setTestMode, toggleTestMode, isActivated, canUseLiveMode }}>
      {children}
    </TestModeContext.Provider>
  );
}

export function useTestMode() {
  const context = useContext(TestModeContext);
  if (context === undefined) {
    throw new Error("useTestMode must be used within a TestModeProvider");
  }
  return context;
}

