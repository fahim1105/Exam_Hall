import { useParams, Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, XCircle, ArrowLeft, Lock } from "lucide-react";
import { api } from "../../lib/api";
import { Navbar } from "../../components/Navbar";

export function ResultPage() {
  const { attemptId } = useParams();

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["attempt-result", attemptId],
    queryFn: async () => (await api.get(`/attempts/${attemptId}/result`)).data,
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-base-100">
        <Navbar />
        <div className="max-w-4xl mx-auto p-6 space-y-4">
          <div className="skeleton h-10 w-64" />
          <div className="skeleton h-48 w-full" />
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="min-h-screen bg-base-100">
        <Navbar />
        <div className="max-w-4xl mx-auto p-6">
          <div className="alert alert-error">{error.message}</div>
        </div>
      </div>
    );
  }

  const { hidden, attempt, exam, questions = [] } = data;

  if (hidden) {
    return (
      <div className="min-h-screen bg-base-100 flex flex-col">
        <Navbar />
        <main className="flex-1 flex items-center justify-center px-4 py-12">
          <div className="max-w-md w-full border border-base-300 rounded-xl p-8 text-center space-y-4">
            <Lock className="w-10 h-10 text-base-content/50 mx-auto" />
            <h1 className="text-xl font-bold">Submission Recorded</h1>
            <p className="text-sm text-base-content/70">
              Your answers for <strong>{exam.title}</strong> have been submitted ({attempt.status.replace("_", " ")}). Results are hidden by the instructor.
            </p>
            <Link to="/dashboard" className="btn btn-primary btn-sm">
              Back to Dashboard
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const answerMap = new Map(
    (attempt.answers || []).map((a) => [a.questionId.toString(), a.selectedIndex])
  );

  return (
    <div className="min-h-screen bg-base-100 flex flex-col">
      <Navbar />

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="flex items-center gap-3">
          <Link to="/dashboard" className="btn btn-ghost btn-sm btn-square">
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{exam.title}</h1>
            <p className="text-sm text-base-content/70 capitalize">
              Status: {attempt.status.replace("_", " ")}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="border border-base-300 rounded-xl p-5 bg-base-100">
            <p className="text-xs text-base-content/60">Final Score</p>
            <p className="text-3xl font-bold font-mono mt-1">
              {attempt.score} <span className="text-base font-normal text-base-content/60">/ {attempt.totalMarks}</span>
            </p>
          </div>
          <div className="border border-base-300 rounded-xl p-5 bg-base-100">
            <p className="text-xs text-base-content/60">Questions Answered</p>
            <p className="text-3xl font-bold font-mono mt-1">
              {attempt.answers?.length || 0} <span className="text-base font-normal text-base-content/60">/ {questions.length}</span>
            </p>
          </div>
          <div className="border border-base-300 rounded-xl p-5 bg-base-100">
            <p className="text-xs text-base-content/60">Warnings Logged</p>
            <p className="text-3xl font-bold font-mono mt-1">{attempt.violationCount || 0}</p>
          </div>
        </div>

        <div className="space-y-4">
          <h2 className="font-semibold text-lg">Answer Review</h2>
          {questions.map((q, idx) => {
            const selected = answerMap.get(q._id.toString());
            const isCorrect = selected === q.correctIndex;
            return (
              <div
                key={q._id}
                className="border border-base-300 rounded-xl p-5 bg-base-100 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="font-medium text-sm">
                    {idx + 1}. {q.text}
                  </p>
                  {selected === undefined ? (
                    <span className="badge badge-ghost badge-sm shrink-0">Skipped</span>
                  ) : isCorrect ? (
                    <span className="badge badge-success badge-sm gap-1 shrink-0">
                      <CheckCircle2 className="w-3 h-3" /> Correct
                    </span>
                  ) : (
                    <span className="badge badge-error badge-sm gap-1 shrink-0">
                      <XCircle className="w-3 h-3" /> Incorrect
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
                  {q.options.map((opt, oi) => {
                    const isRight = oi === q.correctIndex;
                    const isPicked = oi === selected;
                    return (
                      <div
                        key={oi}
                        className={`px-3 py-2 rounded-lg border ${
                          isRight
                            ? "border-success bg-success/10 font-medium"
                            : isPicked
                            ? "border-error bg-error/10"
                            : "border-base-300 bg-base-200/30"
                        }`}
                      >
                        {opt}
                      </div>
                    );
                  })}
                </div>

                {q.explanation && (
                  <p className="text-xs text-base-content/70 bg-base-200/60 p-3 rounded-lg">
                    <strong>Explanation:</strong> {q.explanation}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}
