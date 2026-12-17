import { PageSkeleton } from "@/components/skeletons";

export default function Loading() {
  return <PageSkeleton variant="dash" rows={5} cards={6} />;
}
