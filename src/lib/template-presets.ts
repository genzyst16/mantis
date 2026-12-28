export type TemplateModuleType =
  | "general"
  | "equipment"
  | "hvac"
  | "utilities"
  | "repairs_maintenance";

export interface TemplateFieldDraft {
  field_key: string;
  field_label: string;
  field_type: "text" | "number" | "dropdown" | "photo";
  is_required: boolean;
  options?: string[];
  raw_options?: string;
  max_length?: number | null;
}

export interface TemplatePreset {
  id: string;
  shortLabel: string;
  template_name: string;
  description: string;
  module_type: TemplateModuleType;
  equipment_category?: string;
  fields: TemplateFieldDraft[];
}

export const TEMPLATE_MODULES: {
  key: TemplateModuleType;
  label: string;
  badgeClassName: string;
}[] = [
  {
    key: "general",
    label: "General",
    badgeClassName: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  },
  {
    key: "equipment",
    label: "Equipment",
    badgeClassName: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  },
  {
    key: "hvac",
    label: "HVAC Management",
    badgeClassName: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
  },
  {
    key: "utilities",
    label: "Utilities Monitoring",
    badgeClassName: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  },
  {
    key: "repairs_maintenance",
    label: "Repairs & Maintenance",
    badgeClassName: "bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300",
  },
];

export function getTemplateModuleMeta(moduleType?: string | null) {
  return (
    TEMPLATE_MODULES.find((m) => m.key === moduleType) || TEMPLATE_MODULES[0]
  );
}

export const TEMPLATE_PRESETS: TemplatePreset[] = [
  {
    id: "utilities_electricity",
    shortLabel: "Utilities — Electricity",
    template_name: "Utilities — Electricity Meter Reading",
    description: "Daily or weekly electricity sub-meter reading with photo verification.",
    module_type: "utilities",
    fields: [
      {
        field_key: "current_reading_kwh",
        field_label: "Current Reading (kWh)",
        field_type: "number",
        is_required: true,
        max_length: null,
      },
      {
        field_key: "meter_status",
        field_label: "Meter Status",
        field_type: "dropdown",
        is_required: true,
        options: ["Normal", "Rollover / Reset", "Damaged", "Unreadable"],
        raw_options: "Normal, Rollover / Reset, Damaged, Unreadable",
      },
      {
        field_key: "meter_photo",
        field_label: "Meter Photo",
        field_type: "photo",
        is_required: true,
      },
      {
        field_key: "remarks",
        field_label: "Remarks",
        field_type: "text",
        is_required: false,
        max_length: 250,
      },
    ],
  },
  {
    id: "utilities_water",
    shortLabel: "Utilities — Water",
    template_name: "Utilities — Water Meter Reading",
    description: "Daily or weekly water meter reading with leak check and photo.",
    module_type: "utilities",
    fields: [
      {
        field_key: "current_reading_m3",
        field_label: "Current Reading (m³)",
        field_type: "number",
        is_required: true,
        max_length: null,
      },
      {
        field_key: "leak_detected",
        field_label: "Leak Detected",
        field_type: "dropdown",
        is_required: true,
        options: ["No", "Minor Drip", "Active Leak"],
        raw_options: "No, Minor Drip, Active Leak",
      },
      {
        field_key: "meter_photo",
        field_label: "Meter Photo",
        field_type: "photo",
        is_required: true,
      },
      {
        field_key: "remarks",
        field_label: "Remarks",
        field_type: "text",
        is_required: false,
        max_length: 250,
      },
    ],
  },
  {
    id: "hvac_inspection",
    shortLabel: "HVAC — Inspection",
    template_name: "HVAC — Unit Inspection & Cleaning",
    description: "Standard HVAC check covering temperatures, PSI, filter, coil, and drain line.",
    module_type: "hvac",
    fields: [
      {
        field_key: "supply_temp_c",
        field_label: "Supply Temp (°C)",
        field_type: "number",
        is_required: true,
        max_length: null,
      },
      {
        field_key: "ambient_temp_c",
        field_label: "Ambient Temp (°C)",
        field_type: "number",
        is_required: false,
        max_length: null,
      },
      {
        field_key: "psi_reading",
        field_label: "PSI Reading",
        field_type: "text",
        is_required: false,
        max_length: 30,
      },
      {
        field_key: "filter_condition",
        field_label: "Filter Condition",
        field_type: "dropdown",
        is_required: true,
        options: ["Clean", "Dusty", "Heavily Soiled", "Replaced"],
        raw_options: "Clean, Dusty, Heavily Soiled, Replaced",
      },
      {
        field_key: "coil_condition",
        field_label: "Coil Condition",
        field_type: "dropdown",
        is_required: true,
        options: ["Clean", "Dirty", "Corroded", "Cleaned"],
        raw_options: "Clean, Dirty, Corroded, Cleaned",
      },
      {
        field_key: "drain_line_status",
        field_label: "Drain Line Status",
        field_type: "dropdown",
        is_required: true,
        options: ["Clear", "Clogged", "Flushed"],
        raw_options: "Clear, Clogged, Flushed",
      },
      {
        field_key: "unit_status",
        field_label: "Unit Status",
        field_type: "dropdown",
        is_required: true,
        options: ["Operational", "Needs Cleaning", "Under Repair", "Out of Service"],
        raw_options: "Operational, Needs Cleaning, Under Repair, Out of Service",
      },
      {
        field_key: "service_photo",
        field_label: "Service Photo",
        field_type: "photo",
        is_required: false,
      },
    ],
  },
  {
    id: "generator_sets",
    shortLabel: "Equipment — Generator Sets",
    template_name: "Equipment — Generator Sets Check",
    description: "Routine generator check including load capacity, fuel, oil pressure, and battery.",
    module_type: "equipment",
    equipment_category: "Generator Sets",
    fields: [
      {
        field_key: "load_capacity_reading",
        field_label: "Load Capacity Reading (kVA / kW)",
        field_type: "number",
        is_required: true,
        max_length: null,
      },
      {
        field_key: "fuel_level_pct",
        field_label: "Fuel Level (%)",
        field_type: "number",
        is_required: true,
        max_length: 3,
      },
      {
        field_key: "oil_pressure_psi",
        field_label: "Oil Pressure (PSI)",
        field_type: "number",
        is_required: true,
        max_length: null,
      },
      {
        field_key: "battery_voltage",
        field_label: "Battery Voltage (V)",
        field_type: "number",
        is_required: false,
        max_length: null,
      },
      {
        field_key: "running_hours",
        field_label: "Running Hours",
        field_type: "number",
        is_required: false,
        max_length: null,
      },
      {
        field_key: "generator_status",
        field_label: "Generator Status",
        field_type: "dropdown",
        is_required: true,
        options: ["Standby / Ready", "Running Normal", "Needs Service", "Fault"],
        raw_options: "Standby / Ready, Running Normal, Needs Service, Fault",
      },
      {
        field_key: "panel_photo",
        field_label: "Control Panel Photo",
        field_type: "photo",
        is_required: true,
      },
    ],
  },
  {
    id: "repairs_maintenance",
    shortLabel: "Repairs & Maintenance",
    template_name: "Repairs & Maintenance — Service Checklist",
    description: "Checklist for logging repairs, preventive maintenance, parts used, and costs.",
    module_type: "repairs_maintenance",
    fields: [
      {
        field_key: "service_type",
        field_label: "Service Type",
        field_type: "dropdown",
        is_required: true,
        options: [
          "Repair",
          "Preventive Maintenance",
          "Inspection / Service",
          "Parts Replacement",
        ],
        raw_options:
          "Repair, Preventive Maintenance, Inspection / Service, Parts Replacement",
      },
      {
        field_key: "work_performed",
        field_label: "Work Performed",
        field_type: "text",
        is_required: true,
        max_length: 500,
      },
      {
        field_key: "parts_used",
        field_label: "Parts Used",
        field_type: "text",
        is_required: false,
        max_length: 250,
      },
      {
        field_key: "service_cost",
        field_label: "Service Cost",
        field_type: "number",
        is_required: false,
        max_length: null,
      },
      {
        field_key: "post_service_status",
        field_label: "Post-Service Status",
        field_type: "dropdown",
        is_required: true,
        options: ["Completed", "In Progress", "Scheduled", "Needs Follow-Up"],
        raw_options: "Completed, In Progress, Scheduled, Needs Follow-Up",
      },
      {
        field_key: "service_photo",
        field_label: "Service Photo",
        field_type: "photo",
        is_required: false,
      },
    ],
  },
];
