
"use client";

import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export default function PWAInstall() {
  const [installPrompt, setInstallPrompt] =
    useState<InstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [showIOSHelp, setShowIOSHelp] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    setIsInstalled(
      window.matchMedia("(display-mode: standalone)").matches ||
        Boolean(
          (navigator as Navigator & {
            standalone?: boolean;
          }).standalone
        )
    );

    setIsIOS(/iphone|ipad|ipod/i.test(navigator.userAgent));

    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };

    const handleInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  const handleInstall = async () => {
    if (!installPrompt) {
      if (isIOS) setShowIOSHelp(true);
      return;
    }

    await installPrompt.prompt();

    const choice = await installPrompt.userChoice;

    if (choice.outcome === "accepted") {
      setInstallPrompt(null);
    }
  };

  if (isInstalled || dismissed) return null;

  if (!installPrompt && !isIOS) return null;

  return (
    <div className="fixed bottom-5 right-5 z-[100] w-[calc(100%-2.5rem)] max-w-sm rounded-2xl border border-indigo-100 bg-white p-4 shadow-2xl">
      <div className="flex items-start gap-3">
        <img
          src="/icons/icon-192.png"
          alt="BRINLO"
          className="h-12 w-12 rounded-xl"
        />

        <div className="min-w-0 flex-1">
          <h3 className="font-semibold text-gray-900">
            Install BRINLO
          </h3>
          <p className="mt-1 text-sm text-gray-500">
            Get quick access to your AI learning companion.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss install prompt"
          className="text-gray-400 hover:text-gray-700"
        >
          <X size={18} />
        </button>
      </div>

      {showIOSHelp ? (
        <p className="mt-3 rounded-xl bg-indigo-50 p-3 text-sm text-indigo-900">
          Tap the Share button in Safari, then select
          {" "} "Add to Home Screen".
        </p>
      ) : (
        <button
          type="button"
          onClick={handleInstall}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#302B85] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#25216b]"
        >
          <Download size={17} />
          Install BRINLO
        </button>
      )}
    </div>
  );
}
