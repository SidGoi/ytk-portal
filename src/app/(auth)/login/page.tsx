"use client";

import { useState, useEffect } from "react";
import { signIn } from "next-auth/react";
import { UserCheck, Loader2, Eye, EyeOff, AlertCircle, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      const params = new URLSearchParams(window.location.search);
      if (params.get("error") === "no_access") {
        setError(
          "Your signed-in account has no portal module permissions enabled. Sign in with an authorized account or ask your Super Admin to grant permissions."
        );
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handleLogin = async () => {
    if (loading) return;

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setError("Please enter both your email address and password.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const res = await signIn("credentials", {
        email: cleanEmail,
        password,
        redirect: false,
      });

      if (!res || res.error) {
        setError("Wrong email or password. Check Caps Lock or run /api/seed if this is a fresh database.");
        setLoading(false);
        return;
      }

      sessionStorage.setItem("ytk_login_welcome", "1");
      window.location.replace("/");
    } catch {
      setError("Unable to reach the server. Please check your internet connection.");
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await handleLogin();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleLogin();
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 via-slate-100/80 to-blue-50/50 dark:from-black dark:via-[#0a0a0a] dark:to-[#111111] p-4 sm:p-6">
      <Card className="w-full max-w-md border-slate-200/80 shadow-xl rounded-2xl bg-white p-1.5 sm:p-4">
        <CardHeader className="space-y-2.5 text-center px-4 sm:px-6 pt-5 sm:pt-6 pb-4">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-blue-600/10 text-blue-600 flex items-center justify-center mb-1 transition-transform duration-200 hover:scale-105">
            <UserCheck className="w-7 h-7 stroke-[2.2]" />
          </div>
          <CardTitle className="text-xl sm:text-2xl font-semibold -mb-1 text-slate-900">
            Yuva Talim Kendra
          </CardTitle>
          <CardDescription className="text-xs sm:text-sm font-normal text-slate-500">
            Satra Management &amp; Allocation Portal
          </CardDescription>
        </CardHeader>

        <CardContent className="px-4 sm:px-6 pb-5 sm:pb-6 pt-2">
          {error && (
            <Alert
              variant="destructive"
              className="mb-5 py-3 px-4 bg-rose-50 border-rose-200 text-rose-700 rounded-xl"
            >
              <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
              <AlertDescription className="text-xs font-medium ml-1.5 leading-relaxed">
                {error}
              </AlertDescription>
            </Alert>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-2">
              <Label
                htmlFor="email"
                className="text-xs font-medium text-slate-700 tracking-wide cursor-pointer"
              >
                Email Address
              </Label>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                disabled={loading}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Enter Your Email Address"
                className="h-11 px-3.5 text-sm font-normal border-slate-300 rounded-xl focus-visible:ring-blue-600 transition"
              />
            </div>

            <div className="space-y-2">
              <Label
                htmlFor="password"
                className="text-xs font-medium text-slate-700 tracking-wide cursor-pointer"
              >
                Password
              </Label>
              <div className="relative">
                <Input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  disabled={loading}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="••••••••"
                  className="h-11 pl-3.5 pr-11 text-sm font-normal border-slate-300 rounded-xl focus-visible:ring-blue-600 transition"
                />
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute inset-y-0 right-0 flex items-center px-3.5 text-slate-400 hover:text-blue-600 cursor-pointer transition-colors"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              disabled={loading}
              className="w-full h-11 mt-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-xl shadow-sm cursor-pointer transition-all group"
            >
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Signing In...
                </>
              ) : (
                <>
                  Sign In to Portal
                  <ArrowRight className="ml-2 h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                </>
              )}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}