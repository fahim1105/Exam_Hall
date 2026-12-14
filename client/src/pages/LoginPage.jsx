import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import toast from "react-hot-toast";
import { Mail, Lock, LogIn } from "lucide-react";
import { Navbar } from "../components/Navbar";
import { useAuthStore } from "../stores/authStore";

const loginSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

export function LoginPage() {
  const { loginWithEmail, loginWithGoogle } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [submitting, setSubmitting] = useState(false);

  const from = location.state?.from || null;

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(loginSchema),
  });

  const redirectAfterAuth = (user) => {
    if (from) {
      navigate(from, { replace: true });
      return;
    }
    navigate(user.role === "admin" ? "/admin" : "/dashboard", { replace: true });
  };

  const onSubmit = async (values) => {
    setSubmitting(true);
    try {
      const user = await loginWithEmail(values.email, values.password);
      toast.success(`Welcome back, ${user.name}`);
      redirectAfterAuth(user);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setSubmitting(true);
    try {
      const user = await loginWithGoogle();
      toast.success(`Signed in as ${user.name}`);
      redirectAfterAuth(user);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-base-100 flex flex-col">
      <Navbar />

      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md bg-base-100 border border-base-300 rounded-xl p-6 sm:p-8 space-y-6">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight">Sign in to ExamHall</h1>
            <p className="text-sm text-base-content/70">
              {from ? "Sign in to continue to your exam." : "Enter your credentials to continue."}
            </p>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="form-control space-y-1.5">
              <label className="text-sm font-medium">Email</label>
              <label className="input input-bordered flex items-center gap-2 w-full">
                <Mail className="w-4 h-4 text-base-content/50" />
                <input
                  type="email"
                  placeholder="you@university.edu"
                  className="grow"
                  {...register("email")}
                />
              </label>
              {errors.email && (
                <p className="text-xs text-error">{errors.email.message}</p>
              )}
            </div>

            <div className="form-control space-y-1.5">
              <label className="text-sm font-medium">Password</label>
              <label className="input input-bordered flex items-center gap-2 w-full">
                <Lock className="w-4 h-4 text-base-content/50" />
                <input
                  type="password"
                  placeholder="••••••••"
                  className="grow"
                  {...register("password")}
                />
              </label>
              {errors.password && (
                <p className="text-xs text-error">{errors.password.message}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="btn btn-primary w-full gap-2"
            >
              <LogIn className="w-4 h-4" />
              {submitting ? "Signing in..." : "Sign in"}
            </button>
          </form>

          <div className="divider text-xs text-base-content/50">OR</div>

          <button
            type="button"
            onClick={handleGoogle}
            disabled={submitting}
            className="btn btn-outline w-full"
          >
            Continue with Google
          </button>

          <p className="text-sm text-center text-base-content/70">
            New to ExamHall?{" "}
            <Link
              to="/register"
              state={{ from }}
              className="text-primary font-medium hover:underline"
            >
              Create an account
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
