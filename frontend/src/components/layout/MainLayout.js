import React from "react";
import Header from "./Header";
import Sidebar from "./SideBar";
import RightSidebar from "./RightSidebar";

/**
 * App shell for signed-in pages.
 * - lg (>=1024px) and up: left navigation column.
 *   Below that it lives in the header's menu sheet instead, and on phones
 *   (below sm) in BottomNav; the bottom padding keeps content clear of it.
 * - xl (>=1280px) and up: right sidebar (suggestions, tags).
 */
export function MainLayout({
  children,
  showRightSidebar = true,
  maxWidth = "3xl"
}) {
  return (
    <div className="min-h-dvh bg-[color:var(--desk)]">
      <Header />
      <div className="mx-auto flex max-w-[90rem]">
        {/* Left Sidebar */}
        <aside className="hidden lg:block w-64 shrink-0 sticky top-[4.6rem] h-[calc(100vh-4.6rem)] overflow-y-auto">
          <Sidebar />
        </aside>
        {/* Center */}
        <main className="flex-1 min-w-0 min-h-[calc(100dvh-4.6rem)] pb-[calc(6rem+var(--lesson-space,0px))] sm:pb-[var(--lesson-space,0px)]">
          <div className="flex justify-center">
            <div className={`w-full ${maxWidth === "7xl" ? "max-w-7xl" : "max-w-[44rem]"}`}>
              {children}
            </div>
          </div>
        </main>
        {/* Right Sidebar */}
        {showRightSidebar && (
          <aside className="hidden xl:block w-80 shrink-0 sticky top-[4.6rem] h-[calc(100vh-4.6rem)] overflow-y-auto">
            <RightSidebar />
          </aside>
        )}
      </div>
    </div>
  );
}
