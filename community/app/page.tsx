import { Suspense } from "react";
import { LookbookHome } from "@/components/lookbook/LookbookHome";

export default function HomePage() {
  return (
    <Suspense fallback={<p className="text-sm text-text-secondary">Opening the lookbook…</p>}>
      <LookbookHome />
    </Suspense>
  );
}
