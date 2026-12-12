import { UserCheck } from "lucide-react";
import { SocialActivityTable } from "@/components/social/SocialActivityTable";

export default function SocialEmployeeActivities() {
  return (
    <SocialActivityTable
      title="Employee Activities"
      subtitle="CRM staff monitoring actions (account connects, post views, analytics opens, manual syncs). External publishers are never attributed to staff."
      icon={<UserCheck className="h-6 w-6 text-primary" />}
      onlyEmployees
    />
  );
}
