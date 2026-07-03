import PageHeader from "@/components/PageHeader";
import GroverConsole from "@/components/GroverConsole";

export const metadata = {
  title: "Grover's Search — Quantum Hardware Web",
};

export default function GroverPage() {
  return (
    <div className="mx-auto max-w-5xl px-6 pt-32 pb-24">
      <PageHeader
        eyebrow="Quadratic speedup"
        title="Grover's Search"
        description="Searching an unsorted list of N items normally takes N guesses. Grover's algorithm finds the answer in about √N guesses — pick a state below and watch a real quantum computer find it."
      />
      <div className="mt-12">
        <GroverConsole />
      </div>
    </div>
  );
}
