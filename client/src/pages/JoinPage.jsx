import { useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { ShieldCheck, Clock, AlertCircle, ArrowRight } from "lucide-react";
import { api } from "../lib/api";
import { useAuthStore } from "../stores/authStore";
import { Navbar } from "../components/Navbar";

export function JoinPage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuthStore();

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["validate-invite", token],
    queryFn: async () => (await api.get(`/invites/validate/${token}`)).data,
    retry: false,
  });

  useEffect(() => {
    if (!authLoading && user && data?.valid && data?.exam?._id) {
      if (user.role === "student") {
        navigate(`/lobby/${data.exam._id}?invite=${token}`, { replace: true });
      }
    }
  }, [authLoading, user, data, token, navigate]);

  return (
    <div className="min-h-screen bg-base-100 flex flex-col">
      <Navbar />

      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-lg border border-base-300 rounded-xl p-6 sm:p-8 bg-base-100 space-y-6">
          {isLoading || authLoading ? (
            <div className="space-y-4">
              <div className="skeleton h-7 w-48" />
              <div className="skeleton h-20 w-full" />
              <div className="skeleton h-10 w-full" />
            </div>
          ) : isError ? (
            <div className="space-y-4 text-center py-4">
              <AlertCircle className="w-10 h-10 text-error mx-auto" />
              <h1 className="text-xl font-bold">Invite Link Unavailable</h1>
              <p className="text-sm text-base-content/70">{error.message}</p>
              <Link to="/" className="btn btn-outline btn-sm">
                Return Home
              </Link>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-base-200 border border-base-300 text-xs font-medium">
                <ShieldCheck className="w-4 h-4 text-primary" />
                Exam Invitation
              </div>

              <div className="space-y-1.5">
                <h1 className="text-2xl font-bold tracking-tight">{data.exam.title}</h1>
                {data.exam.description && (
                  <p className="text-sm text-base-content/75">{data.exam.description}</p>
                )}
              </div>

              <div className="p-4 rounded-lg bg-base-200/60 border border-base-300 flex items-center justify-between text-sm">
                <span className="text-base-content/70 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-primary" />
                  Duration
                </span>
                <span className="font-mono font-medium">
                  {data.exam.timing?.mode === "unlimited"
                    ? "Unlimited"
                    : `${data.exam.timing?.durationMinutes} minutes`}
                </span>
              </div>

              {!user ? (
                <div className="space-y-3 pt-2">
                  <p className="text-sm text-base-content/75">
                    Sign in or create a student account to enter the exam lobby.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Link
                      to="/login"
                      state={{ from: `/join/${token}` }}
                      className="btn btn-primary gap-2"
                    >
                      Sign in
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                    <Link
                      to="/register"
                      state={{ from: `/join/${token}` }}
                      className="btn btn-outline"
                    >
                      Create account
                    </Link>
                  </div>
                </div>
              ) : user.role === "admin" ? (
                <div className="alert alert-info text-sm">
                  You are signed in as an admin. Students opening this link are routed directly to the exam lobby.
                </div>
              ) : (
                <Link
                  to={`/lobby/${data.exam._id}?invite=${token}`}
                  className="btn btn-primary w-full gap-2"
                >
                  Continue to Exam Lobby
                  <ArrowRight className="w-4 h-4" />
                </Link>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
