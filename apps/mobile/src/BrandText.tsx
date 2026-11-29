import {
  Montserrat_400Regular, Montserrat_500Medium, Montserrat_600SemiBold, Montserrat_700Bold,
} from "@expo-google-fonts/montserrat";
import {
  NotoSansLao_400Regular, NotoSansLao_500Medium, NotoSansLao_600SemiBold, NotoSansLao_700Bold,
} from "@expo-google-fonts/noto-sans-lao";
import { Children, isValidElement, type ReactNode } from "react";
import { StyleSheet, Text as RNText, type TextProps } from "react-native";

/**
 * BizProp+ type on the phone (WP-0053, DESIGN.md): Montserrat for Latin text, Noto Sans Lao for Lao.
 * React Native has no per-glyph fallback between bundled faces and Android ignores fontWeight on a
 * custom family, so each string gets the face and weight file it needs.
 */
export const BRAND_FONTS = {
  Montserrat_400Regular, Montserrat_500Medium, Montserrat_600SemiBold, Montserrat_700Bold,
  NotoSansLao_400Regular, NotoSansLao_500Medium, NotoSansLao_600SemiBold, NotoSansLao_700Bold,
};

const WEIGHT: Record<string, "400Regular" | "500Medium" | "600SemiBold" | "700Bold"> = {
  normal: "400Regular", "100": "400Regular", "200": "400Regular", "300": "400Regular", "400": "400Regular",
  "500": "500Medium", "600": "600SemiBold", bold: "700Bold", "700": "700Bold", "800": "700Bold", "900": "700Bold",
};

/** Lao and mixed text: Noto Sans Lao (it also carries Latin); Latin-only text: Montserrat. Inputs use this too. */
export const LAO_REGULAR = "NotoSansLao_400Regular";

const hasLao = (node: ReactNode): boolean =>
  Children.toArray(node).some((c) =>
    typeof c === "string" ? /[຀-໿]/.test(c)
      : isValidElement<{ children?: ReactNode }>(c) ? hasLao(c.props.children) : false);

export function fontFamilyFor(children: ReactNode, fontWeight?: string | number): string {
  return `${hasLao(children) ? "NotoSansLao" : "Montserrat"}_${WEIGHT[String(fontWeight ?? "400")] ?? "400Regular"}`;
}

/** Drop-in for react-native's Text. A style that names its own fontFamily (e.g. monospace codes) is kept. */
export function Text({ style, children, ...rest }: TextProps) {
  const flat = StyleSheet.flatten(style) ?? {};
  if (flat.fontFamily) return <RNText style={style} {...rest}>{children}</RNText>;
  return (
    <RNText style={[style, { fontFamily: fontFamilyFor(children, flat.fontWeight), fontWeight: "normal" }]} {...rest}>
      {children}
    </RNText>
  );
}
