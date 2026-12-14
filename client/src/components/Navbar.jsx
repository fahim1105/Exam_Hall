import { Link, useNavigate } from "react-router";
import { ShieldCheck, LogOut, LayoutDashboard, Monitor, Users, FileText } from "lucide-react";
import { useAuthStore } from "../stores/authStore";

export function Navbar() {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  return (
    <header className="border-b border-base-300 bg-base-100 sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2.5 text-base-content font-semibold text-lg tracking-tight">
          <span className="w-9 h-9 rounded-lg bg-primary text-primary-content flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </span>
          <span>ExamHall</span>
        </Link>

        {user ? (
          <nav className="flex items-center gap-2 sm:gap-4">
            {user.role === "admin" ? (
              <div className="hidden md:flex items-center gap-1">
                <Link to="/admin" className="btn btn-ghost btn-sm gap-1.5">
                  <LayoutDashboard className="w-4 h-4" />
                  Dashboard
                </Link>
                <Link to="/admin/exams" className="btn btn-ghost btn-sm gap-1.5">
                  <FileText className="w-4 h-4" />
                  Exams
                </Link>
                <Link to="/admin/monitor" className="btn btn-ghost btn-sm gap-1.5">
                  <Monitor className="w-4 h-4" />
                  Live Monitor
                </Link>
                <Link to="/admin/students" className="btn btn-ghost btn-sm gap-1.5">
                  <Users className="w-4 h-4" />
                  Students
                </Link>
              </div>
            ) : (
              <Link to="/dashboard" className="btn btn-ghost btn-sm gap-1.5">
                <LayoutDashboard className="w-4 h-4" />
                My Exams
              </Link>
            )}

            <div className="flex items-center gap-2 pl-2 border-l border-base-300">
              <div className="hidden sm:block text-right">
                <p className="text-sm font-medium leading-tight">{user.name}</p>
                <p className="text-xs text-base-content/60 capitalize">{user.role}</p>
              </div>
              <button
                onClick={handleLogout}
                className="btn btn-ghost btn-sm text-error"
                aria-label="Sign out"
                title="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </nav>
        ) : (
          <div className="flex items-center gap-2">
            <Link to="/login" className="btn btn-ghost btn-sm">
              Sign in
            </Link>
            <Link to="/register" className="btn btn-primary btn-sm">
              Create account
            </Link>
          </div>
        )}
      </div>
    </header>
  );
}
