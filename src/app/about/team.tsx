import Constants from "expo-constants";
import { Mail, Phone, type LucideIcon } from "lucide-react-native";
import { Linking, Pressable, View } from "react-native";
import { InfoPage, NumberList } from "../../components/InfoPage";
import { Logo, T } from "../../components/ui";
import { team, telLink } from "../../config/insightPages";
import { fonts, useTheme } from "../../theme";

/** Who built Norman Flow, how to reach them, the course and the app version. */
export default function About() {
  const c = useTheme();
  const version = Constants.expoConfig?.version ?? "1.0.0";
  return (
    <InfoPage title="About Norman Flow">
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 14,
          padding: 16,
          borderRadius: 20,
          backgroundColor: c.dataSurface,
        }}
      >
        <Logo size={56} />
        <View style={{ flex: 1, gap: 2 }}>
          <T heading size={20}>
            Norman Flow
          </T>
          <T muted size={13}>
            Ranked road segments for traffic load and collisions, ward by ward.
          </T>
        </View>
      </View>
      <View style={{ gap: 10 }}>
        <T heading size={17}>
          Team
        </T>
        {team.members.map((m) => (
          <View
            key={m.name}
            style={{
              gap: 4,
              padding: 16,
              borderRadius: 20,
              backgroundColor: c.dataSurface,
            }}
          >
            <T size={15} style={{ fontFamily: fonts.bold }}>
              {m.name}
            </T>
            {m.study?.map((line) => (
              <T key={line} muted size={13}>
                {line}
              </T>
            ))}
            {!!m.email && (
              <ContactLink
                icon={Mail}
                text={m.email}
                label={`Email ${m.name} at ${m.email}`}
                url={`mailto:${m.email}`}
              />
            )}
            {!!m.phone && (
              <ContactLink
                icon={Phone}
                text={m.phone}
                label={`Call ${m.name} at ${m.phone}`}
                url={telLink(m.phone)}
              />
            )}
          </View>
        ))}
      </View>
      <NumberList
        rows={[
          { label: "Course", value: team.course },
          { label: "App version", value: version, strong: true },
        ]}
      />
      <T muted size={12}>
        Built for the City of Norman for the MIS Data Analytics Case
        Competition. Thank you to the City of Norman.
      </T>
    </InfoPage>
  );
}

function ContactLink({
  icon: Icon,
  text,
  label,
  url,
}: {
  icon: LucideIcon;
  text: string;
  label: string;
  url: string;
}) {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={label}
      onPress={() => void Linking.openURL(url)}
      style={({ pressed }) => ({
        minHeight: 44,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Icon size={18} color={c.primaryText} />
      <T
        size={14}
        style={{
          flexShrink: 1,
          color: c.primaryText,
          fontFamily: fonts.medium,
          textDecorationLine: "underline",
        }}
      >
        {text}
      </T>
    </Pressable>
  );
}
