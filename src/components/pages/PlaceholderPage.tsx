import { Card } from "@/components/ui/Card/Card";
import { EmptyState } from "@/components/ui/EmptyState/EmptyState";
import { PageHeading } from "@/components/ui/PageHeading/PageHeading";

type PlaceholderPageProps = {
  title: string;
  description: string;
  emptyTitle: string;
  emptyDescription: string;
};

export function PlaceholderPage({
  title,
  description,
  emptyTitle,
  emptyDescription,
}: PlaceholderPageProps) {
  return (
    <>
      <PageHeading title={title} description={description} />
      <Card padding="lg">
        <EmptyState title={emptyTitle} description={emptyDescription} />
      </Card>
    </>
  );
}