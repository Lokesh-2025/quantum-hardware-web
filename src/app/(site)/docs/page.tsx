import Link from "next/link";
import PageHeader from "@/components/PageHeader";

export const metadata = {
  title: "Docs — Quantum Hardware Web",
};

const TOOLS = [
  {
    name: "Grover's Search",
    href: "/grover",
    eyebrow: "Quadratic speedup",
    what: "Grover's algorithm searches an unsorted list of N items in about √N steps instead of N — the classic demonstration of a real quantum speedup. Pick a state to mark, and the algorithm amplifies its probability so it shows up far more often than the others when measured.",
    steps: [
      "Pick 2 or 3 qubits (more states to search = more dramatic result).",
      "Pick which state you want Grover's to find.",
      "Click \"Run on real hardware\" — it submits straight to IBM's least-busy backend, no setup needed.",
      "Watch the histogram: the marked state should clearly dominate the others.",
    ],
  },
  {
    name: "VQE Chemistry",
    href: "/vqe",
    eyebrow: "Quantum chemistry",
    what: "The Variational Quantum Eigensolver (VQE) is a hybrid quantum-classical algorithm that finds a molecule's lowest-energy configuration — the first real building block toward simulating drug-binding energies on quantum hardware. Currently supports H2, the standard benchmark molecule.",
    steps: [
      "Choose Simulator (free, runs instantly) or real IBM hardware (costs QPU minutes).",
      "Adjust max optimizer iterations if you want a longer/shorter search.",
      "Click \"Run VQE.\"",
      "Compare the energy found to H2's known exact value — under 1.6 mHartree of error counts as \"chemical accuracy.\"",
    ],
  },
  {
    name: "Compare Backends",
    href: "/compare",
    eyebrow: "Live device comparison",
    what: "Real-time calibration data pulled directly from IBM Quantum for every device you can currently access: two-qubit gate error, readout error, coherence times (T1/T2), and how many jobs are already queued.",
    steps: [
      "Pick a sort: lowest error, shortest queue, most qubits, or a 70/30 blended \"best combined\" score.",
      "The card marked BEST is the top pick for whichever sort you've chosen.",
      "Switching sorts is instant — it re-ranks data already fetched instead of re-querying IBM.",
      "Hit \"Refresh live data\" for a genuinely fresh pull — this queries every device and can take 10–30 seconds.",
    ],
  },
  {
    name: "Launch Console",
    href: "/console",
    eyebrow: "Circuit playground",
    what: "A general-purpose circuit runner — paste any OpenQASM 2 or 3 circuit and submit it directly to real IBM hardware. The pre-flight check is the part that's actually useful: it catches structural bugs before you spend any queue time on them.",
    steps: [
      "Paste or write your QASM circuit.",
      "Pick a backend, then click \"Check Circuit\" — this runs both static checks (missing measurements, empty circuits) and, once a backend's selected, hardware checks (too many qubits, circuit depth exceeding that device's coherence time).",
      "\"Submit to IBM\" only unlocks once the circuit passes its check against the currently selected backend — changing backends after checking requires a recheck.",
      "Set your shot count (100–8192) and submit. It queues, runs, and returns a real measurement histogram.",
    ],
  },
];

export default function DocsPage() {
  return (
    <div className="mx-auto max-w-4xl px-6 pt-32 pb-24">
      <PageHeader
        eyebrow="Documentation"
        title="How it works"
        description="What each tool does, and how to get the most out of it. Everything here runs on real IBM Quantum hardware — there's no simulation standing in for the real thing, except where noted."
      />

      <div className="mt-14 space-y-8">
        {TOOLS.map((tool) => (
          <div
            key={tool.href}
            className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 backdrop-blur-sm sm:p-8"
          >
            <span className="inline-block rounded-full border border-purple-400/30 bg-purple-400/10 px-3 py-1 text-xs font-medium tracking-wide text-purple-300">
              {tool.eyebrow}
            </span>
            <h2 className="mt-4 text-2xl font-semibold text-white">
              {tool.name}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-zinc-400">
              {tool.what}
            </p>

            <ol className="mt-5 space-y-2">
              {tool.steps.map((step, i) => (
                <li key={i} className="flex gap-3 text-sm text-zinc-300">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-cyan-400/15 text-xs font-medium text-cyan-300">
                    {i + 1}
                  </span>
                  {step}
                </li>
              ))}
            </ol>

            <Link
              href={tool.href}
              className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-cyan-300 transition-colors hover:text-cyan-200"
            >
              Try {tool.name} <span aria-hidden="true">→</span>
            </Link>
          </div>
        ))}
      </div>

      <div className="mt-8 rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-sm text-zinc-400 sm:p-8">
        <h2 className="text-sm font-medium uppercase tracking-wider text-zinc-500">
          How a run actually gets to hardware
        </h2>
        <p className="mt-3 leading-relaxed">
          Every &quot;Run&quot; button on this site does the same real thing: your
          browser calls our server, which calls IBM Quantum&apos;s API directly.
          There&apos;s no mock data standing in anywhere a Run button appears —
          job IDs, queue positions, and measurement counts all come straight
          back from actual quantum processors.
        </p>
      </div>
    </div>
  );
}
