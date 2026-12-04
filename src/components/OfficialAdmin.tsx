// Menu → Account, at the bottom, for City admins only: Finalize data
// (publish this device's uploaded data as the official rankings for
// everyone, after three confirmations) and Official versions (a year
// selector of every finalized version: FY26 original, FY27, FY28…; picking
// one and confirming makes it the official base for everyone).
// The database refuses both for anyone else (supabase/migrations/
// 20261203_official_data.sql); see src/services/officialData.ts.
import { Check, ChevronDown, CloudUpload, History } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import {
  activeCooldown,
  differsFromOfficial,
  finalizeData,
  type FinalizePlan,
  listOfficialSwitches,
  listOfficialVersions,
  makeOfficial,
  type OfficialRow,
  type OfficialSwitch,
  planFinalize,
  planSwitch,
  reasonMax,
  reasonOk,
  type SwitchPlan,
  switchLine,
} from "../services/officialData";
import { versionYear } from "../services/dataset";
import { isPersonalUpload, useFlow, useIsAdmin } from "../store/useFlow";
import { fonts, useTheme } from "../theme";
import { ConfirmDialog } from "./ConfirmDialog";
import { Sheet } from "./Sheet";
import { InfoSection } from "./InfoPage";
import { useTourTarget } from "./tourTargets";
import { Button, Input, nativeLabel, T } from "./ui";

export const finalizeSteps = [
  {
    title: "This changes the data for everyone.",
    body: "Every visitor will see the new rankings, map, road pages and Watch list, not just you.",
    confirm: "Continue",
  },
  {
    title: "This updates everyone’s apps and websites.",
    body: "Phones, installed apps, the website and the /landing page will switch to this data the next time they open, or within a few minutes if they’re already open.",
    confirm: "Continue",
  },
  {
    title: "These become the new official rankings.",
    body: "The 24 ward lists, over capacity and watch list from this data replace the current official version.",
    confirm: "Finalize data",
  },
] as const;
export const finalizeHint = "Upload new data in Update data first.";
export const finalizeWord = "FINALIZE";
export const excelInStepNote =
  "Keep the Excel tool in step: import the same files there and click Update Rankings, so its lists match.";
/** Reverting (to the original FY26 data or an earlier version): four steps. */
export const revertSteps = {
  one: "This changes the rankings for everyone.",
  two: "What changes for everyone",
  three: "Everyone switches within a few minutes.",
  threeBody:
    "Every phone, installed app, the website and the /landing page will switch within a few minutes. Anyone using the newer rankings will see different results.",
  four: (word: string) => `Type ${word} to confirm.`,
  fourBody:
    "Nothing is deleted: the version you’re leaving stays in Official versions, so it can be made official again later, with the same warnings.",
};
export const revertWord = "REVERT";
/** Going to a newer version than the official one is confirmed with CONFIRM. */
export const confirmWord = "CONFIRM";
export const yearSelectorLabel = "Official year";

/** "FY27" or "FY26 (original)": a version's name in the year selector. */
export function versionName(v: Pick<OfficialRow, "label" | "is_original">) {
  return v.is_original ? `${versionYear(v.label, true)} (original)` : versionYear(v.label);
}

/**
 * REVERT when going back (to the original or a version published before the
 * current one), CONFIRM when going forward to a newer one.
 */
export function switchWord(
  to: Pick<OfficialRow, "created_at" | "is_original">,
  current: Pick<OfficialRow, "created_at" | "is_original"> | null,
) {
  if (to.is_original) return revertWord;
  if (!current || current.is_original) return confirmWord;
  return to.created_at < current.created_at ? revertWord : confirmWord;
}

const n = (x: number) => x.toLocaleString("en-US");
const when = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

export function OfficialAdminSection() {
  const admin = useIsAdmin();
  if (!admin) return null;
  return <AdminTools />;
}

function AdminTools() {
  const c = useTheme();
  const files = useFlow((s) => s.files);
  // Uploads that change something compared with the official version.
  const hasUploads = useMemo(() => {
    try {
      return files.some(isPersonalUpload) && differsFromOfficial(files);
    } catch {
      return false;
    }
  }, [files]);
  const currentId = useFlow((s) => s.officialVersion?.id);
  const [step, setStep] = useState(0);
  const [plan, setPlan] = useState<FinalizePlan | null>(null);
  const [typed, setTyped] = useState("");
  // Every finalize or switch needs a short reason (saved in the history).
  const [reason, setReason] = useState("");
  const [swReason, setSwReason] = useState("");
  // Re-checks the 10-minute wait every 30 seconds.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(
    null,
  );
  const [versions, setVersions] = useState<OfficialRow[] | null>(null);
  const [switches, setSwitches] = useState<OfficialSwitch[]>([]);
  // Reverting: the version switched to, the step (1–4), its summary, the typed word.
  const [sw, setSw] = useState<{ to: OfficialRow; step: 1 | 2 | 3 | 4 } | null>(null);
  const [swPlan, setSwPlan] = useState<SwitchPlan | null>(null);
  const [swError, setSwError] = useState("");
  const [swTyped, setSwTyped] = useState("");
  // The year selector: the version picked (not yet official) and its sheet.
  const [pickId, setPickId] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const finalizeTarget = useTourTarget("finalize-data");
  const touring = useFlow((st) => !!st.tour);

  const refresh = () => {
    void listOfficialVersions()
      .then(setVersions)
      .catch(() => setVersions([]));
    void listOfficialSwitches().then(setSwitches);
  };
  useEffect(() => {
    let live = true;
    listOfficialVersions()
      .then((v) => live && setVersions(v))
      .catch(() => live && setVersions([]));
    void listOfficialSwitches().then((x) => live && setSwitches(x));
    return () => {
      live = false;
    };
  }, [currentId]);
  const currentRow = versions?.find((v) => v.is_current) ?? null;
  // The last change was under 10 minutes ago: say who and when, and wait.
  const wait = activeCooldown(versions ?? [], switches, now);
  // Newest first, the original last.
  const choices = [...(versions ?? [])].sort((a, b) =>
    a.is_original !== b.is_original
      ? Number(a.is_original) - Number(b.is_original)
      : b.created_at.localeCompare(a.created_at),
  );
  const picked =
    choices.find((v) => v.id === pickId) ?? currentRow ?? null;

  const cancel = () => {
    setStep(0);
    setTyped("");
    setReason("");
  };
  const toSummary = () => {
    setStep(3);
    try {
      setPlan(planFinalize(useFlow.getState().files));
    } catch (e) {
      setStep(0);
      setNote({
        text: `Couldn’t prepare the data: ${(e as Error).message}`,
        error: true,
      });
    }
  };
  const finalize = async () => {
    if (!plan || typed.trim() !== finalizeWord || !reasonOk(reason)) return;
    const why = reason;
    cancel();
    setBusy(true);
    setNote(null);
    try {
      await finalizeData(plan, why);
      setNote({
        text: `Published “${plan.label}”. Everyone will see it within a few minutes.`,
      });
      void refresh();
    } catch (e) {
      setNote({ text: (e as Error).message, error: true });
    } finally {
      setBusy(false);
      setPlan(null);
    }
  };
  // Reverting: four warnings, then the switch in one database call.
  const startSwitch = (to: OfficialRow) => {
    setSw({ to, step: 1 });
    setSwPlan(null);
    setSwError("");
    setSwTyped("");
    planSwitch(to, currentRow)
      .then(setSwPlan)
      .catch((e: unknown) => setSwError(`Couldn’t prepare the summary: ${(e as Error).message}`));
  };
  const cancelSwitch = () => {
    setSw(null);
    setSwPlan(null);
    setSwTyped("");
    setSwReason("");
  };
  const doSwitch = async () => {
    if (!sw || swTyped !== switchWord(sw.to, currentRow) || !reasonOk(swReason)) return;
    const to = sw.to;
    const why = swReason;
    cancelSwitch();
    setBusy(true);
    setNote(null);
    try {
      await makeOfficial(to.id, why);
      setNote({ text: `Everyone is switching to ${versionName(to)}: “${to.label}”.` });
      setPickId(null);
      refresh();
    } catch (e) {
      setNote({ text: (e as Error).message, error: true });
    } finally {
      setBusy(false);
    }
  };

  const s = plan?.summary;
  return (
    <>
      <InfoSection title="Admin" icon={null} note="City of Norman admin tools.">
        <View testID="official-admin" style={{ gap: 10 }}>
          <View {...finalizeTarget} style={{ gap: 10 }}>
            <T size={15} style={{ fontFamily: fonts.bold }}>
              Finalize data
            </T>
            <T muted size={13}>
              Publish your uploaded data as the official rankings for everyone.
            </T>
            <Button
              icon={CloudUpload}
              label={busy ? "Working…" : "Finalize data"}
              // Never during a tour: it's only pointed at.
              disabled={!hasUploads || busy || touring || !!wait}
              onPress={() => setStep(1)}
            />
            {wait && (
              <T size={13} testID="official-cooldown" accessibilityLiveRegion="polite" style={{ color: c.dangerText }}>
                {wait.text}
              </T>
            )}
            {!hasUploads && (
              <T muted size={13} testID="finalize-hint">
                {finalizeHint}
              </T>
            )}
          </View>
          {note && (
            <T
              size={13}
              testID="finalize-note"
              accessibilityLiveRegion="polite"
              style={{ color: note.error ? c.dangerText : c.successText }}
            >
              {note.text}
            </T>
          )}

          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              paddingTop: 12,
            }}
          >
            <History size={18} color={c.ink} />
            <T size={15} style={{ fontFamily: fonts.bold }}>
              Official versions
            </T>
          </View>
          <T muted size={13}>
            Pick a finalized year to make it the official base for everyone.
            Restore official rankings goes back to it. Nothing is deleted.
          </T>
          {versions && versions.length > 0 && (
            <>
              <Pressable
                testID="official-year"
                accessibilityRole="button"
                accessibilityLabel={nativeLabel(
                  `${yearSelectorLabel}: ${picked ? versionName(picked) : ""}`,
                )}
                accessibilityHint="Opens the finalized years"
                disabled={busy || touring}
                onPress={() => setPicking(true)}
                style={({ pressed }) => ({
                  minHeight: 48,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                  paddingHorizontal: 14,
                  borderWidth: 1,
                  borderColor: c.border,
                  borderRadius: 24,
                  backgroundColor: c.surface,
                  opacity: pressed || busy || touring ? 0.7 : 1,
                })}
              >
                <T size={13} muted>
                  {yearSelectorLabel}
                </T>
                <T size={15} style={{ flex: 1, fontFamily: fonts.bold }}>
                  {picked ? versionName(picked) : ""}
                  {picked?.is_current ? "  ·  Current" : ""}
                </T>
                <ChevronDown size={18} color={c.ink} />
              </Pressable>
              <Button
                label={
                  picked && !picked.is_current
                    ? `Make ${versionName(picked)} official for everyone`
                    : "Pick another year to switch"
                }
                disabled={busy || touring || !picked || picked.is_current || !!wait}
                onPress={() => picked && startSwitch(picked)}
              />
            </>
          )}
          {switches.length > 0 && (
            <View style={{ gap: 2 }} testID="official-switches">
              {switches.slice(0, 5).map((x) => (
                <T key={x.switched_at} muted size={12}>
                  {switchLine(x)}
                </T>
              ))}
            </View>
          )}
          {versions === null ? (
            <T muted size={13}>
              Loading…
            </T>
          ) : versions.length === 0 ? (
            <T muted size={13}>
              No versions found. Run the official data SQL in Supabase to turn
              this on.
            </T>
          ) : (
            versions.map((v) => (
              <View
                key={v.id}
                testID={`official-version-${v.id}`}
                style={{
                  gap: 6,
                  paddingVertical: 10,
                  borderTopWidth: 1,
                  borderColor: c.divider,
                }}
              >
                <T size={14} style={{ fontFamily: fonts.bold }}>
                  {`${versionName(v)} · ${v.label}`}
                  {v.is_current ? "  ·  Current" : ""}
                </T>
                <T muted size={12}>
                  {v.is_original
                    ? "Bundled with the app. Always kept."
                    : `Published by ${v.created_by_name ?? "an admin"} on ${when(v.created_at)}`}
                </T>
                {!!v.reason && (
                  <T muted size={12} testID={`official-reason-${v.id}`}>
                    {`Reason: “${v.reason}”`}
                  </T>
                )}
              </View>
            ))
          )}
        </View>
      </InfoSection>
      <Sheet
        title={yearSelectorLabel}
        visible={picking}
        onClose={() => setPicking(false)}
      >
        <View accessibilityRole="radiogroup" style={{ gap: 4 }}>
          {choices.map((v) => {
            const on = v.id === picked?.id;
            return (
              <Pressable
                key={v.id}
                testID={`official-year-${v.id}`}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                aria-checked={on}
                onPress={() => {
                  setPickId(v.id);
                  setPicking(false);
                }}
                style={({ pressed }) => ({
                  minHeight: 56,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  paddingHorizontal: 12,
                  borderRadius: 14,
                  backgroundColor: on ? c.primaryTint : "transparent",
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <T size={15} style={{ fontFamily: fonts.bold }}>
                    {versionName(v)}
                    {v.is_current ? "  ·  Current" : ""}
                  </T>
                  <T muted size={12}>
                    {v.is_original
                      ? "Bundled with the app"
                      : `${v.label} · Published ${when(v.created_at)}`}
                  </T>
                </View>
                {on && <Check size={20} color={c.ink} />}
              </Pressable>
            );
          })}
        </View>
      </Sheet>

      {[1, 2].map((i) => (
        <ConfirmDialog
          key={i}
          visible={step === i}
          title={finalizeSteps[i - 1].title}
          body={finalizeSteps[i - 1].body}
          onDismiss={cancel}
          actions={[
            { label: "Cancel", tone: "cancel", onPress: cancel },
            {
              label: finalizeSteps[i - 1].confirm,
              onPress: () => (i === 1 ? setStep(2) : toSummary()),
            },
          ]}
        />
      ))}
      <ConfirmDialog
        visible={step === 3}
        title={finalizeSteps[2].title}
        body={finalizeSteps[2].body}
        onDismiss={cancel}
        actions={[
          { label: "Cancel", tone: "cancel", onPress: cancel },
          {
            label: finalizeSteps[2].confirm,
            tone: "destructive",
            disabled: !plan || typed.trim() !== finalizeWord || !reasonOk(reason),
            onPress: () => void finalize(),
          },
        ]}
      >
        {s && plan ? (
          <View testID="finalize-summary" style={{ gap: 4 }}>
            <T size={14} style={{ fontFamily: fonts.bold }}>
              {plan.label}
            </T>
            <T size={13}>{`Years included: ${s.years}`}</T>
            <T size={13}>
              {`${n(s.segments)} segments · ${n(s.crashes)} police-recorded crashes · ${n(s.rankedRoads)} ranked roads · ${n(s.overCapacity)} over capacity`}
            </T>
            <T size={13}>
              {"Ranks that change, by ward: " +
                Object.entries(s.rankChanges)
                  .map(([w, k]) => `Ward ${w}: ${k}`)
                  .join(" · ")}
            </T>
            {!!s.cleaning?.length && (
              <T size={13} testID="finalize-cleaning">
                {`Cleaning choices used: ${s.cleaning.join("; ")}`}
              </T>
            )}
            <T muted size={12} style={{ paddingTop: 4 }}>
              {excelInStepNote}
            </T>
            <ReasonInput value={reason} onChange={setReason} testID="finalize-reason" />
            <Input
              placeholder={`Type ${finalizeWord}`}
              value={typed}
              onChangeText={setTyped}
              autoCapitalize="characters"
              autoCorrect={false}
              accessibilityLabel={`Type ${finalizeWord} to confirm`}
              testID="finalize-word"
            />
          </View>
        ) : (
          <T muted size={13}>
            Preparing the summary…
          </T>
        )}
      </ConfirmDialog>
      {sw && (
        <>
          <ConfirmDialog
            visible={sw.step === 1}
            title={revertSteps.one}
            body={`Official now: ${currentRow ? `${versionName(currentRow)}, ${currentRow.label}` : "FY26 (original)"}${currentRow && !currentRow.is_original ? ` (published ${when(currentRow.created_at)} by ${currentRow.created_by_name ?? "an admin"})` : ""}.\nSwitching everyone to: ${versionName(sw.to)}, ${sw.to.label}${sw.to.is_original ? " (bundled with the app)" : ` (published ${when(sw.to.created_at)} by ${sw.to.created_by_name ?? "an admin"})`}.`}
            onDismiss={cancelSwitch}
            actions={[
              { label: "Cancel", tone: "cancel", onPress: cancelSwitch },
              { label: "Continue", onPress: () => setSw({ ...sw, step: 2 }) },
            ]}
          />
          <ConfirmDialog
            visible={sw.step === 2}
            title={revertSteps.two}
            body={`${currentRow?.label ?? "Original FY26 data"} → ${sw.to.label}`}
            onDismiss={cancelSwitch}
            actions={[
              { label: "Cancel", tone: "cancel", onPress: cancelSwitch },
              {
                label: "Continue",
                disabled: !swPlan,
                onPress: () => setSw({ ...sw, step: 3 }),
              },
            ]}
          >
            {swPlan ? (
              <View testID="switch-summary" style={{ gap: 4 }}>
                <T size={13}>{`Years included: ${swPlan.summary.years}`}</T>
                <T size={13}>
                  {`${n(swPlan.summary.segments)} segments · ${n(swPlan.summary.crashes)} police-recorded crashes · ${n(swPlan.summary.rankedRoads)} ranked roads · ${n(swPlan.summary.overCapacity)} over capacity`}
                </T>
                <T size={13}>
                  {"Ranks that change, by ward: " +
                    Object.entries(swPlan.summary.rankChanges)
                      .map(([w, k]) => `Ward ${w}: ${k}`)
                      .join(" · ")}
                </T>
              </View>
            ) : (
              <T muted={!swError} size={13} style={swError ? { color: c.dangerText } : undefined}>
                {swError || "Preparing the summary…"}
              </T>
            )}
          </ConfirmDialog>
          <ConfirmDialog
            visible={sw.step === 3}
            title={revertSteps.three}
            body={revertSteps.threeBody}
            onDismiss={cancelSwitch}
            actions={[
              { label: "Cancel", tone: "cancel", onPress: cancelSwitch },
              { label: "Continue", onPress: () => setSw({ ...sw, step: 4 }) },
            ]}
          />
          <ConfirmDialog
            visible={sw.step === 4}
            title={revertSteps.four(switchWord(sw.to, currentRow))}
            body={revertSteps.fourBody}
            onDismiss={cancelSwitch}
            actions={[
              { label: "Cancel", tone: "cancel", onPress: cancelSwitch },
              {
                label:
                  switchWord(sw.to, currentRow) === revertWord
                    ? "Revert everyone"
                    : "Make official for everyone",
                tone: "destructive",
                disabled: swTyped !== switchWord(sw.to, currentRow) || !reasonOk(swReason),
                onPress: () => void doSwitch(),
              },
            ]}
          >
            <ReasonInput value={swReason} onChange={setSwReason} testID="switch-reason" />
            <Input
              placeholder={`Type ${switchWord(sw.to, currentRow)}`}
              value={swTyped}
              onChangeText={setSwTyped}
              autoCapitalize="characters"
              autoCorrect={false}
              accessibilityLabel={`Type ${switchWord(sw.to, currentRow)} to confirm`}
              testID="revert-word"
            />
          </ConfirmDialog>
        </>
      )}
    </>
  );
}

/** "Reason (shown in the history)": required, 3–200 characters. */
function ReasonInput({
  value,
  onChange,
  testID,
}: {
  value: string;
  onChange: (v: string) => void;
  testID: string;
}) {
  return (
    <View style={{ gap: 4 }}>
      <T size={13} style={{ fontFamily: fonts.bold }}>
        Reason (shown in Official versions)
      </T>
      <Input
        placeholder="e.g. FY27 counts checked, or Reverting a mistake"
        value={value}
        onChangeText={onChange}
        maxLength={reasonMax}
        accessibilityLabel="Reason for this change"
        testID={testID}
      />
    </View>
  );
}
