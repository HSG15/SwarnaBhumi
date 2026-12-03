"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface OtpInputProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  length?: number;
  disabled?: boolean;
  autoFocus?: boolean;
  className?: string;
}

export function OtpInput({
  id,
  value,
  onChange,
  length = 8,
  disabled = false,
  autoFocus = false,
  className,
}: OtpInputProps) {
  const inputsRef = React.useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length }, (_, idx) => value[idx] ?? "");

  React.useEffect(() => {
    if (autoFocus && !disabled) {
      inputsRef.current[0]?.focus();
    }
  }, [autoFocus, disabled]);

  const commitDigits = (nextArray: string[]) => {
    const joined = nextArray.join("").replace(/\D/g, "").slice(0, length);
    onChange(joined);
  };

  const applyMultiDigit = (startIndex: number, rawDigits: string) => {
    const chars = rawDigits.slice(0, length).split("");
    const next: string[] = Array.from({ length }, (_, i) => {
      if (rawDigits.length >= length) return chars[i] ?? "";
      return i >= startIndex && i - startIndex < chars.length
        ? (chars[i - startIndex] ?? "")
        : (digits[i] ?? "");
    });
    commitDigits(next);
    const focusIdx =
      rawDigits.length >= length
        ? length - 1
        : Math.min(startIndex + chars.length, length - 1);
    inputsRef.current[focusIdx]?.focus();
  };

  const handleChange = (idx: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, "");
    if (!cleaned) {
      const next = [...digits];
      next[idx] = "";
      commitDigits(next);
      return;
    }

    // Handle full paste or OS one-time-code autofill inside any box
    if (cleaned.length > 1) {
      applyMultiDigit(idx, cleaned);
      return;
    }

    const next = [...digits];
    next[idx] = cleaned;
    commitDigits(next);

    if (idx < length - 1) {
      inputsRef.current[idx + 1]?.focus();
    }
  };

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace") {
      e.preventDefault();
      if (digits[idx]) {
        const next = [...digits];
        next[idx] = "";
        commitDigits(next);
      } else if (idx > 0) {
        const next = [...digits];
        next[idx - 1] = "";
        commitDigits(next);
        inputsRef.current[idx - 1]?.focus();
      }
      return;
    }

    if (e.key === "ArrowLeft" && idx > 0) {
      e.preventDefault();
      inputsRef.current[idx - 1]?.focus();
      return;
    }

    if (e.key === "ArrowRight" && idx < length - 1) {
      e.preventDefault();
      inputsRef.current[idx + 1]?.focus();
    }
  };

  const handlePaste = (idx: number, e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "");
    if (!pasted) return;
    e.preventDefault();
    applyMultiDigit(idx, pasted);
  };

  return (
    <div
      className={cn("flex items-center justify-center gap-1 sm:gap-1.5", className)}
      role="group"
      aria-label={`${length}-digit verification code`}
    >
      {digits.map((digit, idx) => (
        <input
          key={idx}
          id={idx === 0 ? id : undefined}
          ref={(el) => {
            inputsRef.current[idx] = el;
          }}
          type="text"
          inputMode="numeric"
          autoComplete={idx === 0 ? "one-time-code" : "off"}
          pattern="[0-9]*"
          maxLength={length}
          value={digit}
          disabled={disabled}
          aria-label={`Digit ${idx + 1} of ${length}`}
          onChange={(e) => handleChange(idx, e.target.value)}
          onKeyDown={(e) => handleKeyDown(idx, e)}
          onPaste={(e) => handlePaste(idx, e)}
          onFocus={(e) => e.currentTarget.select()}
          className={cn(
            "h-10 w-[30px] sm:h-11 sm:w-10 rounded-[4px] border bg-card text-center font-mono text-base sm:text-lg font-semibold text-foreground transition-colors",
            "focus-visible:outline-none focus-visible:border-bhumi-600 focus-visible:ring-1 focus-visible:ring-bhumi-600",
            "disabled:cursor-not-allowed disabled:opacity-50",
            digit
              ? "border-swarna-500 bg-ivory-100/60"
              : "border-input",
            idx === Math.floor(length / 2) && "ml-1.5 sm:ml-2"
          )}
        />
      ))}
    </div>
  );
}
