import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import Button from "../ui/Button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui/Card";
import { getBlockedPeople, unblockUser } from "../../services/safetyService";
import { avatarDataUrl } from "../../utils/avatarUtils";

export default function BlockedPeople() {
  const [people, setPeople] = useState(null); // null while loading
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(null); // the person being unblocked

  useEffect(() => {
    let cancelled = false;
    getBlockedPeople()
      .then((found) => !cancelled && setPeople(found))
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, []);

  const unblock = async (person) => {
    setBusy(person._id);
    try {
      await unblockUser(person._id);
      setPeople((prev) => prev.filter((p) => p._id !== person._id));
      toast.success(`You unblocked @${person.username}`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card id="blocked">
      <CardHeader>
        <CardTitle>Blocked people</CardTitle>
        <CardDescription>
          You and the people here can't see or message each other. Unblocking doesn't make you friends again.
        </CardDescription>
      </CardHeader>
      <CardContent className="divide-y divide-gray-100">
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        {!error && people === null && <p className="text-sm text-gray-500">Loading…</p>}
        {people?.length === 0 && <p className="text-sm text-gray-500">You haven't blocked anyone.</p>}
        {people?.map((person) => (
          <div key={person._id} className="flex items-center gap-3 py-3">
            <img src={avatarDataUrl(person.profile?.avatar_config, person.username)} alt="" className="h-10 w-10 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-gray-900">
                {`${person.profile?.first_name || ""} ${person.profile?.last_name || ""}`.trim() || person.username}
              </p>
              <p className="truncate text-xs text-gray-500">@{person.username}</p>
            </div>
            <Button variant="outline" size="sm" disabled={busy !== null} onClick={() => unblock(person)}>
              Unblock
            </Button>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
