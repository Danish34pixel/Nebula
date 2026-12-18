import * as WebBrowser from "expo-web-browser";
import { API_BASE } from "../config/api";

// Opens the backend-hosted Razorpay checkout (registration fee + monthly
// auto-pay) in the in-app browser. The payment-only token goes in the URL
// #fragment so it is never sent to any server or logged.
export async function openStockistCheckout(paymentToken) {
  if (!paymentToken) return;
  const url = `${API_BASE}/api/stockist-payment/checkout#t=${encodeURIComponent(paymentToken)}`;
  await WebBrowser.openBrowserAsync(url);
}
