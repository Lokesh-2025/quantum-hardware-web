import PageHeader from "@/components/PageHeader";
import CompareConsole from "@/components/CompareConsole";

export const metadata = {
  title: "Compare Backends — Quantum Hardware Web",
};

export default function ComparePage() {
  return (
    <div className="mx-auto max-w-6xl px-6 pt-32 pb-24">
      <PageHeader
        eyebrow="Live device comparison"
        title="Compare Backends"
        description="Real-time calibration data pulled straight from IBM Quantum — gate error, readout error, coherence times, and queue depth for every device you can access right now."
      />
      <div className="mt-12">
        <CompareConsole />
      </div>
    </div>
  );
}
