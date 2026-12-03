// "My reports": feedback this person sent. Signed in, their reports from the
// server; on this device, the ones it sent (guests included). Each can be
// edited for 20 minutes after sending; after that it says "Sent · can't be
// edited." The status shows whether the City has read it.
import { TourSpot } from "../components/TourSpot";
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { InfoPage, Paragraph } from "../components/InfoPage";
import { Button, FullSection, T } from "../components/ui";
import {
  categoryLabel,
  editTimeLeft,
  type Feedback,
  myReports,
} from "../services/feedback";
import { EditCountdown } from "../components/EditCountdown";
import { useNow } from "../services/useNow";
import { useFlow } from "../store/useFlow";
import { fonts, useTheme } from "../theme";

type Row = {
  id: string;
  sentAt: number;
  subject: string | null;
  category: string;
  status?: Feedback["status"];
  edited?: boolean;
};

const statusText = (s?: Feedback["status"]) =>
  s === "read" ? "Read by the City" : s === "archived" ? "Closed" : "Sent";

export default function MyReports() {
  const c = useTheme();
  const user = useFlow((s) => s.cloudUser);
  const device = useFlow((s) => s.sentReports);
  const now = useNow(1000);
  const [server, setServer] = useState<Feedback[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!user) return;
    let live = true;
    myReports(user.id)
      .then((rows) => live && setServer(rows))
      .catch(
        (e: unknown) =>
          live && setError(e instanceof Error ? e.message : String(e)),
      );
    return () => {
      live = false;
    };
  }, [user]);
  // The account's reports, plus this device's (a guest's, or ones sent
  // before signing in), newest first.
  const rows = useMemo(() => {
    const byId = new Map<string, Row>();
    for (const r of device)
      byId.set(r.id, {
        id: r.id,
        sentAt: r.sentAt,
        subject: r.draft.subject.trim() || null,
        category: r.draft.category,
      });
    for (const f of server)
      byId.set(f.id, {
        id: f.id,
        sentAt: Date.parse(f.created_at),
        subject: f.subject,
        category: f.category,
        status: f.status,
        edited: !!f.edited_at,
      });
    return [...byId.values()].sort((a, b) => b.sentAt - a.sentAt);
  }, [device, server]);

  return (
    <InfoPage
      title="My reports"
      intro="Feedback you sent to the City. You can edit a report for 20 minutes after sending it."
    >
      {!!error && (
        <T size={14} style={{ color: c.dangerText }}>
          {error}
        </T>
      )}
      <TourSpot id="reports-list">
        {rows.length === 0 ? (
          <Paragraph>No reports yet.</Paragraph>
        ) : (
          <FullSection style={{ paddingVertical: 0 }}>
            {rows.map((r, i) => {
              const left = editTimeLeft(r.sentAt, now);
              return (
                <View
                  key={r.id}
                  testID={`report-${r.id}`}
                  style={{
                    gap: 6,
                    paddingVertical: 14,
                    borderTopWidth: i ? 1 : 0,
                    borderColor: c.divider,
                  }}
                >
                  <T size={15} style={{ fontFamily: fonts.bold }}>
                    {r.subject || categoryLabel(r.category)}
                  </T>
                  <T muted size={12}>
                    {new Date(r.sentAt).toLocaleString("en-US", {
                      month: "short",
                      day: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                    })}{" "}
                    · {categoryLabel(r.category)} · {statusText(r.status)}
                    {r.edited ? " · Edited" : ""}
                  </T>
                  <EditCountdown timeLeft={left} />
                  {left > 0 && (
                    <Button
                      outline
                      label="Edit"
                      style={{ alignSelf: "flex-start" }}
                      onPress={() =>
                        router.push({
                          pathname: "/feedback",
                          params: { edit: r.id },
                        })
                      }
                    />
                  )}
                </View>
              );
            })}
          </FullSection>
        )}
      </TourSpot>
    </InfoPage>
  );
}
