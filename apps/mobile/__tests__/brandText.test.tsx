/** Brand type on the phone (WP-0053): Lao text in Noto Sans Lao, Latin text in Montserrat, right weight file. */
import { render, screen } from "@testing-library/react-native";
import { StyleSheet, Text as RNText } from "react-native";

import { fontFamilyFor, Text } from "../src/BrandText";

test("Lao text gets Noto Sans Lao, Latin text gets Montserrat, in the matching weight", () => {
  expect(fontFamilyFor("ລົງທະບຽນຊັບສິນ")).toBe("NotoSansLao_400Regular");
  expect(fontFamilyFor("Register an asset", "600")).toBe("Montserrat_600SemiBold");
  expect(fontFamilyFor("BizProp+ ບໍ່ໃຫ້ຄຳແນະນຳ", "bold")).toBe("NotoSansLao_700Bold");   // mixed: the Lao face carries Latin
  expect(fontFamilyFor(["1,250 ", <RNText key="x">ມ²</RNText>], 700)).toBe("NotoSansLao_700Bold");  // Lao inside a nested Text
});

test("Text applies the brand face but keeps a face the style names itself", async () => {
  await render(<><Text testID="lao" style={{ fontWeight: "600" }}>ເນື້ອທີ່</Text><Text testID="code" style={{ fontFamily: "monospace" }}>AB12</Text></>);
  expect(StyleSheet.flatten(screen.getByTestId("lao").props.style)).toMatchObject({ fontFamily: "NotoSansLao_600SemiBold" });
  expect(StyleSheet.flatten(screen.getByTestId("code").props.style)).toMatchObject({ fontFamily: "monospace" });
});
