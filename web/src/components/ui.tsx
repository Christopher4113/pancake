import { Select as BaseSelect } from "@base-ui/react/select";
import { CaretDownIcon, CheckIcon, CopyIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { useId, type ComponentProps, type ReactNode } from "react";
import { toast } from "sonner";

const button = "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-3.5 text-[12px] font-medium tracking-[.02em] transition-colors disabled:opacity-50";
export const primaryButton = `${button} bg-primary text-primary-foreground shadow-[0_2px_6px_rgb(1_4_9/.42),inset_0_1px_0_rgb(255_255_255/.14)] hover:bg-primary/90`;
export const secondaryButton = `${button} border border-input bg-card text-foreground hover:bg-accent`;

export function Button({ second, className = "", ...props }: ComponentProps<"button"> & { second?: boolean }) {
  return <button type="button" className={`${second ? secondaryButton : primaryButton} ${className}`} {...props} />;
}

export const Card = ({ className = "", ...props }: ComponentProps<"section">) => <section className={`min-w-0 rounded-xl border border-border bg-card p-4 sm:p-6 ${className}`} {...props} />;
export const CardTitle = (props: ComponentProps<"h2">) => <h2 className="text-[17px] leading-6 font-bold" {...props} />;

export function PageTitle({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="mb-6">
      <h1 className="text-[32px] leading-[1.15] font-bold tracking-[-.025em]">{title}</h1>
      {children && <p className="mt-2 text-muted-foreground">{children}</p>}
    </header>
  );
}

const tones = { good: "bg-good-soft text-good", warn: "bg-warn-soft text-warn", bad: "bg-bad-soft text-bad", info: "bg-info-soft text-info" };
export type Tone = keyof typeof tones;
export const Badge = ({ tone, children }: { tone: Tone; children: ReactNode }) => (
  <span className={`inline-flex shrink-0 rounded-full px-2 py-0.5 text-[11px] leading-4 font-semibold whitespace-nowrap ${tones[tone]}`}>{children}</span>
);

export const ErrorNote = ({ children }: { children: ReactNode }) => (
  <p role="alert" className="flex items-start gap-2 rounded-lg bg-bad-soft p-3 text-bad">
    <WarningCircleIcon size={18} className="mt-px shrink-0" aria-hidden />
    <span className="min-w-0 break-words">{children}</span>
  </p>
);

export function Select<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  const id = useId();
  return (
    <div className="min-w-0 flex-1 sm:max-w-64">
      <span id={id} className="small-label mb-1.5 block">{label}</span>
      <BaseSelect.Root items={options} value={value} onValueChange={(v) => v && onChange(v as T)}>
        <BaseSelect.Trigger aria-labelledby={id} className="flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-input bg-card px-3 text-left font-medium hover:bg-accent">
          <span className="truncate"><BaseSelect.Value /></span>
          <BaseSelect.Icon><CaretDownIcon size={14} aria-hidden /></BaseSelect.Icon>
        </BaseSelect.Trigger>
        <BaseSelect.Portal>
          <BaseSelect.Positioner sideOffset={6} alignItemWithTrigger={false} className="z-50">
            <BaseSelect.Popup className="min-w-[var(--anchor-width)] rounded-lg border border-border bg-popover p-1 text-[13px] shadow-xl outline-none">
              {options.map((o) => (
                <BaseSelect.Item key={o.value} value={o.value} className="flex items-center justify-between gap-4 rounded-md px-2.5 py-2 outline-none data-[highlighted]:bg-accent">
                  <BaseSelect.ItemText>{o.label}</BaseSelect.ItemText>
                  <BaseSelect.ItemIndicator><CheckIcon size={14} aria-hidden /></BaseSelect.ItemIndicator>
                </BaseSelect.Item>
              ))}
            </BaseSelect.Popup>
          </BaseSelect.Positioner>
        </BaseSelect.Portal>
      </BaseSelect.Root>
    </div>
  );
}

export function Copyable({ text, label }: { text: string; label: string }) {
  const copy = () => navigator.clipboard.writeText(text).then(() => toast.success("Copied"), () => toast.error("Your browser blocked the copy. Select the text and copy it instead."));
  return (
    <div className="flex items-start gap-2 rounded-lg border border-border bg-background p-2 pl-3">
      <pre className="min-w-0 flex-1 py-1.5 font-mono text-[12.5px] leading-5 break-words whitespace-pre-wrap">{text}</pre>
      <button type="button" onClick={copy} aria-label={`Copy ${label}`} className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground">
        <CopyIcon size={16} aria-hidden />
      </button>
    </div>
  );
}

export const Mark = ({ size = 22 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" aria-hidden>
    <circle cx="9" cy="12" r="6" />
    <circle cx="15" cy="12" r="6" />
  </svg>
);
