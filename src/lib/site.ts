const localUrl = "http://localhost:3000";

export const SITE_NAME = "Onchain Pilot";
export const SITE_DESCRIPTION =
  "A non-custodial Base operations console for wallet assets, payments, identity, and the complete B20 token lifecycle.";
export const SITE_URL = new URL(
  process.env.NEXT_PUBLIC_SITE_URL?.trim() || localUrl,
);

export const SITE_IS_INDEXABLE = Boolean(
  process.env.NEXT_PUBLIC_SITE_URL?.trim() &&
    (process.env.VERCEL_ENV
      ? process.env.VERCEL_ENV === "production"
      : process.env.NODE_ENV === "production"),
);
