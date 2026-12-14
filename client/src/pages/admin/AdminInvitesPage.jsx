import { useState } from "react";
import { useParams, Link } from "react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import QRCode from "react-qr-code";
import toast from "react-hot-toast";
import { ArrowLeft, Plus, Copy, Ban, Trash2, QrCode } from "lucide-react";
import { format } from "date-fns";
import { api } from "../../lib/api";
import { Navbar } from "../../components/Navbar";

export function AdminInvitesPage() {
  const { id } = useParams();
  const queryClient = useQueryClient();

  const [expiresAt, setExpiresAt] = useState("");
  const [maxUses, setMaxUses] = useState("");
  const [qrInvite, setQrInvite] = useState(null);

  const { data: examData } = useQuery({
    queryKey: ["admin-exam", id],
    queryFn: async () => (await api.get(`/exams/${id}`)).data,
  });

  const { data: invites, isLoading } = useQuery({
    queryKey: ["exam-invites", id],
    queryFn: async () => (await api.get(`/invites/exam/${id}`)).data.invites,
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        expiresAt: expiresAt ? new Date(expiresAt).toISOString() : null,
        maxUses: maxUses ? Number(maxUses) : null,
      };
      return (await api.post(`/invites/exam/${id}`, payload)).data.invite;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["exam-invites", id] });
      setExpiresAt("");
      setMaxUses("");
      toast.success("Invite link generated");
    },
    onError: (err) => toast.error(err.message),
  });

  const revokeMutation = useMutation({
    mutationFn: async (inviteId) => api.patch(`/invites/${inviteId}/revoke`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["exam-invites", id] });
      toast.success("Invite revoked");
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: async (inviteId) => api.delete(`/invites/${inviteId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["exam-invites", id] });
      toast.success("Invite deleted");
    },
    onError: (err) => toast.error(err.message),
  });

  const getJoinUrl = (token) => `${window.location.origin}/join/${token}`;

  const copyLink = async (token) => {
    await navigator.clipboard.writeText(getJoinUrl(token));
    toast.success("Invite link copied to clipboard");
  };

  return (
    <div className="min-h-screen bg-base-100 flex flex-col">
      <Navbar />

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="flex items-center gap-3">
          <Link to={`/admin/exams/${id}`} className="btn btn-ghost btn-sm btn-square">
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Invite Links</h1>
            <p className="text-sm text-base-content/70">
              {examData?.exam?.title || "Exam"} — Share links or QR codes with students.
            </p>
          </div>
        </div>

        <div className="border border-base-300 rounded-xl p-6 bg-base-100 space-y-4">
          <h2 className="font-semibold text-base">Generate New Invite Link</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            <div className="form-control space-y-1">
              <label className="text-xs font-medium text-base-content/70">
                Expires At (optional)
              </label>
              <input
                type="datetime-local"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                className="input input-bordered input-sm"
              />
            </div>

            <div className="form-control space-y-1">
              <label className="text-xs font-medium text-base-content/70">
                Max Uses (optional)
              </label>
              <input
                type="number"
                min={1}
                placeholder="Unlimited"
                value={maxUses}
                onChange={(e) => setMaxUses(e.target.value)}
                className="input input-bordered input-sm font-mono"
              />
            </div>

            <button
              onClick={() => createMutation.mutate()}
              disabled={createMutation.isPending}
              className="btn btn-primary btn-sm gap-2"
            >
              <Plus className="w-4 h-4" />
              Generate Invite Link
            </button>
          </div>
        </div>

        <div className="border border-base-300 rounded-xl overflow-hidden bg-base-100">
          {isLoading ? (
            <div className="p-6 space-y-3">
              <div className="skeleton h-10 w-full" />
              <div className="skeleton h-10 w-full" />
            </div>
          ) : !invites || invites.length === 0 ? (
            <div className="p-10 text-center text-sm text-base-content/70">
              No invite links generated yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="table table-sm">
                <thead>
                  <tr className="bg-base-200/70 text-base-content/70">
                    <th>Invite URL</th>
                    <th>Status</th>
                    <th>Uses</th>
                    <th>Expires</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {invites.map((inv) => (
                    <tr key={inv._id} className="hover">
                      <td className="font-mono text-xs max-w-xs truncate">
                        /join/{inv.token}
                      </td>
                      <td>
                        <span
                          className={`badge badge-sm ${
                            inv.active ? "badge-success" : "badge-ghost"
                          }`}
                        >
                          {inv.active ? "Active" : "Revoked"}
                        </span>
                      </td>
                      <td className="font-mono text-xs">
                        {inv.usedCount} / {inv.maxUses ?? "∞"}
                      </td>
                      <td className="text-xs text-base-content/70">
                        {inv.expiresAt
                          ? format(new Date(inv.expiresAt), "MMM d, yyyy hh:mm a")
                          : "Never"}
                      </td>
                      <td className="text-right space-x-1">
                        <button
                          onClick={() => copyLink(inv.token)}
                          className="btn btn-ghost btn-xs"
                          title="Copy URL"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setQrInvite(inv)}
                          className="btn btn-ghost btn-xs"
                          title="Show QR Code"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                        </button>
                        {inv.active && (
                          <button
                            onClick={() => revokeMutation.mutate(inv._id)}
                            className="btn btn-ghost btn-xs text-warning"
                            title="Revoke"
                          >
                            <Ban className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          onClick={() => deleteMutation.mutate(inv._id)}
                          className="btn btn-ghost btn-xs text-error"
                          title="Delete"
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

      {qrInvite && (
        <div className="modal modal-open">
          <div className="modal-box max-w-sm text-center space-y-4 border border-base-300">
            <h3 className="font-bold text-lg">Scan to Join Exam</h3>
            <div className="bg-base-100 p-4 rounded-xl border border-base-300 inline-block">
              <QRCode value={getJoinUrl(qrInvite.token)} size={180} />
            </div>
            <p className="text-xs font-mono break-all text-base-content/70">
              {getJoinUrl(qrInvite.token)}
            </p>
            <div className="modal-action justify-center">
              <button onClick={() => copyLink(qrInvite.token)} className="btn btn-outline btn-sm">
                Copy Link
              </button>
              <button onClick={() => setQrInvite(null)} className="btn btn-primary btn-sm">
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
