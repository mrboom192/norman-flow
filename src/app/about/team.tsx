import Constants from "expo-constants";
import { View } from "react-native";
import { InfoPage, NumberList } from "../../components/InfoPage";
import { Logo, T } from "../../components/ui";
import { team } from "../../config/insightPages";
import { fonts, useTheme } from "../../theme";

/** Who built Norman Flow, the data it covers and the app version. */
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
      <View style={{ gap: 6 }}>
        <T heading size={17}>
          Team
        </T>
        {team.names.map((name) => (
          <T key={name} size={15} style={{ fontFamily: fonts.medium }}>
            {name}
          </T>
        ))}
      </View>
      <NumberList
        rows={[
          { label: "Course", value: team.course },
          { label: "Data", value: team.dataThrough },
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
