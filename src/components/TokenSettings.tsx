"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useIbmToken } from "@/lib/IbmTokenContext";

export default function TokenSettings() {
  const { token, setToken } = useIbmToken();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");

  const openModal = () => {
    setDraft(token ?? "");
    setOpen(true);
  };

  const save = () => {
    setToken(draft.trim() || null);
    setOpen(false);
  };

  const clear = () => {
    setToken(null);
    setDraft("");
    setOpen(false);
  };

  return (
    <>
      <button
        onClick={openModal}
        className={`flex items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-medium transition-colors ${
          token
            ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-300"
            : "border-white/10 text-zinc-400 hover:border-white/20"
        }`}
      >
        <span
          className={`h-1.5 w-1.5 rounded-full ${token ? "bg-emerald-400" : "bg-zinc-600"}`}
        />
        {token ? "Your token" : "Shared token"}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-6"
            onClick={() => setOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
              transition={{ duration: 0.15 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0a0a12] p-6 shadow-2xl"
            >
              <h2 className="text-lg font-semibold text-white">
                Use your own IBM token
              </h2>
              <p className="mt-2 text-sm text-zinc-400">
                By default, runs use a shared demo token. Paste your own IBM
                Quantum API token to run against your own account and quota
                instead. Get one at{" "}
                <span className="text-zinc-300">quantum.ibm.com/account</span>.
              </p>
              <p className="mt-2 text-xs text-zinc-500">
                Kept in memory for this tab only — never saved to disk,
                never sent anywhere except your own requests. Gone when you
                close this tab.
              </p>

              <input
                type="password"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Paste your IBM Quantum API token"
                spellCheck={false}
                autoFocus
                className="mt-4 w-full rounded-lg border border-white/10 bg-black/40 px-4 py-2.5 font-mono text-sm text-zinc-200 outline-none focus:border-cyan-400/40"
              />

              <div className="mt-5 flex justify-end gap-2">
                {token && (
                  <button
                    onClick={clear}
                    className="rounded-full border border-red-400/30 px-4 py-2 text-sm text-red-300 transition-colors hover:border-red-400/50"
                  >
                    Clear
                  </button>
                )}
                <button
                  onClick={() => setOpen(false)}
                  className="rounded-full border border-white/10 px-4 py-2 text-sm text-zinc-400 transition-colors hover:border-white/20"
                >
                  Cancel
                </button>
                <button
                  onClick={save}
                  className="rounded-full bg-gradient-to-r from-cyan-400 to-sky-500 px-4 py-2 text-sm font-semibold text-black transition-transform hover:scale-105"
                >
                  Save
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
