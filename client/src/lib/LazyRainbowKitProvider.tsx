import { arcNetworks } from "@shared/arcNetwork";
/**
 * LazyRainbowKitProvider
 * 
 * Lazy-loads wallet providers (wagmi, RainbowKit) only after React is mounted
 * and window has loaded. This prevents SES/lockdown from executing before
 * React's createContext is available.
 * 
 * This component renders children immediately without wallet providers,
 * then dynamically imports wallet code after mount.
 */

import { useState, useEffect, type ReactNode } from "react";
import { useLocation } from "wouter";
import { night } from "@/lib/night";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./queryClient";
import { WalletProviderContextProvider } from "./WalletProviderContext";

interface LazyRainbowKitProviderProps {
  children: ReactNode;
}

export function LazyRainbowKitProvider({ children }: LazyRainbowKitProviderProps) {
  const [WalletProviders, setWalletProviders] = useState<React.ComponentType<{ children: ReactNode }> | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Immediately load wallet providers after React mounts
    // The SES blocking is now handled by our stub modules
    const loadWalletProviders = async () => {
      // Small delay to ensure React is fully mounted
      await new Promise<void>((resolve) => setTimeout(resolve, 10));

      try {
        // Dynamically import wallet dependencies - NO top-level imports allowed
        // All wallet libs imported ONLY inside this async function
        const [
          { WagmiProvider, http },
          { RainbowKitProvider, getDefaultConfig, lightTheme, darkTheme },
          { mainnet, sepolia, base, baseSepolia },
        ] = await Promise.all([
          import("wagmi"),
          import("@rainbow-me/rainbowkit"),
          import("wagmi/chains"),
        ]);

        // Import RainbowKit styles
        await import("@rainbow-me/rainbowkit/styles.css");

        // Create wagmi config inside the dynamic import to avoid top-level wallet imports
        const arcTestnet = {
          id: 5042002,
          name: 'ARC Testnet',
          nativeCurrency: {
            decimals: 18, // MetaMask/Wagmi requires 18 decimals for native currency gas calc
            name: 'USDC',
            symbol: 'USDC',
          },
          rpcUrls: {
            default: {
              http: [arcNetworks[5042002].rpc],
            },
          },
          blockExplorers: {
            default: {
              name: 'ARC Explorer',
              url: arcNetworks[5042002].explorer,
            },
          },
          testnet: true,
        } as const;

        const arcMainnet = {
          id: 5042,
          name: arcNetworks[5042].name,
          nativeCurrency: {
            decimals: 18, // MetaMask/Wagmi requires 18 decimals for native currency gas calc
            name: 'USDC',
            symbol: 'USDC',
          },
          rpcUrls: {
            default: {
              http: [arcNetworks[5042].rpc],
            },
          },
          blockExplorers: {
            default: {
              name: 'ARC Explorer',
              url: arcNetworks[5042].explorer,
            },
          },
          testnet: false,
        } as const;

        const projectId = import.meta.env.VITE_WALLETCONNECT_PROJECT_ID;

        // Wrap WalletConnect initialization in try-catch to handle WebSocket errors gracefully
        let wagmiConfig;
        try {
          wagmiConfig = getDefaultConfig({
            appName: 'Railor Pay',
            projectId: projectId || '00000000000000000000000000000000',
            chains: [arcTestnet, arcMainnet, baseSepolia, base, mainnet, sepolia],
            ssr: false,
            transports: {
              [arcTestnet.id]: http(),
              [arcMainnet.id]: http(),
              [baseSepolia.id]: http(),
              [base.id]: http(),
              [mainnet.id]: http(),
              [sepolia.id]: http(),
            },
          });
        } catch (wsError: any) {
          // Handle WebSocket/JWT errors from WalletConnect gracefully
          const errorMsg = String(wsError?.message || '').toLowerCase();
          if (errorMsg.includes('websocket') || errorMsg.includes('jwt') || errorMsg.includes('walletconnect')) {
            console.warn("WalletConnect initialization error (non-critical):", wsError);
            // Continue with config even if WalletConnect has issues
            // The app will still work with injected wallets (Metamask)
            wagmiConfig = getDefaultConfig({
              appName: 'Railor Pay',
              projectId: projectId || '00000000000000000000000000000000',
              chains: [arcTestnet, arcMainnet, baseSepolia, base, mainnet, sepolia],
              ssr: false,
              transports: {
                [arcTestnet.id]: http(),
                [arcMainnet.id]: http(),
                [baseSepolia.id]: http(),
                [base.id]: http(),
                [mainnet.id]: http(),
                [sepolia.id]: http(),
              },
            });
          } else {
            throw wsError;
          }
        }

        // Create the provider component
        const look = { borderRadius: 'none', fontStack: 'system', overlayBlur: 'none' } as const;
        const fonts = { body: '"Railor Sans", "Helvetica Neue", Arial, sans-serif' };
        const day = { ...lightTheme({ ...look, accentColor: '#0a0d14', accentColorForeground: '#ffffff' }), fonts };
        const dark = { ...darkTheme({ ...look, accentColor: '#f3f6f9', accentColorForeground: '#0a0d14' }), fonts };
        Object.assign(dark.colors, { modalBackground: '#10151d', modalBorder: '#2a3340', profileForeground: '#10151d' });
        const Providers = ({ children: providerChildren }: { children: ReactNode }) => {
          const [path] = useLocation();
          return (
          <WagmiProvider config={wagmiConfig}>
            <QueryClientProvider client={queryClient}>
              <RainbowKitProvider theme={night(path) ? dark : day}>
                {providerChildren}
              </RainbowKitProvider>
            </QueryClientProvider>
          </WagmiProvider>
          );
        };

        setWalletProviders(() => Providers);
        setIsLoading(false);
      } catch (error: any) {
        // Handle all wallet initialization errors gracefully
        const errorMsg = String(error?.message || '').toLowerCase();
        if (errorMsg.includes('websocket') || errorMsg.includes('jwt') || errorMsg.includes('walletconnect')) {
          console.warn("Wallet provider initialization had non-critical errors:", error);
          // Still render the app - users can use injected wallets (Metamask) even if WalletConnect fails
        } else {
          console.error("Failed to load wallet providers:", error);
        }
        // Even if wallet fails to load, render children without wallet
        setIsLoading(false);
      }
    };

    loadWalletProviders();
  }, []);

  // Show loading state while wallet providers are being loaded
  // This prevents pages that use wagmi hooks from rendering before providers are ready
  if (isLoading) {
    return (
      <QueryClientProvider client={queryClient}>
        <WalletProviderContextProvider isReady={false}>
          <div className="min-h-screen flex items-center justify-center bg-background">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          </div>
        </WalletProviderContextProvider>
      </QueryClientProvider>
    );
  }

  // If wallet providers failed to load, render without them (for non-wallet pages)
  if (!WalletProviders) {
    return (
      <QueryClientProvider client={queryClient}>
        <WalletProviderContextProvider isReady={false}>
          {children}
        </WalletProviderContextProvider>
      </QueryClientProvider>
    );
  }

  return (
    <WalletProviders>
      <WalletProviderContextProvider isReady={true}>
        {children}
      </WalletProviderContextProvider>
    </WalletProviders>
  );
}

