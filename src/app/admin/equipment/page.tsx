import { createClient } from "@/lib/supabase/server";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import Link from "next/link";
import { Activity } from "lucide-react";
import { AddEquipmentModal } from "@/components/AddEquipmentModal";
import { BulkAddEquipmentModal } from "@/components/BulkAddEquipmentModal";
import { EditEquipmentModal } from "@/components/EditEquipmentModal";
import { ArchiveEquipmentButton } from "@/components/ArchiveEquipmentButton";
import { DeleteEquipmentButton } from "@/components/DeleteEquipmentButton";
import { isGeneratorSetsCategory } from "@/lib/equipment";
import { getUserPermissions, hasPermission } from "@/lib/permissions";

export default async function AdminEquipmentPage() {
  const supabase = await createClient();
  
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const userPerms = await getUserPermissions(supabase, user.id);
  const canCreate = hasPermission(userPerms, "equipment.create");
  const canEdit = hasPermission(userPerms, "equipment.edit");
  const canDelete = hasPermission(userPerms, "equipment.delete");
  
  const [{ data: equipmentList }, { data: properties }, { data: categories }, { data: rooms }] =
    await Promise.all([
      supabase
        .from("equipment")
        .select("*, properties(property_name), maintenance_areas(area_name), property_rooms(room_number, room_name)")
        .order("created_at", { ascending: false }),
      supabase.from("properties").select("id, property_name, property_code").order("property_name"),
      supabase.from("equipment_categories").select("id, name").order("name"),
      supabase.from("property_rooms").select("id, property_id, room_number, room_name").order("room_number"),
    ]);

  const hasGeneratorSets = (equipmentList || []).some((eq: any) =>
    isGeneratorSetsCategory(eq.equipment_category)
  );
  const colSpan = hasGeneratorSets ? 8 : 7;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h2 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">Equipment Registry</h2>
        {canCreate && (
          <div className="flex flex-wrap items-center gap-2">
            <BulkAddEquipmentModal properties={properties || []} categories={categories || []} rooms={rooms || []} />
            <AddEquipmentModal properties={properties || []} categories={categories || []} rooms={rooms || []} />
          </div>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Registered Equipment</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Code</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Category</TableHead>
                {hasGeneratorSets && <TableHead>Load Capacity</TableHead>}
                <TableHead>Location</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>History</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(!equipmentList || equipmentList.length === 0) && (
                <TableRow>
                  <TableCell colSpan={colSpan} className="text-center text-slate-500 py-6">
                    No equipment found.
                  </TableCell>
                </TableRow>
              )}
              {equipmentList?.map((eq: any) => {
                const isArchived = eq.status === "Archived";
                return (
                  <TableRow key={eq.id} className={isArchived ? "opacity-65" : undefined}>
                    <TableCell className="font-medium">{eq.equipment_code}</TableCell>
                    <TableCell>{eq.equipment_name}</TableCell>
                    <TableCell>{eq.equipment_category}</TableCell>
                    {hasGeneratorSets && (
                      <TableCell>
                        {isGeneratorSetsCategory(eq.equipment_category)
                          ? eq.load_capacity || "—"
                          : "—"}
                      </TableCell>
                    )}
                    <TableCell className="text-slate-500 text-sm">
                      <div>
                        {eq.properties?.property_name}
                        {eq.maintenance_areas?.area_name ? ` - ${eq.maintenance_areas.area_name}` : ""}
                      </div>
                      {eq.property_rooms?.room_number && (
                        <Badge variant="outline" className="mt-1 text-[11px] font-normal">
                          Room {eq.property_rooms.room_number}
                          {eq.property_rooms.room_name ? ` (${eq.property_rooms.room_name})` : ""}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      {isArchived ? (
                        <Badge variant="secondary">Archived</Badge>
                      ) : (
                        <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                          {eq.status || "Active"}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <Link href={`/admin/equipment/${eq.id}`}>
                        <Button variant="outline" size="sm" className="text-emerald-600 border-emerald-200 hover:bg-emerald-50">
                          <Activity className="mr-1.5 h-3.5 w-3.5" /> View History
                        </Button>
                      </Link>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        {canEdit && (
                          <>
                            <EditEquipmentModal
                              equipment={eq}
                              properties={properties || []}
                              categories={categories || []}
                              rooms={rooms || []}
                            />
                            <ArchiveEquipmentButton equipment={eq} />
                          </>
                        )}
                        {canDelete && <DeleteEquipmentButton equipment={eq} />}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
