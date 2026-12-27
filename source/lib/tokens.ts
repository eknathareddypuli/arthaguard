/** Token symbol -> CoinGecko id. Add a line to support another token. */
export const TOKENS: Record<string, string> = {
  BTC: "bitcoin", ETH: "ethereum", SOL: "solana", SUI: "sui", USDT: "tether", USDC: "usd-coin",
  BNB: "binancecoin", XRP: "ripple", ADA: "cardano", DOGE: "dogecoin", TRX: "tron", AVAX: "avalanche-2",
  DOT: "polkadot", LINK: "chainlink", LTC: "litecoin", NEAR: "near", UNI: "uniswap", AAVE: "aave",
  ATOM: "cosmos", SHIB: "shiba-inu", TON: "the-open-network", APT: "aptos", ARB: "arbitrum", OP: "optimism",
};
export const TOKEN_SYMBOLS = Object.keys(TOKENS);
