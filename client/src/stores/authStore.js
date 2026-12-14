import { create } from "zustand";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from "firebase/auth";
import { auth, googleProvider } from "../lib/firebase";
import { api } from "../lib/api";

export const useAuthStore = create((set) => ({
  user: null,
  firebaseUser: null,
  loading: true,
  error: null,

  initAuth: () => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        set({ user: null, firebaseUser: null, loading: false, error: null });
        return;
      }

      try {
        const { data } = await api.post("/auth/sync", {
          name: fbUser.displayName || undefined,
          photoURL: fbUser.photoURL || "",
        });
        set({ user: data.user, firebaseUser: fbUser, loading: false, error: null });
      } catch (err) {
        set({ user: null, firebaseUser: fbUser, loading: false, error: err.message });
      }
    });
    return unsubscribe;
  },

  loginWithEmail: async (email, password) => {
    set({ error: null });
    const cred = await signInWithEmailAndPassword(auth, email, password);
    const { data } = await api.post("/auth/sync", {});
    set({ user: data.user, firebaseUser: cred.user, loading: false });
    return data.user;
  },

  registerWithEmail: async ({ name, email, password, studentId }) => {
    set({ error: null });
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    await updateProfile(cred.user, { displayName: name });
    const { data } = await api.post("/auth/sync", {
      name,
      studentId: studentId || "",
    });
    set({ user: data.user, firebaseUser: cred.user, loading: false });
    return data.user;
  },

  loginWithGoogle: async () => {
    set({ error: null });
    const cred = await signInWithPopup(auth, googleProvider);
    const { data } = await api.post("/auth/sync", {
      name: cred.user.displayName || undefined,
      photoURL: cred.user.photoURL || "",
    });
    set({ user: data.user, firebaseUser: cred.user, loading: false });
    return data.user;
  },

  logout: async () => {
    await signOut(auth);
    set({ user: null, firebaseUser: null, error: null });
  },
}));
