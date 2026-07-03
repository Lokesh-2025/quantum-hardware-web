export default function PageHeader({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <div className="mx-auto max-w-3xl text-center">
      <span className="inline-block rounded-full border border-purple-400/30 bg-purple-400/10 px-4 py-1.5 text-xs font-medium tracking-wide text-purple-300">
        {eyebrow}
      </span>
      <h1 className="mt-5 text-4xl font-bold tracking-tight text-white sm:text-5xl">
        {title}
      </h1>
      <p className="mt-4 text-lg text-zinc-400">{description}</p>
    </div>
  );
}
