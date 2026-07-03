import Navbar from "@/components/Navbar";
import ThreeBackground from "@/components/ThreeBackground";
import { IbmTokenProvider } from "@/lib/IbmTokenContext";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <IbmTokenProvider>
      <div className="relative min-h-screen overflow-hidden bg-[#030308]">
        <ThreeBackground />
        <div className="pointer-events-none fixed inset-0 z-0 bg-gradient-to-b from-transparent via-transparent to-[#030308]" />
        <div className="relative z-10">
          <Navbar />
          <main>{children}</main>
        </div>
      </div>
    </IbmTokenProvider>
  );
}
