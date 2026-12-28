"use client";

import { useStore } from "@/components/store";
import { cx } from "@/components/ui";
import { EXAMPLES } from "@/lib/data/demo";

/** One button per small example set. */
export function ExamplePicker({ dark = false }: { dark?: boolean }) {
  const { loadExample, loading } = useStore();
  return (
    <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
      {EXAMPLES.map((e, i) => (
        <li key={e.id}>
          <button
            type="button"
            disabled={Boolean(loading)}
            onClick={() => void loadExample(e.id)}
            className={cx(
              "h-full w-full rounded-lg border p-3 text-left transition-colors disabled:opacity-60",
              dark ? "border-white/25 hover:bg-white/10" : "border-line bg-white hover:border-brand hover:bg-brand-soft",
            )}
          >
            <span className="block font-semibold">
              Example {i + 1}: {e.title}
            </span>
            <span className={cx("mt-0.5 block text-sm", dark ? "text-white/75" : "text-muted")}>{e.story}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
