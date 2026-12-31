// Playwright assigns contiguous files to shards; these files are ordered to spread heavy tests.
import { registerCheckoutPaymentAxeTests } from "./checkout-payment-axe-tests";

registerCheckoutPaymentAxeTests(0);
