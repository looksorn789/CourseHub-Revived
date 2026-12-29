import React from "react";
import Header from "../components/layout/Header";
import UserProfile from "../components/Settings/UserProfile";

/** One full-width page: profile, password reset and account deletion. */
function Settings() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 to-white dark:from-page dark:to-page">
      <Header />
      {/* Bottom padding keeps content clear of BottomNav on phones. */}
      <main className="mx-auto w-full max-w-7xl px-4 pb-28 pt-6 sm:px-6 sm:pb-10 sm:pt-10 lg:px-8">
        <UserProfile />
      </main>
    </div>
  );
}

export default Settings;
