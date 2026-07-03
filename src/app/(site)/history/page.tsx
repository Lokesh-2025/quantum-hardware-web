import PageHeader from "@/components/PageHeader";
import JobHistoryList from "@/components/JobHistoryList";

export const metadata = {
  title: "Job History — Quantum Hardware Web",
};

export default function HistoryPage() {
  return (
    <div className="mx-auto max-w-4xl px-6 pt-32 pb-24">
      <PageHeader
        eyebrow="Job history"
        title="Your recent jobs"
        description="Every job you've run from Grover's Search, VQE Chemistry, or Launch Console — kept locally in this browser, last 20 only."
      />
      <div className="mt-12">
        <JobHistoryList />
      </div>
    </div>
  );
}
