import { Eye, EyeOff } from "lucide-react";
import { type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes, useId, useState } from "react";
import { cn } from "@/lib/cn";
import { HelpButton } from "./Help";

export const controlClass = cn(
  "w-full h-12 rounded-sm border border-field bg-paper-2 px-3 text-base text-ink",
  "placeholder:text-faint transition-[border-color,box-shadow] duration-200",
  "hover:border-muted focus:outline-none focus:border-accent focus:shadow-[0_0_0_3px_var(--focus-ring)]",
  "disabled:opacity-60 disabled:cursor-not-allowed",
  "aria-[invalid=true]:border-late aria-[invalid=true]:focus:shadow-[0_0_0_3px_var(--late-soft)]",
);

/**
 * Label + control + hint/error, wired with ids for screen readers. The hint
 * waits behind a "?" beside the label (screen readers still get it); an error
 * always shows.
 * `children` is a render function receiving the a11y props for the control.
 */
export type ControlProps = { id: string; "aria-invalid": true | undefined; "aria-describedby": string | undefined };

export function Field({
  label,
  error,
  hint,
  optional,
  className,
  children,
}: {
  label: ReactNode;
  error?: string | undefined;
  hint?: ReactNode;
  optional?: boolean;
  className?: string;
  children: (props: ControlProps) => ReactNode;
}) {
  const id = useId();
  const [showHint, setShowHint] = useState(false);
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div className="flex min-h-7 items-center gap-0.5">
        <label htmlFor={id} className="text-[13px] font-[560] text-fg">
          {label}
          {optional && <span className="ml-1.5 font-normal text-subtle">(opcional)</span>}
        </label>
        {hint && <HelpButton open={showHint} onClick={() => setShowHint((v) => !v)} about={label} />}
      </div>
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": describedBy })}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-[13px] text-negative">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className={showHint ? "rounded-sm bg-sunk px-3 py-2 text-[13px] leading-snug text-ink-2 animate-[fade-up_160ms_ease-out]" : "sr-only"}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(controlClass, className)} {...props} />;
}

/** Password field with an eye button to show or hide what was typed. */
export function PasswordInput({ className, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <div className="relative">
      <input {...props} type={visible ? "text" : "password"} className={cn(controlClass, "pr-11", className)} />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Esconder senha" : "Mostrar senha"}
        aria-pressed={visible}
        title={visible ? "Esconder senha" : "Mostrar senha"}
        className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-sm text-subtle transition-colors hover:text-fg focus-visible:text-accent focus-visible:outline-none"
      >
        <Icon className="size-[18px]" aria-hidden />
      </button>
    </div>
  );
}

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn(controlClass, "appearance-none bg-[length:16px] bg-[right_10px_center] bg-no-repeat pr-9 select-chevron", className)} {...props}>
      {children}
    </select>
  );
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(controlClass, "h-auto min-h-20 py-2.5", className)} {...props} />;
}
