export default function AccountSuspendedPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#FAFAFC] px-4">
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-red-600">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="28"
            height="28"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="12" r="10" />
            <path d="m15 9-6 6" />
            <path d="m9 9 6 6" />
          </svg>
        </div>

        <h1 className="mt-5 text-2xl font-bold text-gray-900">
          Account temporarily suspended
        </h1>

        <p className="mt-3 text-sm leading-6 text-gray-600">
          Your account has been temporarily suspended. Your account
          access is currently restricted.
        </p>

        <p className="mt-3 text-sm leading-6 text-gray-500">
          Please contact BRINLO Support if you believe this is a mistake.
        </p>

        <p className="mt-8 text-xs font-semibold tracking-wide text-[#302B85]">
          BRINLO
        </p>
      </div>
    </main>
  );
}