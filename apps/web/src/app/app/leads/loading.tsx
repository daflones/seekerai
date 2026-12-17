import { PageSkeleton } from "@/components/skeletons";

export default function Loading() {
  return <PageSkeleton variant="list" rows={7} cards={6} />;
}
