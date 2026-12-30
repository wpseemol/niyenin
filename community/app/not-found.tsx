import Link from "next/link";
import { btnPrimary, card } from "@/lib/ui";

export default function NotFound() {
  return (
    <div className={`${card} mx-auto max-w-lg px-6 py-14 text-center`}>
      <h1 className="text-xl font-semibold">We could not find this page</h1>
      <p className="mt-2 text-sm text-text-secondary">This address is not on the lookbook.</p>
      <Link href="/" className={`${btnPrimary} mt-5`}>
        Back to the lookbook
      </Link>
    </div>
  );
}
