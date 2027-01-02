import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Eye, EyeOff } from "lucide-react";
import CustomLoader from "../ui/CustomLoader";

const focus = "focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600";
const link = `rounded font-semibold text-green-700 underline-offset-4 hover:underline ${focus}`;
const button = `flex h-12 w-full items-center justify-center rounded-xl bg-green-700 px-4 font-semibold text-snow transition-colors hover:bg-green-800 disabled:opacity-60 focus-visible:ring-offset-2 ${focus}`;

export const looksLikeEmail = (email) => /^[\w.%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email);

/** Two facing pages: the title on the left, `children` on the right. `number` is the left page's. */
export function Spread({ number, title, intro, children }) {
  return (
    <>
      <div className="page page-left">
        <h1 className="font-display text-4xl font-semibold leading-tight tracking-tight text-green-900 text-balance lg:text-5xl">
          {title}
        </h1>
        {intro && <p className="mt-3 max-w-xs text-gray-700 lg:mt-5 lg:text-lg">{intro}</p>}
        <span className="page-number font-display" aria-hidden="true">{number}</span>
      </div>
      <div className="page page-right">
        {children}
        <span className="page-number font-display" aria-hidden="true">{number + 1}</span>
      </div>
    </>
  );
}

export function AuthLink({ className = "", ...props }) {
  return <Link className={`${link} ${className}`} {...props} />;
}

export function TextButton({ className = "", ...props }) {
  return <button type="button" className={`${link} disabled:opacity-50 ${className}`} {...props} />;
}

export function FormError({ children }) {
  return (
    <p role="alert" className="text-sm font-medium text-red-600 empty:hidden">
      {children}
    </p>
  );
}

/** `done` shows a tick, `action` is a button at the end of the line, `hint` is help under it. */
export function Field({ label, action, done, hint, id, ...input }) {
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium text-gray-700">
        {label}
      </label>
      <div className="ink-field flex items-center">
        <input id={id} aria-describedby={hint ? `${id}-hint` : undefined} {...input} />
        {done && <Check className="h-5 w-5 shrink-0 text-green-700" aria-hidden="true" />}
        {action}
      </div>
      <p id={`${id}-hint`} aria-live="polite" className="mt-2 text-sm text-gray-600 empty:hidden">
        {hint}
      </p>
    </div>
  );
}

/** [input type, eye button]. One eye can cover several fields: give them all the type. */
export function useShowPassword() {
  const [shown, setShown] = useState(false);
  const Icon = shown ? EyeOff : Eye;
  const toggle = (
    <button
      type="button"
      onClick={() => setShown((s) => !s)}
      aria-label={shown ? "Hide password" : "Show password"}
      className={`-mr-3 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-gray-500 transition-colors hover:text-green-700 ${focus}`}
    >
      <Icon className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
    </button>
  );
  return [shown ? "text" : "password", toggle];
}

export function SubmitButton({ busy, busyText, disabled, children }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!busy) return undefined;
    const timer = setTimeout(() => setSlow(true), 4000);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [busy]);

  return (
    <div>
      <button type="submit" disabled={busy || disabled} className={button}>
        {busy ? (
          <>
            <CustomLoader />
            <span className="ml-2">{busyText}</span>
          </>
        ) : (
          children
        )}
      </button>
      <p role="status" className="mt-3 text-center text-sm text-gray-600 empty:hidden">
        {slow && "CourseHub is waking up. This can take up to a minute."}
      </p>
    </div>
  );
}

export function ButtonLink(props) {
  return <Link className={button} {...props} />;
}
