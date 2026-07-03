import PageHeader from "@/components/PageHeader";
import LaunchConsole from "@/components/LaunchConsole";

export const metadata = {
  title: "Launch Console — Quantum Hardware Web",
};

export default function ConsolePage() {
  return (
    <div className="mx-auto max-w-4xl px-6 pt-32 pb-24">
      <PageHeader
        eyebrow="Circuit playground"
        title="Launch Console"
        description="Paste any OpenQASM circuit, run a pre-flight check before it ever touches a queue, pick a backend, and submit straight to IBM hardware."
      />
      <div className="mt-12">
        <LaunchConsole />
      </div>
    </div>
  );
}
