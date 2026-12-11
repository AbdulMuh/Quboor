import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useRequestCreatorCode,
  useVerifyCreatorCode,
  getGetCreatorSessionQueryKey,
  type CreatorSession,
} from "@workspace/api-client-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface Props {
  title?: string;
  subtitle?: string;
  submitLabel?: string;
  onSignedIn?: (s: CreatorSession) => void | Promise<void>;
}

export function SignInPanel({ title = "Who is keeping this memory?", subtitle = "Verify your phone to return to this page and see dua activity.", submitLabel = "Verify and continue", onSignedIn }: Props) {
  const qc = useQueryClient();
  const requestCode = useRequestCreatorCode();
  const verifyCode = useVerifyCreatorCode();
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [codeRequested, setCodeRequested] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendCode = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    requestCode.mutate(
      { data: { phone: phone.trim() } },
      {
        onSuccess: (result) => {
          setCode(result.demoCode);
          setCodeRequested(true);
        },
        onError: () => setError("Enter a valid phone number, then try again."),
      },
    );
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!codeRequested) {
      setError("Request the demo code first.");
      return;
    }
    verifyCode.mutate(
      { data: { phone: phone.trim(), code: code.trim() } },
      {
        onSuccess: async (session) => {
          qc.setQueryData(getGetCreatorSessionQueryKey(), session);
          await qc.invalidateQueries();
          await onSignedIn?.(session);
        },
        onError: () => setError("That phone number or code is not valid."),
      },
    );
  };

  return (
    <div className="mx-auto w-full max-w-md">
      <h2 className="font-display text-3xl text-primary md:text-4xl">{title}</h2>
      <p className="mt-3 text-muted-foreground">{subtitle}</p>
      <form onSubmit={sendCode} className="mt-8 space-y-5">
        <div className="space-y-2">
          <Label htmlFor="si-phone">Phone number</Label>
          <Input id="si-phone" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+1 555 010 0123" className="h-12 rounded-xl bg-card" data-testid="input-signin-phone" />
        </div>
        <button type="submit" disabled={requestCode.isPending || phone.trim().length < 8} data-testid="button-request-code" className="h-12 w-full rounded-full border border-border text-primary transition-colors hover:bg-muted disabled:opacity-60">
          {requestCode.isPending ? "Preparing code…" : codeRequested ? "Send code again" : "Continue"}
        </button>
      </form>
      {codeRequested && (
        <form onSubmit={submit} className="mt-5 space-y-4">
          <div className="rounded-xl bg-secondary/60 px-4 py-3 text-sm text-secondary-foreground" data-testid="text-demo-code">Demo code: <strong>{code}</strong>. No SMS is sent.</div>
          <div className="space-y-2">
            <Label htmlFor="si-code">Six-digit code</Label>
            <Input id="si-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} className="h-12 rounded-xl bg-card tracking-[0.35em]" data-testid="input-signin-code" />
          </div>
          {error && <p className="text-sm text-destructive" role="alert" data-testid="text-signin-error">{error}</p>}
          <button type="submit" disabled={verifyCode.isPending || code.length !== 6} data-testid="button-signin" className="h-12 w-full rounded-full bg-primary text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60">
            {verifyCode.isPending ? "Verifying…" : submitLabel}
          </button>
        </form>
      )}
      {!codeRequested && error && <p className="mt-4 text-sm text-destructive" role="alert" data-testid="text-signin-error">{error}</p>}
    </div>
  );
}
