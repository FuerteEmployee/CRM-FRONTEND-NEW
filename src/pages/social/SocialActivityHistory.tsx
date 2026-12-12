import { History } from "lucide-react";
import { SocialActivityTable } from "@/components/social/SocialActivityTable";

export default function SocialActivityHistory() {
  return (
    <SocialActivityTable
      title="Complete Activity History"
      subtitle="Full audit log of connections, detected posts/comments, syncs, token expirations, and API errors."
      icon={<History className="h-6 w-6 text-primary" />}
    />
  );
}
