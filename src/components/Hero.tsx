"use client";

import Link from "next/link";
import { motion } from "framer-motion";

export default function Hero() {
  return (
    <section className="relative flex min-h-screen flex-col items-center justify-center px-6 pt-24 text-center">
      <motion.span
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="mb-6 rounded-full border border-purple-400/30 bg-purple-400/10 px-4 py-1.5 text-xs font-medium tracking-wide text-purple-300"
      >
        Real qubits. Zero quantum PhD required.
      </motion.span>

      <motion.h1
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, delay: 0.1 }}
        className="max-w-4xl text-balance text-5xl font-bold tracking-tight text-white sm:text-6xl md:text-7xl"
      >
        Run circuits on{" "}
        <span className="bg-gradient-to-r from-cyan-400 via-sky-400 to-purple-400 bg-clip-text text-transparent">
          real quantum computers
        </span>
      </motion.h1>

      <motion.p
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, delay: 0.2 }}
        className="mt-6 max-w-2xl text-lg text-zinc-400 sm:text-xl"
      >
        Quantum Hardware Web connects you straight to IBM Quantum hardware —
        IonQ coming soon. Pick an experiment, hit run, and watch the results
        come back from an actual quantum processor — no Qiskit required.
      </motion.p>

      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, delay: 0.3 }}
        className="mt-10 flex flex-col items-center gap-4 sm:flex-row"
      >
        <Link
          href="/grover"
          className="group relative inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-cyan-400 to-sky-500 px-8 py-3.5 text-base font-semibold text-black shadow-[0_0_24px_rgba(56,189,248,0.45)] transition-transform hover:scale-105"
        >
          Try Grover&apos;s Search
          <span className="transition-transform group-hover:translate-x-1">
            →
          </span>
        </Link>

        <Link
          href="/compare"
          className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-8 py-3.5 text-base font-semibold text-white backdrop-blur-sm transition-all hover:border-purple-400/50 hover:bg-purple-400/10"
        >
          Compare Backends
        </Link>
      </motion.div>
    </section>
  );
}
