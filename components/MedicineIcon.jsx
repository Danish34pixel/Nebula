import React from "react";
import { Image } from "react-native";

// The Meditrap medicine logo (capsule + tablet), cropped to a square with a
// transparent background. The logo is dark, so on coloured/gradient tiles put
// it on a white background (see usages).
export default function MedicineIcon({ size = 24, style }) {
  return (
    <Image
      source={require("../assets/images/medicine-icon.png")}
      style={[{ width: size, height: size }, style]}
      resizeMode="contain"
      accessibilityLabel="Medicine"
    />
  );
}
