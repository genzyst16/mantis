"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { loginAction } from "@/app/actions/auth";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { KeyRound, Loader2 } from "lucide-react"; 
import { useFormStatus } from "react-dom";
import Image from "next/image";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" className="w-full bg-emerald-600 hover:bg-emerald-700 text-white" disabled={pending}>
      {pending ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Signing in...</> : "Sign in"}
    </Button>
  );
}

export default function LoginPage() {
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    // Instantiate supabase client to automatically capture any #access_token in the URL from invite links
    const supabase = createClient();
    
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (session) {
        router.push("/dashboard");
        router.refresh();
      }
    });

    return () => subscription.unsubscribe();
  }, [router]);

  async function clientAction(formData: FormData) {
    setError(null);
    const result = await loginAction(formData);
    if (result?.error) {
      setError(result.error);
    }
  }

  return (
    <div
      className="relative flex min-h-screen items-center justify-center md:justify-end bg-cover bg-center bg-no-repeat p-4 md:pr-12 lg:pr-20"
      style={{ backgroundImage: "url('/login-bg.jpg')" }}
    >
      <div className="absolute inset-0 bg-slate-950/25" aria-hidden="true" />
      <Card className="relative z-10 w-full max-w-md border-white/50 bg-white/90 shadow-2xl backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/88">
        <CardHeader className="space-y-1 text-center">
          <div className="flex justify-center mb-4">
            <Image src="/logo.png" alt="Mantis Logo" width={200} height={60} className="h-16 w-auto object-contain" />
          </div>
          <CardDescription>
            Maintenance Audit, Notification, Tracking & Inspection System
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={clientAction} method="POST" className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" name="email" placeholder="name@example.com" type="email" required />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input id="password" name="password" placeholder="••••••••" type="password" required />
            </div>

            {error && (
              <div className="text-sm font-medium text-destructive">{error}</div>
            )}
            
            <SubmitButton />
          </form>

          <div className="relative my-4">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-card px-2 text-muted-foreground">or</span>
            </div>
          </div>

          <a
            href="/api/auth/acumatica/login?next=/job-orders"
            className="block"
          >
            <Button type="button" variant="outline" className="w-full">
              <KeyRound className="mr-2 h-4 w-4" />
              Sign in with Acumatica ERP
            </Button>
          </a>
        </CardContent>
      </Card>
    </div>
  );
}
