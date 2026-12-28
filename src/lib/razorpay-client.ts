export type RazorpaySuccess = {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
};

export type RazorpayOptions = {
  key: string;
  amount: number;
  currency: "INR";
  name: string;
  description: string;
  order_id: string;
  prefill: { email: string };
  handler: (response: RazorpaySuccess) => void;
  modal: { ondismiss: () => void };
};

let razorpayCheckoutPromise: Promise<void> | undefined;

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => { open: () => void };
  }
}

export function loadRazorpayCheckout() {
  if (window.Razorpay) return Promise.resolve();
  if (!razorpayCheckoutPromise) {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    razorpayCheckoutPromise = new Promise<void>((resolve, reject) => {
      script.onload = () => resolve();
      script.onerror = () => {
        razorpayCheckoutPromise = undefined;
        reject(new Error("Razorpay Checkout could not be loaded."));
      };
      document.body.appendChild(script);
    });
  }
  return razorpayCheckoutPromise;
}
