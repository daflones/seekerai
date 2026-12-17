import { PageSkeleton } from "@/components/skeletons";

export default function Loading() {
  return <PageSkeleton variant="list" rows={4} cards={6} />;
}
