import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  getGetCreatorSessionQueryKey,
  useRequestCode,
  useVerifyCode,
  type CreatorSession,
} from "@workspace/api-client-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface Props {
  title?: string;
  subtitle?: string;
  onSignedIn?: (s: CreatorSession) => void;
}

/** The server's own sentence ({ error: "..." }) beats "HTTP 401 Unauthorized: ...". */
function apiMessage(err: unknown, fallback: string): string {
  const data = (err as { data?: unknown } | null)?.data;
  if (data && typeof data === "object" && typeof (data as { error?: unknown }).error === "string") {
    return (data as { error: string }).error;
  }
  return fallback;
}

/**
 * Phone number + one-time code. Only creators and managers ever sign in;
 * visitors never do. In test mode the code is always 123456 and no SMS is sent.
 */
export function SignInPanel({
  title = "Who is keeping this memory?",
  subtitle = "Verify your phone number so you can return to your page and receive its dua updates. We never show it publicly.",
  onSignedIn,
}: Props) {
  const qc = useQueryClient();
  const requestCode = useRequestCode();
  const verifyCode = useVerifyCode();
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [testMode, setTestMode] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendCode = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) return setError("Please share your name.");
    if (phone.replace(/\D/g, "").length < 7) return setError("That phone number doesn't look right.");
    requestCode.mutate(
      { data: { phone: phone.trim() } },
      {
        onSuccess: (r) => {
          setTestMode(r.testMode);
          setStep("code");
        },
        onError: (err) => setError(apiMessage(err, "We couldn't send a code. Please try again.")),
      },
    );
  };

  const verify = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (code.trim().length < 4) return setError("Please enter the code.");
    verifyCode.mutate(
      { data: { phone: phone.trim(), code: code.trim(), name: name.trim() } },
      {
        onSuccess: (s) => {
          qc.setQueryData(getGetCreatorSessionQueryKey(), s);
          qc.invalidateQueries();
          onSignedIn?.(s);
        },
        onError: (err) => setError(apiMessage(err, "That code didn't work. Please try again.")),
      },
    );
  };

  return (
    <form onSubmit={step === "phone" ? sendCode : verify} className="mx-auto w-full max-w-md">
      <h2 className="font-display text-3xl text-primary md:text-4xl">{title}</h2>
      <p className="mt-3 text-muted-foreground">{subtitle}</p>
      <div className="mt-8 space-y-5">
        {step === "phone" ? (
          <>
            <div className="space-y-2">
              <Label htmlFor="si-name">Your name</Label>
              <Input id="si-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Maryam Siddiqui" className="h-12 rounded-xl bg-card" data-testid="input-signin-name" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="si-phone">Mobile number</Label>
              <Input id="si-phone" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+1 555 123 4567" className="h-12 rounded-xl bg-card" data-testid="input-signin-phone" />
            </div>
          </>
        ) : (
          <div className="space-y-2">
            <Label htmlFor="si-code">6-digit code</Label>
            <Input id="si-code" inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} placeholder="123456" className="h-12 rounded-xl bg-card tracking-[0.4em]" data-testid="input-signin-code" autoFocus />
            <p className="text-sm text-muted-foreground" data-testid="text-signin-hint">
              {testMode ? "Demo mode: no text message is sent. Use the code 123456." : `We sent a code to ${phone}.`}
            </p>
            <button type="button" onClick={() => { setStep("phone"); setCode(""); setError(null); }} className="text-sm text-muted-foreground underline" data-testid="button-signin-change-number">
              Use a different number
            </button>
          </div>
        )}
        {error && <p className="text-sm text-destructive" data-testid="text-signin-error">{error}</p>}
        <button type="submit" disabled={requestCode.isPending || verifyCode.isPending} data-testid="button-signin" className="h-12 w-full rounded-full bg-primary text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60">
          {step === "phone" ? (requestCode.isPending ? "Sending…" : "Send code") : verifyCode.isPending ? "Verifying…" : "Verify and continue"}
        </button>
      </div>
    </form>
  );
}
