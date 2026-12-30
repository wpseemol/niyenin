"use client";

import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import type { CreatePostValues } from "@/lib/validators/community";
import type { Control } from "react-hook-form";

const OPTIONS = [
  { value: "public" as const, label: "Everyone can see" },
  { value: "followers" as const, label: "Only followers" },
];

export function AudiencePicker({ control }: { control: Control<CreatePostValues> }) {
  return (
    <FormField
      control={control}
      name="audience"
      render={({ field }) => (
        <FormItem>
          <FormLabel>Who can see this</FormLabel>
          <FormControl>
            <div className="flex flex-wrap gap-2">
              {OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => field.onChange(option.value)}
                  aria-pressed={field.value === option.value}
                  className={`rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ${
                    field.value === option.value
                      ? "border-brand-primary bg-brand-tint text-text-primary"
                      : "border-border-default text-text-secondary hover:border-brand-primary"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
