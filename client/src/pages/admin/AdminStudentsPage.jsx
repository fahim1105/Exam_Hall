import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Search, Ban, CheckCircle2, Users } from "lucide-react";
import { format } from "date-fns";
import toast from "react-hot-toast";
import { api } from "../../lib/api";
import { Navbar } from "../../components/Navbar";

export function AdminStudentsPage() {
  const [search, setSearch] = useState("");
  const queryClient = useQueryClient();

  const { data: students, isLoading, isError, error } = useQuery({
    queryKey: ["admin-students", search],
    queryFn: async () =>
      (await api.get("/users/students", { params: { q: search } })).data.students,
  });

  const blockMutation = useMutation({
    mutationFn: async ({ id, blocked }) =>
      (await api.patch(`/users/${id}/block`, { blocked })).data.student,
    onSuccess: (stu) => {
      queryClient.invalidateQueries({ queryKey: ["admin-students"] });
      toast.success(stu.blocked ? `${stu.name} blocked` : `${stu.name} unblocked`);
    },
    onError: (err) => toast.error(err.message),
  });

  return (
    <div className="min-h-screen bg-base-100 flex flex-col">
      <Navbar />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Students</h1>
            <p className="text-sm text-base-content/70">
              Search registered students and manage account access.
            </p>
          </div>

          <label className="input input-bordered input-sm flex items-center gap-2 w-full sm:w-72">
            <Search className="w-4 h-4 text-base-content/50" />
            <input
              type="text"
              placeholder="Search name, email, or ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="grow"
            />
          </label>
        </div>

        <div className="border border-base-300 rounded-xl overflow-hidden bg-base-100">
          {isLoading ? (
            <div className="p-6 space-y-3">
              <div className="skeleton h-10 w-full" />
              <div className="skeleton h-10 w-full" />
            </div>
          ) : isError ? (
            <div className="p-6 alert alert-error">{error.message}</div>
          ) : students.length === 0 ? (
            <div className="p-12 text-center space-y-2 text-sm text-base-content/70">
              <Users className="w-8 h-8 mx-auto text-base-content/40" />
              <p>No students found.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="table table-sm">
                <thead>
                  <tr className="bg-base-200/70 text-base-content/70">
                    <th>Name</th>
                    <th>Email</th>
                    <th>Student ID</th>
                    <th>Joined</th>
                    <th>Status</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((stu) => (
                    <tr key={stu._id} className="hover">
                      <td className="font-medium">{stu.name}</td>
                      <td className="text-xs text-base-content/75">{stu.email}</td>
                      <td className="font-mono text-xs">{stu.studentId || "—"}</td>
                      <td className="text-xs text-base-content/65">
                        {format(new Date(stu.createdAt), "MMM d, yyyy")}
                      </td>
                      <td>
                        <span
                          className={`badge badge-sm ${
                            stu.blocked ? "badge-error" : "badge-success"
                          }`}
                        >
                          {stu.blocked ? "Blocked" : "Active"}
                        </span>
                      </td>
                      <td className="text-right">
                        <button
                          onClick={() =>
                            blockMutation.mutate({ id: stu._id, blocked: !stu.blocked })
                          }
                          className={`btn btn-xs gap-1 ${
                            stu.blocked ? "btn-outline btn-success" : "btn-ghost text-error"
                          }`}
                        >
                          {stu.blocked ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" /> Unblock
                            </>
                          ) : (
                            <>
                              <Ban className="w-3.5 h-3.5" /> Block
                            </>
                          )}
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
    </div>
  );
}
