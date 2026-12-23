// ESM entry: `import RailorPay from "railorpay"` and named imports both work.
import sdk from "./dist/index.js";
export const { RailorPay, RailorPayError, checkout } = sdk;
export default sdk.RailorPay;
