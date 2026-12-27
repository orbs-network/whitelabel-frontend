"use client";

import { Button } from "@/components/ui/button";
import { X } from "lucide-react";

export function ToastCloseButton({ onClose }: { onClose: () => void }) {
  return <Button unstyled type="button" aria-label="Close toast" data-toast-close
    onClick={event => { event.stopPropagation(); onClose(); }}>
    <X aria-hidden="true" className="size-4" />
  </Button>;
}
