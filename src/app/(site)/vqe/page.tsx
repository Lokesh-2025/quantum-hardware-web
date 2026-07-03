import PageHeader from "@/components/PageHeader";
import VqeConsole from "@/components/VqeConsole";

export const metadata = {
  title: "VQE Chemistry — Quantum Hardware Web",
};

export default function VqePage() {
  return (
    <div className="mx-auto max-w-5xl px-6 pt-32 pb-24">
      <PageHeader
        eyebrow="Quantum chemistry"
        title="VQE: Find a molecule's ground state"
        description="The Variational Quantum Eigensolver finds a molecule's lowest-energy configuration — the first step toward simulating drug-binding energies. Run it on H2 and watch the energy converge toward the known answer."
      />
      <div className="mt-12">
        <VqeConsole />
      </div>
    </div>
  );
}
