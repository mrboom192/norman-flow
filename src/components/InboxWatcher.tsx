// Keeps the Menu's Inbox badge current for City admins: the unread count when
// the app opens, then again whenever feedback arrives or changes (Realtime).
// Renders nothing, and does nothing for anyone who isn't an admin.
import { useEffect } from "react";
import { unreadCount, watchFeedback } from "../services/feedback";
import { useFlow, useIsAdmin } from "../store/useFlow";

export function InboxWatcher() {
  const admin = useIsAdmin();
  useEffect(() => {
    if (!admin) {
      useFlow.setState({ inboxUnread: 0 });
      return;
    }
    let live = true;
    const refresh = () =>
      void unreadCount().then((n) => {
        if (live) useFlow.setState({ inboxUnread: n });
      });
    refresh();
    const stop = watchFeedback(refresh);
    return () => {
      live = false;
      stop();
    };
  }, [admin]);
  return null;
}
