import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { MainLayout } from "../components/layout/MainLayout";
import BlockedPeople from "../components/Settings/BlockedPeople";
import DeleteAccountDialog from "../components/Settings/DeleteAccountDialog";
import PrivacySettings from "../components/Settings/PrivacySettings";
import ResetPasswordDialog from "../components/Settings/ResetPasswordDialog";
import Section, { ROW } from "../components/Settings/Section";
import BookLoader from "../components/ui/BookLoader";
import { getUserProfile } from "../services/profileService";

/** Your account and privacy. What's on your profile is edited on the profile itself. */
function Settings() {
  const [account, setAccount] = useState(null); // { email, username, privacy }
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getUserProfile().then(({ data }) => {
      if (cancelled) return;
      if (data) setAccount(data);
      else setFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <MainLayout>
      <div className="px-4 pb-16 pt-8 sm:pt-10">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-green-900 sm:text-4xl">Settings</h1>
        {failed && <p role="alert" className="mt-6 text-sm text-gray-700">Couldn't load your settings. Check your connection and refresh the page.</p>}
        {!account && !failed && <BookLoader className="min-h-[50vh]" />}
        {account && (
          <>
            <p className="mt-2 text-gray-700">
              Looking for your name, picture or bio? Edit them on <Link to={`/profile/${account.username}`} className="font-semibold text-green-800 underline underline-offset-2">your profile</Link>.
            </p>
            <Section title="Account">
              <div className={ROW}>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-900">Email</p>
                  <p className="text-sm text-gray-600 [overflow-wrap:anywhere]">{account.email}</p>
                </div>
              </div>
              <div className={ROW}>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-900">Password</p>
                  <p className="text-sm text-gray-600">We email you a link to set a new one.</p>
                </div>
                <ResetPasswordDialog email={account.email} />
              </div>
            </Section>
            {account.privacy && <PrivacySettings initial={account.privacy} />}
            <BlockedPeople />
            <DeleteAccountDialog email={account.email} />
          </>
        )}
      </div>
    </MainLayout>
  );
}

export default Settings;
