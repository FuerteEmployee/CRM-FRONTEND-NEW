import { useQuery } from "@tanstack/react-query";
import { whatsappInboxService } from "@/api/services/whatsappInbox.service";

export const WA_UNREAD_KEY = ["whatsapp-unread"];

/** How many WhatsApp messages nobody has opened yet. Quietly 0 when it can't be read. */
export const useWhatsAppUnread = (enabled = true): number => {
  const { data } = useQuery<any>({ queryKey: WA_UNREAD_KEY, queryFn: () => whatsappInboxService.getUnreadCount(), enabled, refetchInterval: 20000, retry: false });
  return data?.count || 0;
};
