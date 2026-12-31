import { createAdminClient, createClient } from "@/lib/supabase/server";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AddCategoryModal } from "@/components/AddCategoryModal";
import {
  DeleteEquipmentCategoryButton,
  EditEquipmentCategoryModal,
} from "@/components/EquipmentCategoryActions";
import { JobOrderCategoriesSection } from "@/components/JobOrderCategoriesSection";
import { ProjectCategoriesSection } from "@/components/ProjectCategoriesSection";
import { RoomInspectionItemsSection } from "@/components/RoomInspectionItemsSection";
import { getUserPermissions, hasPermission } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export default async function AdminCategoriesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const userPerms = await getUserPermissions(supabase, user.id);
  if (!hasPermission(userPerms, "categories.manage")) {
    return (
      <div className="flex flex-col items-center justify-center h-[50vh] text-center">
        <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-200 mb-2">
          Access Denied
        </h2>
        <p className="text-slate-500">
          You do not have permission to manage Categories.
        </p>
      </div>
    );
  }

  const supabaseAdmin = createAdminClient();

  const [
    { data: categories },
    { data: jobOrderCategories },
    { data: projectCategories },
    { data: roomInspectionItems },
  ] = await Promise.all([
    supabase
      .from("equipment_categories")
      .select("*")
      .order("name", { ascending: true }),
    supabaseAdmin
      .from("job_order_categories")
      .select("*")
      .order("name", { ascending: true }),
    supabaseAdmin
      .from("project_categories")
      .select("*")
      .order("name", { ascending: true }),
    supabaseAdmin
      .from("room_inspection_items")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("label", { ascending: true }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          Categories
        </h2>
        <p className="text-sm text-slate-500 mt-1">
          Manage equipment categories, job order request categories, project
          categories, and room inspection checklist items.
        </p>
      </div>

      <Tabs defaultValue="equipment" className="w-full space-y-4">
        <TabsList className="flex flex-wrap h-auto">
          <TabsTrigger value="equipment">Equipment Categories</TabsTrigger>
          <TabsTrigger value="job-orders">Job Order Categories</TabsTrigger>
          <TabsTrigger value="projects">Project Categories</TabsTrigger>
          <TabsTrigger value="inspection-items">
            Inspection Items Setup
          </TabsTrigger>
        </TabsList>

        <TabsContent value="equipment" className="m-0">
          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle>Equipment Categories</CardTitle>
                <CardDescription>
                  Define custom equipment classifications for your properties.
                </CardDescription>
              </div>
              <AddCategoryModal />
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Category Name</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead>Date Added</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(!categories || categories.length === 0) && (
                    <TableRow>
                      <TableCell
                        colSpan={4}
                        className="text-center text-slate-500 py-6"
                      >
                        No categories found. Run the SQL migration to insert
                        defaults.
                      </TableCell>
                    </TableRow>
                  )}
                  {categories?.map((cat: any) => (
                    <TableRow key={cat.id}>
                      <TableCell className="font-medium">{cat.name}</TableCell>
                      <TableCell className="text-slate-500">
                        {cat.description || "N/A"}
                      </TableCell>
                      <TableCell className="text-sm text-slate-400">
                        {new Date(cat.created_at).toLocaleDateString()}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <EditEquipmentCategoryModal category={cat} />
                          <DeleteEquipmentCategoryButton category={cat} />
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="job-orders" className="m-0">
          <JobOrderCategoriesSection categories={jobOrderCategories || []} />
        </TabsContent>

        <TabsContent value="projects" className="m-0">
          <ProjectCategoriesSection categories={projectCategories || []} />
        </TabsContent>

        <TabsContent value="inspection-items" className="m-0">
          <RoomInspectionItemsSection items={roomInspectionItems || []} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
