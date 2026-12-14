import { useState } from "react";
import { useParams, Link } from "react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Download, CheckCircle2, XCircle, AlertTriangle, Trash2 } from "lucide-react";
import { format } from "date-fns";
import toast from "react-hot-toast";
import Swal from "sweetalert2";
import { api } from "../../lib/api";
import { Navbar } from "../../components/Navbar";

export function AdminResultsPage() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const [selectedAttemptId, setSelectedAttemptId] = useState(null);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["exam-results", id],
    queryFn: async () => (await api.get(`/results/exam/${id}`)).data,
  });

  const { data: detailData, isLoading: detailLoading } = useQuery({
    queryKey: ["attempt-detail", selectedAttemptId],
    queryFn: async () => (await api.get(`/results/attempt/${selectedAttemptId}`)).data,
    enabled: Boolean(selectedAttemptId),
  });

  const deleteAttemptMutation = useMutation({
    mutationFn: async (attemptId) => api.delete(`/results/attempt/${attemptId}`),
    onSuccess: (_data, attemptId) => {
      queryClient.invalidateQueries({ queryKey: ["exam-results", id] });
      queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["admin-exams"] });
      if (selectedAttemptId === attemptId) {
        setSelectedAttemptId(null);
      }
      toast.success("Attempt deleted");
    },
    onError: (err) => toast.error(err.message),
  });

  const handleDeleteAttempt = async (attemptId, studentName) => {
    const res = await Swal.fire({
      title: "Delete attempt?",
      text: `This will permanently delete ${studentName || "this student"}'s attempt, score, and violation logs. If "Allow Only One Attempt" is enabled, they will be able to retake the exam.`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Delete Attempt",
      confirmButtonColor: "var(--color-error)",
    });
    if (res.isConfirmed) {
      deleteAttemptMutation.mutate(attemptId);
    }
  };

  const handleExportCsv = async () => {
    try {
      const response = await api.get(`/results/exam/${id}/export`, {
        responseType: "blob",
      });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `exam-results-${id}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(err.message);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-base-100">
        <Navbar />
        <div className="max-w-6xl mx-auto p-6 space-y-4">
          <div className="skeleton h-10 w-64" />
          <div className="skeleton h-64 w-full" />
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="min-h-screen bg-base-100">
        <Navbar />
        <div className="max-w-6xl mx-auto p-6">
          <div className="alert alert-error">{error.message}</div>
        </div>
      </div>
    );
  }

  const { exam, attempts } = data;

  return (
    <div className="min-h-screen bg-base-100 flex flex-col">
      <Navbar />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link to={`/admin/exams/${id}`} className="btn btn-ghost btn-sm btn-square">
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">Results: {exam.title}</h1>
              <p className="text-sm text-base-content/70">
                {attempts.length} total attempts
              </p>
            </div>
          </div>

          <button onClick={handleExportCsv} className="btn btn-outline btn-sm gap-2">
            <Download className="w-4 h-4" />
            Export CSV
          </button>
        </div>

        <div className="border border-base-300 rounded-xl overflow-hidden bg-base-100">
          {attempts.length === 0 ? (
            <div className="p-10 text-center text-sm text-base-content/70">
              No student attempts recorded for this exam yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="table table-sm">
                <thead>
                  <tr className="bg-base-200/70 text-base-content/70">
                    <th>Student</th>
                    <th>Status</th>
                    <th>Score</th>
                    <th>Warnings</th>
                    <th>Away Time</th>
                    <th>Submitted</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {attempts.map((att) => (
                    <tr
                      key={att._id}
                      onClick={() => setSelectedAttemptId(att._id)}
                      className="hover cursor-pointer"
                    >
                      <td>
                        <div className="font-medium text-sm">{att.student?.name || "Unknown"}</div>
                        <div className="text-xs text-base-content/60">{att.student?.email}</div>
                      </td>
                      <td>
                        <span
                          className={`badge badge-sm capitalize ${
                            att.status === "terminated"
                              ? "badge-error"
                              : att.status === "in_progress"
                              ? "badge-warning"
                              : "badge-success"
                          }`}
                        >
                          {att.status.replace("_", " ")}
                        </span>
                      </td>
                      <td className="font-mono text-sm">
                        {att.score ?? 0} / {att.totalMarks ?? 0}
                      </td>
                      <td className="font-mono text-sm">{att.violationCount ?? 0}</td>
                      <td className="font-mono text-xs text-base-content/70">
                        {Math.round((att.totalAwayMs ?? 0) / 1000)}s
                      </td>
                      <td className="text-xs text-base-content/70">
                        {att.submittedAt
                          ? format(new Date(att.submittedAt), "MMM d, hh:mm a")
                          : "—"}
                      </td>
                      <td className="text-right">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteAttempt(att._id, att.student?.name);
                          }}
                          disabled={deleteAttemptMutation.isPending}
                          className="btn btn-ghost btn-xs text-error"
                          title="Delete Attempt"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      {selectedAttemptId && (
        <div className="modal modal-open">
          <div className="modal-box max-w-3xl border border-base-300 space-y-4">
            {detailLoading || !detailData ? (
              <div className="space-y-3 py-4">
                <div className="skeleton h-6 w-48" />
                <div className="skeleton h-40 w-full" />
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-bold text-lg">
                      {detailData.student?.name} — Answer &amp; Violation Log
                    </h3>
                    <p className="text-xs text-base-content/65">
                      Score: {detailData.attempt.score} / {detailData.attempt.totalMarks} · Away:{" "}
                      {Math.round((detailData.attempt.totalAwayMs ?? 0) / 1000)}s
                    </p>
                  </div>
                </div>

                <div className="max-h-96 overflow-y-auto space-y-5 pr-1">
                  <div className="space-y-2">
                    <h4 className="font-semibold text-sm flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-warning" />
                      Violation Timeline ({detailData.violations.length})
                    </h4>
                    {detailData.violations.length === 0 ? (
                      <p className="text-xs text-base-content/60">No violations recorded.</p>
                    ) : (
                      <div className="space-y-2">
                        {detailData.violations.map((v) => (
                          <div
                            key={v._id}
                            className="p-3 rounded-lg border border-base-300 bg-base-200/40 flex items-center justify-between gap-4 text-xs"
                          >
                            <div>
                              <span className="font-medium capitalize">
                                {v.type.replace(/_/g, " ")}
                              </span>
                              {v.meta?.durationMs && (
                                <span className="text-base-content/70">
                                  {" "}
                                  ({Math.round(v.meta.durationMs / 1000)}s)
                                </span>
                              )}
                              <div className="text-base-content/50 font-mono">
                                {format(new Date(v.createdAt), "hh:mm:ss a")}
                              </div>
                            </div>
                            {v.snapshot && (
                              <img
                                src={v.snapshot}
                                alt="Evidence snapshot"
                                className="w-20 h-12 rounded object-cover border border-base-300"
                              />
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <h4 className="font-semibold text-sm">Answer Sheet</h4>
                    {detailData.questions.map((q, idx) => {
                      const ans = detailData.attempt.answers?.find(
                        (a) => a.questionId === q._id
                      );
                      const isCorrect = ans?.selectedIndex === q.correctIndex;
                      return (
                        <div
                          key={q._id}
                          className="p-3 rounded-lg border border-base-300 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium">
                              {idx + 1}. {q.text}
                            </span>
                            {ans === undefined ? (
                              <span className="badge badge-xs badge-ghost">Skipped</span>
                            ) : isCorrect ? (
                              <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
                            ) : (
                              <XCircle className="w-4 h-4 text-error shrink-0" />
                            )}
                          </div>
                          <p className="text-base-content/70">
                            Selected:{" "}
                            {ans !== undefined ? q.options[ans.selectedIndex] : "None"} · Correct:{" "}
                            {q.options[q.correctIndex]}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            <div className="modal-action justify-between">
              <button
                onClick={() =>
                  handleDeleteAttempt(selectedAttemptId, detailData?.student?.name)
                }
                disabled={deleteAttemptMutation.isPending}
                className="btn btn-outline btn-error btn-sm gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Attempt
              </button>
              <button onClick={() => setSelectedAttemptId(null)} className="btn btn-primary btn-sm">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
