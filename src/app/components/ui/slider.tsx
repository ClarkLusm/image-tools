import * as React from "react";
import { cn } from "@/lib/utils";

export type SliderProps = Omit<React.ComponentPropsWithRef<"input">, "type">;

export function Slider({ className, ...props }: SliderProps) {
  return (
    <input {...props} type="range"
      className={cn("h-11 w-full cursor-pointer accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50", className)} />
  );
}
