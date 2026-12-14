import { Link } from "react-router";
import { ShieldCheck, Clock, Video, FileCheck2, ArrowRight } from "lucide-react";
import { Navbar } from "../components/Navbar";
import { useAuthStore } from "../stores/authStore";

export function LandingPage() {
  const { user } = useAuthStore();

  const dashboardPath = user?.role === "admin" ? "/admin" : "/dashboard";

  return (
    <div className="min-h-screen bg-base-100 flex flex-col">
      <Navbar />

      <main className="flex-1">
        <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
          <div className="max-w-2xl space-y-6">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-base-200 border border-base-300 text-xs font-medium text-base-content/80">
              <ShieldCheck className="w-3.5 h-3.5 text-primary" />
              Proctored Online Examination
            </span>

            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-base-content leading-tight">
              Run fair, supervised MCQ exams from anywhere.
            </h1>

            <p className="text-base sm:text-lg text-base-content/75 leading-relaxed">
              ExamHall gives teachers invite-only exam rooms, server-enforced timers, live camera and audio supervision, and clear violation logs—without bloated setup.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              {user ? (
                <Link to={dashboardPath} className="btn btn-primary gap-2">
                  Go to Dashboard
                  <ArrowRight className="w-4 h-4" />
                </Link>
              ) : (
                <>
                  <Link to="/register" className="btn btn-primary gap-2">
                    Get started
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <Link to="/login" className="btn btn-outline">
                    Sign in
                  </Link>
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-16 pt-12 border-t border-base-300">
            <div className="p-6 rounded-xl bg-base-200/60 border border-base-300 space-y-2.5">
              <Clock className="w-5 h-5 text-primary" />
              <h2 className="font-semibold text-base">Server-enforced timing</h2>
              <p className="text-sm text-base-content/70 leading-relaxed">
                Deadlines live on the server. Refreshing the browser resumes your remaining time, and expired exams auto-submit.
              </p>
            </div>

            <div className="p-6 rounded-xl bg-base-200/60 border border-base-300 space-y-2.5">
              <Video className="w-5 h-5 text-primary" />
              <h2 className="font-semibold text-base">Live camera &amp; voice</h2>
              <p className="text-sm text-base-content/70 leading-relaxed">
                Teachers monitor student feeds in real time and can speak directly to a student or broadcast announcements.
              </p>
            </div>

            <div className="p-6 rounded-xl bg-base-200/60 border border-base-300 space-y-2.5">
              <FileCheck2 className="w-5 h-5 text-primary" />
              <h2 className="font-semibold text-base">Honest proctoring</h2>
              <p className="text-sm text-base-content/70 leading-relaxed">
                Tab switches, copy attempts, and fullscreen exits are logged with timestamps and pushed to the proctor immediately.
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
