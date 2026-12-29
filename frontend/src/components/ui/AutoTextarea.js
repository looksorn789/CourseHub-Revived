import * as React from "react";
import TextareaAutosize from "react-textarea-autosize";
import { cn } from "../../lib/utils";

/** Same look as Textarea, but it grows with its text instead of scrolling. */
const AutoTextarea = React.forwardRef(({ className, minRows = 3, ...props }, ref) => (
  <TextareaAutosize
    ref={ref}
    minRows={minRows}
    className={cn(
      "flex w-full resize-none rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
      className,
    )}
    {...props}
  />
));
AutoTextarea.displayName = "AutoTextarea";

export default AutoTextarea;
