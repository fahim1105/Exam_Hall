import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { Clock, CheckCircle2, AlertTriangle, ArrowRight, FileText } from "lucide-react";
import { format } from "date-fns";
import { api } from "../../lib/api";
import { Navbar } from "../../components/Navbar";

export function StudentDashboardPage() {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["student-exams"],
    queryFn: async () => (await api.get("/exams")).data,
  });

  const exams = data?.exams || [];
  const attempts = data?.attempts || [];
  const examMap = new Map(exams.map((e) => [e._id, e]));

  return (
    <div className="min-h-screen bg-base-100 flex flex-col">
      <Navbar />

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">My Exams</h1>
          <p className="text-sm text-base-content/70">
            Open an invite link from your teacher to join a new exam, or resume an active attempt below.
          </p>
        </div>

        {isLoading ? (
          <div className="space-y-4">
            <div className="skeleton h-24 w-full rounded-xl" />
            <div className="skeleton h-24 w-full rounded-xl" />
          </div>
        ) : isError ? (
          <div className="alert alert-error">{error.message}</div>
        ) : attempts.length === 0 ? (
          <div className="border border-dashed border-base-300 rounded-xl p-12 text-center space-y-3">
            <FileText className="w-8 h-8 text-base-content/40 mx-auto" />
            <h2 className="font-semibold text-lg">No exam attempts yet</h2>
            <p className="text-sm text-base-content/70 max-w-md mx-auto">
              Use the invite link shared by your teacher (e.g. /join/...) to enter an exam lobby.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {attempts.map((att) => {
              const exam = examMap.get(att.examId);
              const isInProgress = att.status === "in_progress";
              return (
                <div
                  key={att._id}
                  className="border border-base-300 rounded-xl p-5 bg-base-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <h2 className="font-semibold text-base">
                        {exam?.title || "Exam"}
                      </h2>
                      <span
                        className={`badge badge-sm capitalize ${
                          isInProgress
                            ? "badge-warning"
                            : att.status === "terminated"
                            ? "badge-error"
                            : "badge-success"
                        }`}
                      >
                        {att.status.replace("_", " ")}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-xs text-base-content/65">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        Started {format(new Date(att.startedAt), "MMM d, hh:mm a")}
                      </span>
                      {att.violationCount > 0 && (
                        <span className="inline-flex items-center gap-1 text-warning">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          {att.violationCount} warnings
                        </span>
                      )}
                      {!isInProgress && exam?.settings?.showResultToStudent && (
                        <span className="inline-flex items-center gap-1 font-mono font-medium text-base-content">
                          <CheckCircle2 className="w-3.5 h-3.5 text-success" />
                          Score: {att.score} / {att.totalMarks}
                        </span>
                      )}
                    </div>
                  </div>

                  <div>
                    {isInProgress ? (
                      <Link
                        to={`/exam/${att._id}`}
                        className="btn btn-primary btn-sm gap-1.5"
                      >
                        Resume Exam
                        <ArrowRight className="w-4 h-4" />
                      </Link>
                    ) : (
                      <Link
                        to={`/result/${att._id}`}
                        className="btn btn-outline btn-sm"
                      >
                        View Summary
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
