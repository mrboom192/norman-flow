import { displayRoad } from "../analysis/roads";
import { Clock3, MapPin, Search, X } from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { SegmentResult } from "../analysis/types";
import storage from "../store/storage";
import { fonts, useTheme } from "../theme";
import { didYouMean, fuzzyScore, plainMatch, tokens } from "../services/fuzzy";
import { useTourTarget } from "./tourTargets";
import { Input, T } from "./ui";

const historyKey = "map-search-history";
const web = Platform.OS === "web";

export function RoadSearch({
  value,
  segments,
  otherStreets = [],
  onChoose,
  demoQuery,
}: {
  /** Opens the search with this typed in (a tour step). */
  demoQuery?: string;
  value: string;
  segments: SegmentResult[];
  /** Norman street names that aren't study roads (from the crash reports). */
  otherStreets?: string[];
  onChoose: (value: string) => void;
}) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const didYouMeanTarget = useTourTarget("map-did-you-mean");
  // A tour step can open the search with a word typed in (a misspelling, to
  // show "Did you mean…?").
  const [lastDemo, setLastDemo] = useState<string | undefined>(undefined);
  if (demoQuery !== lastDemo) {
    setLastDemo(demoQuery);
    if (demoQuery) {
      setDraft(demoQuery);
      setOpen(true);
    } else if (lastDemo) setOpen(false);
  }
  const [browse, setBrowse] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const host = useRef<React.ComponentRef<typeof View>>(null);

  useEffect(() => {
    let active = true;
    storage
      .getItem(historyKey)
      .then((raw) => {
        const saved: unknown = JSON.parse(raw ?? "[]");
        if (active && Array.isArray(saved))
          setRecent((current) =>
            [
              ...new Set([
                ...current,
                ...saved.filter((s): s is string => typeof s === "string"),
              ]),
            ].slice(0, 10),
          );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!web || !open) return;
    const outside = (event: PointerEvent) => {
      const element = host.current as unknown as HTMLElement | null;
      if (!element?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  const names = useMemo(
    () =>
      // A to Z with numbers in order (12th before 108th).
      [...new Set(segments.map((s) => displayRoad(s.road)))].sort((a, b) =>
        a.localeCompare(b, "en", { numeric: true }),
      ),
    [segments],
  );
  const term = draft.trim().toLowerCase();
  const wardNames = useMemo(
    () =>
      Array.from(new Set(segments.flatMap((s) => s.wards)), (w) => "Ward " + w),
    [segments],
  );
  const options = term
    ? [...names, ...wardNames]
        .filter(
          (name) => name.toLowerCase().includes(term) || plainMatch(term, name),
        )
        .slice(0, 30)
    : browse
      ? names
      : recent;
  // "Did you mean…?": forgiving matches (misspellings, missing "St"…).
  const suggestions = useMemo(
    () => (term ? didYouMean(term, names, 3) : []),
    [term, names],
  );
  // A real Norman street that isn't one of our study roads.
  const otherStreet = useMemo(() => {
    if (!term || options.length || suggestions.length) return undefined;
    const ours = new Set(names.map((n) => tokens(n).join(" ")));
    return otherStreets.find(
      (n) =>
        !ours.has(tokens(n).join(" ")) &&
        (plainMatch(term, n) || fuzzyScore(term, n) !== undefined),
    );
  }, [term, options.length, suggestions.length, names, otherStreets]);
  function choose(name: string) {
    if (name) {
      const next = [
        name,
        ...recent.filter((s) => s.toLowerCase() !== name.toLowerCase()),
      ].slice(0, 10);
      setRecent(next);
      void storage.setItem(historyKey, JSON.stringify(next)).catch(() => {});
    }
    setOpen(false);
    onChoose(name);
  }
  const row = { flexDirection: "row", alignItems: "center", gap: 12 } as const;
  const field = (
    <View style={row}>
      <Input
        autoFocus
        search
        value={draft}
        onChangeText={(text) => {
          setDraft(text);
          setBrowse(false);
        }}
        placeholder="Find a street or ward"
        returnKeyType="search"
        onSubmitEditing={() =>
          choose(
            options[0] && term ? options[0] : (suggestions[0] ?? draft.trim()),
          )
        }
        style={{ flex: 1 }}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close search"
        onPress={() => setOpen(false)}
        style={{
          width: 44,
          height: 44,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <X color={c.ink} size={20} />
      </Pressable>
    </View>
  );
  const list = (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      style={
        web
          ? {
              position: "absolute",
              top: 56,
              left: 0,
              right: 0,
              maxHeight: Math.min(360, height * 0.5),
              backgroundColor: c.surface,
              borderRadius: 18,
              boxShadow: c.floatShadow,
            }
          : { flex: 1 }
      }
      contentContainerStyle={{ padding: 16, gap: 4 }}
    >
      {suggestions.length > 0 && (
        <View
          {...didYouMeanTarget}
          accessibilityLabel="Did you mean"
          style={{ gap: 8, paddingBottom: 8 }}
        >
          <T heading size={16}>
            Did you mean…?
          </T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {suggestions.map((name) => (
              <Pressable
                key={name}
                accessibilityRole="button"
                accessibilityLabel={`Did you mean ${name}? Search for it`}
                onPress={() => choose(name)}
                style={({ pressed }) => ({
                  minHeight: 44,
                  paddingHorizontal: 14,
                  borderRadius: 999,
                  justifyContent: "center",
                  backgroundColor: c.tileTint,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <T
                  size={14}
                  style={{ fontFamily: fonts.bold, color: c.onTileTint }}
                >
                  {name}
                </T>
              </Pressable>
            ))}
          </View>
        </View>
      )}
      {(options.length > 0 || !term) && (
        <T heading size={18}>
          {term ? "Matches" : browse ? "All roads A–Z" : "Recent searches"}
        </T>
      )}
      {!term && !options.length && (
        <T muted size={14}>
          Your recent searches will appear here.
        </T>
      )}
      {!!term && !options.length && !suggestions.length && (
        <View style={{ gap: 10, paddingVertical: 8 }}>
          <T heading size={17}>
            No street found for “{draft.trim()}”.
          </T>
          <T muted size={14} style={{ lineHeight: 20 }}>
            {otherStreet
              ? `${otherStreet} is a Norman street, but it’s not one of our ${segments.length ? new Set(segments.map((s) => s.id)).size : ""} road segments. We only cover main (arterial) roads.`
              : "Check the spelling, or browse all roads."}
          </T>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setDraft("");
              setBrowse(true);
            }}
            style={({ pressed }) => ({
              alignSelf: "flex-start",
              minHeight: 44,
              paddingHorizontal: 16,
              borderRadius: 999,
              justifyContent: "center",
              backgroundColor: c.primary,
              opacity: pressed ? 0.75 : 1,
            })}
          >
            <T size={14} style={{ fontFamily: fonts.bold, color: c.onPrimary }}>
              Browse all roads
            </T>
          </Pressable>
        </View>
      )}
      {options.map((name) => {
        const Icon = term || browse ? MapPin : Clock3;
        return (
          <Pressable
            key={name}
            accessibilityRole="button"
            onPress={() => choose(name)}
            style={({ pressed }) => [
              row,
              { minHeight: 52, opacity: pressed ? 0.65 : 1 },
            ]}
          >
            <View
              style={{
                padding: 8,
                borderRadius: 20,
                backgroundColor: c.dataSurface,
              }}
            >
              <Icon size={18} color={c.muted} />
            </View>
            <T size={14} style={{ flex: 1 }}>
              {name}
            </T>
          </Pressable>
        );
      })}
      {!!value && (
        <Pressable
          accessibilityRole="button"
          onPress={() => choose("")}
          style={{ minHeight: 44, justifyContent: "center" }}
        >
          <T style={{ color: c.primaryText, fontFamily: fonts.bold }}>
            Clear map search
          </T>
        </Pressable>
      )}
    </ScrollView>
  );
  return (
    <View ref={host} style={{ flex: 1, zIndex: 2 }}>
      {web && open ? (
        <>
          {field}
          {list}
        </>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Find a street or ward"
          onPress={() => {
            setDraft("");
            setBrowse(false);
            setOpen(true);
          }}
          style={[
            row,
            {
              minHeight: 50,
              borderRadius: 25,
              paddingHorizontal: 16,
              backgroundColor: c.surface,
              boxShadow: c.floatShadow,
            },
          ]}
        >
          <Search size={18} color={c.muted} />
          <T muted={!value} size={14} style={{ flex: 1 }}>
            {value || "Find a street or ward"}
          </T>
        </Pressable>
      )}
      {!web && open && (
        <Modal
          visible
          animationType="slide"
          onRequestClose={() => setOpen(false)}
        >
          <View
            style={{
              flex: 1,
              paddingTop: Math.max(insets.top, 12),
              paddingBottom: insets.bottom,
              paddingHorizontal: 12,
              backgroundColor: c.surface,
            }}
          >
            {field}
            {list}
          </View>
        </Modal>
      )}
    </View>
  );
}
