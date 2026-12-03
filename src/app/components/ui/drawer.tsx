"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { ModalSurface, type DialogProps } from "./dialog";

export function Drawer({ className, ...props }: DialogProps) {
  return <ModalSurface {...props} placement="bottom" className={cn("pb-[env(safe-area-inset-bottom)]", className)} />;
}
