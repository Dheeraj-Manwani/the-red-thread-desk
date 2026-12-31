import Link from "next/link";
import { buttonClass, Empty } from "@/components/ui";

export default function AdminNotFound() {
  return (
    <Empty
      title="That isn't here any more"
      action={
        <Link href="/" className={buttonClass}>
          Go to Today
        </Link>
      }
    >
      It may have been deleted, or the link is old. Use “Go to…” in the menu to find what you need.
    </Empty>
  );
}
