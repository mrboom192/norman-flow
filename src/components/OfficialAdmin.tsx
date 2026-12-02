// Menu → Account, at the bottom, for City admins only: Finalize data
// (publish this device's uploaded data as the official rankings for
// everyone, after three confirmations) and Official versions (every
// published version, with "Make this the official version again").
// The database refuses both for anyone else (supabase/migrations/
// 20261203_official_data.sql); see src/services/officialData.ts.
import { CloudUpload, History, RotateCcw } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import {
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
  type SwitchPlan,
  switchLine,
} from "../services/officialData";
import { isPersonalUpload, useFlow, useIsAdmin } from "../store/useFlow";
import { fonts, useTheme } from "../theme";
import { ConfirmDialog } from "./ConfirmDialog";
import { InfoSection } from "./InfoPage";
import { useTourTarget } from "./tourTargets";
import { Button, Input, T } from "./ui";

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
  four: "Type REVERT to confirm.",
  fourBody:
    "Nothing is deleted: the version you’re leaving stays in Official versions, so it can be made official again later, with the same warnings.",
};
export const revertWord = "REVERT";
export const revertToOriginalLabel = "Revert everyone to the original FY26 rankings";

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
  const originalRow = versions?.find((v) => v.is_original) ?? null;

  const cancel = () => {
    setStep(0);
    setTyped("");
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
    if (!plan || typed.trim() !== finalizeWord) return;
    cancel();
    setBusy(true);
    setNote(null);
    try {
      await finalizeData(plan);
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
  };
  const doSwitch = async () => {
    if (!sw || swTyped !== revertWord) return;
    const to = sw.to;
    cancelSwitch();
    setBusy(true);
    setNote(null);
    try {
      await makeOfficial(to.id);
      setNote({ text: `Everyone is switching to “${to.label}”.` });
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
              disabled={!hasUploads || busy || touring}
              onPress={() => setStep(1)}
            />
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
          {originalRow && (
            <Button
              outline
              danger
              icon={RotateCcw}
              label={revertToOriginalLabel}
              disabled={busy || touring || originalRow.is_current}
              onPress={() => startSwitch(originalRow)}
            />
          )}
          {originalRow?.is_current && (
            <T muted size={13}>
              Everyone is on the original FY26 rankings now.
            </T>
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
                  {v.label}
                  {v.is_current ? "  ·  Current" : ""}
                </T>
                <T muted size={12}>
                  {v.is_original
                    ? "Bundled with the app. Always kept."
                    : `Published by ${v.created_by_name ?? "an admin"} on ${when(v.created_at)}`}
                </T>
                {!v.is_current && !v.is_original && (
                  <Button
                    outline
                    label="Make this the official version again"
                    disabled={busy || touring}
                    onPress={() => startSwitch(v)}
                  />
                )}
              </View>
            ))
          )}
        </View>
      </InfoSection>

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
            disabled: !plan || typed.trim() !== finalizeWord,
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
            <T muted size={12} style={{ paddingTop: 4 }}>
              {excelInStepNote}
            </T>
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
            body={`Official now: ${currentRow?.label ?? "Original FY26 data"}${currentRow && !currentRow.is_original ? ` (published ${when(currentRow.created_at)} by ${currentRow.created_by_name ?? "an admin"})` : ""}.\nSwitching everyone to: ${sw.to.label}${sw.to.is_original ? " (bundled with the app)" : ` (published ${when(sw.to.created_at)} by ${sw.to.created_by_name ?? "an admin"})`}.`}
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
            title={revertSteps.four}
            body={revertSteps.fourBody}
            onDismiss={cancelSwitch}
            actions={[
              { label: "Cancel", tone: "cancel", onPress: cancelSwitch },
              {
                label: sw.to.is_original ? "Revert everyone" : "Make official for everyone",
                tone: "destructive",
                disabled: swTyped !== revertWord,
                onPress: () => void doSwitch(),
              },
            ]}
          >
            <Input
              placeholder={`Type ${revertWord}`}
              value={swTyped}
              onChangeText={setSwTyped}
              autoCapitalize="characters"
              autoCorrect={false}
              accessibilityLabel={`Type ${revertWord} to confirm`}
              testID="revert-word"
            />
          </ConfirmDialog>
        </>
      )}
    </>
  );
}
