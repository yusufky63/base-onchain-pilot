import { ImageResponse } from "next/og";

export const alt = "Onchain Pilot Base operations console";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        alignItems: "stretch",
        background: "#f3f5f7",
        color: "#171a21",
        display: "flex",
        fontFamily: "Arial, sans-serif",
        height: "100%",
        width: "100%",
      }}
    >
      <div style={{ background: "#0052ff", display: "flex", width: 28 }} />
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "68px 76px 64px",
          width: "100%",
        }}
      >
        <div style={{ alignItems: "center", display: "flex", gap: 18 }}>
          <div
            style={{
              background: "#171a21",
              borderRadius: 8,
              display: "flex",
              height: 54,
              width: 54,
            }}
          />
          <span style={{ fontSize: 30, fontWeight: 700 }}>Onchain Pilot</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ fontSize: 72, fontWeight: 700, maxWidth: 900 }}>
            Base operations, from wallet to B20.
          </div>
          <div style={{ color: "#4c5665", fontSize: 30, maxWidth: 900 }}>
            Inspect, simulate, review, and execute without giving up custody.
          </div>
        </div>
        <div style={{ color: "#0052ff", fontSize: 24, fontWeight: 700 }}>
          Base Mainnet / Non-custodial
        </div>
      </div>
    </div>,
    size,
  );
}
