import { useEffect, useState } from "react";
import { getUserProfile } from "../services/profileService";
import { avatarDataUrl } from "./avatarUtils";
import { fetchCached, getCached, orThrow } from "./queryCache";

const KEY = "profile:me";

/** The signed-in person: { firstName, name, avatar }. Empty until it's loaded the first time. */
export function useMe() {
  const [me, setMe] = useState(() => getCached(KEY) || {});
  useEffect(() => {
    let cancelled = false;
    fetchCached(KEY, async () => {
      const { username, profile = {} } = (await orThrow(getUserProfile())) || {};
      return {
        firstName: profile.first_name || "",
        name: `${profile.first_name || ""} ${profile.last_name || ""}`.trim() || username || "",
        avatar: avatarDataUrl(profile.avatar_config, username),
      };
    })
      .then((data) => !cancelled && setMe(data))
      .catch(() => {}); // keep what we have
    return () => {
      cancelled = true;
    };
  }, []);
  return me;
}
