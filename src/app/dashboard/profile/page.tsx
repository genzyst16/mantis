import { createClient } from '@/lib/supabase/server';
import { getUserPermissions, hasAnyPermission } from '@/lib/permissions';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  User,
  Mail,
  Shield,
  BellRing,
  KeyRound,
  LogOut,
  CheckCircle,
  ClipboardCheck,
  ClipboardList,
  BookOpen,
  Info,
  Building2,
  BedDouble,
  IdCard,
  LayoutDashboard,
  Settings,
  Lock,
  ChevronRight,
} from 'lucide-react';
import { PushSubscriptionButton } from '@/components/PushSubscriptionButton';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

function formatAccessLevel(accessLevel?: string | null, isSuperAdmin?: boolean | null) {
  if (isSuperAdmin) return 'Super Admin';
  switch (accessLevel) {
    case 'admin':
      return 'Admin Console';
    case 'both':
      return 'Admin & Field';
    case 'property_manager':
      return 'Property Manager';
    case 'dashboard':
    default:
      return 'Field Personnel';
  }
}

export default async function ProfilePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const [
    { data: profile },
    { data: propertyLinks },
    { count: inspectionsCount },
    { count: tasksCount },
    { count: roomChecksCount },
    { count: jobOrdersCount },
    userPerms,
  ] = await Promise.all([
    supabase
      .from('profiles')
      .select(
        'full_name, email, employee_number, user_type, access_level, is_super_admin, prevent_password_change, roles(name)'
      )
      .eq('id', user.id)
      .single(),
    supabase
      .from('personnel_properties')
      .select('properties(id, property_name, property_code)')
      .eq('user_id', user.id),
    supabase
      .from('inspection_reports')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id),
    supabase
      .from('corrective_actions')
      .select('*', { count: 'exact', head: true })
      .eq('assigned_user_id', user.id)
      .in('status', ['Completed', 'Closed', 'Resolved']),
    supabase
      .from('room_daily_checklists')
      .select('*', { count: 'exact', head: true })
      .eq('checked_by', user.id),
    supabase
      .from('job_orders')
      .select('*', { count: 'exact', head: true })
      .or(`requested_by.eq.${user.id},assigned_to.eq.${user.id}`),
    getUserPermissions(supabase, user.id),
  ]);

  const userName = profile?.full_name || user.email?.split('@')[0] || 'User';
  const initial = userName.charAt(0).toUpperCase();

  const roleRelation = profile?.roles as
    | { name?: string }
    | { name?: string }[]
    | null
    | undefined;
  const roleName = Array.isArray(roleRelation)
    ? roleRelation[0]?.name
    : roleRelation?.name;

  const displayRole = profile?.is_super_admin
    ? roleName || 'Super Admin'
    : roleName || formatAccessLevel(profile?.access_level, profile?.is_super_admin);

  const accessLevelLabel = formatAccessLevel(
    profile?.access_level,
    profile?.is_super_admin
  );

  const assignedProperties = (propertyLinks || [])
    .map((link) => {
      const prop = link.properties as
        | { id: string; property_name: string; property_code?: string | null }
        | { id: string; property_name: string; property_code?: string | null }[]
        | null;
      return Array.isArray(prop) ? prop[0] : prop;
    })
    .filter(
      (
        p
      ): p is {
        id: string;
        property_name: string;
        property_code?: string | null;
      } => Boolean(p?.id && p?.property_name)
    );

  const hasAdminAccess =
    userPerms.is_super_admin ||
    userPerms.permissions.length > 0 ||
    profile?.access_level === 'admin' ||
    profile?.access_level === 'both';

  const hasPropertyManagerAccess =
    userPerms.is_super_admin ||
    profile?.access_level === 'admin' ||
    profile?.access_level === 'both' ||
    profile?.access_level === 'property_manager' ||
    hasAnyPermission(userPerms, [
      'job_orders.view',
      'job_orders.manage',
      'room_checklist.view',
      'room_checklist.manage',
    ]);

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500 pb-10">
      {/* Header Profile Section */}
      <section className="flex flex-col items-center pt-6 pb-2 text-center">
        <div className="h-24 w-24 bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center text-4xl font-bold mb-4 shadow-sm border-4 border-white dark:border-slate-900 ring-1 ring-slate-200 dark:ring-slate-800">
          {initial}
        </div>
        <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100 mb-1">
          {userName}
        </h2>
        <div className="flex flex-wrap items-center justify-center gap-2 mt-1">
          <Badge
            variant="secondary"
            className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-medium"
          >
            {displayRole}
          </Badge>
          {profile?.employee_number && (
            <Badge variant="outline" className="text-xs font-mono">
              #{profile.employee_number}
            </Badge>
          )}
        </div>
      </section>

      {/* Stats Cards */}
      <section className="grid grid-cols-2 gap-3 px-2">
        <Card className="shadow-sm border-slate-200 dark:border-slate-800 bg-emerald-50/50 dark:bg-emerald-950/20">
          <CardContent className="p-4 flex flex-col items-center justify-center text-center">
            <ClipboardCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400 mb-1.5" />
            <h4 className="text-2xl font-bold text-emerald-950 dark:text-emerald-100">
              {inspectionsCount || 0}
            </h4>
            <span className="text-[11px] text-emerald-700 dark:text-emerald-300 font-medium uppercase tracking-wider">
              Inspections
            </span>
          </CardContent>
        </Card>
        <Card className="shadow-sm border-slate-200 dark:border-slate-800 bg-blue-50/50 dark:bg-blue-950/20">
          <CardContent className="p-4 flex flex-col items-center justify-center text-center">
            <CheckCircle className="h-5 w-5 text-blue-600 dark:text-blue-400 mb-1.5" />
            <h4 className="text-2xl font-bold text-blue-950 dark:text-blue-100">
              {tasksCount || 0}
            </h4>
            <span className="text-[11px] text-blue-700 dark:text-blue-300 font-medium uppercase tracking-wider">
              Tasks Done
            </span>
          </CardContent>
        </Card>
        <Card className="shadow-sm border-slate-200 dark:border-slate-800 bg-amber-50/50 dark:bg-amber-950/20">
          <CardContent className="p-4 flex flex-col items-center justify-center text-center">
            <BedDouble className="h-5 w-5 text-amber-600 dark:text-amber-400 mb-1.5" />
            <h4 className="text-2xl font-bold text-amber-950 dark:text-amber-100">
              {roomChecksCount || 0}
            </h4>
            <span className="text-[11px] text-amber-700 dark:text-amber-300 font-medium uppercase tracking-wider">
              Room Checks
            </span>
          </CardContent>
        </Card>
        <Card className="shadow-sm border-slate-200 dark:border-slate-800 bg-purple-50/50 dark:bg-purple-950/20">
          <CardContent className="p-4 flex flex-col items-center justify-center text-center">
            <ClipboardList className="h-5 w-5 text-purple-600 dark:text-purple-400 mb-1.5" />
            <h4 className="text-2xl font-bold text-purple-950 dark:text-purple-100">
              {jobOrdersCount || 0}
            </h4>
            <span className="text-[11px] text-purple-700 dark:text-purple-300 font-medium uppercase tracking-wider">
              Job Orders
            </span>
          </CardContent>
        </Card>
      </section>

      {/* Account Details */}
      <section className="px-2">
        <Card className="shadow-sm border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            <div className="flex items-center gap-4 p-4">
              <div className="h-10 w-10 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400 shrink-0">
                <User className="h-5 w-5" />
              </div>
              <div className="flex-1 overflow-hidden">
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-0.5">
                  Full Name
                </p>
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                  {userName}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 p-4">
              <div className="h-10 w-10 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400 shrink-0">
                <Mail className="h-5 w-5" />
              </div>
              <div className="flex-1 overflow-hidden">
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-0.5">
                  Email Address
                </p>
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                  {profile?.email || user.email}
                </p>
              </div>
            </div>

            {profile?.employee_number && (
              <div className="flex items-center gap-4 p-4">
                <div className="h-10 w-10 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400 shrink-0">
                  <IdCard className="h-5 w-5" />
                </div>
                <div className="flex-1 overflow-hidden">
                  <p className="text-xs text-slate-500 dark:text-slate-400 mb-0.5">
                    Employee Number
                  </p>
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 font-mono truncate">
                    {profile.employee_number}
                  </p>
                </div>
              </div>
            )}

            <div className="flex items-center gap-4 p-4">
              <div className="h-10 w-10 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400 shrink-0">
                <Shield className="h-5 w-5" />
              </div>
              <div className="flex-1 overflow-hidden">
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-0.5">
                  Role & Access Level
                </p>
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                  {displayRole}
                  {displayRole !== accessLevelLabel && (
                    <span className="text-xs font-normal text-slate-500 dark:text-slate-400 ml-1.5">
                      ({accessLevelLabel})
                    </span>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-4 p-4">
              <div className="h-10 w-10 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400 shrink-0">
                <Building2 className="h-5 w-5" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">
                  Assigned Properties
                </p>
                {assignedProperties.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {assignedProperties.map((prop) => (
                      <Badge
                        key={prop.id}
                        variant="outline"
                        className="text-xs font-medium"
                      >
                        {prop.property_name}
                      </Badge>
                    ))}
                  </div>
                ) : profile?.is_super_admin ? (
                  <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">
                    All Properties (Super Admin)
                  </p>
                ) : (
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    No properties assigned
                  </p>
                )}
              </div>
            </div>
          </div>
        </Card>
      </section>

      {/* Quick Access / Portals */}
      <section className="px-2 space-y-2.5">
        <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider ml-1 mb-2">
          Quick Access
        </h3>

        <Link href="/dashboard/room-checklist" className="block">
          <Card className="shadow-sm border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900 transition-colors">
            <div className="p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-amber-50 dark:bg-amber-950/50 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
                  <BedDouble className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    Daily Room Checklist
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Inspect assigned rooms & log findings
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
            </div>
          </Card>
        </Link>

        <Link href="/job-orders" className="block">
          <Card className="shadow-sm border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900 transition-colors">
            <div className="p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-purple-50 dark:bg-purple-950/50 flex items-center justify-center text-purple-600 dark:text-purple-400 shrink-0">
                  <ClipboardList className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    Job Order Portal
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Submit & track maintenance requests
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
            </div>
          </Card>
        </Link>

        {hasPropertyManagerAccess && (
          <Link href="/property-manager" className="block">
            <Card className="shadow-sm border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900 transition-colors">
              <div className="p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-emerald-50 dark:bg-emerald-950/50 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                    <LayoutDashboard className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                      Property Manager Portal
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Manage orders, rooms, assets & utilities
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
              </div>
            </Card>
          </Link>
        )}

        {hasAdminAccess && (
          <Link href="/admin" className="block">
            <Card className="shadow-sm border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900 transition-colors">
              <div className="p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-300 shrink-0">
                    <Settings className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                      Admin Console
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Full system settings, reports & RBAC
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
              </div>
            </Card>
          </Link>
        )}
      </section>

      {/* Settings & Actions */}
      <section className="px-2 space-y-2.5">
        <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider ml-1 mb-2">
          Settings
        </h3>

        <Card className="shadow-sm border-slate-200 dark:border-slate-800">
          <div className="p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-emerald-50 dark:bg-emerald-950/50 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                <BellRing className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  Push Notifications
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Get alerted for new tasks & updates
                </p>
              </div>
            </div>
            <PushSubscriptionButton />
          </div>
        </Card>

        {profile?.prevent_password_change ? (
          <Card className="shadow-sm border-slate-200 dark:border-slate-800 opacity-75">
            <div className="p-4 flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 shrink-0">
                <Lock className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  Change Password
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Managed by your administrator
                </p>
              </div>
            </div>
          </Card>
        ) : (
          <Link href="/auth/change-password" className="block">
            <Card className="shadow-sm border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900 transition-colors">
              <div className="p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 shrink-0">
                    <KeyRound className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                      Change Password
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Update your login credentials
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
              </div>
            </Card>
          </Link>
        )}

        <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider ml-1 mb-2 pt-4">
          Help & Support
        </h3>

        <Link href="/help" className="block">
          <Card className="shadow-sm border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900 transition-colors">
            <div className="p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-blue-50 dark:bg-blue-950/50 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                  <BookOpen className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    Help & Guides
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Learn how to use the system
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
            </div>
          </Card>
        </Link>

        <Link href="/about" className="block">
          <Card className="shadow-sm border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900 transition-colors">
            <div className="p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 shrink-0">
                  <Info className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    Documentation
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    System info & version details
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
            </div>
          </Card>
        </Link>
      </section>

      {/* Log Out */}
      <section className="px-2 pt-4">
        <form action="/auth/signout" method="post">
          <Button
            variant="outline"
            className="w-full h-14 text-red-600 border-red-200 bg-red-50 hover:bg-red-100 hover:text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:hover:bg-red-950/60 dark:text-red-400 font-semibold rounded-xl"
            type="submit"
          >
            <LogOut className="mr-2 h-5 w-5" />
            Sign Out
          </Button>
        </form>
      </section>
    </div>
  );
}
