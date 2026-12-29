import { Moon } from "lucide-react";

/** Contents of the Dark Mode menu row; the row itself handles the click. */
export default function DarkModeLabel({ on }) {
  return (
    <span className="flex w-full items-center">
      <Moon className="mr-2 h-4 w-4" />
      Dark Mode
      <span
        aria-hidden="true"
        className={`ml-auto flex h-5 w-9 items-center rounded-full px-0.5 transition-colors ${on ? "bg-green-600" : "bg-gray-300"}`}
      >
        <span className={`h-4 w-4 rounded-full bg-snow shadow transition-transform ${on ? "translate-x-4" : ""}`} />
      </span>
    </span>
  );
}
