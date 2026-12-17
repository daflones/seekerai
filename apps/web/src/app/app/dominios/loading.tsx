import { PageSkeleton } from "@/components/skeletons";

export default function Loading() {
  return <PageSkeleton variant="cards" rows={5} cards={4} />;
}
