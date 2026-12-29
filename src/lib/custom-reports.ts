export interface CustomReportColumnDef {
  key: string;
  label: string;
  defaultSelected?: boolean;
}

export interface CustomReportSourceDef {
  key:
    | "inspections"
    | "tasks"
    | "equipment"
    | "repairs"
    | "job_orders"
    | "utilities"
    | "hvac"
    | "projects"
    | "room_checklists"
    | "properties";
  label: string;
  dateFieldLabel: string;
  columns: CustomReportColumnDef[];
}

export interface CustomReportConfig {
  title: string;
  source: CustomReportSourceDef["key"];
  columns: string[];
  propertyId: string;
  startDate: string;
  endDate: string;
  searchQuery: string;
  sortBy: string;
  sortDir: "asc" | "desc";
  limit: number;
}

export interface SavedCustomReportPreset {
  id: string;
  name: string;
  config: CustomReportConfig;
  updatedAt: string;
}

export const CUSTOM_REPORT_SOURCES: CustomReportSourceDef[] = [
  {
    key: "inspections",
    label: "Inspections",
    dateFieldLabel: "Submission Date",
    columns: [
      { key: "reference_number", label: "Reference #", defaultSelected: true },
      { key: "property_name", label: "Property", defaultSelected: true },
      { key: "checkpoint_name", label: "Checkpoint", defaultSelected: true },
      { key: "personnel_name", label: "Personnel", defaultSelected: true },
      { key: "verification_status", label: "Status", defaultSelected: true },
      { key: "finding_severity", label: "Severity" },
      { key: "distance_m", label: "Distance (m)" },
      { key: "remarks", label: "Remarks" },
      { key: "created_at", label: "Date Submitted", defaultSelected: true },
    ],
  },
  {
    key: "tasks",
    label: "Corrective Action Tasks",
    dateFieldLabel: "Created Date",
    columns: [
      { key: "finding_description", label: "Finding", defaultSelected: true },
      { key: "property_name", label: "Property", defaultSelected: true },
      { key: "assigned_name", label: "Assigned To", defaultSelected: true },
      { key: "severity", label: "Severity", defaultSelected: true },
      { key: "status", label: "Status", defaultSelected: true },
      { key: "due_date", label: "Due Date", defaultSelected: true },
      { key: "action_required", label: "Action Required" },
      { key: "completion_remarks", label: "Completion Remarks" },
      { key: "created_at", label: "Created Date" },
    ],
  },
  {
    key: "equipment",
    label: "Equipment Registry",
    dateFieldLabel: "Registered Date",
    columns: [
      { key: "equipment_code", label: "Equipment Code", defaultSelected: true },
      { key: "equipment_name", label: "Equipment Name", defaultSelected: true },
      { key: "equipment_category", label: "Category", defaultSelected: true },
      { key: "property_name", label: "Property", defaultSelected: true },
      { key: "status", label: "Status", defaultSelected: true },
      { key: "manufacturer", label: "Manufacturer" },
      { key: "model", label: "Model" },
      { key: "serial_number", label: "Serial #" },
      { key: "load_capacity", label: "Load Capacity" },
      { key: "created_at", label: "Registered Date" },
    ],
  },
  {
    key: "repairs",
    label: "Repairs & Maintenance",
    dateFieldLabel: "Service Date",
    columns: [
      { key: "service_date", label: "Service Date", defaultSelected: true },
      { key: "property_name", label: "Property", defaultSelected: true },
      { key: "equipment_name", label: "Equipment", defaultSelected: true },
      { key: "record_type", label: "Record Type", defaultSelected: true },
      { key: "title", label: "Title", defaultSelected: true },
      { key: "parts_used", label: "Parts Used" },
      { key: "cost", label: "Cost", defaultSelected: true },
      { key: "performed_by", label: "Performed By", defaultSelected: true },
      { key: "next_due_date", label: "Next Due" },
      { key: "status", label: "Status", defaultSelected: true },
    ],
  },
  {
    key: "job_orders",
    label: "Job Orders",
    dateFieldLabel: "Created Date",
    columns: [
      { key: "reference_number", label: "Ref #", defaultSelected: true },
      { key: "title", label: "Title", defaultSelected: true },
      { key: "category_name", label: "Category", defaultSelected: true },
      { key: "property_name", label: "Property", defaultSelected: true },
      { key: "location_area", label: "Location" },
      { key: "priority", label: "Priority", defaultSelected: true },
      { key: "status", label: "Status", defaultSelected: true },
      { key: "requested_by", label: "Requested By", defaultSelected: true },
      { key: "assigned_to", label: "Assigned To" },
      { key: "due_date", label: "Due Date" },
      { key: "created_at", label: "Created At", defaultSelected: true },
    ],
  },
  {
    key: "utilities",
    label: "Utilities Consumption",
    dateFieldLabel: "Recorded Date",
    columns: [
      { key: "recorded_at", label: "Recorded At", defaultSelected: true },
      { key: "property_name", label: "Property", defaultSelected: true },
      { key: "outlet_name", label: "Outlet", defaultSelected: true },
      { key: "utility_type", label: "Utility Type", defaultSelected: true },
      { key: "previous_reading", label: "Prev Reading", defaultSelected: true },
      { key: "current_reading", label: "Curr Reading", defaultSelected: true },
      { key: "multiplier", label: "Multiplier" },
      { key: "actual_consumption", label: "Actual Consumption", defaultSelected: true },
      { key: "occupancy_rate", label: "Occupancy (%)" },
      { key: "recorded_by", label: "Recorded By", defaultSelected: true },
    ],
  },
  {
    key: "hvac",
    label: "HVAC Maintenance",
    dateFieldLabel: "Service Date",
    columns: [
      { key: "service_date", label: "Service Date", defaultSelected: true },
      { key: "property_name", label: "Property", defaultSelected: true },
      { key: "unit_code", label: "Unit Code", defaultSelected: true },
      { key: "unit_name", label: "Unit Name", defaultSelected: true },
      { key: "service_type", label: "Service Type", defaultSelected: true },
      { key: "supply_temp_c", label: "Supply Temp (°C)" },
      { key: "ambient_temp_c", label: "Ambient Temp (°C)" },
      { key: "refrigerant_added_kg", label: "Refrigerant (kg)" },
      { key: "filter_condition", label: "Filter Condition" },
      { key: "cost", label: "Cost", defaultSelected: true },
      { key: "performed_by", label: "Performed By", defaultSelected: true },
      { key: "next_due_date", label: "Next Due" },
      { key: "status", label: "Status", defaultSelected: true },
    ],
  },
  {
    key: "projects",
    label: "Projects",
    dateFieldLabel: "Start Date",
    columns: [
      { key: "project_code", label: "Project Code", defaultSelected: true },
      { key: "project_name", label: "Project Name", defaultSelected: true },
      { key: "property_name", label: "Property", defaultSelected: true },
      { key: "category", label: "Category", defaultSelected: true },
      { key: "manager_name", label: "Manager", defaultSelected: true },
      { key: "priority", label: "Priority" },
      { key: "status", label: "Status", defaultSelected: true },
      { key: "progress", label: "Progress (%)", defaultSelected: true },
      { key: "budget", label: "Budget", defaultSelected: true },
      { key: "actual_cost", label: "Actual Cost", defaultSelected: true },
      { key: "start_date", label: "Start Date" },
      { key: "target_end_date", label: "Target End Date" },
    ],
  },
  {
    key: "room_checklists",
    label: "Room Daily Checklists",
    dateFieldLabel: "Check Date",
    columns: [
      { key: "check_date", label: "Check Date", defaultSelected: true },
      { key: "property_name", label: "Property", defaultSelected: true },
      { key: "room_number", label: "Room #", defaultSelected: true },
      { key: "room_name", label: "Room Name" },
      { key: "was_used", label: "Room Used", defaultSelected: true },
      { key: "overall_status", label: "Status", defaultSelected: true },
      { key: "remarks", label: "Remarks", defaultSelected: true },
      { key: "checked_by", label: "Checked By", defaultSelected: true },
      { key: "resolution_notes", label: "Resolution Notes" },
    ],
  },
  {
    key: "properties",
    label: "Properties",
    dateFieldLabel: "Created Date",
    columns: [
      { key: "property_name", label: "Property Name", defaultSelected: true },
      { key: "description", label: "Description", defaultSelected: true },
      { key: "is_active", label: "Status", defaultSelected: true },
      { key: "created_at", label: "Created Date", defaultSelected: true },
    ],
  },
];

export function getCustomReportSource(key: CustomReportSourceDef["key"]) {
  return (
    CUSTOM_REPORT_SOURCES.find((s) => s.key === key) ||
    CUSTOM_REPORT_SOURCES[0]
  );
}
