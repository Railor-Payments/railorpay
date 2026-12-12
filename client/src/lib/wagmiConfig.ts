import { arcNetworks } from "@shared/arcNetwork";
/**
 * Wagmi Configuration
 * Standard RainbowKit + wagmi configuration
 */

import { getDefaultConfig } from '@rainbow-me/rainbowkit';
import { http } from 'wagmi';
import { mainnet, sepolia, base, baseSepolia } from 'wagmi/chains';

// ARC Testnet configuration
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

// ARC Mainnet configuration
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

// Get WalletConnect Project ID
const projectId = import.meta.env.VITE_WALLETCONNECT_PROJECT_ID;

if (!projectId) {
  console.warn(
    'VITE_WALLETCONNECT_PROJECT_ID is not set. WalletConnect features will not work. ' +
    'Get a project ID from https://cloud.walletconnect.com'
  );
}

// Configure RainbowKit
export const wagmiConfig = getDefaultConfig({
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

