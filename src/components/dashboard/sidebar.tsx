
"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpen,
  BrainCircuit,
  LayoutDashboard,
  Layers3,
  Menu,
  MessageSquareText,
  Gamepad2,
  Sparkles,
    Settings,
    Home,
  Target,
  X,
  Users,
  Bookmark,
  Trophy,
  LogOut,
  Loader2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

const navigation = [
  { name: "Overview", href: "/dashboard", icon: LayoutDashboard },
    { name: "Home", href: "/", icon: Home },

  { name: "My Library", href: "/library", icon: BookOpen },
  { name: "AI Tutor", href: "/library", icon: BrainCircuit },
  { name: "AI Notes", href: "/notes", icon: MessageSquareText },
  { name: "Flashcards", href: "/flashcards", icon: Layers3 },
  { name: "Quizzes", href: "/quizzes", icon: Target },
  { name: "Shared Materials", href: "/shared-materials", icon: Users },
  { name: "Study Rooms", href: "/study-rooms", icon: Users },
  { name: "Saved Materials", href: "/saved-materials", icon: Bookmark },
  { name: "Game Arena", href: "/game-arena", icon: Gamepad2 },
  { name: "Leaderboard", href: "/leaderboard", icon: Trophy },
];

export default function DashboardSidebar() {
  const pathname = usePathname();
  const router = useRouter();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  function closeMobileMenu() {
    setMobileOpen(false);
  }

function isActive(href: string) {
  if (href === "/") return pathname === "/";

  return (
    pathname === href ||
    (href !== "/dashboard" && pathname.startsWith(href + "/"))
  );
}

  async function handleSignOut() {
    if (signingOut) return;

    setSigningOut(true);

    const supabase = createClient();
    const { error } = await supabase.auth.signOut();

    if (error) {
      console.error("Sign out failed:", error);
      setSigningOut(false);
      window.alert("Unable to sign out. Please try again.");
      return;
    }

    closeMobileMenu();
    router.replace("/login");
    router.refresh();
  }

  console.log("SIDEBAR PATH:", pathname);
console.log("SIDEBAR LOGO DESTINATION: /");

  return (
    <>
      {/* Mobile top bar */}
      <header className="fixed inset-x-0 top-0 z-40 flex h-14 items-center justify-between border-b border-gray-200 bg-white px-4 md:hidden">
        <Link
          href="/"
          onClick={closeMobileMenu}
          className="flex items-center gap-2"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#302B85] text-white">
            <BookOpen size={18} />
          </div>
          <span className="text-xl font-bold tracking-tight text-[#302B85]">
            BRINLO
          </span>
        </Link>

        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Open navigation menu"
          className="rounded-lg p-2 text-gray-700 transition hover:bg-gray-100"
        >
          <Menu size={23} />
        </button>
      </header>

      {/* Mobile overlay */}
      {mobileOpen && (
        <button
          type="button"
          aria-label="Close navigation menu"
          onClick={closeMobileMenu}
          className="fixed inset-0 z-50 bg-black/40 md:hidden"
        />
      )}

      {/* Mobile sidebar */}
     <aside
  className={`fixed inset-y-0 left-0 z-[60] flex h-dvh max-h-dvh w-72 flex-col overflow-y-auto overscroll-contain border-r border-gray-200 bg-white px-5 py-7 shadow-xl transition-transform duration-300 md:hidden ${
    mobileOpen ? "translate-x-0" : "-translate-x-full"
  }`}
>
        <div className="mb-10 flex items-center justify-between">
         <Link
  href="/"
  onClick={closeMobileMenu}
  className="flex items-center gap-2"
>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#302B85] text-white">
              <BookOpen size={21} />
            </div>
            <span className="text-2xl font-bold tracking-tight text-[#302B85]">
              BRINLO
            </span>
          </Link>

          <button
            type="button"
            onClick={closeMobileMenu}
            aria-label="Close navigation menu"
            className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
          >
            <X size={21} />
          </button>
        </div>

        <Navigation
          pathname={pathname}
          closeMobileMenu={closeMobileMenu}
          isActive={isActive}
          onSignOut={handleSignOut}
          signingOut={signingOut}
        />
      </aside>

      {/* Desktop sidebar */}
     <aside className="fixed inset-y-0 left-0 z-40 hidden h-dvh max-h-dvh w-64 flex-col overflow-y-auto overscroll-contain border-r border-gray-200 bg-white px-5 py-7 md:flex">
       <a href="/" className="mb-12 flex items-center gap-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#302B85] text-white">
            <BookOpen size={21} />
          </div>
          <span className="text-2xl font-bold tracking-tight text-[#302B85]">
            BRINLO
          </span>
        </a>

        <Navigation
          pathname={pathname}
          closeMobileMenu={() => {}}
          isActive={isActive}
          onSignOut={handleSignOut}
          signingOut={signingOut}
        />
      </aside>
    </>
  );
}

function Navigation({
  pathname,
  closeMobileMenu,
  isActive,
  onSignOut,
  signingOut,
}: {
  pathname: string;
  closeMobileMenu: () => void;
  isActive: (href: string) => boolean;
  onSignOut: () => void;
  signingOut: boolean;
}) {
  return (
    <>
      <p className="mb-4 px-3 text-xs font-semibold uppercase tracking-wider text-gray-400">
        Workspace
      </p>

      <nav className="space-y-1">
        {navigation.map((item) => {
          const active = isActive(item.href);

          return (
            <Link
              key={item.name}
              href={item.href}
              onClick={closeMobileMenu}
              className={`flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium transition ${
                active
                  ? "bg-[#302B85]/10 text-[#302B85]"
                  : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
              }`}
            >
              <item.icon size={19} />
              {item.name}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto border-t border-gray-100 pt-5">
  <Link
    href="/settings"
    onClick={closeMobileMenu}
    className={`flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium transition ${
      isActive("/settings")
        ? "bg-[#302B85]/10 text-[#302B85]"
        : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
    }`}
  >
    <Settings size={19} />
    Settings
  </Link>

  <Link
    href="/pricing"
    onClick={closeMobileMenu}
    className="mt-2 flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium text-gray-600 transition hover:bg-gray-50 hover:text-gray-900"
  >
    <Sparkles size={19} />
    Plans and pricing
  </Link>

  <button
    type="button"
    onClick={onSignOut}
    disabled={signingOut}
    className="mt-2 flex w-full items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
  >
    {signingOut ? (
      <Loader2 size={19} className="animate-spin" />
    ) : (
      <LogOut size={19} />
    )}
    {signingOut ? "Signing out..." : "Sign out"}
  </button>
</div>
    </>
  );
}
