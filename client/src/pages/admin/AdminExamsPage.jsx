import { useState } from "react";
import { Link } from "react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import toast from "react-hot-toast";
import Swal from "sweetalert2";
import {
  Plus,
  FileText,
  Copy,
  Trash2,
  Settings,
  Link2,
  BarChart3,
  Clock,
} from "lucide-react";
import { api } from "../../lib/api";
import { Navbar } from "../../components/Navbar";

const createExamSchema = z.object({
  title: z.string().trim().min(2, "Title must be at least 2 characters"),
  description: z.string().trim().max(2000).optional(),
  mode: z.enum(["fixed", "unlimited"]).default("fixed"),
  durationMinutes: z.coerce.number().int().min(1).max(600).default(60),
});

const STATUS_BADGE = {
  draft: "badge-ghost",
  published: "badge-info",
  live: "badge-success",
  ended: "badge-neutral",
};

export function AdminExamsPage() {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["admin-exams"],
    queryFn: async () => (await api.get("/exams")).data.exams,
  });

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(createExamSchema),
    defaultValues: { mode: "fixed", durationMinutes: 60 },
  });

  const timingMode = watch("mode");

  const createMutation = useMutation({
    mutationFn: async (values) => {
      const payload = {
        title: values.title,
        description: values.description || "",
        timing: {
          mode: values.mode,
          durationMinutes: Number(values.durationMinutes) || 60,
        },
      };
      return (await api.post("/exams", payload)).data.exam;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-exams"] });
      toast.success("Exam created");
      reset();
      setModalOpen(false);
    },
    onError: (err) => toast.error(err.message),
  });

  const duplicateMutation = useMutation({
    mutationFn: async (id) => (await api.post(`/exams/${id}/duplicate`)).data.exam,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-exams"] });
      toast.success("Exam duplicated");
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => api.delete(`/exams/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-exams"] });
      toast.success("Exam deleted");
    },
    onError: (err) => toast.error(err.message),
  });

  const handleDelete = async (exam) => {
    const res = await Swal.fire({
      title: "Delete exam?",
      text: `This will permanently remove "${exam.title}" and its questions.`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Delete",
      confirmButtonColor: "var(--color-error)",
    });
    if (res.isConfirmed) {
      deleteMutation.mutate(exam._id);
    }
  };

  return (
    <div className="min-h-screen bg-base-100 flex flex-col">
      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Exams</h1>
            <p className="text-sm text-base-content/70">
              Create exams, manage MCQ banks, and generate student invite links.
            </p>
          </div>
          <button onClick={() => setModalOpen(true)} className="btn btn-primary gap-2">
            <Plus className="w-4 h-4" />
            New Exam
          </button>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="skeleton h-48 rounded-xl" />
            ))}
          </div>
        ) : isError ? (
          <div className="alert alert-error">{error.message}</div>
        ) : data.length === 0 ? (
          <div className="border border-dashed border-base-300 rounded-xl p-12 text-center space-y-3">
            <FileText className="w-8 h-8 text-base-content/40 mx-auto" />
            <h2 className="font-semibold text-lg">No exams yet</h2>
            <p className="text-sm text-base-content/70 max-w-sm mx-auto">
              Create your first exam to start adding questions and inviting students.
            </p>
            <button onClick={() => setModalOpen(true)} className="btn btn-primary btn-sm">
              Create Exam
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {data.map((exam) => (
              <div
                key={exam._id}
                className="border border-base-300 bg-base-100 rounded-xl p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-semibold text-base leading-snug line-clamp-2">
                      {exam.title}
                    </h2>
                    <span className={`badge badge-sm capitalize shrink-0 ${STATUS_BADGE[exam.status]}`}>
                      {exam.status}
                    </span>
                  </div>
                  {exam.description && (
                    <p className="text-sm text-base-content/70 line-clamp-2">
                      {exam.description}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-3 pt-2 text-xs text-base-content/65">
                    <span className="inline-flex items-center gap-1 font-mono">
                      <Clock className="w-3.5 h-3.5" />
                      {exam.timing?.mode === "unlimited"
                        ? "Unlimited"
                        : `${exam.timing?.durationMinutes || 60}m`}
                    </span>
                    <span>{exam.questionCount ?? 0} questions</span>
                    <span>{exam.attemptCount ?? 0} attempts</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-base-300">
                  <Link
                    to={`/admin/exams/${exam._id}`}
                    className="btn btn-sm btn-primary flex-1 gap-1.5"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    Builder
                  </Link>
                  <Link
                    to={`/admin/exams/${exam._id}/invites`}
                    className="btn btn-sm btn-outline gap-1.5"
                    title="Invite links"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                  </Link>
                  <Link
                    to={`/admin/exams/${exam._id}/results`}
                    className="btn btn-sm btn-outline gap-1.5"
                    title="Results"
                  >
                    <BarChart3 className="w-3.5 h-3.5" />
                  </Link>
                  <button
                    onClick={() => duplicateMutation.mutate(exam._id)}
                    className="btn btn-sm btn-ghost"
                    title="Duplicate"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleDelete(exam)}
                    className="btn btn-sm btn-ghost text-error"
                    title="Delete"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {modalOpen && (
        <div className="modal modal-open">
          <div className="modal-box border border-base-300">
            <h3 className="font-bold text-lg">Create New Exam</h3>
            <form
              onSubmit={handleSubmit((vals) => createMutation.mutate(vals))}
              className="space-y-4 mt-4"
            >
              <div className="form-control space-y-1">
                <label className="text-sm font-medium">Exam Title</label>
                <input
                  type="text"
                  placeholder="e.g., Data Structures Midterm"
                  className="input input-bordered w-full"
                  {...register("title")}
                />
                {errors.title && (
                  <p className="text-xs text-error">{errors.title.message}</p>
                )}
              </div>

              <div className="form-control space-y-1">
                <label className="text-sm font-medium">Description (optional)</label>
                <textarea
                  rows={2}
                  placeholder="Brief instructions or topics covered"
                  className="textarea textarea-bordered w-full"
                  {...register("description")}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="form-control space-y-1">
                  <label className="text-sm font-medium">Timing Mode</label>
                  <select className="select select-bordered w-full" {...register("mode")}>
                    <option value="fixed">Fixed Duration</option>
                    <option value="unlimited">Unlimited (Manual End)</option>
                  </select>
                </div>

                {timingMode === "fixed" && (
                  <div className="form-control space-y-1">
                    <label className="text-sm font-medium">Duration (minutes)</label>
                    <input
                      type="number"
                      min={1}
                      max={600}
                      className="input input-bordered w-full font-mono"
                      {...register("durationMinutes")}
                    />
                  </div>
                )}
              </div>

              <div className="modal-action">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="btn btn-ghost"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending}
                  className="btn btn-primary"
                >
                  {createMutation.isPending ? "Creating..." : "Create Exam"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
