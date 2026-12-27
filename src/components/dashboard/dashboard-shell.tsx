
"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import DashboardSidebar from "@/components/dashboard/sidebar";

export default function DashboardShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isWorkspace =
    mounted &&
    (pathname.startsWith("/learn/") ||
      pathname.startsWith("/notes/"));

  return (
    <div className="h-screen overflow-hidden bg-[#FAFAFC]">
      {!isWorkspace && <DashboardSidebar />}

      <div
        className={
          isWorkspace
            ? "h-full overflow-y-auto"
            : "h-full overflow-y-auto pt-14 md:ml-64 md:pt-0"
        }
      >
        {children}
      </div>
    </div>
  );
}
