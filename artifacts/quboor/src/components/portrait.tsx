import { cn } from "@/lib/utils";
import { initials } from "@/lib/quboor";

interface PortraitProps {
  url?: string | null;
  name: string;
  x?: number;
  y?: number;
  zoom?: number;
  className?: string;
}

export function Portrait({ url, name, x = 50, y = 50, zoom = 1, className }: PortraitProps) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-full bg-secondary ring-1 ring-black/5",
        className,
      )}
      data-testid="img-portrait"
    >
      {url ? (
        <img
          src={url}
          alt={name}
          draggable={false}
          className="h-full w-full select-none object-cover"
          style={{
            objectPosition: `${x}% ${y}%`,
            transform: `scale(${zoom})`,
            transformOrigin: `${x}% ${y}%`,
          }}
        />
      ) : (
        <div className="grid h-full w-full place-items-center bg-[radial-gradient(circle_at_50%_30%,hsl(33_70%_80%),hsl(18_40%_78%))]">
          <span className="font-display text-[2.2em] text-secondary-foreground/80">{initials(name)}</span>
        </div>
      )}
    </div>
  );
}
