import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import CountUp from "react-countup";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { FileText, Radio, Users, ClipboardCheck, ArrowRight } from "lucide-react";
import { api } from "../../lib/api";
import { Navbar } from "../../components/Navbar";

export function AdminDashboardPage() {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["admin-dashboard"],
    queryFn: async () => (await api.get("/results/dashboard")).data,
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-base-100">
        <Navbar />
        <div className="max-w-7xl mx-auto p-6 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="skeleton h-28 rounded-xl" />
            ))}
          </div>
          <div className="skeleton h-72 w-full rounded-xl" />
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="min-h-screen bg-base-100">
        <Navbar />
        <div className="max-w-7xl mx-auto p-6">
          <div className="alert alert-error">{error.message}</div>
        </div>
      </div>
    );
  }

  const { stats, recentExams, scoreDistribution } = data;

  const cards = [
    { label: "Total Exams", value: stats.totalExams, icon: FileText },
    { label: "Live Exams", value: stats.liveExams, icon: Radio },
    { label: "Registered Students", value: stats.totalStudents, icon: Users },
    { label: "Total Attempts", value: stats.totalAttempts, icon: ClipboardCheck },
  ];

  return (
    <div className="min-h-screen bg-base-100 flex flex-col">
      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Instructor Dashboard</h1>
            <p className="text-sm text-base-content/70">
              Overview of exams, student activity, and score distribution.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link to="/admin/monitor" className="btn btn-outline btn-sm">
              Live Monitor
            </Link>
            <Link to="/admin/exams" className="btn btn-primary btn-sm">
              Manage Exams
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {cards.map((c) => {
            const Icon = c.icon;
            return (
              <div
                key={c.label}
                className="border border-base-300 rounded-xl p-5 bg-base-100 flex items-center justify-between"
              >
                <div>
                  <p className="text-xs text-base-content/65">{c.label}</p>
                  <p className="text-3xl font-bold font-mono mt-1">
                    <CountUp end={c.value} duration={0.8} />
                  </p>
                </div>
                <span className="w-10 h-10 rounded-lg bg-base-200 flex items-center justify-center text-primary">
                  <Icon className="w-5 h-5" />
                </span>
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 border border-base-300 rounded-xl p-6 bg-base-100 space-y-4">
            <h2 className="font-semibold text-base">Score Distribution</h2>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={scoreDistribution}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-base-300)" />
                  <XAxis dataKey="range" stroke="var(--color-base-content)" fontSize={12} />
                  <YAxis allowDecimals={false} stroke="var(--color-base-content)" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--color-base-100)",
                      borderColor: "var(--color-base-300)",
                      borderRadius: "8px",
                    }}
                  />
                  <Bar dataKey="count" fill="var(--color-primary)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="border border-base-300 rounded-xl p-6 bg-base-100 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-base">Recent Exams</h2>
              <Link to="/admin/exams" className="text-xs text-primary hover:underline">
                View all
              </Link>
            </div>
            {recentExams.length === 0 ? (
              <p className="text-sm text-base-content/60">No exams created yet.</p>
            ) : (
              <div className="divide-y divide-base-300">
                {recentExams.map((ex) => (
                  <Link
                    key={ex._id}
                    to={`/admin/exams/${ex._id}`}
                    className="py-3 flex items-center justify-between gap-2 hover:text-primary transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{ex.title}</p>
                      <p className="text-xs text-base-content/60 capitalize">{ex.status}</p>
                    </div>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
