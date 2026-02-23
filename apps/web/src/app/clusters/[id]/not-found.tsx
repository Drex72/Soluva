export default function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center">
      <div className="mb-4 text-6xl">🤷</div>
      <h1 className="mb-2 text-2xl font-bold text-gray-900">
        Cluster Not Found
      </h1>
      <p className="mb-6 text-gray-500">
        This cluster doesn&apos;t exist or may have been removed.
      </p>
      <a
        href="/"
        className="rounded-lg bg-soluva-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-soluva-700"
      >
        Back to Feed
      </a>
    </div>
  );
}
