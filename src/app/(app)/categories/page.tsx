import { listCategories } from "@/app/actions/categories";
import { CategoriesView } from "@/components/categories/CategoriesView";

export default async function CategoriesPage() {
  const categories = await listCategories();
  return <CategoriesView initial={categories} />;
}