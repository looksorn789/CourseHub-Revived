import { disconnectChatSocket } from "../services/chatService";
import { clearQueryCache } from "./queryCache";

/** Forget this account on this device. The caller navigates to /signin. */
export function clearSession() {
  localStorage.removeItem("jwt_token");
  localStorage.removeItem("user");
  disconnectChatSocket();
  clearQueryCache(); // never show this account's data to the next user
}
