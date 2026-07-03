import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const DOTS = [
  { top: "12%", left: "8%" },
  { top: "20%", left: "82%" },
  { top: "70%", left: "12%" },
  { top: "78%", left: "88%" },
  { top: "15%", left: "45%" },
  { top: "85%", left: "50%" },
];

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "#030308",
          position: "relative",
        }}
      >
        {DOTS.map((dot, i) => (
          <div
            key={i}
            style={{
              position: "absolute",
              top: dot.top,
              left: dot.left,
              width: 10,
              height: 10,
              borderRadius: "50%",
              background: "#7dd3ff",
              opacity: 0.6,
            }}
          />
        ))}

        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div
            style={{
              width: 16,
              height: 16,
              borderRadius: "50%",
              background: "#38bdf8",
            }}
          />
          <div
            style={{
              display: "flex",
              fontSize: 32,
              color: "#ffffff",
              fontWeight: 600,
            }}
          >
            Quantum Hardware<span style={{ color: "#38bdf8" }}>.web</span>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            marginTop: 40,
            fontSize: 68,
            fontWeight: 700,
            color: "#ffffff",
            textAlign: "center",
            maxWidth: 900,
          }}
        >
          Run circuits on real quantum computers
        </div>

        <div
          style={{
            display: "flex",
            marginTop: 28,
            fontSize: 30,
            color: "#a1a1aa",
          }}
        >
          IBM Quantum — IonQ coming soon
        </div>
      </div>
    ),
    { ...size }
  );
}
