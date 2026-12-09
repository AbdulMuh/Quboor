import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSignInCreator, getGetCreatorSessionQueryKey, type CreatorSession } from "@workspace/api-client-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface Props {
  title?: string;
  subtitle?: string;
  onSignedIn?: (s: CreatorSession) => void;
}

export function SignInPanel({ title = "Who is keeping this memory?", subtitle = "We only need your name and email, so you can return to your pages and receive their dua summary.", onSignedIn }: Props) {
  const qc = useQueryClient();
  const signIn = useSignInCreator();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) return setError("Please share your name.");
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("That email doesn't look quite right.");
    signIn.mutate(
      { data: { name: name.trim(), email: email.trim() } },
      {
        onSuccess: (s) => {
          qc.setQueryData(getGetCreatorSessionQueryKey(), s);
          qc.invalidateQueries();
          onSignedIn?.(s);
        },
        onError: () => setError("We couldn't sign you in. Please try again."),
      },
    );
  };

  return (
    <form onSubmit={submit} className="mx-auto w-full max-w-md">
      <h2 className="font-display text-3xl text-primary md:text-4xl">{title}</h2>
      <p className="mt-3 text-muted-foreground">{subtitle}</p>
      <div className="mt-8 space-y-5">
        <div className="space-y-2">
          <Label htmlFor="si-name">Your name</Label>
          <Input id="si-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Maryam Siddiqui" className="h-12 rounded-xl bg-card" data-testid="input-signin-name" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="si-email">Email</Label>
          <Input id="si-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="maryam@example.org" className="h-12 rounded-xl bg-card" data-testid="input-signin-email" />
        </div>
        {error && <p className="text-sm text-destructive" data-testid="text-signin-error">{error}</p>}
        <button type="submit" disabled={signIn.isPending} data-testid="button-signin" className="h-12 w-full rounded-full bg-primary text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60">
          {signIn.isPending ? "Signing in…" : "Continue"}
        </button>
      </div>
    </form>
  );
}
