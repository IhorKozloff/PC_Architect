export default function Loading() {
  return (
    <div role="status" className="space-y-4 motion-safe:animate-pulse">
      <span className="sr-only">Loading builds</span>
      <div className="mb-8 h-10 w-40 rounded-lg bg-secondary" />
      {[1, 2, 3].map(key => <div key={key} className="h-20 rounded-xl bg-card" />)}
    </div>
  );
}
