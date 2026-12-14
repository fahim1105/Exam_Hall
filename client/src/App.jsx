import { useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "react-hot-toast";

import { useAuthStore } from "./stores/authStore";
import { RoleGuard } from "./components/RoleGuard";

import { LandingPage } from "./pages/LandingPage";
import { LoginPage } from "./pages/LoginPage";
import { RegisterPage } from "./pages/RegisterPage";
import { JoinPage } from "./pages/JoinPage";

import { StudentDashboardPage } from "./pages/student/StudentDashboardPage";
import { ExamLobbyPage } from "./pages/student/ExamLobbyPage";
import { ExamRoomPage } from "./pages/student/ExamRoomPage";
import { ResultPage } from "./pages/student/ResultPage";

import { AdminDashboardPage } from "./pages/admin/AdminDashboardPage";
import { AdminExamsPage } from "./pages/admin/AdminExamsPage";
import { AdminExamBuilderPage } from "./pages/admin/AdminExamBuilderPage";
import { AdminInvitesPage } from "./pages/admin/AdminInvitesPage";
import { AdminLiveMonitorPage } from "./pages/admin/AdminLiveMonitorPage";
import { AdminResultsPage } from "./pages/admin/AdminResultsPage";
import { AdminStudentsPage } from "./pages/admin/AdminStudentsPage";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30 * 1000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export default function App() {
  const initAuth = useAuthStore((s) => s.initAuth);

  useEffect(() => {
    const unsubscribe = initAuth();
    return () => unsubscribe();
  }, [initAuth]);

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/join/:token" element={<JoinPage />} />

          {/* Student Routes */}
          <Route
            path="/dashboard"
            element={
              <RoleGuard allowedRoles={["student"]}>
                <StudentDashboardPage />
              </RoleGuard>
            }
          />
          <Route
            path="/lobby/:examId"
            element={
              <RoleGuard allowedRoles={["student"]}>
                <ExamLobbyPage />
              </RoleGuard>
            }
          />
          <Route
            path="/exam/:attemptId"
            element={
              <RoleGuard allowedRoles={["student"]}>
                <ExamRoomPage />
              </RoleGuard>
            }
          />
          <Route
            path="/result/:attemptId"
            element={
              <RoleGuard allowedRoles={["student", "admin"]}>
                <ResultPage />
              </RoleGuard>
            }
          />

          {/* Admin Routes */}
          <Route
            path="/admin"
            element={
              <RoleGuard allowedRoles={["admin"]}>
                <AdminDashboardPage />
              </RoleGuard>
            }
          />
          <Route
            path="/admin/exams"
            element={
              <RoleGuard allowedRoles={["admin"]}>
                <AdminExamsPage />
              </RoleGuard>
            }
          />
          <Route
            path="/admin/exams/:id"
            element={
              <RoleGuard allowedRoles={["admin"]}>
                <AdminExamBuilderPage />
              </RoleGuard>
            }
          />
          <Route
            path="/admin/exams/:id/invites"
            element={
              <RoleGuard allowedRoles={["admin"]}>
                <AdminInvitesPage />
              </RoleGuard>
            }
          />
          <Route
            path="/admin/exams/:id/results"
            element={
              <RoleGuard allowedRoles={["admin"]}>
                <AdminResultsPage />
              </RoleGuard>
            }
          />
          <Route
            path="/admin/monitor"
            element={
              <RoleGuard allowedRoles={["admin"]}>
                <AdminLiveMonitorPage />
              </RoleGuard>
            }
          />
          <Route
            path="/admin/students"
            element={
              <RoleGuard allowedRoles={["admin"]}>
                <AdminStudentsPage />
              </RoleGuard>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 3500,
          className: "border border-base-300 bg-base-100 text-base-content text-sm",
        }}
      />
    </QueryClientProvider>
  );
}
