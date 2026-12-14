import { zodResolver } from '@hookform/resolvers/zod';
import { Lock, Mail } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { useAuth } from '@/features/auth/AuthContext';
import { getDefaultDashboardPath } from '@/types/auth';

const loginSchema = z.object({
  email: z.string().email('Enter a valid employee email address'),
  password: z.string().min(1, 'Password is required'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      const user = await login(values.email, values.password);
      navigate(getDefaultDashboardPath(user.roles), { replace: true });
    } catch (err: unknown) {
      const message =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Invalid email or password';
      setServerError(Array.isArray(message) ? message[0] : message);
    }
  };

  return (
    <div className="relative min-h-screen bg-[#F4F6FA] flex items-center justify-center p-6 overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 flex items-center justify-center select-none"
      >
        <img
          src="/vertex-logo.png"
          alt=""
          className="w-72 sm:w-96 lg:w-[520px] h-auto object-contain opacity-[0.04]"
        />
      </div>
      <div className="relative z-10 w-full max-w-md bg-white border border-[#E2E8F0] rounded-xl shadow-sm p-8">
        <div className="mb-6 flex flex-col items-start gap-1.5">
          <img
            src="/vertex-logo.png"
            alt="Vertex Distributors"
            className="h-11 w-auto object-contain"
          />
          <p className="text-xs text-[#64748B]">Internal Enterprise ERP Portal</p>
        </div>

        <h2 className="text-xl font-semibold text-[#172033] mb-1">Employee Sign In</h2>
        <p className="text-sm text-[#64748B] mb-6">
          Use your company email and password to access your dashboard.
        </p>

        {serverError && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-[#DC2626]">
            {serverError}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#172033] mb-1.5">Email</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#64748B] absolute left-3 top-3" />
              <input
                type="email"
                {...register('email')}
                placeholder="name@vertex.local"
                className="w-full pl-10 pr-3 py-2 text-sm border border-[#E2E8F0] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>
            {errors.email && (
              <p className="mt-1 text-xs text-[#DC2626]">{errors.email.message}</p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-sm font-medium text-[#172033]">Password</label>
              <Link to="/forgot-password" className="text-xs text-[#2563EB] hover:underline">
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#64748B] absolute left-3 top-3" />
              <input
                type="password"
                {...register('password')}
                placeholder="••••••••"
                className="w-full pl-10 pr-3 py-2 text-sm border border-[#E2E8F0] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>
            {errors.password && (
              <p className="mt-1 text-xs text-[#DC2626]">{errors.password.message}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-2.5 px-4 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-medium transition-colors disabled:opacity-50"
          >
            {isSubmitting ? 'Signing in...' : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
}
