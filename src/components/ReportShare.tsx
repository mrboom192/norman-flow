// "Pass it along" for the admin Inbox: on a report, and for reports selected
// in the list. Email (the admin's own mail app), Share (the system share
// sheet on phones, else Copy as text), Download PDF and Export CSV, with an
// "Include sender's contact info" checkbox that starts off. City admins only:
// the buttons aren't drawn for anyone else, and every action asks the
// database first (src/services/reportShareActions.ts).
import { Check, Copy, FileDown, Mail, Share2, Sheet } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { roadLabel } from "../analysis/chatRoads";
import {
  contactLabel,
  contactNote,
  photoLinkNote,
  type ShareReport,
  toShareReport,
} from "../analysis/reportShare";
import { useIsPhoneOrTablet } from "../services/deviceKind";
import { categoryLabel, type Feedback } from "../services/feedback";
import {
  canShare,
  copyReports,
  downloadReportsPdf,
  emailReports,
  exportReportsCsv,
  photoFiles,
  requireAdminServer,
  shareReports,
  signedPhotoLinks,
} from "../services/reportShareActions";
import { combine, useFlow, useIsAdmin } from "../store/useFlow";
import { fonts, useTheme } from "../theme";
import { Button, T } from "./ui";

/** Reports as the share helpers need them (road, wards, Maps link), without photo links. */
export function useShareContext() {
  const segments = useFlow((s) => s.results?.segments);
  const files = useFlow((s) => s.files);
  const wards = useMemo(() => {
    try {
      return combine(files).wards;
    } catch {
      return [];
    }
  }, [files]);
  return useMemo(
    () => ({
      build: (f: Feedback, photoLinks: string[] = []): ShareReport => {
        const seg = f.segment_key ? segments?.find((s) => s.id === f.segment_key) : undefined;
        return toShareReport(f, {
          categoryLabel,
          road: seg ? { label: roadLabel(seg), wards: seg.wards, geometry: seg.geometry } : undefined,
          wards,
          photoLinks,
        });
      },
    }),
    [segments, wards],
  );
}

type Prepared = {
  key: string;
  reports: ShareReport[] | null;
  files: File[];
  error: string;
};

/**
 * Gets the reports ready to pass along: checks the admin with the database,
 * signs the photo links (7 days) and, on phones, fetches the photos for the
 * share sheet (it has to open straight from the tap).
 */
function usePrepared(items: Feedback[], phone: boolean): Prepared {
  const ctx = useShareContext();
  const key = items.map((f) => `${f.id}:${f.photo_paths.join(",")}`).join("|");
  const [state, setState] = useState<Prepared>({ key: "", reports: null, files: [], error: "" });
  useEffect(() => {
    if (!items.length) return;
    let live = true;
    (async () => {
      try {
        await requireAdminServer();
        const links = await signedPhotoLinks(items.flatMap((f) => f.photo_paths));
        const reports = items.map((f) =>
          ctx.build(f, f.photo_paths.map((p) => links[p]).filter(Boolean)),
        );
        const files = phone && canShare() ? await photoFiles(reports) : [];
        if (live) setState({ key, reports, files, error: "" });
      } catch (e) {
        if (live) setState({ key, reports: null, files: [], error: (e as Error).message });
      }
    })();
    return () => {
      live = false;
    };
    // `key` stands for the items.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ctx, phone]);
  return state.key === key ? state : { key, reports: null, files: [], error: "" };
}

/** The checkbox for the sender's name and email (off by default). */
export function ContactCheckbox({
  checked,
  onChange,
  hideNote = false,
  label = contactLabel,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  /** Another yes/no choice in the same style. */
  label?: string;
  /** The tour's compact sample leaves the note out. */
  hideNote?: boolean;
}) {
  const c = useTheme();
  return (
    <View style={{ gap: 4 }}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        aria-checked={checked}
        accessibilityLabel={label}
        testID={label === contactLabel ? "share-contact" : undefined}
        onPress={() => onChange(!checked)}
        style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 }}
      >
        <View
          style={{
            width: 24,
            height: 24,
            borderRadius: 6,
            borderWidth: 2,
            borderColor: checked ? c.primary : c.muted,
            backgroundColor: checked ? c.primary : c.surface,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {checked && <Check size={16} color={c.onPrimary} strokeWidth={3} />}
        </View>
        <T size={14} style={{ flex: 1, fontFamily: fonts.bold }}>
          {label}
        </T>
      </Pressable>
      {!hideNote && (
        <T muted size={12} style={{ paddingLeft: 34 }}>
          {contactNote}
        </T>
      )}
    </View>
  );
}

/**
 * The four actions for `items` (one report, or the ones selected). With
 * `csvItems`, Export CSV uses those instead (all reports in the current
 * filter when nothing is selected). Nothing is drawn for non-admins.
 */
export function ShareActions({
  items,
  csvItems,
  disabled = false,
}: {
  items: Feedback[];
  csvItems?: Feedback[];
  disabled?: boolean;
}) {
  const admin = useIsAdmin();
  if (!admin) return null;
  return <Actions items={items} csvItems={csvItems} disabled={disabled} />;
}

function Actions({
  items,
  csvItems,
  disabled,
}: {
  items: Feedback[];
  csvItems?: Feedback[];
  disabled: boolean;
}) {
  const c = useTheme();
  const phone = useIsPhoneOrTablet();
  const [contact, setContact] = useState(false);
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null);
  const prepared = usePrepared(disabled ? [] : items, phone);
  const ctx = useShareContext();
  const ready = !!prepared.reports && !disabled && items.length > 0;
  const shareSheet = phone && canShare();
  const run = async (what: () => Promise<unknown>, done?: string) => {
    setNote(null);
    try {
      const r = await what();
      if (r !== "cancelled" && done) setNote({ text: done });
    } catch (e) {
      setNote({ text: (e as Error).message, error: true });
    }
  };
  const reports = prepared.reports ?? [];
  const csvSource = csvItems && !items.length ? csvItems : items;
  const n = items.length;
  const plural = n === 1 ? "report" : `${n} reports`;
  return (
    <View style={{ gap: 12 }} testID="share-actions">
      <ContactCheckbox checked={contact} onChange={setContact} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Button
          outline
          icon={Mail}
          label="Email"
          disabled={!ready}
          onPress={() => run(() => emailReports(reports, contact), `Opened your email app with the ${plural}.`)}
        />
        {shareSheet ? (
          <Button
            outline
            icon={Share2}
            label="Share"
            disabled={!ready}
            // Straight from the tap (the share sheet needs it); the admin
            // check and photo links were done while preparing.
            onPress={() => run(() => shareReports(reports, contact, prepared.files))}
          />
        ) : (
          <Button
            outline
            icon={Copy}
            label="Copy as text"
            disabled={!ready}
            onPress={() => run(() => copyReports(reports, contact), "Copied.")}
          />
        )}
        <Button
          outline
          icon={FileDown}
          label="Download PDF"
          disabled={!ready}
          onPress={() => run(() => downloadReportsPdf(reports, contact), "PDF downloaded.")}
        />
        <Button
          outline
          icon={Sheet}
          label={!items.length && csvItems ? `Export CSV (all ${csvItems.length})` : "Export CSV"}
          disabled={disabled || !csvSource.length}
          onPress={() =>
            run(
              () => exportReportsCsv(csvSource.map((f) => ctx.build(f)), contact),
              "CSV downloaded.",
            )
          }
        />
      </View>
      {!disabled && items.length > 0 && !prepared.reports && !prepared.error && (
        <T muted size={12}>
          Preparing photo links…
        </T>
      )}
      {items.some((f) => f.photo_paths.length) && (
        <T muted size={12}>
          {photoLinkNote}
        </T>
      )}
      {(note || prepared.error) && (
        <T
          size={13}
          accessibilityLiveRegion="polite"
          testID="share-note"
          style={{ color: note?.error || (!note && prepared.error) ? c.dangerText : c.successText }}
        >
          {note?.text ?? prepared.error}
        </T>
      )}
    </View>
  );
}
