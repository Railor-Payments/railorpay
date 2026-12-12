export const arcNetworks = {
  5042: {
    name: "Arc Mainnet",
    rpc: "https://rpc.mainnet.arc.io",
    explorer: "https://explorer.arc.io",
    eurc: "0xbEf5f6d51CB62b58e6A8f77868681825C6fe21c1",
    usyc: "0x8a5D989Bbb96929F689B0200f435f53dA42bF490",
    teller: "0x51A8CE47dC08ba5CD19c7aa84EA6fD6664f60f9b",
  },
  5042002: {
    name: "Arc Testnet",
    rpc: "https://rpc.testnet.arc.io",
    explorer: "https://explorer.testnet.arc.io",
    eurc: "0x89B50855Aa3bE2F677cD6303Cec089B5F319D72a",
    usyc: "0xe9185F0c5F296Ed1797AaE4238D26CCaBEadb86C",
    teller: "0x9fdF14c5B14173D74C08Af27AebFf39240dC105A",
  },
} as const;

export function arcNetwork(id: number) {
  if (id !== 5042 && id !== 5042002) throw new Error("Unsupported Arc network");
  return arcNetworks[id];
}
