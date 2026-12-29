import Link from "next/link";
import { Building2 } from "lucide-react";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AddPropertyModal } from "@/components/AddPropertyModal";
import { EditPropertyModal } from "@/components/EditPropertyModal";
import { DeletePropertyButton } from "@/components/DeletePropertyButton";
import { PropertyRoomsModal, type PropertyRoomItem } from "@/components/PropertyRoomsModal";
import { getUserPermissions, hasPermission } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export default async function AdminPropertiesPage() {
  const supabase = await createClient();
  
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const userPerms = await getUserPermissions(supabase, user.id);
  const canCreate = hasPermission(userPerms, "properties.create");
  const canEdit = hasPermission(userPerms, "properties.edit");
  const canDelete = hasPermission(userPerms, "properties.delete");

  const supabaseAdmin = createAdminClient();
  
  const [{ data: properties }, { data: roomsData }, { data: taggedEquipment }] =
    await Promise.all([
      supabase
        .from("properties")
        .select("*, maintenance_areas(count)")
        .order("created_at", { ascending: false }),
      supabaseAdmin
        .from("property_rooms")
        .select("id, property_id, room_number, room_name, floor, room_type, status, notes")
        .order("room_number"),
      supabaseAdmin
        .from("equipment")
        .select("id, room_id")
        .not("room_id", "is", null),
    ]);

  const equipmentCountByRoom = new Map<string, number>();
  for (const eq of taggedEquipment || []) {
    if (eq.room_id) {
      equipmentCountByRoom.set(
        eq.room_id,
        (equipmentCountByRoom.get(eq.room_id) || 0) + 1
      );
    }
  }

  const roomsByProperty = new Map<string, PropertyRoomItem[]>();
  for (const r of roomsData || []) {
    const arr = roomsByProperty.get(r.property_id) || [];
    arr.push({
      id: r.id,
      property_id: r.property_id,
      room_number: r.room_number,
      room_name: r.room_name || null,
      floor: r.floor || null,
      room_type: r.room_type || "Guest Room",
      status: (r.status || "Active") as PropertyRoomItem["status"],
      notes: r.notes || null,
      equipment_count: equipmentCountByRoom.get(r.id) || 0,
    });
    roomsByProperty.set(r.property_id, arr);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h2 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">Properties</h2>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/property-manager">
            <Button variant="outline">
              <Building2 className="mr-2 h-4 w-4" /> Property Manager Portal
            </Button>
          </Link>
          {canCreate && (
            <AddPropertyModal />
          )}
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Registered Properties</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Code</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Areas</TableHead>
                <TableHead>Rooms</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(!properties || properties.length === 0) && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-slate-500 py-6">
                    No properties found.
                  </TableCell>
                </TableRow>
              )}
              {properties?.map((prop: any) => (
                <TableRow key={prop.id}>
                  <TableCell className="font-medium">{prop.property_code}</TableCell>
                  <TableCell>{prop.property_name}</TableCell>
                  <TableCell>{prop.maintenance_areas?.[0]?.count || 0}</TableCell>
                  <TableCell>
                    <PropertyRoomsModal
                      property={prop}
                      rooms={roomsByProperty.get(prop.id) || []}
                      canManage={canCreate || canEdit}
                    />
                  </TableCell>
                  <TableCell>
                    {prop.is_active ? <Badge className="bg-emerald-100 text-emerald-800">Active</Badge> : <Badge variant="secondary">Inactive</Badge>}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-2">
                      {canEdit && <EditPropertyModal property={prop} />}
                      {canDelete && <DeletePropertyButton property={prop} />}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
