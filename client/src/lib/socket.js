import { io } from "socket.io-client";
import { auth } from "./firebase";

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || "http://localhost:5000";

export async function createAuthedSocket() {
  const user = auth.currentUser;
  const token = user ? await user.getIdToken() : "";

  return io(SOCKET_URL, {
    auth: { token },
    transports: ["websocket", "polling"],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
  });
}
